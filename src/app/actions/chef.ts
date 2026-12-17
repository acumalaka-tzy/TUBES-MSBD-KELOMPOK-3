"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { withDistributedTransaction } from "@/lib/db/distributed";
import { requireRole } from "@/lib/auth/session";
import type { AuthTokenPayload } from "@/lib/auth/jwt";
import { getUserById } from "@/lib/auth/user-service";
import { recordAuditLog } from "@/lib/admin/audit";
import { errorMessage, invalidateDatabaseCheck, isDatabaseReady, withTimeout } from "@/lib/admin/db";
import { getMemoryStore, memoryId } from "@/lib/admin/memory-store";
import { listAdminCategories, listAdminProducts } from "@/lib/admin/queries";
import { memoryOrders } from "@/actions/helpers";
import { getViewActiveKitchenQueue, dbSpAdjustProductStock } from "@/lib/db/db-objects";
import type {
  ChefDashboardPayload,
  ChefOrder,
  ChefStockMovementItem,
  PaginatedResult,
} from "@/lib/chef/types";

const ACTION_TIMEOUT_MS = 15000;

async function requireChef(): Promise<AuthTokenPayload> {
  const session = await requireRole(["CHEF"]);
  const user = await getUserById(session.sub);
  if (user && !user.isActive) {
    throw new Error("Akun Chef Anda sedang dinonaktifkan.");
  }
  return session;
}

function safeRevalidateChefPaths(orderNumber?: string) {
  const paths = ["/chef", "/cashier", "/admin", "/menu", "/checkout", "/", "/lacak"];
  if (orderNumber) {
    paths.push(`/orders/${orderNumber}`);
  }
  for (const p of paths) {
    try {
      revalidatePath(p);
    } catch {
      // Ignore outside request context
    }
  }
}

