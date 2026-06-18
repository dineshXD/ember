/**
 * API client — the single boundary between the Go backend and the rest of the
 * app. Two jobs:
 *   1. fetch from the API (server-side, in Server Components)
 *   2. translate snake_case JSON → our camelCase domain types (the adapters)
 *
 * Nothing outside this file should know the API speaks snake_case. If the API
 * shape changes, only the Raw* types and adapters below change.
 *
 * Base URL comes from NEXT_PUBLIC_API_URL (set it in .env.local); defaults to
 * the local Go server.
 */
import type {
  Shop,
  ShopSummary,
  Variant,
  ProductSummary,
  ProductDetail,
  Pagination,
} from "./types";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080/api/v1";

/* ---- raw shapes exactly as the API sends them (snake_case) ---- */
type RawShopSummary = { slug: string; name: string; accent_color: string };
type RawShop = {
  id: string;
  slug: string;
  name: string;
  city: string;
  description: string;
  accent_color: string;
  logo_url: string;
  banner_url: string;
  website_url?: string;
  instagram_handle?: string;
  free_shipping_threshold: number;
  flat_shipping_rate: number;
  estimated_delivery_days: number;
  created_at: string;
};
type RawVariant = {
  id: string;
  size: string;
  grind: string;
  price: number;
  compare_at_price?: number | null;
  stock: number;
  sku: string;
};
type RawSummary = {
  id: string;
  name: string;
  slug: string;
  short_description?: string;
  origin: string;
  roast_level: string;
  category: string;
  base_price: number;
  tasting_notes: string[];
  featured: boolean;
  shop: RawShopSummary;
  created_at: string;
};
type RawDetail = RawSummary & {
  description: string;
  process: string;
  altitude: string;
  variants: RawVariant[];
  shop: RawShop;
};
type RawPagination = { next_cursor: string | null; has_more: boolean };

/* ---- adapters: raw → domain ---- */
const toShopSummary = (r: RawShopSummary): ShopSummary => ({
  slug: r.slug,
  name: r.name,
  accentColor: r.accent_color,
});

const toShop = (r: RawShop): Shop => ({
  id: r.id,
  slug: r.slug,
  name: r.name,
  city: r.city,
  description: r.description,
  accentColor: r.accent_color,
  logoUrl: r.logo_url,
  bannerUrl: r.banner_url,
  websiteUrl: r.website_url,
  instagramHandle: r.instagram_handle,
  freeShippingThreshold: r.free_shipping_threshold,
  flatShippingRate: r.flat_shipping_rate,
  estimatedDeliveryDays: r.estimated_delivery_days,
  createdAt: r.created_at,
});

const toVariant = (r: RawVariant): Variant => ({
  id: r.id,
  size: r.size,
  grind: r.grind,
  price: r.price,
  compareAtPrice: r.compare_at_price ?? null,
  stock: r.stock,
  sku: r.sku,
});

const toSummary = (r: RawSummary): ProductSummary => ({
  id: r.id,
  name: r.name,
  slug: r.slug,
  shortDescription: r.short_description,
  origin: r.origin,
  roastLevel: r.roast_level as ProductSummary["roastLevel"],
  category: r.category,
  basePrice: r.base_price,
  tastingNotes: r.tasting_notes ?? [],
  featured: r.featured,
  shop: toShopSummary(r.shop),
  createdAt: r.created_at,
});

const toDetail = (r: RawDetail): ProductDetail => ({
  ...toSummary(r),
  description: r.description,
  process: r.process,
  altitude: r.altitude,
  variants: (r.variants ?? []).map(toVariant),
  shop: toShop(r.shop),
  images: [], // placeholders for now
});

/* ---- fetch helper ---- */
class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function getJSON<T>(path: string): Promise<T> {
  // cache:"no-store" = always fresh while we integrate. Swap to
  // { next: { revalidate: 60 } } later for caching.
  const res = await fetch(`${API_BASE}${path}`, { cache: "no-store" });
  if (!res.ok) throw new ApiError(res.status, `API ${res.status} for ${path}`);
  return res.json() as Promise<T>;
}

/* ---- public data functions ---- */

export async function listProducts(
  params: {
    limit?: number;
    cursor?: string;
    roast?: string;
    shop?: string;
  } = {},
): Promise<{ products: ProductSummary[]; pagination: Pagination | null }> {
  const qs = new URLSearchParams();
  if (params.limit) qs.set("limit", String(params.limit));
  if (params.cursor) qs.set("cursor", params.cursor);
  if (params.roast) qs.set("roast", params.roast);
  if (params.shop) qs.set("shop", params.shop);
  const query = qs.toString();

  const json = await getJSON<{
    data: RawSummary[];
    pagination?: RawPagination;
  }>(`/products${query ? `?${query}` : ""}`);
  return {
    products: (json.data ?? []).map(toSummary),
    pagination: json.pagination
      ? {
          nextCursor: json.pagination.next_cursor,
          hasMore: json.pagination.has_more,
        }
      : null,
  };
}

export async function getProduct(slug: string): Promise<ProductDetail | null> {
  try {
    const json = await getJSON<{ data: RawDetail }>(`/products/${slug}`);
    return toDetail(json.data);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

export async function listShops(): Promise<Shop[]> {
  const json = await getJSON<{ data: RawShop[]; count: number }>(`/shops`);
  return (json.data ?? []).map(toShop);
}

export async function getShop(slug: string): Promise<Shop | null> {
  try {
    const json = await getJSON<{ data: RawShop }>(`/shops/${slug}`);
    return toShop(json.data);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

export async function listShopProducts(
  slug: string,
): Promise<ProductSummary[]> {
  const json = await getJSON<{
    data: RawSummary[];
    pagination?: RawPagination;
  }>(`/shops/${slug}/products`);
  return (json.data ?? []).map(toSummary);
}
