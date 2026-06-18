/**
 * Product detail — a STUB for now, so the cards' links don't 404.
 *
 * The folder name `[id]` makes this a DYNAMIC ROUTE: /product/yirg matches it
 * with id = "yirg", /product/geisha with id = "geisha", etc. One file serves
 * every product — same idea as the prototype's reusable template, now real.
 *
 * In Next 16, `params` is a Promise (the framework may resolve route params
 * asynchronously), so the component is `async` and we `await params`. We build
 * the real product page — variant pickers, add-to-cart — in a later lesson.
 */
/**
 * Product detail page → /product/[id]. The real thing now.
 *
 * SERVER COMPONENT: it loads the product (server-side; today from mock, later
 * an `await fetch`) and renders all the static content. The only interactive
 * part — choosing grind/size/qty and adding to the bag — is delegated to the
 * <ProductBuyBox> client island. Static shell + interactive island: the
 * pattern you've now seen a few times.
 *
 * notFound() renders Next's 404 page if the id doesn't exist.
 */
import Link from "next/link";
import { notFound } from "next/navigation";
import { getProduct, roastLabel } from "@/lib/mock-data";
import ProductBuyBox from "@/components/ProductBuyBox";
import ProductGallery from "@/components/ProductGallery";
import styles from "./page.module.css";

export default async function ProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const product = getProduct(id);
  if (!product) notFound();

  const shop = product.shop!;
  const heaviest = product.variants.reduce((a, b) =>
    b.weightGrams > a.weightGrams ? b : a,
  );

  const specs: [string, string][] = [
    ["Roaster", shop.name],
    ["Process", product.process],
    ["Origin", product.origin],
    ["Altitude", product.altitude],
    ["Roast", roastLabel(product.roastLevel)],
    [
      "Sizes",
      `up to ${heaviest.weightGrams >= 1000 ? heaviest.weightGrams / 1000 + "kg" : heaviest.weightGrams + "g"}`,
    ],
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
        {/* Image slider — peek + swipe. Uses real product_images when present,
             placeholder slides otherwise. */}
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

          {/* the interactive island */}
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
