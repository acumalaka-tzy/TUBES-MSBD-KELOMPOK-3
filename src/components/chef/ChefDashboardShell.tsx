"use client";

import React, { useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import {
  BellRing,
  Boxes,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  History,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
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

type QueueFilter = "ALL" | "CONFIRMED" | "PREPARING" | "READY";

const MAX_VISIBLE_ITEMS = 4;

function formatTodayDate(): string {
  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());
}

function formatDuration(startIso: string, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(startIso).getTime()) / 1000));
  const mins = Math.floor(diffSec / 60);
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    return `${hrs}j ${mins % 60}m`;
  }
  return `${mins}m`;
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
  const [queueFilter, setQueueFilter] = useState<QueueFilter>("ALL");
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [audioEnabled, setAudioEnabled] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [pendingOrderNo, setPendingOrderNo] = useState<string | null>(null);
  const [expandedOrderIds, setExpandedOrderIds] = useState<Set<string>>(new Set());
  const [isPending, startTransition] = useTransition();
  const [toast, setToast] = useState<{ type: "success" | "error" | "info"; text: string } | null>(null);

  const knownOrderIdsRef = useRef<Set<string>>(
    new Set(initialData.orders.map((o) => o.orderNumber)),
  );

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 15000);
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
      gain.gain.exponentialRampToValueAtTime(0.25, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.42);
    } catch {
      // Ignore autoplay block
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
        notify(`Pesanan baru masuk: ${newIncoming[0].orderNumber}`, "info");
      }
    } catch {
      // Ignore transient poll error
    }
  }, [notify, playKitchenBell]);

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
        notify(res.message || `Pesanan ${orderNumber} diperbarui.`, "success");
        await refreshData();
      } else {
        notify(res.error || "Gagal memperbarui status pesanan.", "error");
      }
    });
  };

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

  const { orders, productionHistory, products, categories, stockMovements, metrics } = data;

  // Prioritaskan pesanan lama yang belum diproses di atas (ascending createdAt)
  const sortedOrders = [...orders].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
  );

  const filteredQueueOrders = sortedOrders.filter((o) => {
    if (queueFilter !== "ALL" && o.status !== queueFilter) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      o.orderNumber.toLowerCase().includes(q) ||
      o.items.some((it) => it.productName.toLowerCase().includes(q)) ||
      (o.tableNumber?.toLowerCase().includes(q) ?? false)
    );
  });

  // 5 Menu Sidebar Chef (sesuai spesifikasi)
  const navMenuItems: {
    key: ChefTabKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    { key: "dashboard", label: "Dashboard Dapur", icon: LayoutDashboard },
    {
      key: "queue",
      label: "Antrean Pesanan",
      icon: BellRing,
      badge: metrics.newOrdersCount + metrics.preparingCount > 0
        ? metrics.newOrdersCount + metrics.preparingCount
        : undefined,
    },
    { key: "stock", label: "Manajemen Stok Menu", icon: Boxes },
    { key: "stock-history", label: "Riwayat Stok", icon: History },
    { key: "production-history", label: "Riwayat Produksi", icon: CheckCircle2 },
  ];

  const renderOrderCard = (order: ChefOrder) => {
    const busy = isPending && pendingOrderNo === order.orderNumber;
    const isNew = order.status === "CONFIRMED";
    const isPreparing = order.status === "PREPARING";
    const isReady = order.status === "READY";
    const isExpanded = expandedOrderIds.has(order.id);
    const hasMoreItems = order.items.length > MAX_VISIBLE_ITEMS;
    const visibleItems = isExpanded ? order.items : order.items.slice(0, MAX_VISIBLE_ITEMS);
    const hiddenCount = order.items.length - MAX_VISIBLE_ITEMS;

    return (
      <article
        key={order.id}
        className="flex flex-col justify-between rounded-xl border border-border bg-white p-4 transition-colors"
      >
        <div className="space-y-3">
          {/* Header Kartu */}
          <div className="flex items-start justify-between gap-2 border-b border-border/70 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold text-[#0E2A2E]">
                  {order.orderNumber}
                </span>
                <span className="rounded bg-[#F4F7F6] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground">
                  {order.source === "POS" ? "POS" : "QR"}
                </span>
              </div>
              <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">
                  {order.serviceType === "DINE_IN"
                    ? `Meja ${order.tableNumber || "-"}`
                    : "Take Away"}
                </span>
                <span>&bull;</span>
                <span className="font-mono">{formatOrderTime(order.paidAt || order.createdAt)}</span>
                <span>&bull;</span>
                <span className="inline-flex items-center gap-1 font-mono">
                  <Clock className="h-3 w-3" />
                  {formatDuration(order.paidAt || order.createdAt, nowMs)}
                </span>
              </div>
            </div>

            <span
              className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                isNew
                  ? "bg-amber-500/15 text-amber-800"
                  : isPreparing
                    ? "bg-[#0E2A2E]/10 text-[#0E2A2E]"
                    : "bg-emerald-500/10 text-emerald-800"
              }`}
            >
              {isNew ? "Baru" : isPreparing ? "Diproses" : "Siap Saji"}
            </span>
          </div>

          {/* Daftar Menu (maks 4 item awal, bisa diperluas) */}
          <div className="space-y-2">
            {visibleItems.map((item) => (
              <div key={item.id} className="text-xs">
                <div className="flex items-baseline gap-2">
                  <span className="font-mono font-bold text-[#0E2A2E]">
                    {item.quantity}x
                  </span>
                  <span className="font-medium text-foreground">{item.productName}</span>
                </div>
                {item.options.length > 0 && (
                  <p className="pl-6 text-[11px] text-muted-foreground">
                    {item.options.map((opt) => `${opt.groupName}: ${opt.optionName}`).join(", ")}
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

        {/* Tombol Aksi Sesuai Status */}
        <div className="mt-4 border-t border-border/70 pt-3">
          {isNew && (
            <button
              type="button"
              disabled={busy}
              onClick={() => handleUpdateOrderStatus(order.orderNumber, "PREPARING")}
              className="w-full cursor-pointer rounded-lg bg-[#0E2A2E] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#163d42] disabled:opacity-50"
            >
              {busy ? "Memproses..." : "Mulai Siapkan"}
            </button>
          )}

          {isPreparing && (
            <button
              type="button"
              disabled={busy}
              onClick={() => handleUpdateOrderStatus(order.orderNumber, "READY")}
              className="w-full cursor-pointer rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-800 disabled:opacity-50"
            >
              {busy ? "Memproses..." : "Siap Saji"}
            </button>
          )}

          {isReady && (
            <div className="rounded-lg bg-[#F4F7F6] px-3 py-2 text-center text-xs font-medium text-muted-foreground">
              Menunggu diserahkan oleh kasir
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
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col justify-between bg-[#0E2A2E] text-white transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          mobileSidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div>
          <div className="flex items-center justify-between gap-2 border-b border-white/10 px-5 py-4">
            <div className="min-w-0 flex-1">
              <BrandLogo variant="transparent" size="sidebar" priority />
              <p className="mt-1.5 text-[10px] font-bold tracking-wider text-emerald-400 uppercase">
                Kitchen Display System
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
                  className={`group flex w-full cursor-pointer items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-bold transition-colors ${
                    active
                      ? "bg-white font-extrabold text-[#0E2A2E]"
                      : "text-white/75 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon
                      className={`h-4 w-4 ${
                        active ? "text-[#0E2A2E]" : "text-white/70 group-hover:text-white"
                      }`}
                    />
                    <span>{item.label}</span>
                  </div>
                  {item.badge !== undefined && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        active
                          ? "bg-[#0E2A2E] text-white"
                          : "bg-amber-400/20 text-amber-300"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Profil Chef + Pengaturan Akun & Logout di paling bawah sidebar */}
        <div className="border-t border-white/10 p-3">
          <div className="flex items-center justify-between rounded-xl bg-white/5 p-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-xs font-bold text-white">
                {chefUser.name.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-white">{chefUser.name}</p>
                <span className="rounded bg-primary/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-emerald-300">
                  CHEF / AKTIF
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <Link
                href="/account"
                title="Pengaturan Akun"
                className="rounded-lg p-1.5 text-white/60 transition-colors hover:bg-white/10 hover:text-white"
              >
                <KeyRound className="h-4 w-4" />
              </Link>
              <form action={logoutAction}>
                <button
                  type="submit"
                  title="Keluar"
                  className="cursor-pointer rounded-lg p-1.5 text-white/60 transition-colors hover:bg-red-500/20 hover:text-red-400"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </form>
            </div>
          </div>
        </div>
      </aside>

      {/* Overlay Mobile */}
      <div
        aria-hidden
        onClick={() => setMobileSidebarOpen(false)}
        className={`fixed inset-0 z-40 bg-black/40 transition-opacity lg:hidden ${
          mobileSidebarOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"
        }`}
      />

      {/* Main Content */}
      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-border bg-white px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              className="rounded-lg border border-border p-2 text-foreground lg:hidden"
              aria-label="Buka menu dapur"
            >
              <Menu className="h-4 w-4" />
            </button>
            <span className="text-sm font-bold text-[#0E2A2E]">
              Dapur Warkop Agam
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative w-44 sm:w-64">
              <input
                type="text"
                placeholder="Cari no. pesanan atau menu..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-[#F4F7F6] pr-3 pl-8 text-xs outline-none focus:border-[#0E2A2E] focus:bg-white"
              />
              <Search className="absolute top-2.5 left-2.5 h-3.5 w-3.5 text-muted-foreground" />
            </div>

            <button
              type="button"
              onClick={() => setAudioEnabled(!audioEnabled)}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-white px-3 text-xs font-semibold text-foreground hover:bg-[#F4F7F6]"
              title="Notifikasi suara pesanan baru"
            >
              {audioEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{audioEnabled ? "Suara ON" : "Suara OFF"}</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6 lg:p-8">
          {toast && (
            <div
              role="status"
              className={`fixed bottom-6 right-4 z-50 flex max-w-sm items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-semibold shadow-lg sm:right-6 ${
                toast.type === "success"
                  ? "border-emerald-500/40 bg-emerald-50 text-emerald-950"
                  : toast.type === "info"
                    ? "border-[#0E2A2E]/30 bg-white text-[#0E2A2E]"
                    : "border-red-500/40 bg-red-50 text-red-950"
              }`}
            >
              <span>{toast.text}</span>
              <button type="button" onClick={() => setToast(null)}>
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* TAB 1: DASHBOARD DAPUR */}
          {activeTab === "dashboard" && (
            <div className="space-y-8">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h1 className="text-2xl font-bold tracking-tight text-[#0E2A2E]">
                  Dashboard Dapur
                </h1>
                <div className="inline-flex w-fit items-center gap-2 rounded-lg border border-border bg-white px-3.5 py-2 text-xs font-medium text-foreground">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <span>{formatTodayDate()}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => {
                    setQueueFilter("CONFIRMED");
                    setActiveTab("queue");
                  }}
                  className="cursor-pointer rounded-xl border border-border bg-white p-5 text-left transition hover:border-[#0E2A2E]/40"
                >
                  <div className="border-l-[3px] border-amber-500 pl-3.5">
                    <p className="text-xs font-medium text-muted-foreground">Pesanan Baru</p>
                    <p className="mt-1.5 font-mono text-2xl font-bold text-foreground">
                      {metrics.newOrdersCount}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setQueueFilter("PREPARING");
                    setActiveTab("queue");
                  }}
                  className="cursor-pointer rounded-xl border border-border bg-white p-5 text-left transition hover:border-[#0E2A2E]/40"
                >
                  <div className="border-l-[3px] border-[#0E2A2E] pl-3.5">
                    <p className="text-xs font-medium text-muted-foreground">Sedang Diproses</p>
                    <p className="mt-1.5 font-mono text-2xl font-bold text-foreground">
                      {metrics.preparingCount}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setQueueFilter("READY");
                    setActiveTab("queue");
                  }}
                  className="cursor-pointer rounded-xl border border-border bg-white p-5 text-left transition hover:border-[#0E2A2E]/40"
                >
                  <div className="border-l-[3px] border-emerald-600 pl-3.5">
                    <p className="text-xs font-medium text-muted-foreground">Siap Saji</p>
                    <p className="mt-1.5 font-mono text-2xl font-bold text-foreground">
                      {metrics.readyCount}
                    </p>
                  </div>
                </button>
              </div>

              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-foreground">
                    Pesanan Terbaru
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setQueueFilter("ALL");
                      setActiveTab("queue");
                    }}
                    className="cursor-pointer text-xs font-semibold text-[#0E2A2E] hover:underline"
                  >
                    Buka Antrean Pesanan &rarr;
                  </button>
                </div>

                {sortedOrders.length === 0 ? (
                  <div className="rounded-xl border border-border bg-white py-12 text-center text-sm text-muted-foreground">
                    Tidak ada pesanan aktif di dapur saat ini.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {sortedOrders.slice(0, 6).map(renderOrderCard)}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: ANTREAN PESANAN */}
          {activeTab === "queue" && (
            <div className="space-y-6">
              {/* A. Header */}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h1 className="text-2xl font-bold tracking-tight text-[#0E2A2E]">
                  Antrean Pesanan
                </h1>
                <div className="inline-flex w-fit items-center gap-2 rounded-lg border border-border bg-white px-3.5 py-2 text-xs font-medium text-foreground">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  <span>{formatTodayDate()}</span>
                </div>
              </div>

              {/* B. Ringkasan 4 Angka */}
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <div className="rounded-xl border border-border bg-white p-4">
                  <div className="border-l-[3px] border-[#0E2A2E] pl-3">
                    <p className="text-xs font-medium text-muted-foreground">Semua Pesanan</p>
                    <p className="mt-1 font-mono text-2xl font-bold text-foreground">
                      {sortedOrders.length}
                    </p>
                  </div>
                </div>
                <div className="rounded-xl border border-border bg-white p-4">
                  <div className="border-l-[3px] border-amber-500 pl-3">
                    <p className="text-xs font-medium text-muted-foreground">Pesanan Baru</p>
                    <p className="mt-1 font-mono text-2xl font-bold text-foreground">
                      {metrics.newOrdersCount}
                    </p>
                  </div>
                </div>
                <div className="rounded-xl border border-border bg-white p-4">
                  <div className="border-l-[3px] border-[#0E2A2E] pl-3">
                    <p className="text-xs font-medium text-muted-foreground">Sedang Diproses</p>
                    <p className="mt-1 font-mono text-2xl font-bold text-foreground">
                      {metrics.preparingCount}
                    </p>
                  </div>
                </div>
                <div className="rounded-xl border border-border bg-white p-4">
                  <div className="border-l-[3px] border-emerald-600 pl-3">
                    <p className="text-xs font-medium text-muted-foreground">Siap Saji</p>
                    <p className="mt-1 font-mono text-2xl font-bold text-foreground">
                      {metrics.readyCount}
                    </p>
                  </div>
                </div>
              </div>

              {/* C. Filter & D. Pencarian */}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { key: "ALL", label: `Semua (${sortedOrders.length})` },
                      { key: "CONFIRMED", label: `Baru (${metrics.newOrdersCount})` },
                      { key: "PREPARING", label: `Diproses (${metrics.preparingCount})` },
                      { key: "READY", label: `Siap Saji (${metrics.readyCount})` },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setQueueFilter(tab.key)}
                      className={`cursor-pointer rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                        queueFilter === tab.key
                          ? "bg-[#0E2A2E] text-white"
                          : "border border-border bg-white text-foreground hover:bg-secondary-bg"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-64">
                  <input
                    type="text"
                    placeholder="Cari nomor pesanan atau menu..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="h-9 w-full rounded-lg border border-border bg-white pr-3 pl-8 text-xs outline-none focus:border-[#0E2A2E]"
                  />
                  <Search className="absolute top-2.5 left-2.5 h-3.5 w-3.5 text-muted-foreground" />
                </div>
              </div>

              {/* E. Grid Order Card Responsif (1 / 2 / 3 kolom, tanpa pagination) */}
              {filteredQueueOrders.length === 0 ? (
                <div className="rounded-xl border border-border bg-white py-12 text-center text-sm text-muted-foreground">
                  Tidak ada pesanan yang sesuai filter.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {filteredQueueOrders.map(renderOrderCard)}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: MANAJEMEN STOK MENU */}
          {activeTab === "stock" && (
            <ChefStockTab
              products={products}
              categories={categories}
              searchQuery={searchQuery}
              onRefreshData={refreshData}
              onNotify={notify}
            />
          )}

          {/* TAB 4: RIWAYAT STOK (PAGINATION SERVER-SIDE) */}
          {activeTab === "stock-history" && (
            <ChefStockHistoryTab
              initialMovements={stockMovements}
              searchQuery={searchQuery}
            />
          )}

          {/* TAB 5: RIWAYAT PRODUKSI (PAGINATION SERVER-SIDE) */}
          {activeTab === "production-history" && (
            <ChefProductionHistoryTab
              initialHistory={productionHistory}
              searchQuery={searchQuery}
            />
          )}
        </main>
      </div>
    </div>
  );
}
