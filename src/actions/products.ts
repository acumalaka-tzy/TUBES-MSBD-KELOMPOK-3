"use server";

import { prisma } from "@/lib/prisma";
import { sampleProducts, Product } from "@/lib/menu-data";
import { getCatalog } from "@/lib/catalog";
import { getViewMenuAvailability, dbFnGetProductAvailableStock } from "@/lib/db/db-objects";
import { AvailableProduct } from "./types";

export async function getCatalogProducts(): Promise<Product[]> {
  try {
    const catalog = await getCatalog();
    return catalog.products;
  } catch (err: unknown) {
    console.warn(
      "Gagal getCatalogProducts:",
      err instanceof Error ? err.message : String(err),
    );
    return sampleProducts;
  }
}

export async function getAvailableProducts(): Promise<AvailableProduct[]> {
  try {
    const products = await prisma.product.findMany({
      where: { is_available: true, deleted_at: null },
      include: {
        category: true,
        stock: true,
        option_groups: {
          include: {
            option_items: {
              where: { is_available: true },
              orderBy: { sort_order: "asc" },
            },
          },
          orderBy: { sort_order: "asc" },
        },
      },
      orderBy: { sort_order: "asc" },
    });

    if (products.length > 0) {
      const viewAvailability = await getViewMenuAvailability().catch(() => []);
      const stockByView = new Map(viewAvailability.map((v) => [v.product_id, v.available_qty]));

      return Promise.all(
        products.map(async (p) => {
          const viewQty = stockByView.get(p.id);
          const fnQty =
            viewQty === undefined && p.stock == null
              ? await dbFnGetProductAvailableStock(p.id).catch(() => null)
              : null;

          return {
            id: p.id,
            name: p.name,
            category: p.category.name,
            base_price: Number(p.base_price),
            description: p.description,
            available_qty: viewQty ?? p.stock?.available_qty ?? fnQty ?? 0,
            option_groups: p.option_groups.map((g) => ({
              id: g.id,
              name: g.name,
              is_required: g.is_required,
              items: g.option_items.map((i) => ({
                id: i.id,
                name: i.name,
                price_adjustment: Number(i.price_adjustment),
              })),
            })),
          };
        }),
      );
    }
  } catch (err: unknown) {
    console.warn(
      "Gagal query produk MySQL, menggunakan fallback:",
      err instanceof Error ? err.message : String(err),
    );
  }

  // Fallback mengikuti katalog dinamis dari memoryStore agar selaras dengan Admin CRUD
  const { products } = await getCatalog();
  return products
    .filter((p) => p.availableQty > 0)
    .map((p) => ({
      id: p.id,
      name: p.name,
      category: p.categoryName,
      base_price: p.basePrice,
      description: p.description,
      available_qty: p.availableQty,
      option_groups: p.options.map((g) => ({
        id: g.id,
        name: g.name,
        is_required: g.required,
        items: g.items.map((i) => ({
          id: i.id,
          name: i.name,
          price_adjustment: i.price,
        })),
      })),
    }));
}
