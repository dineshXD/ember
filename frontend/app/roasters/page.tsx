/**
 * Roasters directory → route "/roasters". The "browse into one shop" entry
 * for loyal customers. Server Component; reads the shop list and maps it to
 * ShopCards (same list-rendering pattern as the product grid).
 */
import ShopCard from "@/components/ShopCard";

import styles from "./page.module.css";
import { listProducts, listShops } from "@/lib/api";

export default async function RoastersPage() {
  const [shops, { products }] = await Promise.all([
    listShops(),
    listProducts(),
  ]);
  const countBySlug = new Map<string, number>();
  for (const p of products) {
    countBySlug.set(p.shop.slug, (countBySlug.get(p.shop.slug) ?? 0) + 1);
  }

  return (
    <main className="wrap">
      <div className={styles.head}>
        <h1 className={styles.h1}>Roasters</h1>
        <span className={styles.count}>{shops.length} roasters</span>
      </div>
      <div className={styles.grid}>
        {shops.map((shop) => (
          <ShopCard
            key={shop.id}
            shop={shop}
            count={countBySlug.get(shop.slug) ?? 0}
          />
        ))}
      </div>
    </main>
  );
}
