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
/**
 * ProductCard — one coffee in a grid. Takes a ProductSummary (the compact API
 * shape). Server Component. Links to /product/<slug> (the API keys by slug).
 */
import Link from "next/link";
import type { ProductSummary } from "@/lib/types";
import { roastLabel } from "@/lib/format";
import { formatPaise } from "@/lib/money";
import styles from "./ProductCard.module.css";

export default function ProductCard({
  product,
  showRoaster = true,
}: {
  product: ProductSummary;
  showRoaster?: boolean;
}) {
  const tint = product.shop.accentColor + "26"; // accent at ~15% opacity

  return (
    <Link href={`/product/${product.slug}`} className={styles.card}>
      <div className={styles.image} style={{ background: tint }}>
        <BagIcon />
        <span className={styles.badge}>{roastLabel(product.roastLevel)}</span>
      </div>

      <div className={styles.meta}>
        <div className={styles.eyebrow}>
          {showRoaster ? product.shop.name : product.origin}
        </div>
        <h3 className={styles.name}>{product.name}</h3>
        <div className={styles.foot}>
          <span className={styles.note}>
            {showRoaster
              ? `${product.origin} · ${roastLabel(product.roastLevel)}`
              : product.tastingNotes[0]}
          </span>
          <span className={styles.price}>
            from {formatPaise(product.basePrice)}
          </span>
        </div>
      </div>
    </Link>
  );
}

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
