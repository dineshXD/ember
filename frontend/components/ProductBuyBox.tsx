"use client";
/**
 * ProductBuyBox — the interactive part of the product page (a "client island").
 * The page around it is a Server Component; only this piece needs the browser,
 * because it tracks the user's grind/size/qty choices and adds to the cart.
 *
 * It derives the chosen variant from the selected size + grind, shows that
 * variant's price, and adds exactly that variant to the cart.
 */
import { useState } from "react";
import type { ProductDetail } from "@/lib/types";
import { useCart } from "./CartProvider";
import { formatPaise } from "@/lib/money";
import styles from "./ProductBuyBox.module.css";

export default function ProductBuyBox({ product }: { product: ProductDetail }) {
  const cart = useCart();

  // The distinct sizes/grinds available for this product (dedupe with a Set).
  const sizes = [...new Set(product.variants.map((v) => v.size))];
  const grinds = [...new Set(product.variants.map((v) => v.grind))];

  const [size, setSize] = useState(sizes[0]);
  const [grind, setGrind] = useState(grinds[0]);
  const [qty, setQty] = useState(1);

  // Find the one variant matching the current choices (fallback to first).
  const variant =
    product.variants.find((v) => v.size === size && v.grind === grind) ??
    product.variants[0];

  const onSale =
    variant.compareAtPrice != null && variant.compareAtPrice > variant.price;

  return (
    <div>
      <div className={styles.priceRow}>
        <span className={styles.price}>{formatPaise(variant.price)}</span>
        {onSale && (
          <span className={styles.was}>
            {formatPaise(variant.compareAtPrice!)}
          </span>
        )}
      </div>

      <div className={styles.opt}>
        <div className={styles.optLabel}>
          <span>Grind</span>
          <span>{grind}</span>
        </div>
        <div className={styles.row}>
          {grinds.map((g) => (
            <button
              key={g}
              className={`${styles.pill} ${g === grind ? styles.on : ""}`}
              onClick={() => setGrind(g)}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.opt}>
        <div className={styles.optLabel}>
          <span>Size</span>
        </div>
        <div className={styles.row}>
          {sizes.map((s) => {
            // price preview per size at the current grind
            const v = product.variants.find(
              (x) => x.size === s && x.grind === grind,
            );
            return (
              <button
                key={s}
                className={`${styles.pill} ${s === size ? styles.on : ""}`}
                onClick={() => setSize(s)}
              >
                {s} · {v ? formatPaise(v.price) : ""}
              </button>
            );
          })}
        </div>
      </div>

      <div className={styles.buyRow}>
        <div className={styles.stepper}>
          <button
            onClick={() => setQty((q) => Math.max(1, q - 1))}
            aria-label="Decrease"
          >
            –
          </button>
          <span>{qty}</span>
          <button onClick={() => setQty((q) => q + 1)} aria-label="Increase">
            +
          </button>
        </div>
        <button
          className="btn btn-accent"
          style={{ flex: 1, opacity: cart.busy ? 0.7 : 1 }}
          disabled={cart.busy}
          onClick={() => cart.add(variant.id, qty)}
        >
          {cart.busy
            ? "Adding…"
            : `Add to bag · ${formatPaise(variant.price * qty)}`}
        </button>
      </div>

      {variant.stock <= 0 && <p className={styles.oos}>Out of stock</p>}
    </div>
  );
}
