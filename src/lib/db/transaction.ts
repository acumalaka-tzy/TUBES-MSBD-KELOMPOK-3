import { Prisma } from "@prisma/client";
import type { UserRole } from "@/lib/auth/jwt";
import { getRoleScopedPrisma } from "@/lib/db/db-access";
import { getMemoryStore, memoryId } from "@/lib/admin/memory-store";
import type { AuditLogInput } from "@/lib/admin/audit";
import { withDistributedTransaction } from "@/lib/db/distributed";

export interface TxActorContext {
  userId?: string | null;
  role?: string | null;
}

export interface DbTransactionOptions {
  actor?: TxActorContext;
  maxWait?: number;
  timeout?: number;
  isolationLevel?: Prisma.TransactionIsolationLevel;
  maxRetries?: number;
  operationName?: string;
}

const DEFAULT_MAX_WAIT_MS = 10000;
const DEFAULT_TIMEOUT_MS = 20000;
const DEFAULT_MAX_RETRIES = 4;

function toPlainJson(value: unknown): unknown {
  if (value === undefined || value === null) return null;
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return String(value);
  }
}

/**
 * Mengikat variabel sesi MySQL (`@app_current_user_id`, `@app_current_user_role`)
 * di dalam koneksi transaksi aktif agar seluruh DB Trigger audit mencatat aktor yang tepat.
 */
export async function bindActorToTransaction(
  tx: Prisma.TransactionClient,
  actor?: TxActorContext,
): Promise<void> {
  if (!actor) return;
  const uid = actor.userId ? String(actor.userId).slice(0, 36) : "";
  const urole = actor.role ? String(actor.role).slice(0, 20) : "SYSTEM";
  try {
    await tx.$executeRaw`SET @app_current_user_id = ${uid}, @app_current_user_role = ${urole}`;
  } catch {
    // Abaikan jika engine/driver tertentu tidak mengizinkan user-defined variables
  }
}

/**
 * Eksekutor transaksi DB ACID terpusat dengan Distributed 2PC conflict retry (TiDB/MySQL),
 * isolation level, dan pengikatan actor session variables.
 */
export async function runDbTransaction<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
  options: DbTransactionOptions = {},
): Promise<T> {
  const {
    actor,
    maxWait = DEFAULT_MAX_WAIT_MS,
    timeout = DEFAULT_TIMEOUT_MS,
    isolationLevel = Prisma.TransactionIsolationLevel.RepeatableRead,
    maxRetries = DEFAULT_MAX_RETRIES,
    operationName = "WarkopAcidTx",
  } = options;

  const validRoles: UserRole[] = ["ADMIN", "CASHIER", "CHEF", "CUSTOMER"];
  const actorRole = actor?.role && validRoles.includes(actor.role as UserRole)
    ? (actor.role as UserRole)
    : undefined;
  const scopedClient = actorRole ? getRoleScopedPrisma(actorRole) : undefined;

  return withDistributedTransaction(
    async (tx) => {
      if (actor) {
        await bindActorToTransaction(tx, actor);
      }
      return await fn(tx);
    },
    {
      client: scopedClient,
      maxWait,
      timeout,
      isolationLevel,
      maxRetries,
      operationName,
    },
  );
}

/**
 * Mengunci baris stok produk secara pesimistik (`SELECT ... FOR UPDATE`)
 * di dalam transaksi agar stok tidak pernah minus akibat race condition.
 */
export async function lockProductStockForUpdate(
  tx: Prisma.TransactionClient,
  productId: string,
): Promise<{ id: string; available_qty: number; reserved_qty: number } | null> {
  const rows = await tx.$queryRaw<
    Array<{ id: string; available_qty: number; reserved_qty: number }>
  >`SELECT id, available_qty, reserved_qty FROM product_stocks WHERE product_id = ${productId} FOR UPDATE`;
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    available_qty: Number(row.available_qty),
    reserved_qty: Number(row.reserved_qty),
  };
}

/**
 * Mengunci baris meja secara pesimistik (`SELECT ... FOR UPDATE`)
 * di dalam transaksi agar tidak terjadi double-session pada meja yang sama.
 */
export async function lockTableForUpdate(
  tx: Prisma.TransactionClient,
  tableId: string,
): Promise<{ id: string; table_number: string; status: string; is_active: boolean } | null> {
  const rows = await tx.$queryRaw<
    Array<{ id: string; table_number: string; status: string; is_active: number | boolean }>
  >`SELECT id, table_number, status, is_active FROM tables WHERE id = ${tableId} FOR UPDATE`;
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    table_number: row.table_number,
    status: row.status,
    is_active: Boolean(row.is_active),
  };
}

/**
 * Mengunci baris pesanan secara pesimistik (`SELECT ... FOR UPDATE`)
 * untuk mencegah TOCTOU / double-settlement / double-cancel.
 */
export async function lockOrderForUpdate(
  tx: Prisma.TransactionClient,
  orderNumber: string,
): Promise<{
  id: string;
  order_number: string;
  status: string;
  table_id: string | null;
  total_amount: number;
} | null> {
  const rows = await tx.$queryRaw<
    Array<{
      id: string;
      order_number: string;
      status: string;
      table_id: string | null;
      total_amount: unknown;
    }>
  >`SELECT id, order_number, status, table_id, total_amount FROM orders WHERE order_number = ${orderNumber} FOR UPDATE`;
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    order_number: row.order_number,
    status: row.status,
    table_id: row.table_id,
    total_amount: Number(row.total_amount),
  };
}

/**
 * Mencatat audit log secara atomik di dalam transaksi DB yang sama.
 * Jika transaksi utama rollback, catatan audit juga ikut rollback.
 */
export async function recordAuditLogInTx(
  tx: Prisma.TransactionClient,
  input: AuditLogInput,
): Promise<void> {
  const safeOld = toPlainJson(input.oldData);
  const safeNew = toPlainJson(input.newData);

  let validActorId: string | null = null;
  if (input.actorId) {
    const actor = await tx.user.findUnique({
      where: { id: input.actorId },
      select: { id: true },
    });
    validActorId = actor?.id ?? null;
  }

  await tx.auditLog.create({
    data: {
      actor_id: validActorId,
      actor_role: input.actorRole ?? "SYSTEM",
      entity_name: input.entityName,
      entity_id: input.entityId,
      action: input.action,
      old_data: safeOld === null ? Prisma.JsonNull : (safeOld as Prisma.InputJsonValue),
      new_data: safeNew === null ? Prisma.JsonNull : (safeNew as Prisma.InputJsonValue),
      reason: input.reason ?? null,
    },
  });

  // Sinkronkan juga ke memory store log jika berjalan dalam mode hybrid dev
  const store = getMemoryStore();
  store.auditLogs.unshift({
    id: memoryId("aud"),
    actor_id: input.actorId ?? null,
    actor_name: input.actorName ?? null,
    actor_role: input.actorRole ?? "SYSTEM",
    entity_name: input.entityName,
    entity_id: input.entityId,
    action: input.action,
    old_data: safeOld,
    new_data: safeNew,
    reason: input.reason ?? null,
    created_at: new Date(),
  });
  if (store.auditLogs.length > 500) {
    store.auditLogs.length = 500;
  }
}
