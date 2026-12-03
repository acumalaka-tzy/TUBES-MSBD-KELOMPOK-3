import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  HeroStorefrontCard,
  QuickTrackBanner,
  RestaurantInfoSection,
} from "@/components/home/InteractiveSections";
import { ProductCard } from "@/components/product-card";
import { OUTLET_PROFILE } from "@/lib/restaurant-profile";
import { getOutletSnapshot } from "@/lib/restaurant-snapshot";

/** Bagian Beranda yang memuat Hero Profil Restoran & Seluruh Seksi Terkait. */
async function HomeSections() {
  const { catalog } = await getOutletSnapshot();
  const { categories, products, restaurant } = catalog;

  const flaggedBest = products.filter((p) => p.bestSeller);
  const bestSellers = flaggedBest.length > 0 ? flaggedBest : products.slice(0, 4);

  return (
    <>
      {/* Hero Section Minimalis Warkop Agam Medan */}
      <section className="border-b border-border bg-secondary-bg text-foreground">
        <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-10 sm:gap-12 sm:py-14 md:grid-cols-12 md:py-16">
          <div className="order-2 min-w-0 md:order-1 md:col-span-7">
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-[#0E2A2E] sm:text-4xl lg:text-5xl">
              {restaurant.name} Medan
            </h1>

            <p className="mt-3 text-base font-semibold text-foreground sm:text-lg">
              Nongki, Ngopi, dan Nikmati Hidangan Favorit.
            </p>

            <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              Tempat menikmati kopi, makanan, dan suasana santai bersama teman di Padang Bulan, Medan.
            </p>

            {/* Dua Tombol Utama */}
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                href="/menu"
                className="inline-flex h-11 items-center justify-center rounded-lg bg-[#0E2A2E] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#163d42]"
              >
                Jelajahi Menu
              </Link>
              <Link
                href="/checkout"
                className="inline-flex h-11 items-center justify-center rounded-lg border border-border bg-white px-6 text-sm font-semibold text-foreground transition-colors hover:border-[#0E2A2E]/40 hover:bg-[#F4F7F6]"
              >
                Pesan Sekarang
              </Link>
            </div>
          </div>

          {/* Foto Resmi Outlet Warkop Agam */}
          <div className="order-1 md:order-2 md:col-span-5">
            <HeroStorefrontCard address={restaurant.address} />
          </div>
        </div>
      </section>

      {!restaurant.isWebOrderingOpen && (
        <div role="status" className="border-b border-error/20 bg-error/10 text-error">
          <p className="mx-auto max-w-6xl px-4 py-3 text-center text-xs font-bold">
            Pemesanan online sedang ditutup sementara karena antrean dapur penuh. Silakan pesan
            langsung di kasir.
          </p>
        </div>
      )}

      {/* Kategori Menu (Dimulai langsung di bawah Hero Beranda) */}
      <section id="kategori" className="scroll-mt-20 mx-auto w-full max-w-6xl px-4 py-10">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
              Kategori Menu
            </h2>
            <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
              Pilih kategori minuman atau makanan yang tersedia di Warkop Agam.
            </p>
          </div>
          <Link
            href="/menu"
            className="inline-flex items-center gap-1 text-xs font-bold text-primary hover:text-primary-hover"
          >
            Semua menu <ArrowRight className="h-3.5 w-3.5" aria-hidden />
          </Link>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 md:grid-cols-4 md:gap-4">
          {categories.map((c) => {
            const count = products.filter((p) => p.categoryId === c.id).length;
            return (
              <Link
                key={c.id}
                href={`/menu?kategori=${c.slug}`}
                className="group flex flex-col justify-between rounded-xl border border-border bg-white p-4 transition-colors hover:border-[#0E2A2E]/40 hover:bg-[#F4F7F6]/50"
              >
                <div>
                  <h3 className="text-sm font-bold text-foreground transition-colors group-hover:text-[#0E2A2E]">
                    {c.name}
                  </h3>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                    {c.description}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-border/60 pt-2.5 text-xs">
                  <span className="font-mono text-muted-foreground">{count} menu</span>
                  <span className="font-semibold text-[#0E2A2E]">Lihat</span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Menu pilihan pengunjung (Best Seller) */}
      <section className="border-y border-border bg-secondary-bg">
        <div className="mx-auto max-w-6xl px-4 py-10">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
            <div>
              <h2 className="text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
                Menu Pilihan Pengunjung
              </h2>
              <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
                Hidangan yang paling sering dipesan — klik menu untuk atur varian dan tambah ke
                keranjang.
              </p>
            </div>
            <Link
              href="/menu"
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 self-start rounded-xl border border-border bg-white px-3.5 text-xs font-bold text-foreground transition-colors hover:border-primary hover:text-primary sm:self-auto"
            >
              <span>Lihat Semua Menu</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 md:gap-4 lg:grid-cols-4">
            {bestSellers.map((p, idx) => (
              <ProductCard key={p.id} product={p} index={idx} />
            ))}
          </div>
        </div>
      </section>

      {/* Cara pesan & cek status pesanan */}
      <QuickTrackBanner />

      {/* Info restoran & Peta Google Maps */}
      <RestaurantInfoSection restaurant={restaurant} />
    </>
  );
}

function HomeSkeleton() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-10" aria-hidden>
      <div className="h-48 sm:h-64 animate-pulse rounded-2xl bg-secondary-bg" />
      <div className="h-7 w-48 animate-pulse rounded-lg bg-secondary-bg" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-28 sm:h-36 animate-pulse rounded-xl bg-secondary-bg" />
        ))}
      </div>
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <HomeSections />
    </Suspense>
  );
}
