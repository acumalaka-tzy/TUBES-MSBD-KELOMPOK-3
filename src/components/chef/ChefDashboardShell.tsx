"use client";

import React, { useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BellRing,
  Boxes,
  CheckCircle2,
  ChefHat,
  Clock,
  FileText,
  Flame,
  History,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  Search,
  Sparkles,
  ShoppingBag,
  Utensils,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { logoutAction } from "@/app/actions/auth";
import { getChefDashboardData, updateOrderStatusChefAction } from "@/app/actions/chef";
import { BrandLogo } from "@/components/brand-logo";
import {
  ChefProductionHistoryTab,
  ChefStockHistoryTab,
  ChefStockTab,
} from "./ChefStockTabs";
import type { ChefDashboardPayload, ChefOrder, ChefTabKey } from "@/lib/chef/types";

interface ChefDashboardShellProps {
  chefUser: {
    id: string;
    name: string;
    phone: string;
    role: string;
  };
  initialData: ChefDashboardPayload;
}

function formatDuration(startIso: string, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(startIso).getTime()) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    return `${hrs}j ${mins % 60}m`;
  }
  return `${mins}m ${secs < 10 ? "0" : ""}${secs}d`;
}

function formatOrderTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function ChefDashboardShell({ chefUser, initialData }: ChefDashboardShellProps) {
  const [data, setData] = useState<ChefDashboardPayload>(initialData);
  const [activeTab, setActiveTab] = useState<ChefTabKey>("dashboard");
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [pendingOrderNo, setPendingOrderNo] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [toast, setToast] = useState<{ type: "success" | "error" | "info"; text: string } | null>(null);

  const knownOrderIdsRef = useRef<Set<string>>(
    new Set(initialData.orders.map((o) => o.orderNumber)),
  );

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  // Live timer untuk durasi pengerjaan pesanan
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);

  const notify = useCallback(
    (text: string, type: "success" | "error" | "info" = "success") => {
      setToast({ type, text });
    },
    [],
  );

  const playKitchenBell = useCallback(() => {
    if (!audioEnabled || typeof window === "undefined") return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(784, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.3, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.46);
    } catch {
      // Ignore audio block
    }
  }, [audioEnabled]);

  const refreshData = useCallback(async () => {
    try {
      const latest = await getChefDashboardData();
      setData(latest);

      const newIncoming = latest.orders.filter(
        (o) => o.status === "CONFIRMED" && !knownOrderIdsRef.current.has(o.orderNumber),
      );
      for (const ord of latest.orders) {
        knownOrderIdsRef.current.add(ord.orderNumber);
      }
      if (newIncoming.length > 0) {
        playKitchenBell();
        notify(
          `Pesanan Baru Masuk Dapur: ${newIncoming[0].orderNumber} (${newIncoming[0].customerName})`,
          "info",
        );
      }
    } catch {
      // Ignore transient poll error
    }
  }, [notify, playKitchenBell]);

  // Real-time auto-polling setiap 5 detik tanpa reload manual
  useEffect(() => {
    const interval = setInterval(() => {
      void refreshData();
    }, 5000);
    return () => clearInterval(interval);
  }, [refreshData]);

  const handleUpdateOrderStatus = (orderNumber: string, nextStatus: "PREPARING" | "READY") => {
    setPendingOrderNo(orderNumber);
    startTransition(async () => {
      const res = await updateOrderStatusChefAction({ orderNumber, nextStatus });
      setPendingOrderNo(null);
      if (res.success) {
        notify(res.message || `Pesanan ${orderNumber} diperbarui ke ${nextStatus}.`, "success");
        await refreshData();
      } else {
        notify(res.error || "Gagal memperbarui status pesanan.", "error");
      }
    });
  };

  const { orders, productionHistory, products, categories, stockMovements, metrics } = data;

  const filterBySearch = (list: ChefOrder[]) => {
    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase();
    return list.filter(
      (o) =>
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        (o.tableNumber?.toLowerCase().includes(q) ?? false) ||
        o.items.some((it) => it.productName.toLowerCase().includes(q)),
    );
  };

  const newOrders = filterBySearch(orders.filter((o) => o.status === "CONFIRMED"));
  const preparingOrders = filterBySearch(orders.filter((o) => o.status === "PREPARING"));
  const readyOrders = filterBySearch(orders.filter((o) => o.status === "READY"));

  const navMenuItems: {
    key: ChefTabKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
    badgeTone?: string;
  }[] = [
    { key: "dashboard", label: "Dashboard Dapur", icon: LayoutDashboard },
    {
      key: "queue",
      label: "Antrean Pesanan",
      icon: BellRing,
      badge: metrics.newOrdersCount + metrics.preparingCount > 0
        ? metrics.newOrdersCount + metrics.preparingCount
        : undefined,
      badgeTone: "bg-amber-500 text-white",
    },
    {
      key: "preparing",
      label: "Sedang Disiapkan",
      icon: Flame,
      badge: metrics.preparingCount > 0 ? metrics.preparingCount : undefined,
      badgeTone: "bg-purple-600 text-white",
    },
    {
      key: "ready",
      label: "Siap Saji",
      icon: Sparkles,
      badge: metrics.readyCount > 0 ? metrics.readyCount : undefined,
      badgeTone: "bg-emerald-600 text-white",
    },
    {
      key: "stock",
      label: "Manajemen Stok Menu",
      icon: Boxes,
      badge: metrics.outOfStockCount + metrics.lowStockCount > 0
        ? metrics.outOfStockCount + metrics.lowStockCount
        : undefined,
      badgeTone: "bg-red-500 text-white",
    },
    { key: "stock-history", label: "Riwayat Stok", icon: History },
    { key: "production-history", label: "Riwayat Produksi", icon: CheckCircle2 },
  ];

  const renderOrderCard = (order: ChefOrder) => {
    const busy = isPending && pendingOrderNo === order.orderNumber;
    const isNew = order.status === "CONFIRMED";
    const isPreparing = order.status === "PREPARING";
    const isReady = order.status === "READY";

    return (
      <article
        key={order.id}
        className={`flex flex-col justify-between rounded-2xl border bg-white p-4 shadow-2xs transition ${
          isNew
            ? "border-blue-400/70 ring-1 ring-blue-500/15"
            : isPreparing
              ? "border-purple-400/70 ring-1 ring-purple-500/15"
              : "border-emerald-400/70"
        }`}
      >
        <div className="space-y-3">
          {/* Header Kartu */}
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border/60 pb-2.5">
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-sm font-black text-[#0E2A2E]">
                  {order.orderNumber}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
                    order.source === "POS"
                      ? "bg-purple-500/10 text-purple-800"
                      : "bg-sky-500/10 text-sky-800"
                  }`}
                >
                  {order.source === "POS" ? (
                    <>
                      <ShoppingBag className="h-3 w-3" /> POS
                    </>
                  ) : (
                    <>
                      <QrCode className="h-3 w-3" /> QR
                    </>
                  )}
                </span>
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1 font-semibold text-foreground">
                  <Utensils className="h-3 w-3 text-primary" />
                  {order.serviceType === "DINE_IN"
                    ? `Meja ${order.tableNumber || "-"}`
                    : "Takeaway"}
                </span>
                <span>•</span>
                <span>{formatOrderTime(order.paidAt || order.createdAt)}</span>
              </div>
            </div>

            <div className="text-right">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                  isNew
                    ? "bg-blue-500/10 text-blue-800"
                    : isPreparing
                      ? "bg-purple-500/10 text-purple-800"
                      : "bg-emerald-500/10 text-emerald-800"
                }`}
              >
                {isNew ? "Pesanan Baru" : isPreparing ? "Sedang Disiapkan" : "Siap Saji"}
              </span>
              <p className="mt-1 flex items-center justify-end gap-1 font-mono text-[11px] font-bold text-amber-700">
                <Clock className="h-3 w-3" />
                {formatDuration(order.paidAt || order.createdAt, nowMs)}
              </p>
            </div>
          </div>

          {/* Daftar Menu */}
          <div className="space-y-2">
            {order.items.map((item) => (
              <div
                key={item.id}
                className="rounded-xl bg-[#F4F7F6] px-3 py-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-foreground">
                    <span className="mr-1.5 inline-flex h-5 w-5 items-center justify-center rounded-md bg-[#0E2A2E] font-mono text-[11px] text-white">
                      {item.quantity}
                    </span>
                    {item.productName}
                  </span>
                </div>
                {item.options.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1 pl-6">
                    {item.options.map((opt, idx) => (
                      <span
                        key={idx}
                        className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground border border-border/60"
                      >
                        {opt.groupName}: {opt.optionName}
                      </span>
                    ))}
                  </div>
                )}
                {item.itemNotes && (
                  <p className="mt-1 pl-6 text-[11px] font-semibold text-amber-800">
                    Catatan: &ldquo;{item.itemNotes}&rdquo;
                  </p>
                )}
              </div>
            ))}

            {order.notes && (
              <div className="flex items-start gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] font-semibold text-amber-900">
                <FileText className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-700" />
                <span>Catatan Pelanggan: &ldquo;{order.notes}&rdquo;</span>
              </div>
            )}
          </div>
        </div>

        {/* Tombol Aksi Chef */}
        <div className="mt-4 border-t border-border/60 pt-3">
          {isNew && (
            <button
              type="button"
              disabled={busy}
              onClick={() => handleUpdateOrderStatus(order.orderNumber, "PREPARING")}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-purple-600 px-3.5 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-purple-700 disabled:opacity-50 cursor-pointer"
            >
              <ChefHat className="h-4 w-4" />
              <span>{busy ? "Memproses..." : "Mulai Siapkan"}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}

          {isPreparing && (
            <button
              type="button"
              disabled={busy}
              onClick={() => handleUpdateOrderStatus(order.orderNumber, "READY")}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="h-4 w-4" />
              <span>{busy ? "Memproses..." : "Siap Saji"}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}

          {isReady && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-center text-[11px] font-bold text-emerald-800">
              Menunggu Kasir menyerahkan ke pelanggan
            </div>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="flex min-h-screen bg-[#F4F7F6] text-foreground font-sans">
      {/* Sidebar Desktop & Mobile */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col justify-between bg-[#0E2A2E] text-white shadow-xl transition-transform duration-300 ease-in-out lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          mobileSidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div>
          <div className="flex items-center justify-between gap-2 border-b border-white/10 px-5 py-4">
            <div className="min-w-0 flex-1">
              <BrandLogo variant="transparent" size="sidebar" priority />
              <p className="mt-1.5 text-[10px] font-bold tracking-wider text-amber-400 uppercase">
                Kitchen Display System (Chef)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(false)}
              className="rounded-lg p-1 text-white/70 hover:bg-white/10 lg:hidden"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="space-y-1 px-3 py-4" aria-label="Sidebar Menu Chef">
            {navMenuItems.map((item) => {
              const active = activeTab === item.key;
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.key);
                    setMobileSidebarOpen(false);
                  }}
                  className={`group flex w-full cursor-pointer items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-bold transition-all ${
                    active
                      ? "bg-white font-extrabold text-[#0E2A2E] shadow-sm"
                      : "text-white/75 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon
                      className={`h-4 w-4 ${
                        active ? "text-primary" : "text-white/70 group-hover:text-white"
                      }`}
                    />
                    <span>{item.label}</span>
                  </div>
                  {item.badge !== undefined && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        active ? item.badgeTone : "bg-amber-400/20 text-amber-300"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}

            <div className="pt-2 mt-2 border-t border-white/10 space-y-1">
              <Link
                href="/account"
                className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs font-bold text-white/75 transition hover:bg-white/10 hover:text-white"
              >
                <KeyRound className="h-4 w-4 text-white/70" />
                <span>Pengaturan Akun</span>
              </Link>
              <form action={logoutAction}>
                <button
                  type="submit"
                  className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs font-bold text-red-300 transition hover:bg-red-500/20 hover:text-red-200"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Keluar</span>
                </button>
              </form>
            </div>
          </nav>
        </div>

        <div className="border-t border-white/10 p-3">
          <div className="flex items-center gap-2.5 rounded-xl bg-white/5 p-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-xs font-bold text-white">
              {chefUser.name.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-bold text-white">{chefUser.name}</p>
              <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-300">
                CHEF / DAPUR AKTIF
              </span>
            </div>
          </div>
        </div>
      </aside>

      {/* Overlay Mobile */}
      <div
        aria-hidden
        onClick={() => setMobileSidebarOpen(false)}
        className={`fixed inset-0 z-40 bg-black/40 backdrop-blur-xs transition-opacity lg:hidden ${
          mobileSidebarOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
        }`}
      />

      {/* Main Content */}
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex flex-col justify-between gap-3 border-b border-border/80 bg-white/95 px-4 py-3 backdrop-blur-md sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="rounded-xl border border-border p-2 text-foreground lg:hidden"
              aria-label="Buka menu dapur"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h2 className="text-sm font-black tracking-tight text-foreground sm:text-lg">
                Operasional Dapur — {chefUser.name}
              </h2>
              <p className="text-[11px] text-muted-foreground sm:text-xs">
                Antrean pesanan terbayar, status produksi dapur, dan manajemen stok menu real-time.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1 sm:w-56">
              <input
                type="text"
                placeholder="Cari no. order, meja, menu..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-9 w-full rounded-xl border border-border bg-secondary-bg/50 pr-3 pl-8 text-xs outline-none focus:border-primary focus:bg-white"
              />
              <Search className="absolute top-2.5 left-2.5 h-3.5 w-3.5 text-muted-foreground" />
            </div>

            <button
              type="button"
              onClick={() => setAudioEnabled(!audioEnabled)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${
                audioEnabled
                  ? "border-emerald-500/30 bg-emerald-50 text-emerald-800"
                  : "border-border bg-neutral-100 text-neutral-600"
              }`}
            >
              {audioEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">Suara: {audioEnabled ? "ON" : "OFF"}</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1600px] flex-1 space-y-6 p-4 sm:p-6 lg:p-8">
          {toast && (
            <div
              role="status"
              className={`fixed bottom-6 right-4 sm:right-6 z-50 max-w-md flex items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 text-xs font-bold shadow-2xl ${
                toast.type === "success"
                  ? "border-emerald-500/40 bg-emerald-50 text-emerald-950"
                  : toast.type === "info"
                    ? "border-blue-500/40 bg-blue-50 text-blue-950"
                    : "border-red-500/40 bg-red-50 text-red-950"
              }`}
            >
              <span>{toast.text}</span>
              <button type="button" onClick={() => setToast(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {activeTab === "dashboard" && (
            <div className="space-y-6">
              {/* Kartu Ringkasan Dapur */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => setActiveTab("queue")}
                  className="rounded-2xl border border-blue-200 bg-white p-5 text-left shadow-xs transition hover:border-blue-400 cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-muted-foreground">Pesanan Baru</span>
                    <BellRing className="h-5 w-5 text-blue-600" />
                  </div>
                  <p className="mt-2 font-mono text-3xl font-black text-foreground">
                    {metrics.newOrdersCount}
                  </p>
                  <p className="mt-1 text-[11px] text-blue-700 font-semibold">
                    Sudah dibayar &amp; menunggu diproses
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("preparing")}
                  className="rounded-2xl border border-purple-200 bg-white p-5 text-left shadow-xs transition hover:border-purple-400 cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-muted-foreground">Sedang Disiapkan</span>
                    <Flame className="h-5 w-5 text-purple-600" />
                  </div>
                  <p className="mt-2 font-mono text-3xl font-black text-foreground">
                    {metrics.preparingCount}
                  </p>
                  <p className="mt-1 text-[11px] text-purple-700 font-semibold">
                    Sedang dibuat di dapur
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab("ready")}
                  className="rounded-2xl border border-emerald-200 bg-white p-5 text-left shadow-xs transition hover:border-emerald-400 cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-muted-foreground">Siap Saji</span>
                    <Sparkles className="h-5 w-5 text-emerald-600" />
                  </div>
                  <p className="mt-2 font-mono text-3xl font-black text-foreground">
                    {metrics.readyCount}
                  </p>
                  <p className="mt-1 text-[11px] text-emerald-700 font-semibold">
                    Selesai dimasak • siap diserahkan kasir
                  </p>
                </button>
              </div>

              {/* Daftar Pesanan Terbaru + Durasi Pengerjaan */}
              <div className="rounded-2xl border border-border bg-white p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-extrabold text-foreground">
                      Pesanan Dapur Terbaru &amp; Durasi Pengerjaan
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Hanya menampilkan pesanan yang telah lunas dibayar.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab("queue")}
                    className="rounded-xl bg-[#0E2A2E] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#163d42] cursor-pointer"
                  >
                    Buka Semua Antrean
                  </button>
                </div>

                {orders.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border py-12 text-center">
                    <ChefHat className="mx-auto h-10 w-10 text-muted-foreground/40" />
                    <p className="mt-2 text-sm font-bold text-foreground">
                      Tidak ada pesanan aktif di dapur saat ini
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {orders.slice(0, 6).map(renderOrderCard)}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "queue" && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* Kolom 1: Pesanan Baru */}
              <section className="space-y-3">
                <div className="flex items-center justify-between rounded-xl bg-blue-600 px-4 py-2.5 text-white">
                  <span className="text-xs font-extrabold uppercase tracking-wider">
                    1. Pesanan Baru (Lunas)
                  </span>
                  <span className="rounded-full bg-white/20 px-2 py-0.5 font-mono text-xs font-black">
                    {newOrders.length}
                  </span>
                </div>
                {newOrders.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-border bg-white p-8 text-center text-xs text-muted-foreground">
                    Belum ada pesanan baru
                  </div>
                ) : (
                  <div className="space-y-3">{newOrders.map(renderOrderCard)}</div>
                )}
              </section>

              {/* Kolom 2: Sedang Disiapkan */}
              <section className="space-y-3">
                <div className="flex items-center justify-between rounded-xl bg-purple-600 px-4 py-2.5 text-white">
                  <span className="text-xs font-extrabold uppercase tracking-wider">
                    2. Sedang Disiapkan
                  </span>
                  <span className="rounded-full bg-white/20 px-2 py-0.5 font-mono text-xs font-black">
                    {preparingOrders.length}
                  </span>
                </div>
                {preparingOrders.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-border bg-white p-8 text-center text-xs text-muted-foreground">
                    Tidak ada pesanan sedang dimasak
                  </div>
                ) : (
                  <div className="space-y-3">{preparingOrders.map(renderOrderCard)}</div>
                )}
              </section>

              {/* Kolom 3: Siap Saji */}
              <section className="space-y-3">
                <div className="flex items-center justify-between rounded-xl bg-emerald-600 px-4 py-2.5 text-white">
                  <span className="text-xs font-extrabold uppercase tracking-wider">
                    3. Siap Saji
                  </span>
                  <span className="rounded-full bg-white/20 px-2 py-0.5 font-mono text-xs font-black">
                    {readyOrders.length}
                  </span>
                </div>
                {readyOrders.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-border bg-white p-8 text-center text-xs text-muted-foreground">
                    Belum ada pesanan siap saji
                  </div>
                ) : (
                  <div className="space-y-3">{readyOrders.map(renderOrderCard)}</div>
                )}
              </section>
            </div>
          )}

          {activeTab === "preparing" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-border bg-white p-5 shadow-xs">
                <h3 className="text-base font-extrabold text-foreground">
                  Pesanan Sedang Disiapkan ({preparingOrders.length})
                </h3>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {preparingOrders.map(renderOrderCard)}
              </div>
            </div>
          )}

          {activeTab === "ready" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-border bg-white p-5 shadow-xs">
                <h3 className="text-base font-extrabold text-foreground">
                  Pesanan Siap Saji ({readyOrders.length})
                </h3>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {readyOrders.map(renderOrderCard)}
              </div>
            </div>
          )}

          {activeTab === "stock" && (
            <ChefStockTab
              products={products}
              categories={categories}
              searchQuery={searchQuery}
              onRefreshData={refreshData}
              onNotify={notify}
            />
          )}

          {activeTab === "stock-history" && (
            <ChefStockHistoryTab movements={stockMovements} searchQuery={searchQuery} />
          )}

          {activeTab === "production-history" && (
            <ChefProductionHistoryTab history={productionHistory} searchQuery={searchQuery} />
          )}
        </main>
      </div>
    </div>
  );
}
