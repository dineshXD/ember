/**
 * ProductCard — one coffee in a grid. Reused on Home, Browse, and shop pages.
 *
 * It's a SERVER COMPONENT (no "use client"): it only displays data and links,
 * no clicks or state, so it ships zero JS.
 *
 * PROPS are how a parent passes data in. This card takes:
 *   - product: the coffee to show (typed as Product — full autocomplete + safety)
 *   - showRoaster?: whether to label it with the roaster (true on cross-shop
 *     pages like Home/Browse; false on a single roaster's storefront).
 * The `?` makes showRoaster optional, and `= true` sets the default. So a
 * parent can write <ProductCard product={p} /> and get the roaster label.
 */
import Link from "next/link";
import type { Product } from "@/lib/types";
import { lowestPrice, roastLabel } from "@/lib/mock-data";
import { formatPaise } from "@/lib/money";
import styles from "./ProductCard.module.css";

export default function ProductCard({
  product,
  showRoaster = true,
}: {
  product: Product;
  showRoaster?: boolean;
}) {
  // Tint the image panel with the roaster's colour. Appending "26" to a 6-digit
  // hex makes it 8-digit (#rrggbb + alpha) = the colour at ~15% opacity.
  const tint = (product.shop?.accentColor ?? "#8a8377") + "26";

  return (
    <Link href={`/product/${product.id}`} className={styles.card}>
      <div className={styles.image} style={{ background: tint }}>
        <BagIcon />
        <span className={styles.badge}>{roastLabel(product.roastLevel)}</span>
      </div>

      <div className={styles.meta}>
        <div className={styles.eyebrow}>
          {showRoaster ? product.shop?.name : product.origin}
        </div>
        <h3 className={styles.name}>{product.name}</h3>
        <div className={styles.foot}>
          <span className={styles.note}>
            {showRoaster
              ? `${product.origin} · ${roastLabel(product.roastLevel)}`
              : product.tastingNotes[0]}
          </span>
          <span className={styles.price}>
            from {formatPaise(lowestPrice(product))}
          </span>
        </div>
      </div>
    </Link>
  );
}

// A small placeholder "coffee bag" graphic — we have no product photos yet.
function BagIcon() {
  return (
    <svg
      className={styles.bag}
      width="50"
      height="64"
      viewBox="0 0 64 80"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M18 24 L22 12 L42 12 L46 24 Z" />
      <rect x="15" y="24" width="34" height="48" rx="5" />
      <line x1="15" y1="36" x2="49" y2="36" />
      <circle cx="32" cy="52" r="6" />
    </svg>
  );
}
