/**
 * Roasters directory → route "/roasters". The "browse into one shop" entry
 * for loyal customers. Server Component; reads the shop list and maps it to
 * ShopCards (same list-rendering pattern as the product grid).
 */
import ShopCard from "@/components/ShopCard";
import { SHOPS } from "@/lib/mock-data";
import styles from "./page.module.css";

export default function RoastersPage() {
  return (
    <main className="wrap">
      <div className={styles.head}>
        <h1 className={styles.h1}>Roasters</h1>
        <span className={styles.count}>{SHOPS.length} roasters</span>
      </div>
      <div className={styles.grid}>
        {SHOPS.map((shop) => (
          <ShopCard key={shop.id} shop={shop} />
        ))}
      </div>
    </main>
  );
}
