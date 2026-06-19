/**
 * Cart API — runs in the BROWSER (called from CartProvider on click). The cart
 * is server-managed and tied to a session cookie, so every request sends
 * credentials. After any mutation we refetch GET /cart so the cart we render is
 * always exactly what the server says (it owns grouping, shipping, totals).
 *
 * Your Go server's CORS must allow this: Access-Control-Allow-Credentials: true
 * and an explicit Access-Control-Allow-Origin (not "*").
 */
import type { CartView, CartItem, CartShopGroup } from "./types";

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080/api/v1";

/* raw (snake_case) */
type RawItem = {
  id: string;
  product_name: string;
  variant: { size: string; grind: string; price?: number };
  quantity: number;
  line_total: number;
};
type RawGroup = {
  shop: { slug: string; name: string; accent_color: string };
  items: RawItem[];
  subtotal: number;
  shipping: number;
};
type RawCart = {
  id: string;
  shop_groups: RawGroup[];
  totals: {
    subtotal: number;
    shipping: number;
    total: number;
    shop_count: number;
  };
};

const toItem = (r: RawItem): CartItem => ({
  id: r.id,
  productName: r.product_name,
  variant: {
    size: r.variant.size,
    grind: r.variant.grind,
    price: r.variant.price,
  },
  quantity: r.quantity,
  lineTotal: r.line_total,
});
const toGroup = (r: RawGroup): CartShopGroup => ({
  shop: {
    slug: r.shop.slug,
    name: r.shop.name,
    accentColor: r.shop.accent_color,
  },
  items: (r.items ?? []).map(toItem),
  subtotal: r.subtotal,
  shipping: r.shipping,
});
const toCart = (r: RawCart): CartView => ({
  id: r.id,
  shopGroups: (r.shop_groups ?? []).map(toGroup),
  totals: {
    subtotal: r.totals?.subtotal ?? 0,
    shipping: r.totals?.shipping ?? 0,
    total: r.totals?.total ?? 0,
    shopCount: r.totals?.shop_count ?? 0,
  },
});

async function cartFetch(path: string, init: RequestInit = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: "include", // send the cart session cookie
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!res.ok) throw new Error(`cart ${res.status} for ${path}`);
  return res.json();
}

export async function getCart(): Promise<CartView> {
  const json = await cartFetch("/cart");
  return toCart(json.data);
}

// Mutations re-read the canonical cart so render state never drifts.
export async function addCartItem(
  variantId: string,
  quantity = 1,
): Promise<CartView> {
  await cartFetch("/cart/items", {
    method: "POST",
    body: JSON.stringify({ variant_id: variantId, quantity }),
  });
  return getCart();
}
export async function updateCartItem(
  itemId: string,
  quantity: number,
): Promise<CartView> {
  await cartFetch(`/cart/items/${itemId}`, {
    method: "PATCH",
    body: JSON.stringify({ quantity }),
  });
  return getCart();
}
export async function removeCartItem(itemId: string): Promise<CartView> {
  await cartFetch(`/cart/items/${itemId}`, { method: "DELETE" });
  return getCart();
}
