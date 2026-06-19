/**
 * Home page → the route "/". This REPLACES the earlier placeholder.
 *
 * It's a Server Component, so it can read data directly (here from mock-data;
 * later this same code becomes an `await fetch(...)` to the Go API — server
 * components can be async and fetch on the server). No "use client" needed:
 * it's all display.
 */
import Link from "next/link";
import ProductCard from "@/components/ProductCard";
import ShopCard from "@/components/ShopCard";
import { featuredProducts, SHOPS } from "@/lib/mock-data";
import styles from "./page.module.css";
import { listProducts, listShops } from "@/lib/api";

export default async function HomePage() {
  const [{ products }, shops] = await Promise.all([
    listProducts(),
    listShops(),
  ]);
  const featured = products.filter((p) => p.featured);
  const countBySlug = new Map<string, number>();
  for (const p of products) {
    countBySlug.set(p.shop.slug, (countBySlug.get(p.shop.slug) ?? 0) + 1);
  }

  return (
    <main>
      {/* ---- HERO ---- */}
      <section className={`wrap ${styles.hero}`}>
        <div>
          <p className={styles.eyebrow}>
            A marketplace for India&apos;s roasters
          </p>
          <h1 className={styles.title}>
            Great coffee from <em>small roasters</em>, all in one bag.
          </h1>
          <p className={styles.lede}>
            Browse beans from independent roasters across India, mix them in a
            single cart, and let each roaster ship you their freshest.
          </p>
          <div className={styles.actions}>
            <Link href="/browse" className="btn btn-primary">
              Browse all coffee
            </Link>
            <Link href="/roasters" className="btn btn-ghost">
              Explore roasters
            </Link>
          </div>
        </div>

        <div className={styles.visual} aria-hidden="true">
          <span className={styles.ring} />
          <span className={styles.ring2} />
          <svg
            width="86"
            height="86"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.2"
          >
            <ellipse
              cx="12"
              cy="12"
              rx="7"
              ry="10"
              transform="rotate(32 12 12)"
            />
            <path d="M8.5 6.5C11 10 13 14 15.5 17.5" />
          </svg>
        </div>
      </section>

      {/* ---- MOST LOVED ---- */}
      <section className={`wrap ${styles.section}`}>
        <div className={styles.sectionHead}>
          <h2 className={styles.h2}>Most loved this week</h2>
          <Link href="/browse" className={styles.link}>
            Browse all →
          </Link>
        </div>

        {/* Turn the array of products into an array of cards with .map(). Each
            card needs a unique `key` so React can track which item is which
            across re-renders — always a stable id, never the array index. */}
        <div className={styles.grid}>
          {featured.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </section>

      {/* ---- FEATURED ROASTERS ---- */}
      <section className={`wrap ${styles.section}`}>
        <div className={styles.sectionHead}>
          <h2 className={styles.h2}>Featured roasters</h2>
          <Link href="/roasters" className={styles.link}>
            All roasters →
          </Link>
        </div>
        <div className={styles.shopsGrid}>
          {shops.map((shop) => (
            <ShopCard
              key={shop.id}
              shop={shop}
              count={countBySlug.get(shop.slug) ?? 0}
            />
          ))}
        </div>
      </section>
    </main>
  );
}
