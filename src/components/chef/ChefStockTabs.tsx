"use client";

import React, { useState, useTransition } from "react";
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  CheckCircle2,
  Clock,
  History,
  MinusCircle,
  PackageX,
  PlusCircle,
  Search,
  Trash2,
  Utensils,
  X,
} from "lucide-react";
import { adjustMenuStockChefAction } from "@/app/actions/chef";
import type {
  ChefCategoryItem,
  ChefMenuStockItem,
  ChefOrder,
  ChefStockMovementItem,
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
          ? "Produk rusak / basi / terbuang"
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
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-base font-extrabold text-foreground">
            Manajemen Stok Menu Dapur
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Tambah stok siap jual, kurangi stok, atau catat menu rusak/terbuang. Setiap perubahan tercatat di riwayat stok.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCatFilter("ALL")}
            className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
              catFilter === "ALL"
                ? "bg-[#0E2A2E] text-white"
                : "border border-border bg-[#F4F7F6] text-foreground hover:bg-muted"
            }`}
          >
            Semua ({products.length})
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCatFilter(c.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                catFilter === c.id
                  ? "bg-[#0E2A2E] text-white"
                  : "border border-border bg-[#F4F7F6] text-foreground hover:bg-muted"
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {filtered.map((product) => {
          const isOut = !product.isAvailable || product.availableQty <= 0;
          const isLow = !isOut && product.availableQty <= product.minThreshold;

          return (
            <div
              key={product.productId}
              className={`flex flex-col justify-between rounded-2xl border bg-white p-4 shadow-2xs transition ${
                isOut
                  ? "border-red-300/70 bg-red-50/20"
                  : isLow
                    ? "border-amber-300/70 bg-amber-50/20"
                    : "border-border"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-semibold text-muted-foreground">
                      {product.categoryName}
                    </span>
                    <h4 className="text-sm font-extrabold text-foreground leading-snug">
                      {product.productName}
                    </h4>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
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

                <div className="mt-3 grid grid-cols-3 gap-1.5 rounded-xl bg-[#F4F7F6] p-2.5 text-center">
                  <div>
                    <span className="block text-[10px] text-muted-foreground">Tersedia</span>
                    <span className="font-mono text-sm font-black text-foreground">
                      {product.availableQty}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-muted-foreground">Dipesan</span>
                    <span className="font-mono text-sm font-black text-amber-700">
                      {product.reservedQty}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] text-muted-foreground">Min</span>
                    <span className="font-mono text-sm font-black text-muted-foreground">
                      {product.minThreshold}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-3.5 grid grid-cols-3 gap-1.5 pt-2 border-t border-border/60">
                <button
                  type="button"
                  onClick={() => openModal(product, "RESTOCK")}
                  className="inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-600 px-2 py-2 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <PlusCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>Tambah</span>
                </button>
                <button
                  type="button"
                  onClick={() => openModal(product, "ADJUST_OUT")}
                  disabled={product.availableQty <= 0}
                  className="inline-flex items-center justify-center gap-1 rounded-xl border border-border bg-white px-2 py-2 text-[11px] font-bold text-foreground hover:bg-secondary-bg disabled:opacity-40 cursor-pointer"
                >
                  <MinusCircle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span>Kurangi</span>
                </button>
                <button
                  type="button"
                  onClick={() => openModal(product, "WASTE")}
                  disabled={product.availableQty <= 0}
                  className="inline-flex items-center justify-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2 py-2 text-[11px] font-bold text-red-700 hover:bg-red-100 disabled:opacity-40 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5 shrink-0" />
                  <span>Rusak</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal Ubah Stok Menu */}
      {modalTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-border bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
              <div>
                <h4 className="text-base font-black text-foreground">
                  {modalTarget.actionType === "RESTOCK"
                    ? "Tambah Stok Menu"
                    : modalTarget.actionType === "WASTE"
                      ? "Catat Produk Rusak / Terbuang"
                      : "Kurangi Stok Menu"}
                </h4>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {modalTarget.product.productName} • Stok saat ini:{" "}
                  <span className="font-bold text-foreground">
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
                <label className="block text-xs font-bold text-foreground mb-1.5">
                  Jumlah Porsi
                </label>
                <input
                  type="number"
                  min={1}
                  max={modalTarget.actionType === "RESTOCK" ? 9999 : modalTarget.product.availableQty}
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full rounded-xl border border-border px-3 py-2 text-sm font-mono font-bold outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1.5">
                  Alasan Perubahan Stok
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Contoh: Tambah batch masakan baru / tumpah / bahan basi"
                  className="w-full rounded-xl border border-border px-3 py-2 text-xs outline-none focus:border-primary"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalTarget(null)}
                  className="rounded-xl border border-border px-4 py-2 text-xs font-bold text-muted-foreground hover:bg-secondary-bg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isPending}
                  className={`rounded-xl px-4 py-2 text-xs font-extrabold text-white shadow-xs disabled:opacity-50 cursor-pointer ${
                    modalTarget.actionType === "RESTOCK"
                      ? "bg-emerald-600 hover:bg-emerald-700"
                      : modalTarget.actionType === "WASTE"
                        ? "bg-red-600 hover:bg-red-700"
                        : "bg-amber-600 hover:bg-amber-700"
                  }`}
                >
                  {isPending ? "Menyimpan..." : "Simpan Perubahan Stok"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function ChefStockHistoryTab({
  movements,
  searchQuery,
}: {
  movements: ChefStockMovementItem[];
  searchQuery: string;
}) {
  const [typeFilter, setTypeFilter] = useState<string>("ALL");

  const filtered = movements.filter((m) => {
    if (typeFilter !== "ALL" && m.movementType !== typeFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        m.productName.toLowerCase().includes(q) ||
        m.actorName.toLowerCase().includes(q) ||
        (m.reason?.toLowerCase().includes(q) ?? false) ||
        (m.orderNumber?.toLowerCase().includes(q) ?? false)
      );
    }
    return true;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-base font-extrabold text-foreground">
            Riwayat Perubahan Stok (stock_movements)
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Catatan audit pergerakan stok menu oleh dapur, kasir, admin, dan transaksi pesanan.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "ALL", label: "Semua" },
            { id: "RESTOCK", label: "Tambah Stok" },
            { id: "OPNAME_CORRECTION", label: "Penyesuaian" },
            { id: "DAMAGED_EXPIRED", label: "Rusak/Terbuang" },
            { id: "SALE_DEDUCTION", label: "Terjual" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTypeFilter(t.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                typeFilter === t.id
                  ? "bg-[#0E2A2E] text-white"
                  : "border border-border bg-[#F4F7F6] text-foreground hover:bg-muted"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-[#F4F7F6] text-[11px] font-extrabold uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Waktu</th>
                <th className="px-4 py-3">Menu</th>
                <th className="px-4 py-3">Jenis</th>
                <th className="px-4 py-3 text-center">Sebelum</th>
                <th className="px-4 py-3 text-center">Perubahan</th>
                <th className="px-4 py-3 text-center">Sesudah</th>
                <th className="px-4 py-3">Pelaku (User)</th>
                <th className="px-4 py-3">Alasan / Ref</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">
                    Belum ada riwayat perubahan stok yang cocok.
                  </td>
                </tr>
              ) : (
                filtered.map((m) => (
                  <tr key={m.id} className="hover:bg-secondary-bg/40">
                    <td className="px-4 py-3 whitespace-nowrap font-mono text-[11px] text-muted-foreground">
                      {new Date(m.createdAt).toLocaleString("id-ID", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                    <td className="px-4 py-3 font-bold text-foreground">{m.productName}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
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
                      className={`px-4 py-3 text-center font-mono font-black ${
                        m.qtyChange > 0 ? "text-emerald-700" : "text-red-600"
                      }`}
                    >
                      {m.qtyChange > 0 ? `+${m.qtyChange}` : m.qtyChange}
                    </td>
                    <td className="px-4 py-3 text-center font-mono font-bold">
                      {m.availableAfter}
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-semibold text-foreground">{m.actorName}</span>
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
      </div>
    </div>
  );
}

export function ChefProductionHistoryTab({
  history,
  searchQuery,
}: {
  history: ChefOrder[];
  searchQuery: string;
}) {
  const filtered = history.filter((o) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      o.orderNumber.toLowerCase().includes(q) ||
      o.customerName.toLowerCase().includes(q) ||
      (o.tableNumber?.toLowerCase().includes(q) ?? false) ||
      o.items.some((i) => i.productName.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-white p-5 shadow-xs">
        <h3 className="text-base font-extrabold text-foreground">
          Riwayat Produksi Dapur
        </h3>
        <p className="text-xs text-muted-foreground mt-0.5">
          Daftar pesanan yang telah selesai dimasak dan diserahkan kepada pelanggan.
        </p>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-white p-12 text-center">
          <History className="mx-auto h-10 w-10 text-muted-foreground/40" />
          <p className="mt-3 text-sm font-bold text-foreground">Belum ada riwayat produksi</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {filtered.map((order) => (
            <div
              key={order.id}
              className="rounded-2xl border border-border bg-white p-4 shadow-2xs space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-black text-[#0E2A2E]">
                    {order.orderNumber}
                  </span>
                  <span className="rounded-md bg-secondary-bg px-2 py-0.5 text-[10px] font-bold text-foreground">
                    {order.source === "POS" ? "POS" : "QR"}
                  </span>
                  <span className="rounded-md bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                    {order.serviceType === "DINE_IN"
                      ? `Meja ${order.tableNumber || "-"}`
                      : "Takeaway"}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-neutral-100 px-2.5 py-0.5 text-[10px] font-bold text-neutral-700">
                  <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                  Selesai
                </span>
              </div>

              <div className="text-[11px] text-muted-foreground">
                Pemesan: <strong className="text-foreground">{order.customerName}</strong> •{" "}
                {new Date(order.updatedAt).toLocaleString("id-ID", {
                  day: "2-digit",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </div>

              <div className="space-y-1 border-t border-border/60 pt-2">
                {order.items.map((item) => (
                  <div key={item.id} className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-foreground">
                      {item.quantity}x {item.productName}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