export async function getChefDashboardData(): Promise<ChefDashboardPayload> {
  await requireChef();

  const [{ data: categories }, { data: products }] = await Promise.all([
    listAdminCategories(),
    listAdminProducts(),
  ]);

  const mappedProducts = products
    .filter((p) => !p.deletedAt)
    .map((p) => ({
      productId: p.id,
      productName: p.name,
      categoryId: p.categoryId,
      categoryName: p.categoryName,
      imageUrl: p.imageUrl,
      isAvailable: p.isAvailable,
      availableQty: p.availableQty,
      reservedQty: p.reservedQty,
      minThreshold: p.minThreshold,
    }));

  const lowStockCount = mappedProducts.filter(
    (p) => p.isAvailable && p.availableQty > 0 && p.availableQty <= p.minThreshold,
  ).length;
  const outOfStockCount = mappedProducts.filter(
    (p) => !p.isAvailable || p.availableQty <= 0,
  ).length;

  if (await isDatabaseReady()) {
    try {
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);

      const [activeRows, historyRows, movementRows, _kitchenQueueView] = await withTimeout(
        Promise.all([
          prisma.order.findMany({
            where: {
              status: { in: ["CONFIRMED", "PREPARING", "READY"] },
              payment: { status: "PAID" },
            },
            include: {
              table: true,
              payment: true,
              items: {
                include: { options: true },
              },
            },
            orderBy: { created_at: "asc" },
          }),
          prisma.order.findMany({
            where: {
              status: "COMPLETED",
              payment: { status: "PAID" },
            },
            include: {
              table: true,
              payment: true,
              items: {
                include: { options: true },
              },
            },
            orderBy: { updated_at: "desc" },
            take: 50,
          }),
          prisma.stockMovement.findMany({
            include: {
              product: { select: { name: true } },
              actor: { select: { name: true } },
              order: { select: { order_number: true } },
            },
            orderBy: { created_at: "desc" },
            take: 80,
          }),
          getViewActiveKitchenQueue().catch(() => []),
        ]),
        ACTION_TIMEOUT_MS,
      );

      const mapDbOrder = (o: (typeof activeRows)[number]): ChefOrder => ({
        id: o.id,
        orderNumber: o.order_number,
        source: o.source === "POS" ? "POS" : "WEB",
        serviceType: o.service_type === "TAKEAWAY" ? "TAKEAWAY" : "DINE_IN",
        status: o.status as ChefOrder["status"],
        customerName: o.customer_name,
        tableNumber: o.table?.table_number ?? null,
        tableName: o.table?.name ?? null,
        notes: o.notes ?? null,
        paymentMethod: o.payment?.method ?? "CASH",
        paidAt: o.payment?.paid_at ? o.payment.paid_at.toISOString() : null,
        createdAt: o.created_at.toISOString(),
        updatedAt: o.updated_at.toISOString(),
        items: o.items.map((it) => ({
          id: it.id,
          productId: it.product_id,
          productName: it.product_name_snapshot,
          quantity: it.quantity,
          itemNotes: it.item_notes ?? null,
          options: it.options.map((opt) => ({
            groupName: opt.option_group_name_snapshot,
            optionName: opt.option_name_snapshot,
          })),
        })),
      });

      const activeOrders = activeRows.map(mapDbOrder);
      const productionHistory = historyRows.map(mapDbOrder);

      const stockMovements: ChefStockMovementItem[] = movementRows.map((m) => ({
        id: m.id,
        productId: m.product_id,
        productName: m.product.name,
        orderId: m.order_id,
        orderNumber: m.order?.order_number ?? null,
        actorId: m.actor_id,
        actorName: m.actor?.name ?? "Sistem",
        movementType: m.movement_type,
        qtyChange: m.qty_change,
        availableBefore: m.available_before,
        availableAfter: m.available_after,
        reason: m.reason,
        createdAt: m.created_at.toISOString(),
      }));

      const completedTodayCount = productionHistory.filter(
        (o) => new Date(o.updatedAt) >= startOfToday,
      ).length;

      return {
        orders: activeOrders,
        productionHistory,
        products: mappedProducts,
        categories: categories.filter((c) => !c.deletedAt && c.isActive).map((c) => ({ id: c.id, name: c.name })),
        stockMovements,
        metrics: {
          newOrdersCount: activeOrders.filter((o) => o.status === "CONFIRMED").length,
          preparingCount: activeOrders.filter((o) => o.status === "PREPARING").length,
          readyCount: activeOrders.filter((o) => o.status === "READY").length,
          completedTodayCount,
          lowStockCount,
          outOfStockCount,
        },
        dataSource: "mysql",
      };
    } catch (err) {
      invalidateDatabaseCheck();
      console.warn("Gagal memuat dashboard Chef dari database, beralih ke fallback memory:", err);
    }
  }

  // Fallback in-memory store
  const store = getMemoryStore();
  const memPaidOrders = Array.from(memoryOrders.values())
    .filter((o) => o.payment?.status === "PAID")
    .map<ChefOrder>((o) => ({
      id: o.id,
      orderNumber: o.order_number,
      source: o.source === "POS" ? "POS" : "WEB",
      serviceType: o.service_type === "TAKEAWAY" ? "TAKEAWAY" : "DINE_IN",
      status: o.status as ChefOrder["status"],
      customerName: o.customer_name,
      tableNumber: o.table?.table_number ?? null,
      tableName: o.table?.name ?? null,
      notes: o.notes ?? null,
      paymentMethod: o.payment?.method ?? "CASH",
      paidAt: o.payment?.paid_at ? new Date(o.payment.paid_at).toISOString() : null,
      createdAt: new Date(o.created_at).toISOString(),
      updatedAt: new Date(o.created_at).toISOString(),
      items: o.items.map((it) => ({
        id: it.id,
        productId: it.product_id || it.id,
        productName: it.product_name_snapshot,
        quantity: it.quantity,
        itemNotes: it.item_notes ?? null,
        options: (it.options || []).map((opt) => ({
          groupName: opt.option_group_name_snapshot,
          optionName: opt.option_name_snapshot,
        })),
      })),
    }));

  const activeOrders = memPaidOrders.filter((o) =>
    ["CONFIRMED", "PREPARING", "READY"].includes(o.status),
  );
  const productionHistory = memPaidOrders.filter((o) => o.status === "COMPLETED");

  const stockMovements: ChefStockMovementItem[] = store.movements.slice(0, 80).map((m) => ({
    id: m.id,
    productId: m.product_id,
    productName: store.products.get(m.product_id)?.name ?? m.product_id,
    orderId: null,
    orderNumber: null,
    actorId: m.actor_id,
    actorName: m.actor_name || "Sistem",
    movementType: m.movement_type,
    qtyChange: m.qty_change,
    availableBefore: m.available_before,
    availableAfter: m.available_after,
    reason: m.reason,
    createdAt: m.created_at.toISOString(),
  }));

  return {
    orders: activeOrders,
    productionHistory,
    products: mappedProducts,
    categories: categories.filter((c) => !c.deletedAt && c.isActive).map((c) => ({ id: c.id, name: c.name })),
    stockMovements,
    metrics: {
      newOrdersCount: activeOrders.filter((o) => o.status === "CONFIRMED").length,
      preparingCount: activeOrders.filter((o) => o.status === "PREPARING").length,
      readyCount: activeOrders.filter((o) => o.status === "READY").length,
      completedTodayCount: productionHistory.length,
      lowStockCount,
      outOfStockCount,
    },
    dataSource: "memory",
  };
}

