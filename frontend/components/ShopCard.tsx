/**
 * ShopCard — a roaster, presented like a little storefront.
 * A striped "awning" banner in the roaster's own colour (a nod to a shop
 * front), the initial as a sign, then the details and a "Visit shop" cue.
 * Server Component (display + link).
 */
import Link from "next/link";
import type { Shop } from "@/lib/types";
import styles from "./ShopCard.module.css";

export default function ShopCard({
  shop,
  count,
}: {
  shop: Shop;
  count: number;
}) {
  // A striped awning: alternating bands of the accent and a darker mix of it.
  const awning = `repeating-linear-gradient(90deg, ${shop.accentColor} 0 22px, color-mix(in srgb, ${shop.accentColor} 78%, #000) 22px 44px)`;

  return (
    <Link href={`/shop/${shop.slug}`} className={styles.card}>
      <div className={styles.banner} style={{ background: awning }}>
        <span className={styles.initial}>{shop.name[0]}</span>
        {/* the awning's scalloped fringe, in the roaster's solid accent */}
        <span
          className={styles.scallop}
          style={{ background: shop.accentColor }}
          aria-hidden="true"
        />
      </div>

      <div className={styles.body}>
        <div className={styles.name}>{shop.name}</div>
        <div className={styles.loc}>{shop.city}</div>
        <p className={styles.desc}>{shop.description}</p>
        <div className={styles.foot}>
          <span className={styles.count}>{count} coffees</span>
          <span className={styles.visit}>Visit shop →</span>
        </div>
      </div>
    </Link>
  );
}
