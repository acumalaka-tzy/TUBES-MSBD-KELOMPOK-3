"use client";

import React from "react";
import { Calendar } from "lucide-react";
import { formatRupiah } from "@/lib/utils";
import type { CashierDashboardPayload, CashierTabKey } from "@/lib/cashier/types";

interface CashierOverviewTabProps {
  data: CashierDashboardPayload;
  cashierId: string;
  onNavigateTab: (tab: CashierTabKey) => void;
}

function formatTodayDate(): string {
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());
}

function formatTransactionTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "-";
  }
}

function getMethodLabel(method: string): string {
  if (method === "CASH") return "Tunai";
  if (method === "QRIS") return "QRIS";
  if (method === "VIRTUAL_ACCOUNT") return "Virtual Account";
  return method;
}

export function CashierOverviewTab({
  data,
  cashierId,
  onNavigateTab,
}: CashierOverviewTabProps) {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  // Filter transaksi pribadi Kasir berdasarkan tanggal kalender hari ini dan waktu pembayaran berhasil (paid_at).
  // Pesanan yang belum dibayar atau pesanan QR Customer tanpa kasir (cashierId null) tidak dihitung.
  const cashierPaidToday = data.orders
    .filter((o) => {
      if (o.status === "CANCELLED") return false;
      if (o.payment.status !== "PAID" || !o.payment.paidAt) return false;
      if (o.payment.cashierId !== cashierId) return false;

      const paidDate = new Date(o.payment.paidAt);
      return paidDate >= startOfToday && paidDate <= endOfToday;
    })
    .sort((a, b) => {
      const timeA = a.payment.paidAt ? new Date(a.payment.paidAt).getTime() : 0;
      const timeB = b.payment.paidAt ? new Date(b.payment.paidAt).getTime() : 0;
      return timeB - timeA;
    });

  const totalTransactions = cashierPaidToday.length;

  const getPaidAmount = (o: (typeof cashierPaidToday)[number]) =>
    Number(o.totalAmount || o.payment?.amountPaid) || 0;

  const totalIncome = cashierPaidToday.reduce((sum, o) => sum + getPaidAmount(o), 0);
  const cashIncome = cashierPaidToday
    .filter((o) => o.payment.method === "CASH")
    .reduce((sum, o) => sum + getPaidAmount(o), 0);
  const nonCashIncome = cashierPaidToday
    .filter((o) => o.payment.method !== "CASH")
    .reduce((sum, o) => sum + getPaidAmount(o), 0);

  const recentTransactions = cashierPaidToday.slice(0, 6);

  return (
    <div className="space-y-8 py-1">
      {/* 1. Header Minimalis */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0E2A2E]">
            Dashboard Kasir
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Ringkasan operasional dan transaksi hari ini.
          </p>
        </div>

        <div className="inline-flex w-fit items-center gap-2 rounded-lg border border-border bg-white px-3.5 py-2 text-xs font-medium text-foreground">
          <Calendar className="h-4 w-4 text-muted-foreground" aria-hidden />
          <span>{formatTodayDate()}</span>
        </div>
      </header>

      {/* 2. Ringkasan Hari Ini */}
      <section aria-labelledby="ringkasan-hari-ini" className="space-y-3.5">
        <h2 id="ringkasan-hari-ini" className="text-sm font-semibold text-foreground">
          Ringkasan Hari Ini
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-border bg-white p-5">
            <div className="border-l-[3px] border-[#0E2A2E] pl-3.5">
              <p className="text-xs font-medium text-muted-foreground">Total Transaksi</p>
              <p className="mt-1.5 font-mono text-2xl font-bold tracking-tight text-foreground">
                {totalTransactions}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-white p-5">
            <div className="border-l-[3px] border-[#0E2A2E] pl-3.5">
              <p className="text-xs font-medium text-muted-foreground">Total Pemasukan</p>
              <p className="mt-1.5 font-mono text-2xl font-bold tracking-tight text-foreground">
                {formatRupiah(totalIncome)}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-white p-5">
            <div className="border-l-[3px] border-border pl-3.5">
              <p className="text-xs font-medium text-muted-foreground">Tunai</p>
              <p className="mt-1.5 font-mono text-2xl font-bold tracking-tight text-foreground">
                {formatRupiah(cashIncome)}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-white p-5">
            <div className="border-l-[3px] border-border pl-3.5">
              <p className="text-xs font-medium text-muted-foreground">Non-Tunai</p>
              <p className="mt-1.5 font-mono text-2xl font-bold tracking-tight text-foreground">
                {formatRupiah(nonCashIncome)}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Transaksi Terbaru */}
      <section
        aria-labelledby="transaksi-terbaru"
        className="rounded-xl border border-border bg-white"
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 id="transaksi-terbaru" className="text-sm font-semibold text-foreground">
            Transaksi Terbaru
          </h2>
          <button
            type="button"
            onClick={() => onNavigateTab("history")}
            className="cursor-pointer text-xs font-semibold text-[#0E2A2E] hover:underline"
          >
            Lihat Semua &rarr;
          </button>
        </div>

        {recentTransactions.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <p className="text-sm font-medium text-foreground">
              Belum ada transaksi lunas yang Anda tangani hari ini
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Transaksi POS maupun konfirmasi tunai hari ini akan tercatat di sini.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border/70 text-xs font-medium text-muted-foreground">
                  <th className="px-5 py-3">No. Pesanan</th>
                  <th className="px-5 py-3">Waktu</th>
                  <th className="px-5 py-3">Metode</th>
                  <th className="px-5 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {recentTransactions.map((tx) => {
                  const isCash = tx.payment.method === "CASH";
                  return (
                    <tr key={tx.id} className="hover:bg-[#F4F7F6]/60">
                      <td className="px-5 py-3.5 font-mono text-xs font-semibold text-foreground">
                        {tx.orderNumber}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-xs text-muted-foreground">
                        {tx.payment.paidAt ? formatTransactionTime(tx.payment.paidAt) : "-"}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-block rounded-md px-2.5 py-0.5 text-[11px] font-semibold ${
                            isCash
                              ? "bg-emerald-500/10 text-emerald-800"
                              : "bg-[#0E2A2E]/8 text-[#0E2A2E]"
                          }`}
                        >
                          {getMethodLabel(tx.payment.method)}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs font-semibold text-foreground">
                        {formatRupiah(getPaidAmount(tx))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
