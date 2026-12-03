"use client";

import React, { useState, useTransition } from "react";
import {
  Calendar,
  ChevronDown,
  ChevronUp,
  Search,
  X,
} from "lucide-react";
import type { CashierOrder, QueueFilterKey } from "@/lib/cashier/types";
import { updateOrderStatusCashierAction } from "@/app/actions/cashier";
import { checkMidtransStatusAction } from "@/actions/payments";

interface CashierQueueTabProps {
  orders: CashierOrder[];
  searchQuery: string;
  onOpenCashModal: (order: CashierOrder) => void;
  onOpenReceiptModal: (order: CashierOrder) => void;
  onRefreshData: () => Promise<void>;
  onPlayAudioAlert: () => void;
  onNotify: (msg: string, type?: "success" | "error" | "info") => void;
}

const MAX_VISIBLE_ITEMS = 4;

function formatRupiah(amount: number | null | undefined): string {
  const val = typeof amount === "number" && !Number.isNaN(amount) && Number.isFinite(amount) ? amount : 0;
  return `Rp ${Math.round(val).toLocaleString("id-ID")}`;
}

function formatTodayDate(): string {
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());
}

function formatOrderTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "-";
  }
}

function getOrderStatusDisplay(status: string): { label: string; className: string } {
  switch (status) {
    case "PENDING":
      return {
        label: "PENDING_PAYMENT",
        className: "bg-amber-500/10 text-amber-800 border-amber-500/25",
      };
    case "CONFIRMED":
      return {
        label: "CONFIRMED",
        className: "bg-sky-500/10 text-sky-800 border-sky-500/25",
      };
    case "PREPARING":
      return {
        label: "PREPARING",
        className: "bg-[#0E2A2E]/10 text-[#0E2A2E] border-[#0E2A2E]/20",
      };
    case "READY":
      return {
        label: "READY",
        className: "bg-emerald-500/10 text-emerald-800 border-emerald-500/25",
      };
    case "COMPLETED":
      return {
        label: "COMPLETED",
        className: "bg-neutral-100 text-neutral-700 border-neutral-300/70",
      };
    case "CANCELLED":
      return {
        label: "CANCELLED",
        className: "bg-red-500/10 text-red-700 border-red-500/25",
      };
    default:
      return {
        label: status,
        className: "bg-neutral-100 text-neutral-700 border-neutral-300/70",
      };
  }
}

function getPaymentStatusDisplay(status: string): { label: string; className: string } {
  switch (status) {
    case "PAID":
      return {
        label: "PAID",
        className: "bg-emerald-500/10 text-emerald-800 border-emerald-500/25",
      };
    case "REFUNDED":
      return {
        label: "REFUNDED",
        className: "bg-neutral-100 text-neutral-700 border-neutral-300/70",
      };
    default:
      return {
        label: "UNPAID",
        className: "bg-amber-500/10 text-amber-800 border-amber-500/25",
      };
  }
}

function getMethodLabel(method: string): string {
  if (method === "CASH") return "Tunai";
  if (method === "QRIS") return "QRIS";
  if (method === "VIRTUAL_ACCOUNT") return "Virtual Account";
  return method;
}

function getOrderPriority(order: CashierOrder): number {
  if (order.status === "READY") return 1;
  if (order.status === "PENDING" || (order.payment.status === "UNPAID" && order.status !== "CANCELLED" && order.status !== "COMPLETED")) return 2;
  if (order.status === "CONFIRMED" || order.status === "PREPARING") return 3;
  return 4;
}