export async function updateOrderStatusChefAction(input: {
  orderNumber: string;
  nextStatus: "PREPARING" | "READY";
}): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    const chef = await requireChef();
    const orderNumber = input.orderNumber.trim();
    const nextStatus = input.nextStatus;

    if (nextStatus !== "PREPARING" && nextStatus !== "READY") {
      return {
        success: false,
        error: "Chef hanya diizinkan mengubah status ke Sedang Disiapkan (PREPARING) atau Siap Saji (READY).",
      };
    }

    if (await isDatabaseReady()) {
      try {
        const order = await withTimeout(
          prisma.order.findUnique({
            where: { order_number: orderNumber },
            include: { payment: true },
          }),
          ACTION_TIMEOUT_MS,
        );

        if (!order) {
          return { success: false, error: "Pesanan tidak ditemukan." };
        }

        if (order.payment?.status !== "PAID") {
          return {
            success: false,
            error: "Pesanan belum dibayar sehingga tidak boleh diproses oleh dapur.",
          };
        }

        if (nextStatus === "PREPARING" && order.status !== "CONFIRMED") {
          return {
            success: false,
            error: `Pesanan ${orderNumber} tidak berada pada status Pesanan Baru (CONFIRMED).`,
          };
        }

        if (nextStatus === "READY" && order.status !== "PREPARING") {
          return {
            success: false,
            error: `Pesanan ${orderNumber} harus berstatus Sedang Disiapkan (PREPARING) sebelum ditandai Siap Saji.`,
          };
        }

        const prevStatus = order.status;

        await withDistributedTransaction(async (tx) => {
          await tx.order.update({
            where: { id: order.id },
            data: { status: nextStatus },
          });
        });

        await recordAuditLog({
          actorId: chef.sub,
          actorName: chef.name,
          actorRole: chef.role,
          entityName: "orders",
          entityId: order.id,
          action: `CHEF_UPDATE_STATUS_${nextStatus}`,
          oldData: { order_number: orderNumber, status: prevStatus },
          newData: { order_number: orderNumber, status: nextStatus },
        });

        safeRevalidateChefPaths(orderNumber);

        return {
          success: true,
          message:
            nextStatus === "PREPARING"
              ? `Pesanan ${orderNumber} mulai disiapkan di dapur.`
              : `Pesanan ${orderNumber} selesai dimasak dan Siap Saji!`,
        };
      } catch (err) {
        invalidateDatabaseCheck();
        return {
          success: false,
          error: errorMessage(err, "Gagal memperbarui status pesanan di database."),
        };
      }
    }

    // Fallback in-memory
    const memOrder = memoryOrders.get(orderNumber);
    if (!memOrder) {
      return { success: false, error: "Pesanan tidak ditemukan." };
    }
    if (memOrder.payment?.status !== "PAID") {
      return {
        success: false,
        error: "Pesanan belum dibayar sehingga tidak boleh diproses oleh dapur.",
      };
    }
    if (nextStatus === "PREPARING" && memOrder.status !== "CONFIRMED") {
      return { success: false, error: "Status pesanan harus CONFIRMED untuk mulai disiapkan." };
    }
    if (nextStatus === "READY" && memOrder.status !== "PREPARING") {
      return { success: false, error: "Status pesanan harus PREPARING sebelum ditandai READY." };
    }

    memOrder.status = nextStatus;
    safeRevalidateChefPaths(orderNumber);

    return {
      success: true,
      message:
        nextStatus === "PREPARING"
          ? `Pesanan ${orderNumber} mulai disiapkan di dapur.`
          : `Pesanan ${orderNumber} siap disajikan!`,
    };
  } catch (err) {
    return {
      success: false,
      error: errorMessage(err, "Akses ditolak atau gagal memproses pesanan."),
    };
  }
}

