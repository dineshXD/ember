/**
 * Browse all coffee → /browse. The cross-shop catalogue for newcomers.
 *
 * SERVER COMPONENT with a filter that lives in the URL, not React state.
 * The category chips are just <Link>s to /browse?category=blends. Next gives
 * this page the query string via the `searchParams` prop (a Promise in 16, so
 * we await it), we filter on the server, and render. Benefits over useState:
 * the filtered view has its own shareable URL, the back button works, and it
 * stays a zero-JS server component. URL = state.
 */
import Link from "next/link";
import ProductCard from "@/components/ProductCard";
import { PRODUCTS, CATEGORIES, SHOPS, withShop } from "@/lib/mock-data";
import styles from "./page.module.css";

export default async function BrowsePage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; q?: string }>;
}) {
  const { category, q } = await searchParams;

  let products = PRODUCTS.map(withShop);
  if (category)
    products = products.filter((p) => p.category?.slug === category);
  if (q) {
    const t = q.toLowerCase();
    products = products.filter(
      (p) =>
        p.name.toLowerCase().includes(t) ||
        p.origin.toLowerCase().includes(t) ||
        p.tastingNotes.some((n) => n.toLowerCase().includes(t)) ||
        (p.shop?.name.toLowerCase().includes(t) ?? false),
    );
  }

  // "All" + one chip per category
  const chips = [{ slug: "", name: "All" }, ...CATEGORIES];

  return (
    <main className="wrap">
      <div className={styles.head}>
        <h1 className={styles.h1}>{q ? `Results for “${q}”` : "All coffee"}</h1>
        <span className={styles.count}>
          {products.length} {products.length === 1 ? "coffee" : "coffees"} ·{" "}
          {SHOPS.length} roasters
        </span>
      </div>

      <div className={styles.filters}>
        {chips.map((c) => {
          const active = c.slug === (category ?? "");
          const href = c.slug ? `/browse?category=${c.slug}` : "/browse";
          return (
            <Link
              key={c.slug || "all"}
              href={href}
              className={`${styles.chip} ${active ? styles.on : ""}`}
            >
              {c.name}
            </Link>
          );
        })}
      </div>

      <div className={styles.grid}>
        {products.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
    </main>
  );
}
