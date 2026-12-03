"use client";

import React, { useCallback, useEffect, useState, useTransition } from "react";
import {
  ChevronLeft,
  ChevronRight,
  MinusCircle,
  PlusCircle,
  Trash2,
  X,
} from "lucide-react";
import {
  adjustMenuStockChefAction,
  getChefProductionHistoryPageAction,
  getChefStockHistoryPageAction,
} from "@/app/actions/chef";
import type {
  ChefCategoryItem,
  ChefMenuStockItem,
  ChefOrder,
  ChefStockMovementItem,
  PaginatedResult,
} from "@/lib/chef/types";

interface ChefStockTabProps {
  products: ChefMenuStockItem[];
  categories: ChefCategoryItem[];
  searchQuery: string;
  onRefreshData: () => Promise<void>;
  onNotify: (msg: string, type?: "success" | "error" | "info") => void;
}

export function ChefStockTab({
  products,
  categories,
  searchQuery,
  onRefreshData,
  onNotify,
}: ChefStockTabProps) {
  const [catFilter, setCatFilter] = useState<string>("ALL");
  const [modalTarget, setModalTarget] = useState<{
    product: ChefMenuStockItem;
    actionType: "RESTOCK" | "ADJUST_OUT" | "WASTE";
  } | null>(null);
  const [quantity, setQuantity] = useState<string>("5");
  const [reason, setReason] = useState<string>("");
  const [isPending, startTransition] = useTransition();

  const filtered = products.filter((p) => {
    if (catFilter !== "ALL" && p.categoryId !== catFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        p.productName.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const openModal = (
    product: ChefMenuStockItem,
    actionType: "RESTOCK" | "ADJUST_OUT" | "WASTE",
  ) => {
    setModalTarget({ product, actionType });
    setQuantity(actionType === "RESTOCK" ? "10" : "1");
    setReason(
      actionType === "RESTOCK"
        ? "Penambahan stok produksi dapur"
        : actionType === "WASTE"
          ? "Produk rusak / terbuang"
          : "Penyesuaian stok dapur",
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalTarget) return;
    const qtyNum = Number(quantity);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      onNotify("Jumlah harus lebih dari 0.", "error");
      return;
    }

    startTransition(async () => {
      const res = await adjustMenuStockChefAction({
        productId: modalTarget.product.productId,
        actionType: modalTarget.actionType,
        quantity: qtyNum,
        reason,
      });

      if (res.success) {
        onNotify(res.message || "Stok berhasil diperbarui.", "success");
        setModalTarget(null);
        await onRefreshData();
      } else {
        onNotify(res.error || "Gagal memperbarui stok.", "error");
      }
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-bold tracking-tight text-[#0E2A2E]">
          Manajemen Stok Menu
        </h1>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCatFilter("ALL")}
            className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              catFilter === "ALL"
                ? "bg-[#0E2A2E] text-white"
                : "border border-border bg-white text-foreground hover:bg-secondary-bg"
            }`}
          >
            Semua ({products.length})
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCatFilter(c.id)}
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                catFilter === c.id
                  ? "bg-[#0E2A2E] text-white"
                  : "border border-border bg-white text-foreground hover:bg-secondary-bg"
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {filtered.map((product) => {
          const isOut = !product.isAvailable || product.availableQty <= 0;
          const isLow = !isOut && product.availableQty <= product.minThreshold;

          return (
            <div
              key={product.productId}
              className="flex flex-col justify-between rounded-xl border border-border bg-white p-4"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-medium text-muted-foreground">
                      {product.categoryName}
                    </span>
                    <h3 className="text-sm font-bold text-foreground leading-snug">
                      {product.productName}
                    </h3>
                  </div>
                  <span
                    className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                      isOut
                        ? "bg-red-500/10 text-red-700"
                        : isLow
                          ? "bg-amber-500/15 text-amber-800"
                          : "bg-emerald-500/10 text-emerald-800"
                    }`}
                  >
                    {isOut ? "Habis" : isLow ? "Menipis" : "Tersedia"}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-[#F4F7F6] p-2.5 text-center">
                  <div>
                    <span className="block text-[10px] text-muted-foreground">Tersedia</span>
                    <span className="font-mono text-sm font-bold text-foreground">
                      {product.availableQty}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-muted-foreground">Dipesan</span>
                    <span className="font-mono text-sm font-bold text-amber-700">
                      {product.reservedQty}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-muted-foreground">Min</span>
                    <span className="font-mono text-sm font-bold text-muted-foreground">
                      {product.minThreshold}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-3.5 grid grid-cols-3 gap-1.5 border-t border-border/60 pt-3">
                <button
                  type="button"
                  onClick={() => openModal(product, "RESTOCK")}
                  className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg bg-[#0E2A2E] px-2 py-1.5 text-[11px] font-semibold text-white hover:bg-[#163d42]"
                >
                  <PlusCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>Tambah</span>
                </button>
                <button
                  type="button"
                  onClick={() => openModal(product, "ADJUST_OUT")}
                  disabled={product.availableQty <= 0}
                  className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-border bg-white px-2 py-1.5 text-[11px] font-semibold text-foreground hover:bg-secondary-bg disabled:opacity-40"
                >
                  <MinusCircle className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                  <span>Kurangi</span>
                </button>
                <button
                  type="button"
                  onClick={() => openModal(product, "WASTE")}
                  disabled={product.availableQty <= 0}
                  className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-100 disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5 shrink-0" />
                  <span>Rusak</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {modalTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-md rounded-xl border border-border bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
              <div>
                <h4 className="text-base font-bold text-foreground">
                  {modalTarget.actionType === "RESTOCK"
                    ? "Tambah Stok Menu"
                    : modalTarget.actionType === "WASTE"
                      ? "Catat Produk Rusak / Terbuang"
                      : "Kurangi Stok Menu"}
                </h4>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {modalTarget.product.productName} &bull; Stok saat ini:{" "}
                  <span className="font-semibold text-foreground">
                    {modalTarget.product.availableQty} porsi
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalTarget(null)}
                className="rounded-lg p-1 text-muted-foreground hover:bg-secondary-bg"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-foreground">
                  Jumlah Porsi
                </label>
                <input
                  type="number"
                  min={1}
                  max={modalTarget.actionType === "RESTOCK" ? 9999 : modalTarget.product.availableQty}
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full rounded-lg border border-border px-3 py-2 font-mono text-sm font-semibold outline-none focus:border-[#0E2A2E]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-foreground">
                  Alasan Perubahan Stok
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Contoh: Tambah batch masakan baru / tumpah / rusak"
                  className="w-full rounded-lg border border-border px-3 py-2 text-xs outline-none focus:border-[#0E2A2E]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalTarget(null)}
                  className="rounded-lg border border-border px-4 py-2 text-xs font-semibold text-muted-foreground hover:bg-secondary-bg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className={`cursor-pointer rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 ${
                    modalTarget.actionType === "RESTOCK"
                      ? "bg-[#0E2A2E] hover:bg-[#163d42]"
                      : modalTarget.actionType === "WASTE"
                        ? "bg-red-600 hover:bg-red-700"
                        : "bg-amber-600 hover:bg-amber-700"
                  }`}
                >
                  {isPending ? "Menyimpan..." : "Simpan Perubahan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function PaginationBar({
  page,
  pageSize,
  total,
  totalPages,
  loading,
  onPageChange,
  onPageSizeChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  loading: boolean;
  onPageChange: (nextPage: number) => void;
  onPageSizeChange: (nextSize: number) => void;
}) {
  const startIdx = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const endIdx = Math.min(page * pageSize, total);

  return (
    <div className="flex flex-col gap-3 border-t border-border px-5 py-3.5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-3">
        <span>
          Menampilkan <strong className="text-foreground">{startIdx}–{endIdx}</strong> dari{" "}
          <strong className="text-foreground">{total}</strong> data
        </span>

        <label className="inline-flex items-center gap-1.5">
          <span>Per halaman:</span>
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            disabled={loading}
            className="rounded-md border border-border bg-white px-2 py-1 text-xs font-semibold text-foreground outline-none"
          >
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
          </select>
        </label>
      </div>

      <div className="flex items-center gap-2">
        <span className="font-mono text-xs">
          Hal {page} / {totalPages}
        </span>
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={loading || page <= 1}
          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border bg-white px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-secondary-bg disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          <span>Sebelumnya</span>
        </button>
        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={loading || page >= totalPages}
          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border bg-white px-2.5 py-1.5 text-xs font-semibold text-foreground hover:bg-secondary-bg disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span>Berikutnya</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export function ChefStockHistoryTab({
  initialMovements,
  searchQuery,
}: {
  initialMovements: ChefStockMovementItem[];
  searchQuery: string;
}) {
  const [typeFilter, setTypeFilter] = useState<string>("ALL");
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [loading, setLoading] = useState<boolean>(false);
  const [result, setResult] = useState<PaginatedResult<ChefStockMovementItem>>({
    items: initialMovements.slice(0, 10),
    total: initialMovements.length,
    page: 1,
    pageSize: 10,
    totalPages: Math.max(1, Math.ceil(initialMovements.length / 10)),
  });

  const loadPage = useCallback(
    async (targetPage: number, targetSize: number, targetType: string, targetSearch: string) => {
      setLoading(true);
      try {
        const res = await getChefStockHistoryPageAction({
          page: targetPage,
          pageSize: targetSize,
          movementType: targetType,
          search: targetSearch,
        });
        setResult(res);
        setPage(res.page);
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void loadPage(1, pageSize, typeFilter, searchQuery);
  }, [typeFilter, searchQuery, pageSize, loadPage]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-bold tracking-tight text-[#0E2A2E]">
          Riwayat Stok
        </h1>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "ALL", label: "Semua" },
            { id: "RESTOCK", label: "Tambah Stok" },
            { id: "OPNAME_CORRECTION", label: "Penyesuaian" },
            { id: "DAMAGED_EXPIRED", label: "Rusak / Terbuang" },
            { id: "SALE_DEDUCTION", label: "Terjual" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTypeFilter(t.id)}
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                typeFilter === t.id
                  ? "bg-[#0E2A2E] text-white"
                  : "border border-border bg-white text-foreground hover:bg-secondary-bg"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-[#F4F7F6] text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Waktu</th>
                <th className="px-4 py-3">Menu</th>
                <th className="px-4 py-3">Jenis</th>
                <th className="px-4 py-3 text-center">Sebelum</th>
                <th className="px-4 py-3 text-center">Perubahan</th>
                <th className="px-4 py-3 text-center">Sesudah</th>
                <th className="px-4 py-3">Pelaku (User ID)</th>
                <th className="px-4 py-3">Alasan / Ref</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">
                    Memuat riwayat stok...
                  </td>
                </tr>
              ) : result.items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">
                    Tidak ada riwayat perubahan stok.
                  </td>
                </tr>
              ) : (
                result.items.map((m) => (
                  <tr key={m.id} className="hover:bg-[#F4F7F6]/60">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-muted-foreground">
                      {new Date(m.createdAt).toLocaleString("id-ID", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                    <td className="px-4 py-3 font-semibold text-foreground">{m.productName}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-md px-2 py-0.5 text-[10px] font-semibold ${
                          m.movementType === "RESTOCK"
                            ? "bg-emerald-500/10 text-emerald-800"
                            : m.movementType === "DAMAGED_EXPIRED"
                              ? "bg-red-500/10 text-red-700"
                              : "bg-amber-500/10 text-amber-800"
                        }`}
                      >
                        {m.movementType}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center font-mono">{m.availableBefore}</td>
                    <td
                      className={`px-4 py-3 text-center font-mono font-bold ${
                        m.qtyChange > 0 ? "text-emerald-700" : "text-red-600"
                      }`}
                    >
                      {m.qtyChange > 0 ? `+${m.qtyChange}` : m.qtyChange}
                    </td>
                    <td className="px-4 py-3 text-center font-mono font-semibold">
                      {m.availableAfter}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-foreground">{m.actorName}</div>
                      {m.actorId && (
                        <div className="font-mono text-[10px] text-muted-foreground">
                          {m.actorId}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {m.reason || (m.orderNumber ? `Order ${m.orderNumber}` : "-")}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <PaginationBar
          page={page}
          pageSize={pageSize}
          total={result.total}
          totalPages={result.totalPages}
          loading={loading}
          onPageChange={(next) => void loadPage(next, pageSize, typeFilter, searchQuery)}
          onPageSizeChange={(nextSize) => setPageSize(nextSize)}
        />
      </div>
    </div>
  );
}

function formatProductionDuration(startIso: string, endIso: string): string {
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  const diffSec = Math.max(0, Math.floor((end - start) / 1000));
  const mins = Math.floor(diffSec / 60);
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    return `${hrs}j ${mins % 60}m`;
  }
  return `${mins} menit`;
}

export function ChefProductionHistoryTab({
  initialHistory,
  searchQuery,
}: {
  initialHistory: ChefOrder[];
  searchQuery: string;
}) {
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(10);
  const [loading, setLoading] = useState<boolean>(false);
  const [result, setResult] = useState<PaginatedResult<ChefOrder>>({
    items: initialHistory.slice(0, 10),
    total: initialHistory.length,
    page: 1,
    pageSize: 10,
    totalPages: Math.max(1, Math.ceil(initialHistory.length / 10)),
  });

  const loadPage = useCallback(
    async (targetPage: number, targetSize: number, targetStatus: string, targetSearch: string) => {
      setLoading(true);
      try {
        const res = await getChefProductionHistoryPageAction({
          page: targetPage,
          pageSize: targetSize,
          statusFilter: targetStatus,
          search: targetSearch,
        });
        setResult(res);
        setPage(res.page);
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void loadPage(1, pageSize, statusFilter, searchQuery);
  }, [statusFilter, searchQuery, pageSize, loadPage]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-xl font-bold tracking-tight text-[#0E2A2E]">
          Riwayat Produksi
        </h1>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "ALL", label: "Semua" },
            { id: "READY", label: "Siap Saji" },
            { id: "COMPLETED", label: "Selesai" },
          ].map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStatusFilter(s.id)}
              className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                statusFilter === s.id
                  ? "bg-[#0E2A2E] text-white"
                  : "border border-border bg-white text-foreground hover:bg-secondary-bg"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-[#F4F7F6] text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">No. Pesanan</th>
                <th className="px-4 py-3">Daftar Menu</th>
                <th className="px-4 py-3">Waktu Mulai</th>
                <th className="px-4 py-3">Waktu Selesai</th>
                <th className="px-4 py-3">Durasi</th>
                <th className="px-4 py-3">Status Akhir</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">
                    Memuat riwayat produksi...
                  </td>
                </tr>
              ) : result.items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">
                    Belum ada riwayat produksi.
                  </td>
                </tr>
              ) : (
                result.items.map((order) => {
                  const startIso = order.paidAt || order.createdAt;
                  const endIso = order.updatedAt;
                  return (
                    <tr key={order.id} className="hover:bg-[#F4F7F6]/60">
                      <td className="px-4 py-3 align-top">
                        <div className="font-mono font-bold text-[#0E2A2E]">
                          {order.orderNumber}
                        </div>
                        <div className="mt-0.5 text-[11px] text-muted-foreground">
                          {order.source === "POS" ? "POS" : "QR"} &bull;{" "}
                          {order.serviceType === "DINE_IN"
                            ? `Meja ${order.tableNumber || "-"}`
                            : "Take Away"}
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <ul className="space-y-0.5">
                          {order.items.map((item) => (
                            <li key={item.id} className="text-foreground">
                              <span className="font-mono font-semibold">{item.quantity}x</span>{" "}
                              {item.productName}
                            </li>
                          ))}
                        </ul>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 align-top font-mono text-[11px] text-muted-foreground">
                        {new Date(startIso).toLocaleTimeString("id-ID", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 align-top font-mono text-[11px] text-muted-foreground">
                        {new Date(endIso).toLocaleTimeString("id-ID", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 align-top font-mono font-semibold text-foreground">
                        {formatProductionDuration(startIso, endIso)}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <span
                          className={`inline-block rounded-md px-2.5 py-0.5 text-[11px] font-semibold ${
                            order.status === "COMPLETED"
                              ? "bg-neutral-100 text-neutral-700"
                              : "bg-emerald-500/10 text-emerald-800"
                          }`}
                        >
                          {order.status === "COMPLETED" ? "Selesai" : "Siap Saji"}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <PaginationBar
          page={page}
          pageSize={pageSize}
          total={result.total}
          totalPages={result.totalPages}
          loading={loading}
          onPageChange={(next) => void loadPage(next, pageSize, statusFilter, searchQuery)}
          onPageSizeChange={(nextSize) => setPageSize(nextSize)}
        />
      </div>
    </div>
  );
}
