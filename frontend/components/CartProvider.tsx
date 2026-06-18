"use client";
/**
 * Cart state, shared across the whole app via React CONTEXT.
 *
 * The problem: the cart BUTTON lives in the Header, the cart DRAWER is a
 * separate component, and soon "Add to bag" buttons will live on product
 * pages. They all need the SAME cart. Passing it down through every component
 * in between (called "prop drilling") would be painful.
 *
 * Context fixes this: a Provider holds the state once, high in the tree, and
 * ANY descendant — however deep — can read it with a hook. Think of it as a
 * private broadcast channel that the Provider transmits on and components tune
 * into with useCart().
 *
 * Right now the cart only tracks open/closed (and a count of 0). When we build
 * product pages, the items array and add/remove functions live here too — and
 * because everything already reads from this one place, the badge and drawer
 * update automatically.
 */
/**
 * Cart state via Context — now functional (holds real line items).
 *
 * Key idea this version teaches: DERIVED STATE. We store only the raw truth —
 * the list of lines (variant + quantity). Everything else (per-shop groups,
 * subtotals, shipping, grand total, item count) is COMPUTED from that list
 * with useMemo. We never store totals in their own state, because then we'd
 * have to remember to update them on every change and risk them drifting out
 * of sync. Store the minimum; compute the rest.
 *
 * useMemo(fn, [lines]) re-runs fn only when `lines` changes, caching the
 * result in between so we don't recompute on unrelated re-renders.
 */
import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Product, Variant, CartLine, CartGroup, Paise } from "@/lib/types";

type CartContextValue = {
  isOpen: boolean;
  open: () => void;
  close: () => void;
  lines: CartLine[];
  add: (product: Product, variant: Variant, qty?: number) => void;
  setQty: (key: string, qty: number) => void;
  remove: (key: string) => void;
  count: number;
  groups: CartGroup[];
  subtotal: Paise;
  shippingTotal: Paise;
  total: Paise;
};

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [lines, setLines] = useState<CartLine[]>([]);

  // Add a variant. If it's already in the cart, bump its quantity; else push a
  // new line. We use the variant id as the unique line key (same coffee in two
  // grinds = two lines). Note we build a NEW array each time — never mutate
  // state in place, or React won't notice the change.
  function add(product: Product, variant: Variant, qty = 1) {
    setLines((prev) => {
      const existing = prev.find((l) => l.key === variant.id);
      if (existing) {
        return prev.map((l) =>
          l.key === variant.id ? { ...l, quantity: l.quantity + qty } : l,
        );
      }
      return [...prev, { key: variant.id, product, variant, quantity: qty }];
    });
    setIsOpen(true); // pop the drawer so the user sees it landed
  }

  function setQty(key: string, qty: number) {
    setLines((prev) =>
      qty <= 0
        ? prev.filter((l) => l.key !== key)
        : prev.map((l) => (l.key === key ? { ...l, quantity: qty } : l)),
    );
  }

  function remove(key: string) {
    setLines((prev) => prev.filter((l) => l.key !== key));
  }

  // Everything below is DERIVED from `lines`.
  const derived = useMemo(() => {
    // group lines by shop
    const byShop = new Map<string, CartLine[]>();
    for (const line of lines) {
      const list = byShop.get(line.product.shopId) ?? [];
      list.push(line);
      byShop.set(line.product.shopId, list);
    }

    const groups: CartGroup[] = [];
    let subtotal = 0;
    let shippingTotal = 0;
    let count = 0;

    for (const list of byShop.values()) {
      const shop = list[0].product.shop!; // attached via withShop() when added
      const groupSubtotal = list.reduce(
        (sum, l) => sum + l.variant.price * l.quantity,
        0,
      );
      // per-shop shipping rule, straight from the schema fields:
      const shipping =
        groupSubtotal >= shop.freeShippingThreshold ? 0 : shop.flatShippingRate;

      groups.push({ shop, lines: list, subtotal: groupSubtotal, shipping });
      subtotal += groupSubtotal;
      shippingTotal += shipping;
      count += list.reduce((sum, l) => sum + l.quantity, 0);
    }

    return {
      groups,
      subtotal,
      shippingTotal,
      total: subtotal + shippingTotal,
      count,
    };
  }, [lines]);

  const value: CartContextValue = {
    isOpen,
    open: () => setIsOpen(true),
    close: () => setIsOpen(false),
    lines,
    add,
    setQty,
    remove,
    ...derived,
  };

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}
