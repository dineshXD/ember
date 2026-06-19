"use client";
/**
 * CartProvider — now a thin client over the SERVER cart.
 *
 * The server owns the cart (grouping, shipping, totals). This provider just:
 *   - loads GET /cart once on mount,
 *   - calls add/update/remove on user actions, each of which returns the fresh
 *     cart, which we drop straight into state.
 * No more computing totals in React — we render exactly what the API says.
 */
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { CartView } from "@/lib/types";
import {
  getCart,
  addCartItem,
  updateCartItem,
  removeCartItem,
} from "@/lib/cart";

type CartContextValue = {
  isOpen: boolean;
  open: () => void;
  close: () => void;
  cart: CartView | null;
  loading: boolean; // initial load
  busy: boolean; // a mutation is in flight
  count: number;
  add: (variantId: string, quantity?: number) => Promise<void>;
  setQty: (itemId: string, quantity: number) => Promise<void>;
  remove: (itemId: string) => Promise<void>;
};

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [cart, setCart] = useState<CartView | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getCart()
      .then(setCart)
      .catch((e) => console.warn("Cart load failed:", e))
      .finally(() => setLoading(false));
  }, []);

  const count =
    cart?.shopGroups.reduce(
      (s, g) => s + g.items.reduce((n, i) => n + i.quantity, 0),
      0,
    ) ?? 0;

  // run a mutation, store the returned cart, surface errors quietly
  async function run(op: () => Promise<CartView>, openAfter = false) {
    setBusy(true);
    try {
      const next = await op();
      setCart(next);
      if (openAfter) setIsOpen(true);
    } catch (e) {
      console.warn("Cart update failed:", e);
    } finally {
      setBusy(false);
    }
  }

  const add = (variantId: string, quantity = 1) =>
    run(() => addCartItem(variantId, quantity), true);
  const setQty = (itemId: string, quantity: number) =>
    run(() =>
      quantity <= 0 ? removeCartItem(itemId) : updateCartItem(itemId, quantity),
    );
  const remove = (itemId: string) => run(() => removeCartItem(itemId));

  return (
    <CartContext.Provider
      value={{
        isOpen,
        open: () => setIsOpen(true),
        close: () => setIsOpen(false),
        cart,
        loading,
        busy,
        count,
        add,
        setQty,
        remove,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}
