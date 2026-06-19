/**
 * Ember API contract — the TypeScript mirror of the Go REST API.
 *
 * The architecture doc decided "contract-first": the API is the source of
 * truth, and the frontend is its customer. These interfaces describe the
 * JSON shapes the backend returns. Because every component imports its data
 * type from here, TypeScript checks the WHOLE app against the contract — if
 * the API renames a field or you typo one, the build fails instead of
 * shipping a bug. While the Go API is still being built, we feed these same
 * types with mock data, then swap in real fetches later. Nothing else changes.
 *
 * Naming: we use camelCase here (idiomatic JS/TS). The Go side will emit
 * camelCase JSON via struct tags, so the shapes line up 1:1.
 */

/**
 * Money is ALWAYS integer paise. 1 rupee = 100 paise, so ₹650 = 65000.
 * Never store or compute money as a float — 0.1 + 0.2 is famously
 * 0.30000000000000004 in JS, and that rounding rot compounds across a cart.
 * We do all maths in paise (integers, exact) and only convert to "₹650"
 * at the very edge, for display — see lib/money.ts.
 */
export type Paise = number;

/** roast_level is TEXT in the DB, defaulting to 'medium'. These are the
 *  values the app uses (lowercase, matching the column). */
export type RoastLevel = "light" | "medium" | "medium-dark" | "dark";

/** categories table — categories are now first-class rows, not a string union. */
/**
 * Ember domain types — the camelCase shapes the FRONTEND speaks.
 * The Go API sends snake_case JSON; lib/api.ts translates at the boundary so
 * everything past that point uses these clean names.
 *
 * The API has TWO product shapes:
 *   - ProductSummary: compact, for grids/lists. Has `basePrice`, NO variants.
 *   - ProductDetail:  full, for the PDP. Adds description/process/altitude,
 *                     the variant list, and the full Shop.
 *
 * Money is always integer paise (₹650 = 65000).
 */

/** Minimal shop info nested inside product summaries (for cross-shop cards). */
export interface ShopSummary {
  slug: string;
  name: string;
  accentColor: string;
}

/** Full shop (shops list, shop detail, and the shop on a ProductDetail). */
export interface Shop {
  id: string;
  slug: string;
  name: string;
  city: string;
  description: string;
  accentColor: string;
  logoUrl: string;
  bannerUrl: string;
  websiteUrl?: string;
  instagramHandle?: string;
  freeShippingThreshold: Paise;
  flatShippingRate: Paise;
  estimatedDeliveryDays: number;
  createdAt: string;
}

/** A purchasable size×grind combination (PDP only). */
export interface Variant {
  id: string;
  size: string;
  grind: string;
  price: Paise;
  compareAtPrice: Paise | null;
  stock: number;
  sku: string;
}

/** Image for the gallery. The API doesn't return these yet — we use
 *  placeholders for now — but the shape is ready for when it does. */
export interface ProductImage {
  id: string;
  url: string;
  altText: string;
  sortOrder: number;
}

/** Compact product for grids. */
export interface ProductSummary {
  id: string;
  name: string;
  slug: string;
  shortDescription?: string;
  origin: string;
  roastLevel: RoastLevel;
  category: string; // display string from the API, e.g. "Single Origin"
  basePrice: Paise; // the "from ₹X" price
  tastingNotes: string[];
  featured: boolean;
  shop: ShopSummary;
  createdAt: string;
}

/** Full product for the PDP. Inherits the summary fields and overrides `shop`
 *  with the full Shop. */
export interface ProductDetail extends ProductSummary {
  description: string;
  process: string;
  altitude: string;
  variants: Variant[];
  shop: Shop; // full shop on the PDP
  images?: ProductImage[]; // empty for now (placeholders)
}

/** Cursor pagination wrapper from the products list. */
export interface Pagination {
  nextCursor: string | null;
  hasMore: boolean;
}

/* ---- Cart (server-managed; grouped by shop) ---- */
export interface CartItem {
  id: string; // cart item id — used for PATCH/DELETE
  productName: string;
  variant: { size: string; grind: string; price?: Paise };
  quantity: number;
  lineTotal: Paise;
}
export interface CartShopGroup {
  shop: ShopSummary;
  items: CartItem[];
  subtotal: Paise;
  shipping: Paise;
}
export interface CartTotals {
  subtotal: Paise;
  shipping: Paise;
  total: Paise;
  shopCount: number;
}
export interface CartView {
  id: string;
  shopGroups: CartShopGroup[];
  totals: CartTotals;
}