export async function adjustMenuStockChefAction(input: {
  productId: string;
  actionType: "RESTOCK" | "ADJUST_OUT" | "WASTE";
  quantity: number;
  reason: string;
}): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    const chef = await requireChef();
    const productId = input.productId.trim();
    const qty = Math.floor(Number(input.quantity));
    const cleanReason = input.reason.trim();

    if (!productId) {
      return { success: false, error: "Menu tidak valid." };
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      return { success: false, error: "Jumlah perubahan stok harus lebih dari 0." };
    }
    if (cleanReason.length < 3) {
      return { success: false, error: "Alasan perubahan stok wajib diisi minimal 3 karakter." };
    }

    const qtyChange = input.actionType === "RESTOCK" ? qty : -qty;
    const movementType =
      input.actionType === "RESTOCK"
        ? "RESTOCK"
        : input.actionType === "WASTE"
          ? "DAMAGED_EXPIRED"
          : "OPNAME_CORRECTION";

    if (await isDatabaseReady()) {
      try {
        const dbActor = await prisma.user.findUnique({
          where: { id: chef.sub },
          select: { id: true },
        });

        const spRes = await dbSpAdjustProductStock(
          productId,
          qtyChange,
          movementType,
          dbActor?.id ?? chef.sub,
          cleanReason,
        ).catch(() => ({ executed: false }));
        const spAdjusted = spRes.executed;

        const result = spAdjusted
          ? await (async () => {
              const updated = await prisma.product.findUnique({
                where: { id: productId },
                include: { stock: true },
              });
              if (!updated) throw new Error("Menu tidak ditemukan.");
              const nextAvail = updated.stock?.available_qty ?? 0;
              return {
                productName: updated.name,
                availableBefore: nextAvail - qtyChange,
                availableAfter: nextAvail,
              };
            })()
          : await withDistributedTransaction(async (tx) => {
          const product = await tx.product.findUnique({
            where: { id: productId },
            include: { stock: true },
          });

          if (!product || product.deleted_at) {
            throw new Error("Menu tidak ditemukan.");
          }

          const currentAvail = product.stock?.available_qty ?? 0;
          const currentReserved = product.stock?.reserved_qty ?? 0;
          const nextAvail = currentAvail + qtyChange;

          if (nextAvail < 0) {
            throw new Error(
              `Stok "${product.name}" tidak mencukupi (tersedia ${currentAvail} porsi, pengurangan ${qty} porsi). Stok tidak boleh negatif.`,
            );
          }

          if (product.stock) {
            await tx.productStock.update({
              where: { product_id: productId },
              data: { available_qty: nextAvail },
            });
          } else {
            await tx.productStock.create({
              data: {
                id: memoryId("stk"),
                product_id: productId,
                available_qty: nextAvail,
                reserved_qty: 0,
                min_threshold: 5,
              },
            });
          }

          await tx.product.update({
            where: { id: productId },
            data: { is_available: nextAvail > 0 },
          });

          await tx.stockMovement.create({
            data: {
              product_id: productId,
              actor_id: dbActor?.id ?? null,
              movement_type: movementType,
              qty_change: qtyChange,
              available_before: currentAvail,
              available_after: nextAvail,
              reserved_before: currentReserved,
              reserved_after: currentReserved,
              reason: cleanReason,
            },
          });

          return {
            productName: product.name,
            availableBefore: currentAvail,
            availableAfter: nextAvail,
          };
        });

        await recordAuditLog({
          actorId: chef.sub,
          actorName: chef.name,
          actorRole: chef.role,
          entityName: "product_stocks",
          entityId: productId,
          action: `CHEF_STOCK_${movementType}`,
          oldData: { available_qty: result.availableBefore },
          newData: { available_qty: result.availableAfter, reason: cleanReason },
          reason: cleanReason,
        });

        safeRevalidateChefPaths();
        return {
          success: true,
          message: `Stok "${result.productName}" diperbarui (${result.availableBefore} → ${result.availableAfter} porsi).`,
        };
      } catch (err) {
        const msg = errorMessage(err, "Gagal memperbarui stok menu.");
        if (msg.includes("tidak mencukupi") || msg.includes("tidak ditemukan")) {
          return { success: false, error: msg };
        }
        invalidateDatabaseCheck();
        return { success: false, error: msg };
      }
    }

    // Fallback in-memory
    const store = getMemoryStore();
    const prod = store.products.get(productId);
    if (!prod || prod.deleted_at) {
      return { success: false, error: "Menu tidak ditemukan." };
    }
    const stk = store.stocks.get(productId);
    const before = stk?.available_qty ?? 0;
    const reserved = stk?.reserved_qty ?? 0;
    const after = before + qtyChange;
    if (after < 0) {
      return {
        success: false,
        error: `Stok "${prod.name}" tidak mencukupi (tersedia ${before} porsi). Stok tidak boleh negatif.`,
      };
    }
    if (stk) {
      stk.available_qty = after;
      stk.updated_at = new Date();
    } else {
      store.stocks.set(productId, {
        product_id: productId,
        available_qty: after,
        reserved_qty: 0,
        min_threshold: 5,
        updated_at: new Date(),
      });
    }
    prod.is_available = after > 0;
    store.movements.unshift({
      id: memoryId("mov"),
      product_id: prod.id,
      actor_id: chef.sub,
      actor_name: chef.name,
      movement_type: movementType,
      qty_change: qtyChange,
      available_before: before,
      available_after: after,
      reserved_before: reserved,
      reserved_after: reserved,
      reason: cleanReason,
      created_at: new Date(),
    });

    safeRevalidateChefPaths();
    return {
      success: true,
      message: `Stok "${prod.name}" diperbarui (${before} → ${after} porsi).`,
    };
  } catch (err) {
    return {
      success: false,
      error: errorMessage(err, "Akses ditolak atau gagal mengubah stok."),
    };
  }
}

