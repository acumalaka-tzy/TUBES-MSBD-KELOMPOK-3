"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useState, useEffect } from "react";
import {
  ArrowRight,
  Coffee,
  Compass,
  Home,
  Menu,
  ShoppingBag,
  UtensilsCrossed,
  X,
  User,
  LogIn,
  LogOut,
  KeyRound,
  ShieldCheck,
  ReceiptText,
} from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { CartDrawer } from "@/components/cart-drawer";
import { useCart } from "@/context/cart-context";
import { useActiveTable } from "@/lib/active-table";
import {
  consumePendingScrollOnHome,
  triggerScrollToSectionAcrossPages,
} from "@/lib/smooth-scroll";
import { cn, formatRupiah } from "@/lib/utils";
import { getCurrentUserAction, logoutAction } from "@/app/actions/auth";

const links = [
  { href: "/", label: "Beranda", icon: Home },
  { href: "/menu", label: "Katalog Menu", icon: UtensilsCrossed },
  { href: "/lacak", label: "Lacak Pesanan", icon: Compass },
  { href: "/#info", label: "Info Restoran", icon: Coffee },
];

function NavbarContent() {
  const pathname = usePathname();
  const router = useRouter();
  const { items, itemCount, subtotal, totalAmount, isCartOpen, openCart, closeCart, storeSettings } = useCart();
  const table = useActiveTable();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<{
    id: string;
    name: string;
    phone: string;
    email: string | null;
    role: string;
  } | null>(null);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);

  useEffect(() => {
    getCurrentUserAction().then((u) => {
      setCurrentUser(u);
    });
    if (pathname === "/") {
      consumePendingScrollOnHome("info", -72, 680);
    }
  }, [pathname]);

  const checkoutHref = table ? `/checkout?table=${encodeURIComponent(table)}` : "/checkout";
  const showStickyMobileCart =
    itemCount > 0 &&
    pathname !== "/checkout" &&
    !pathname.startsWith("/orders/") &&
    !pathname.startsWith("/admin") &&
    !pathname.startsWith("/cashier") &&
    !pathname.startsWith("/chef");

  function handleNavLinkClick(e: React.MouseEvent<HTMLAnchorElement>, href: string) {
    const wasMobileOpen = mobileMenuOpen;
    if (wasMobileOpen) {
      setMobileMenuOpen(false);
    }

    if (href === "/#info") {
      e.preventDefault();
      if (wasMobileOpen && pathname === "/") {
        setTimeout(() => {
          triggerScrollToSectionAcrossPages("info", () => router.push("/"), -72, 680);
        }, 160);
      } else {
        triggerScrollToSectionAcrossPages("info", () => router.push("/"), -72, 680);
      }
    }
  }

  // Di rute Dashboard Admin, POS Kasir, & Dapur Chef, sembunyikan Navbar publik untuk tampilan dashboard dedicated
  if (pathname.startsWith("/admin") || pathname.startsWith("/cashier") || pathname.startsWith("/chef")) {
    return null;
  }

  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-4">
          <Link
            href="/"
            className="flex min-w-0 shrink items-center gap-2 sm:gap-2.5"
            onClick={() => setMobileMenuOpen(false)}
          >
            <BrandLogo variant="dark-pill" size="md" priority />
            <span className="hidden border-l border-border pl-2.5 text-[11px] font-semibold leading-tight text-muted-foreground xl:block">
              <span className="block text-foreground font-extrabold">Padang Bulan</span>
              <span>Buka 24 Jam</span>
            </span>
          </Link>

          <nav aria-label="Navigasi utama" className="hidden items-center gap-0.5 lg:gap-1 md:flex">
            {links.map((l) => {
              const active = pathname === l.href;
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  onClick={(e) => handleNavLinkClick(e, l.href)}
                  className={cn(
                    "whitespace-nowrap rounded-lg px-2 py-1.5 text-[13px] font-semibold transition-all duration-200 lg:px-3 lg:text-sm",
                    active
                      ? "bg-secondary-bg text-primary"
                      : "text-foreground/75 hover:bg-secondary-bg/70 hover:text-foreground",
                  )}
                >
                  {l.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            {/* Tombol Keranjang */}
            <button
              type="button"
              onClick={openCart}
              aria-label={`Buka keranjang, ${itemCount} item`}
              className="relative flex h-11 items-center gap-2 rounded-xl bg-secondary-bg px-3.5 py-2 text-sm font-semibold text-foreground transition-all hover:bg-border/60"
            >
              <ShoppingBag className="h-4 w-4 text-primary" aria-hidden />
              <span className="hidden sm:inline">Keranjang</span>
              {itemCount > 0 && (
                <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-white">
                  {itemCount}
                </span>
              )}
              {subtotal > 0 && (
                <span className="hidden border-l border-border pl-2 font-mono text-xs text-muted-foreground lg:inline">
                  {formatRupiah(subtotal)}
                </span>
              )}
            </button>

            {/* Tombol Akun / Login Desktop (Hanya Logo Profil) */}
            {currentUser ? (
              <div className="relative hidden sm:block">
                <button
                  type="button"
                  onClick={() => setUserDropdownOpen((v) => !v)}
                  title={`Profil: ${currentUser.name} (${currentUser.role})`}
                  className="flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-white text-foreground transition-all hover:border-primary/50 hover:bg-secondary-bg/50 cursor-pointer shadow-2xs"
                >
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <User className="h-4 w-4" />
                  </div>
                </button>

                {userDropdownOpen && (
                  <div
                    className="absolute right-0 mt-2 w-56 rounded-2xl border border-border bg-white p-2 shadow-xl z-50 animate-in fade-in zoom-in-95 duration-100"
                    onMouseLeave={() => setUserDropdownOpen(false)}
                  >
                    <div className="border-b border-border px-3 py-2.5 mb-1 bg-secondary-bg/50 rounded-xl">
                      <p className="truncate text-xs font-bold text-foreground">{currentUser.name}</p>
                      <div className="mt-1 flex items-center gap-1.5">
                        {currentUser.role === "ADMIN" && (
                          <span className="rounded-md bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                            🛡️ Admin Warkop
                          </span>
                        )}
                        {currentUser.role === "CASHIER" && (
                          <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                            ☕ Staff Kasir
                          </span>
                        )}
                        {currentUser.role === "CUSTOMER" && (
                          <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                            👤 Pelanggan
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="space-y-0.5">
                      {currentUser.role === "ADMIN" && (
                        <Link
                          href="/admin"
                          onClick={() => setUserDropdownOpen(false)}
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-foreground hover:bg-secondary-bg hover:text-primary transition-colors cursor-pointer"
                        >
                          <ShieldCheck className="h-4 w-4 text-primary" />
                          <span>Panel Admin</span>
                        </Link>
                      )}

                      {currentUser.role === "CASHIER" && (
                        <Link
                          href="/cashier"
                          onClick={() => setUserDropdownOpen(false)}
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-foreground hover:bg-secondary-bg hover:text-primary transition-colors cursor-pointer"
                        >
                          <UtensilsCrossed className="h-4 w-4 text-primary" />
                          <span>POS Kasir</span>
                        </Link>
                      )}

                      {currentUser.role !== "ADMIN" && (
                        <Link
                          href="/lacak"
                          onClick={() => setUserDropdownOpen(false)}
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-foreground hover:bg-secondary-bg hover:text-primary transition-colors cursor-pointer"
                        >
                          <ReceiptText className="h-4 w-4 text-primary" />
                          <span>Riwayat Pesanan</span>
                        </Link>
                      )}

                      <Link
                        href="/account"
                        onClick={() => setUserDropdownOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-foreground hover:bg-secondary-bg hover:text-primary transition-colors cursor-pointer"
                      >
                        <KeyRound className="h-4 w-4 text-primary" />
                        <span>Pengaturan Akun</span>
                      </Link>
                    </div>

                    <div className="mt-1 pt-1 border-t border-border">
                      <form action={logoutAction}>
                        <button
                          type="submit"
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-error hover:bg-error/10 text-left transition-colors cursor-pointer"
                        >
                          <LogOut className="h-4 w-4" />
                          <span>Keluar (Logout)</span>
                        </button>
                      </form>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <Link
                href="/login"
                className="hidden sm:inline-flex h-11 items-center gap-1.5 rounded-xl border border-border bg-white px-3.5 py-2 text-xs font-bold text-foreground transition-all hover:border-primary hover:text-primary"
              >
                <LogIn className="h-4 w-4" />
                <span>Masuk</span>
              </Link>
            )}

            <button
              type="button"
              aria-label={mobileMenuOpen ? "Tutup menu navigasi" : "Buka menu navigasi"}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-white transition-all duration-200 active:scale-95 md:hidden"
            >
              <Menu
                className={cn(
                  "absolute h-5 w-5 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
                  mobileMenuOpen ? "rotate-90 scale-50 opacity-0" : "rotate-0 scale-100 opacity-100",
                )}
                aria-hidden
              />
              <X
                className={cn(
                  "absolute h-5 w-5 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
                  mobileMenuOpen ? "rotate-0 scale-100 opacity-100" : "-rotate-90 scale-50 opacity-0",
                )}
                aria-hidden
              />
            </button>
          </div>
        </div>

        {/* Panel Navigasi Mobile dengan Animasi Accordion Smooth */}
        <div
          className={cn(
            "grid overflow-hidden transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] md:hidden",
            mobileMenuOpen
              ? "grid-rows-[1fr] border-t border-border opacity-100"
              : "pointer-events-none grid-rows-[0fr] border-t border-transparent opacity-0",
          )}
        >
          <div className="min-h-0">
            <nav
              aria-label="Navigasi mobile"
              className={cn(
                "bg-white px-4 py-3 shadow-lg transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
                mobileMenuOpen ? "translate-y-0" : "-translate-y-2",
              )}
            >
              {links.map((l) => {
                const Icon = l.icon;
                const active = pathname === l.href;
                return (
                  <Link
                    key={l.href}
                    href={l.href}
                    onClick={(e) => handleNavLinkClick(e, l.href)}
                    className={cn(
                      "flex h-11 items-center gap-2.5 rounded-xl px-3 text-sm font-semibold transition-all duration-200 active:scale-[0.99]",
                      active
                        ? "bg-secondary-bg text-primary"
                        : "text-foreground hover:bg-secondary-bg",
                    )}
                  >
                    <Icon className="h-4 w-4 text-primary" aria-hidden />
                    {l.label}
                  </Link>
                );
              })}
              <Link
                href={checkoutHref}
                onClick={() => setMobileMenuOpen(false)}
                className="mt-2 flex h-11 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-bold text-white transition-all duration-200 hover:bg-primary-hover active:scale-[0.99]"
              >
                <ShoppingBag className="h-4 w-4" aria-hidden />
                Halaman Checkout ({itemCount})
              </Link>

              {/* Bagian Akun di Mobile Menu */}
              <div className="mt-3 border-t border-border pt-3">
                {currentUser ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between rounded-xl bg-secondary-bg p-3">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                          <User className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-foreground">{currentUser.name}</p>
                          <p className="text-[10px] text-muted-foreground">{currentUser.phone}</p>
                        </div>
                      </div>
                      <span className="rounded bg-primary/10 px-2 py-0.5 text-[10px] font-bold font-mono text-primary">
                        {currentUser.role}
                      </span>
                    </div>

                    {currentUser.role === "ADMIN" && (
                      <Link
                        href="/admin"
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex h-10 items-center gap-2.5 rounded-xl px-3 text-xs font-bold text-primary hover:bg-secondary-bg"
                      >
                        <ShieldCheck className="h-4 w-4" />
                        Panel Administrator
                      </Link>
                    )}

                    {currentUser.role === "CASHIER" && (
                      <Link
                        href="/cashier"
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex h-10 items-center gap-2.5 rounded-xl px-3 text-xs font-bold text-primary hover:bg-secondary-bg"
                      >
                        <UtensilsCrossed className="h-4 w-4" />
                        POS Kasir
                      </Link>
                    )}

                    {currentUser.role !== "ADMIN" && (
                      <Link
                        href="/lacak"
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex h-10 items-center gap-2.5 rounded-xl px-3 text-xs font-bold text-foreground hover:bg-secondary-bg"
                      >
                        <ReceiptText className="h-4 w-4 text-primary" />
                        Riwayat Pesanan
                      </Link>
                    )}

                    <Link
                      href="/account"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex h-10 items-center gap-2.5 rounded-xl px-3 text-xs font-bold text-foreground hover:bg-secondary-bg"
                    >
                      <KeyRound className="h-4 w-4 text-primary" />
                      Pengaturan Akun
                    </Link>

                    <form action={logoutAction}>
                      <button
                        type="submit"
                        className="flex h-10 w-full items-center gap-2.5 rounded-xl px-3 text-xs font-bold text-error hover:bg-error/10 text-left"
                      >
                        <LogOut className="h-4 w-4" />
                        Keluar (Logout)
                      </button>
                    </form>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      href="/login"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-border bg-white text-xs font-bold text-foreground hover:border-primary hover:text-primary"
                    >
                      <LogIn className="h-4 w-4" />
                      Masuk
                    </Link>
                    <Link
                      href="/register"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-primary text-xs font-bold text-white hover:bg-primary-hover"
                    >
                      Daftar Akun
                    </Link>
                  </div>
                )}
              </div>
            </nav>
          </div>
        </div>
      </header>

      {/* Backdrop halus ketika menu mobile dibuka */}
      <div
        aria-hidden
        onClick={() => setMobileMenuOpen(false)}
        className={cn(
          "fixed inset-0 z-30 bg-white/20 backdrop-blur-sm transition-opacity duration-300 md:hidden",
          mobileMenuOpen ? "opacity-100" : "pointer-events-none opacity-0",
        )}
      />

      <CartDrawer open={isCartOpen} onClose={closeCart} />

      {/* Sticky Bottom Cart Bar khusus Mobile sesuai PRD 5.4 */}
      {showStickyMobileCart && (
        <div className="animate-fade-slide-up fixed inset-x-0 bottom-0 z-30 border-t border-border bg-white/95 p-3 shadow-[0_-8px_24px_-8px_rgba(0,0,0,0.12)] backdrop-blur md:hidden">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={openCart}
              className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl p-1 text-left transition-colors hover:bg-secondary-bg"
            >
              <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 font-mono text-sm font-black text-primary">
                {itemCount}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-semibold text-muted-foreground">
                  {items.length} menu dipilih • Ketuk rincian
                </p>
                <p className="font-mono text-sm font-extrabold text-foreground">
                  {formatRupiah(totalAmount)}
                </p>
              </div>
            </button>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={openCart}
                className="hidden h-11 items-center rounded-xl border border-border bg-secondary-bg px-3 text-xs font-bold text-foreground hover:bg-border/60 min-[420px]:inline-flex"
              >
                Keranjang
              </button>
              <Link
                href={checkoutHref}
                className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-primary px-3.5 text-xs font-bold text-white shadow-sm hover:bg-primary-hover"
              >
                <span>Checkout</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function NavbarFallback() {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-border bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-3 sm:px-4">
        <Link href="/" className="flex items-center gap-2.5">
          <BrandLogo variant="dark-pill" size="md" priority />
        </Link>
      </div>
    </header>
  );
}

export function Navbar() {
  return (
    <Suspense fallback={<NavbarFallback />}>
      <NavbarContent />
    </Suspense>
  );
}