export function CashierQueueTab({
  orders,
  searchQuery,
  onOpenCashModal,
  onOpenReceiptModal,
  onRefreshData,
  onNotify,
}: CashierQueueTabProps) {
  const [activeFilter, setActiveFilter] = useState<QueueFilterKey>("all");
  const [sourceFilter, setSourceFilter] = useState<"ALL" | "WEB" | "POS">("ALL");
  const [localSearch, setLocalSearch] = useState<string>("");
  const [expandedOrderIds, setExpandedOrderIds] = useState<Set<string>>(new Set());
  const [detailOrder, setDetailOrder] = useState<CashierOrder | null>(null);
  const [cancelTargetOrder, setCancelTargetOrder] = useState<CashierOrder | null>(null);
  const [cancelReason, setCancelReason] = useState<string>("");
  const [pendingOrderNo, setPendingOrderNo] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const effectiveQuery = (localSearch || searchQuery).trim().toLowerCase();

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  // Hitung ringkasan & jumlah per filter sesuai database
  const waitingPaymentCount = orders.filter(
    (o) =>
      o.status !== "COMPLETED" &&
      o.status !== "CANCELLED" &&
      (o.status === "PENDING" || o.payment.status === "UNPAID"),
  ).length;
  const processingCount = orders.filter(
    (o) => (o.status === "CONFIRMED" || o.status === "PREPARING") && o.payment.status === "PAID",
  ).length;
  const readyCount = orders.filter((o) => o.status === "READY").length;
  const doneCount = orders.filter(
    (o) => o.status === "COMPLETED" || o.status === "CANCELLED",
  ).length;
  const completedTodayCount = orders.filter(
    (o) => o.status === "COMPLETED" && new Date(o.createdAt) >= startOfToday,
  ).length;

  const filteredOrders = orders
    .filter((o) => {
      if (sourceFilter !== "ALL" && o.source !== sourceFilter) return false;

      if (effectiveQuery) {
        const matchNo = o.orderNumber.toLowerCase().includes(effectiveQuery);
        const matchName = o.customerName.toLowerCase().includes(effectiveQuery);
        const matchTable = (o.tableNumber ?? "").toLowerCase().includes(effectiveQuery);
        if (!matchNo && !matchName && !matchTable) return false;
      }

      if (activeFilter === "action") {
        return (
          o.status !== "COMPLETED" &&
          o.status !== "CANCELLED" &&
          (o.status === "PENDING" || o.payment.status === "UNPAID")
        );
      }
      if (activeFilter === "preparing") {
        return (o.status === "CONFIRMED" || o.status === "PREPARING") && o.payment.status === "PAID";
      }
      if (activeFilter === "ready") {
        return o.status === "READY";
      }
      if (activeFilter === "done") {
        return o.status === "COMPLETED" || o.status === "CANCELLED";
      }
      return true;
    })
    .sort((a, b) => {
      const pA = getOrderPriority(a);
      const pB = getOrderPriority(b);
      if (pA !== pB) return pA - pB;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

  const toggleExpandItems = (orderId: string) => {
    setExpandedOrderIds((prev) => {
      const next = new Set(prev);
      if (next.has(orderId)) {
        next.delete(orderId);
      } else {
        next.add(orderId);
      }
      return next;
    });
  };

  const handleCompleteOrder = (order: CashierOrder) => {
    setPendingOrderNo(order.orderNumber);
    startTransition(async () => {
      const res = await updateOrderStatusCashierAction({
        orderNumber: order.orderNumber,
        nextStatus: "COMPLETED",
        releaseTable: true,
      });
      setPendingOrderNo(null);
      if (res.success) {
        onNotify(res.message || `Pesanan ${order.orderNumber} selesai.`, "success");
        await onRefreshData();
      } else {
        onNotify(res.error || "Gagal menyelesaikan pesanan.", "error");
      }
    });
  };

  const handleCancelSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTargetOrder) return;
    if (cancelReason.trim().length < 3) {
      onNotify("Alasan pembatalan wajib diisi minimal 3 karakter.", "error");
      return;
    }

    const targetNo = cancelTargetOrder.orderNumber;
    setPendingOrderNo(targetNo);
    startTransition(async () => {
      const res = await updateOrderStatusCashierAction({
        orderNumber: targetNo,
        nextStatus: "CANCELLED",
        releaseTable: true,
        reason: cancelReason.trim(),
      });
      setPendingOrderNo(null);
      setCancelTargetOrder(null);
      setCancelReason("");
      if (res.success) {
        onNotify(res.message || `Pesanan ${targetNo} dibatalkan.`, "success");
        await onRefreshData();
      } else {
        onNotify(res.error || "Gagal membatalkan pesanan.", "error");
      }
    });
  };

  const handleCheckMidtransStatus = (orderNumber: string) => {
    setPendingOrderNo(orderNumber);
    startTransition(async () => {
      const res = await checkMidtransStatusAction(orderNumber);
      setPendingOrderNo(null);
      if (res.success) {
        if (res.paymentStatus === "PAID") {
          onNotify(`Pembayaran QRIS (${orderNumber}) LUNAS. Pesanan diteruskan ke dapur.`, "success");
          await onRefreshData();
        } else {
          onNotify(
            `Status QRIS (${orderNumber}): ${res.midtransStatus?.toUpperCase() || "PENDING"}.`,
            "info",
          );
        }
      } else {
        onNotify(res.error || "Gagal memeriksa status pembayaran.", "error");
      }
    });
  };

  const filterTabs: { key: QueueFilterKey; label: string; count: number }[] = [
    { key: "all", label: "Semua", count: orders.length },
    { key: "action", label: "Menunggu Bayar", count: waitingPaymentCount },
    { key: "preparing", label: "Diproses", count: processingCount },
    { key: "ready", label: "Siap Disajikan", count: readyCount },
    { key: "done", label: "Selesai", count: doneCount },
  ];

  return (
    <div className="space-y-6">
      {/* 1. Header Antrean Kasir */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-2xl font-bold tracking-tight text-[#0E2A2E]">
          Antrean Kasir
        </h1>
        <div className="inline-flex w-fit items-center gap-2 rounded-lg border border-border bg-white px-3.5 py-2 text-xs font-medium text-foreground">
          <Calendar className="h-4 w-4 text-muted-foreground" />
          <span>{formatTodayDate()}</span>
        </div>
      </div>

      {/* 2. Ringkasan Pesanan Horizontal */}
      <div className="grid grid-cols-2 divide-y divide-border rounded-xl border border-border bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="px-5 py-3.5">
          <p className="text-xs font-medium text-muted-foreground">Menunggu Pembayaran</p>
          <p className="mt-1 font-mono text-xl font-bold text-foreground">{waitingPaymentCount}</p>
        </div>
        <div className="px-5 py-3.5">
          <p className="text-xs font-medium text-muted-foreground">Sedang Diproses</p>
          <p className="mt-1 font-mono text-xl font-bold text-foreground">{processingCount}</p>
        </div>
        <div className="px-5 py-3.5">
          <p className="text-xs font-medium text-muted-foreground">Siap Disajikan</p>
          <p className="mt-1 font-mono text-xl font-bold text-[#0E2A2E]">{readyCount}</p>
        </div>
        <div className="px-5 py-3.5">
          <p className="text-xs font-medium text-muted-foreground">Selesai Hari Ini</p>
          <p className="mt-1 font-mono text-xl font-bold text-foreground">{completedTodayCount}</p>
        </div>
      </div>

      {/* 3 & 4. Filter Status, Filter Sumber & Pencarian */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {filterTabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveFilter(tab.key)}
              className={`cursor-pointer rounded-lg px-3 py-2 text-xs font-semibold transition ${
                activeFilter === tab.key
                  ? "bg-[#0E2A2E] text-white"
                  : "border border-border bg-white text-foreground hover:bg-[#F4F7F6]"
              }`}
            >
              {tab.label} ({tab.count})
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-white p-0.5">
            {(
              [
                { id: "ALL", label: "Semua" },
                { id: "WEB", label: "Web/QR" },
                { id: "POS", label: "POS Kasir" },
              ] as const
            ).map((src) => (
              <button
                key={src.id}
                type="button"
                onClick={() => setSourceFilter(src.id)}
                className={`cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-semibold transition ${
                  sourceFilter === src.id
                    ? "bg-[#0E2A2E] text-white"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {src.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 sm:w-60">
            <input
              type="text"
              placeholder="Cari no. order, nama, meja..."
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              className="h-9 w-full rounded-lg border border-border bg-white pr-3 pl-8 text-xs outline-none focus:border-[#0E2A2E]"
            />
            <Search className="absolute top-2.5 left-2.5 h-3.5 w-3.5 text-muted-foreground" />
          </div>
        </div>
      </div>

      {/* 5. Daftar Card Pesanan (Grid Responsif 1 / 2 / 3 kolom) */}
      {filteredOrders.length === 0 ? (
        <div className="rounded-xl border border-border bg-white py-14 text-center text-sm text-muted-foreground">
          Tidak ada pesanan yang sesuai filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredOrders.map((order) => {
            const isPaid = order.payment.status === "PAID";
            const isCash = order.payment.method === "CASH";
            const isTerminal = order.status === "COMPLETED" || order.status === "CANCELLED";
            const isBusy = isPending && pendingOrderNo === order.orderNumber;

            const orderBadge = getOrderStatusDisplay(order.status);
            const paymentBadge = getPaymentStatusDisplay(order.payment.status);

            const isExpanded = expandedOrderIds.has(order.id);
            const hasMoreItems = order.items.length > MAX_VISIBLE_ITEMS;
            const visibleItems = isExpanded ? order.items : order.items.slice(0, MAX_VISIBLE_ITEMS);
            const hiddenCount = order.items.length - MAX_VISIBLE_ITEMS;

            return (
              <article
                key={order.id}
                className="flex flex-col justify-between rounded-xl border border-border bg-white p-4"
              >
                <div className="space-y-3">
                  {/* Bagian Atas: Nomor Pesanan + Status Pembayaran & Status Pesanan */}
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border/70 pb-3">
                    <div>
                      <span className="font-mono text-sm font-bold text-[#0E2A2E]">
                        {order.orderNumber}
                      </span>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        <span className="font-medium text-foreground">{order.customerName}</span>
                        <span>&bull;</span>
                        <span>
                          {order.serviceType === "DINE_IN"
                            ? `Meja ${order.tableNumber || "-"}`
                            : "Take Away"}
                        </span>
                        <span>&bull;</span>
                        <span>{order.source === "POS" ? "POS" : "QR"}</span>
                        <span>&bull;</span>
                        <span className="font-mono">{formatOrderTime(order.createdAt)}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold ${paymentBadge.className}`}
                      >
                        {paymentBadge.label}
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold ${orderBadge.className}`}
                      >
                        {orderBadge.label}
                      </span>
                    </div>
                  </div>

                  {/* Detail Item Menu (maks 4 item awal, bisa diperluas) */}
                  <div className="space-y-2">
                    {visibleItems.map((item) => (
                      <div key={item.id} className="text-xs">
                        <div className="flex items-baseline justify-between gap-2">
                          <div className="flex items-baseline gap-2">
                            <span className="font-mono font-bold text-[#0E2A2E]">
                              {item.quantity}x
                            </span>
                            <span className="font-medium text-foreground">{item.name}</span>
                          </div>
                          <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                            {formatRupiah(item.subtotal)}
                          </span>
                        </div>
                        {item.options.length > 0 && (
                          <p className="pl-6 text-[11px] text-muted-foreground">
                            {item.options
                              .map((opt) => `${opt.groupName}: ${opt.optionName}`)
                              .join(", ")}
                          </p>
                        )}
                        {item.itemNotes && (
                          <p className="pl-6 text-[11px] font-medium text-amber-800">
                            Catatan: {item.itemNotes}
                          </p>
                        )}
                      </div>
                    ))}

                    {hasMoreItems && (
                      <button
                        type="button"
                        onClick={() => toggleExpandItems(order.id)}
                        className="inline-flex cursor-pointer items-center gap-1 pt-1 text-xs font-semibold text-[#0E2A2E] hover:underline"
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp className="h-3.5 w-3.5" />
                            <span>Tutup daftar item</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="h-3.5 w-3.5" />
                            <span>Lihat semua item (+{hiddenCount})</span>
                          </>
                        )}
                      </button>
                    )}

                    {order.notes && (
                      <div className="rounded-lg border border-amber-500/25 bg-amber-500/5 px-3 py-2 text-xs text-amber-900">
                        <span className="font-semibold">Catatan:</span> {order.notes}
                      </div>
                    )}
                  </div>
                </div>

                {/* Bagian Bawah: Total, Metode Pembayaran & Tombol Aksi Kasir */}
                <div className="mt-4 space-y-3 border-t border-border/70 pt-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">
                      Metode:{" "}
                      <strong className="text-foreground">
                        {getMethodLabel(order.payment.method)}
                      </strong>
                    </span>
                    <span className="font-mono text-sm font-bold text-[#0E2A2E]">
                      {formatRupiah(order.totalAmount)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {/* Belum dibayar tunai -> Terima Tunai */}
                    {!isPaid && !isTerminal && isCash && (
                      <button
                        type="button"
                        onClick={() => onOpenCashModal(order)}
                        disabled={isBusy}
                        className="flex-1 cursor-pointer rounded-lg bg-[#0E2A2E] px-3 py-2 text-xs font-semibold text-white hover:bg-[#163d42] disabled:opacity-50"
                      >
                        Terima Tunai
                      </button>
                    )}

                    {/* QRIS menunggu pembayaran -> Pantau Pembayaran */}
                    {!isPaid && !isTerminal && !isCash && (
                      <button
                        type="button"
                        onClick={() => handleCheckMidtransStatus(order.orderNumber)}
                        disabled={isBusy}
                        className="flex-1 cursor-pointer rounded-lg border border-[#0E2A2E] bg-white px-3 py-2 text-xs font-semibold text-[#0E2A2E] hover:bg-[#F4F7F6] disabled:opacity-50"
                      >
                        {isBusy ? "Memeriksa..." : "Pantau Pembayaran"}
                      </button>
                    )}

                    {/* Sedang diproses Chef -> Hanya pantau */}
                    {isPaid && (order.status === "CONFIRMED" || order.status === "PREPARING") && (
                      <div className="flex-1 rounded-lg bg-[#F4F7F6] px-3 py-2 text-center text-xs font-medium text-muted-foreground">
                        Diproses oleh Chef
                      </div>
                    )}

                    {/* Siap disajikan -> Selesaikan Pesanan */}
                    {order.status === "READY" && (
                      <button
                        type="button"
                        onClick={() => handleCompleteOrder(order)}
                        disabled={isBusy}
                        className="flex-1 cursor-pointer rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                      >
                        {isBusy ? "Memproses..." : "Selesaikan Pesanan"}
                      </button>
                    )}

                    {/* Selesai / Batal -> Lihat Detail & Cetak Struk */}
                    {isTerminal && (
                      <>
                        <button
                          type="button"
                          onClick={() => setDetailOrder(order)}
                          className="flex-1 cursor-pointer rounded-lg border border-border bg-white px-3 py-2 text-xs font-semibold text-foreground hover:bg-[#F4F7F6]"
                        >
                          Lihat Detail
                        </button>
                        {isPaid && (
                          <button
                            type="button"
                            onClick={() => onOpenReceiptModal(order)}
                            className="cursor-pointer rounded-lg border border-border bg-white px-3 py-2 text-xs font-semibold text-[#0E2A2E] hover:bg-[#F4F7F6]"
                          >
                            Cetak Struk
                          </button>
                        )}
                      </>
                    )}

                    {/* Cetak Struk untuk pesanan aktif yang sudah lunas */}
                    {!isTerminal && isPaid && (
                      <button
                        type="button"
                        onClick={() => onOpenReceiptModal(order)}
                        className="cursor-pointer rounded-lg border border-border bg-white px-3 py-2 text-xs font-semibold text-foreground hover:bg-[#F4F7F6]"
                      >
                        Struk
                      </button>
                    )}

                    {/* Batalkan dengan alasan */}
                    {!isTerminal && (
                      <button
                        type="button"
                        onClick={() => {
                          setCancelTargetOrder(order);
                          setCancelReason("");
                        }}
                        disabled={isBusy}
                        className="cursor-pointer rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        Batalkan
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal Batalkan Pesanan dengan Alasan */}
      {cancelTargetOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-md rounded-xl border border-border bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
              <div>
                <h3 className="text-base font-bold text-foreground">
                  Batalkan Pesanan {cancelTargetOrder.orderNumber}
                </h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Masukkan alasan pembatalan untuk dicatat di log transaksi.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCancelTargetOrder(null)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-[#F4F7F6]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCancelSubmit} className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-foreground">
                  Alasan Pembatalan
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={3}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Contoh: Pelanggan membatalkan pesanan / stok menu habis"
                  className="w-full rounded-lg border border-border px-3 py-2 text-xs outline-none focus:border-[#0E2A2E]"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCancelTargetOrder(null)}
                  className="cursor-pointer rounded-lg border border-border px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-[#F4F7F6]"
                >
                  Kembali
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className="cursor-pointer rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {isPending ? "Membatalkan..." : "Konfirmasi Batalkan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Detail Pesanan Selesai */}
      {detailOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-lg rounded-xl border border-border bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
              <div>
                <h3 className="font-mono text-base font-bold text-[#0E2A2E]">
                  Detail {detailOrder.orderNumber}
                </h3>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {detailOrder.customerName} &bull;{" "}
                  {detailOrder.serviceType === "DINE_IN"
                    ? `Meja ${detailOrder.tableNumber || "-"}`
                    : "Take Away"}{" "}
                  &bull; {getMethodLabel(detailOrder.payment.method)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailOrder(null)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-[#F4F7F6]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 max-h-72 space-y-2.5 overflow-y-auto pr-1">
              {detailOrder.items.map((item) => (
                <div key={item.id} className="flex items-start justify-between gap-2 text-xs">
                  <div>
                    <p className="font-semibold text-foreground">
                      {item.quantity}x {item.name}
                    </p>
                    {item.options.length > 0 && (
                      <p className="text-[11px] text-muted-foreground">
                        {item.options.map((o) => `${o.groupName}: ${o.optionName}`).join(", ")}
                      </p>
                    )}
                    {item.itemNotes && (
                      <p className="text-[11px] text-amber-800">Catatan: {item.itemNotes}</p>
                    )}
                  </div>
                  <span className="font-mono font-semibold text-foreground">
                    {formatRupiah(item.subtotal)}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-sm font-bold text-[#0E2A2E]">
              <span>Total</span>
              <span className="font-mono">{formatRupiah(detailOrder.totalAmount)}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