export async function getChefStockHistoryPageAction(input: {
  page?: number;
  pageSize?: number;
  movementType?: string;
  search?: string;
}): Promise<PaginatedResult<ChefStockMovementItem>> {
  await requireChef();
  const pageSize = [10, 20, 50].includes(Number(input.pageSize)) ? Number(input.pageSize) : 10;
  const requestedPage = Math.max(1, Math.floor(Number(input.page) || 1));
  const movementType = input.movementType?.trim() || "ALL";
  const search = input.search?.trim() || "";

  if (await isDatabaseReady()) {
    try {
      const where: Record<string, unknown> = {};
      if (movementType !== "ALL") {
        where.movement_type = movementType;
      }
      if (search) {
        where.OR = [
          { product: { name: { contains: search } } },
          { actor: { name: { contains: search } } },
          { reason: { contains: search } },
          { order: { order_number: { contains: search } } },
        ];
      }

      const total = await withTimeout(prisma.stockMovement.count({ where }), ACTION_TIMEOUT_MS);
      const totalPages = Math.max(1, Math.ceil(total / pageSize));
      const page = Math.min(requestedPage, totalPages);

      const rows = await withTimeout(
        prisma.stockMovement.findMany({
          where,
          include: {
            product: { select: { name: true } },
            actor: { select: { name: true } },
            order: { select: { order_number: true } },
          },
          orderBy: { created_at: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        ACTION_TIMEOUT_MS,
      );

      return {
        items: rows.map((m) => ({
          id: m.id,
          productId: m.product_id,
          productName: m.product.name,
          orderId: m.order_id,
          orderNumber: m.order?.order_number ?? null,
          actorId: m.actor_id,
          actorName: m.actor?.name ?? "Sistem",
          movementType: m.movement_type,
          qtyChange: m.qty_change,
          availableBefore: m.available_before,
          availableAfter: m.available_after,
          reason: m.reason,
          createdAt: m.created_at.toISOString(),
        })),
        total,
        page,
        pageSize,
        totalPages,
      };
    } catch (err) {
      invalidateDatabaseCheck();
      console.warn("Gagal memuat pagination riwayat stok Chef:", err);
    }
  }

  // Fallback in-memory
  const store = getMemoryStore();
  const q = search.toLowerCase();
  const filtered = store.movements
    .map<ChefStockMovementItem>((m) => ({
      id: m.id,
      productId: m.product_id,
      productName: store.products.get(m.product_id)?.name ?? m.product_id,
      orderId: null,
      orderNumber: null,
      actorId: m.actor_id,
      actorName: m.actor_name || "Sistem",
      movementType: m.movement_type,
      qtyChange: m.qty_change,
      availableBefore: m.available_before,
      availableAfter: m.available_after,
      reason: m.reason,
      createdAt: m.created_at.toISOString(),
    }))
    .filter((m) => {
      if (movementType !== "ALL" && m.movementType !== movementType) return false;
      if (!q) return true;
      return (
        m.productName.toLowerCase().includes(q) ||
        m.actorName.toLowerCase().includes(q) ||
        (m.reason?.toLowerCase().includes(q) ?? false)
      );
    });

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const start = (page - 1) * pageSize;

  return {
    items: filtered.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    totalPages,
  };
}

export async function getChefProductionHistoryPageAction(input: {
  page?: number;
  pageSize?: number;
  statusFilter?: string;
  search?: string;
}): Promise<PaginatedResult<ChefOrder>> {
  await requireChef();
  const pageSize = [10, 20, 50].includes(Number(input.pageSize)) ? Number(input.pageSize) : 10;
  const requestedPage = Math.max(1, Math.floor(Number(input.page) || 1));
  const statusFilter = input.statusFilter?.trim() || "ALL";
  const search = input.search?.trim() || "";

  if (await isDatabaseReady()) {
    try {
      const statusCondition =
        statusFilter === "READY" || statusFilter === "COMPLETED"
          ? statusFilter
          : { in: ["READY", "COMPLETED"] };

      const where: Record<string, unknown> = {
        status: statusCondition,
        payment: { status: "PAID" },
      };

      if (search) {
        where.OR = [
          { order_number: { contains: search } },
          { customer_name: { contains: search } },
          { table: { table_number: { contains: search } } },
          { items: { some: { product_name_snapshot: { contains: search } } } },
        ];
      }

      const total = await withTimeout(prisma.order.count({ where }), ACTION_TIMEOUT_MS);
      const totalPages = Math.max(1, Math.ceil(total / pageSize));
      const page = Math.min(requestedPage, totalPages);

      const rows = await withTimeout(
        prisma.order.findMany({
          where,
          include: {
            table: true,
            payment: true,
            items: { include: { options: true } },
          },
          orderBy: { updated_at: "desc" },
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
        ACTION_TIMEOUT_MS,
      );

      return {
        items: rows.map((o) => ({
          id: o.id,
          orderNumber: o.order_number,
          source: o.source === "POS" ? "POS" : "WEB",
          serviceType: o.service_type === "TAKEAWAY" ? "TAKEAWAY" : "DINE_IN",
          status: o.status as ChefOrder["status"],
          customerName: o.customer_name,
          tableNumber: o.table?.table_number ?? null,
          tableName: o.table?.name ?? null,
          notes: o.notes ?? null,
          paymentMethod: o.payment?.method ?? "CASH",
          paidAt: o.payment?.paid_at ? o.payment.paid_at.toISOString() : null,
          createdAt: o.created_at.toISOString(),
          updatedAt: o.updated_at.toISOString(),
          items: o.items.map((it) => ({
            id: it.id,
            productId: it.product_id,
            productName: it.product_name_snapshot,
            quantity: it.quantity,
            itemNotes: it.item_notes ?? null,
            options: it.options.map((opt) => ({
              groupName: opt.option_group_name_snapshot,
              optionName: opt.option_name_snapshot,
            })),
          })),
        })),
        total,
        page,
        pageSize,
        totalPages,
      };
    } catch (err) {
      invalidateDatabaseCheck();
      console.warn("Gagal memuat pagination riwayat produksi Chef:", err);
    }
  }

  // Fallback in-memory
  const q = search.toLowerCase();
  const filtered = Array.from(memoryOrders.values())
    .filter((o) => o.payment?.status === "PAID" && ["READY", "COMPLETED"].includes(o.status))
    .map<ChefOrder>((o) => ({
      id: o.id,
      orderNumber: o.order_number,
      source: o.source === "POS" ? "POS" : "WEB",
      serviceType: o.service_type === "TAKEAWAY" ? "TAKEAWAY" : "DINE_IN",
      status: o.status as ChefOrder["status"],
      customerName: o.customer_name,
      tableNumber: o.table?.table_number ?? null,
      tableName: o.table?.name ?? null,
      notes: o.notes ?? null,
      paymentMethod: o.payment?.method ?? "CASH",
      paidAt: o.payment?.paid_at ? new Date(o.payment.paid_at).toISOString() : null,
      createdAt: new Date(o.created_at).toISOString(),
      updatedAt: new Date(o.created_at).toISOString(),
      items: o.items.map((it) => ({
        id: it.id,
        productId: it.product_id || it.id,
        productName: it.product_name_snapshot,
        quantity: it.quantity,
        itemNotes: it.item_notes ?? null,
        options: (it.options || []).map((opt) => ({
          groupName: opt.option_group_name_snapshot,
          optionName: opt.option_name_snapshot,
        })),
      })),
    }))
    .filter((o) => {
      if (statusFilter !== "ALL" && o.status !== statusFilter) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        (o.tableNumber?.toLowerCase().includes(q) ?? false) ||
        o.items.some((i) => i.productName.toLowerCase().includes(q))
      );
    });

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const start = (page - 1) * pageSize;

  return {
    items: filtered.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    totalPages,
  };
}
