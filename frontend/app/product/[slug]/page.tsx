/**
 * Product detail → "/product/[slug]". Async Server Component: fetches the full
 * ProductDetail (with variants + full shop) by slug. notFound() on 404.
 * The interactive bits live in <ProductGallery> and <ProductBuyBox> islands.
 */
import Link from "next/link";
import { notFound } from "next/navigation";
import { getProduct } from "@/lib/api";
import { roastLabel } from "@/lib/format";
import ProductBuyBox from "@/components/ProductBuyBox";
import ProductGallery from "@/components/ProductGallery";
import styles from "./page.module.css";

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) notFound();

  const shop = product.shop;
  const sizes = [...new Set(product.variants.map((v) => v.size))].join(", ");

  const specs: [string, string][] = [
    ["Roaster", shop.name],
    ["Process", product.process],
    ["Origin", product.origin],
    ["Altitude", product.altitude],
    ["Roast", roastLabel(product.roastLevel)],
    ["Sizes", sizes],
  ];

  return (
    <main className="wrap">
      <Link href="/browse" className={styles.back}>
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
        Back to coffee
      </Link>

      <div className={styles.grid}>
        <ProductGallery product={product} />

        <div className={styles.info}>
          <Link href={`/shop/${shop.slug}`} className={styles.roaster}>
            <span
              className={styles.roasterDot}
              style={{ background: shop.accentColor }}
            />
            {shop.name} · {shop.city}
          </Link>

          <h1 className={styles.name}>{product.name}</h1>
          <p className={styles.origin}>
            {product.origin} · {roastLabel(product.roastLevel)} roast
          </p>
          <p className={styles.desc}>{product.description}</p>

          <div className={styles.notes}>
            {product.tastingNotes.map((n) => (
              <span key={n} className={styles.note}>
                {n}
              </span>
            ))}
          </div>

          <ProductBuyBox product={product} />

          <div className={styles.specs}>
            {specs.map(([k, v]) => (
              <div key={k} className={styles.spec}>
                <div className={styles.specK}>{k}</div>
                <div className={styles.specV}>{v}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
