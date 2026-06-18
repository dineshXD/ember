/**
 * Roaster storefront → /shop/[slug]. The "browse into one shop" page for
 * loyal customers, and the page a roaster's own subdomain will point at.
 *
 * SERVER COMPONENT: load the shop + its products, render a hero in the shop's
 * own accent colour, then that roaster's grid. Note showRoaster={false} on the
 * cards — we're already inside one roaster, so we show the origin instead of
 * repeating the roaster name.
 */
import Link from "next/link";
import { notFound } from "next/navigation";
import ProductCard from "@/components/ProductCard";
import { SHOPS, productsByShop } from "@/lib/mock-data";
import { formatPaise } from "@/lib/money";
import styles from "./page.module.css";

export default async function ShopPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const shop = SHOPS.find((s) => s.slug === slug);
  if (!shop) notFound();

  const products = productsByShop(slug);

  return (
    <main className="wrap">
      <Link href="/roasters" className={styles.back}>
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="m15 18-6-6 6-6" />
        </svg>
        All roasters
      </Link>

      {/* Hero band in the roaster's own colour — each storefront feels distinct. */}
      <div
        className={styles.hero}
        style={{
          background: `linear-gradient(150deg, ${shop.accentColor}, ${shop.accentColor}cc)`,
        }}
      >
        <div className={styles.loc}>{shop.city} · Roaster</div>
        <h1 className={styles.name}>{shop.name}</h1>
        <p className={styles.desc}>{shop.description}</p>
        <div className={styles.meta}>
          <span className={styles.domain}>{shop.slug}.ember.coffee</span>
          <span>
            Free shipping over {formatPaise(shop.freeShippingThreshold)}
          </span>
          <span>Ships in ~{shop.estimatedDeliveryDays} days</span>
        </div>
      </div>

      <div className={styles.grid}>
        {products.map((p) => (
          <ProductCard key={p.id} product={p} showRoaster={false} />
        ))}
      </div>
    </main>
  );
}
