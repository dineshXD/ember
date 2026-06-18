"use client";
/**
 * The cart button in the header. It's a client component because it has an
 * onClick and reads shared state. It does two things:
 *   1) opens the drawer (cart.open from context)
 *   2) shows how many items are in the bag (cart.count)
 * Both come from useCart() — the same channel the drawer reads from.
 */
import { useCart } from "./CartProvider";
import styles from "./CartButton.module.css";

export default function CartButton() {
  const cart = useCart();

  return (
    <button className="icon-btn" onClick={cart.open} aria-label="Open cart">
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
        <path d="M3 6h18" />
        <path d="M16 10a4 4 0 0 1-8 0" />
      </svg>
      {/* `&&` is the React way to render something conditionally: if the left
          side is true, render the right side; if false, render nothing. So the
          badge only appears when there's at least one item. */}
      {cart.count > 0 && <span className={styles.count}>{cart.count}</span>}
    </button>
  );
}
