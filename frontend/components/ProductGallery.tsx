"use client";
/**
 * ProductGallery — the "Instagram peek" image slider for the product page.
 *
 * Client component because it's interactive (swipe, click, arrows, dots). The
 * peek effect is pure CSS: the track is a horizontal scroll container with
 * scroll-snap, and each slide is ~86% wide, so the next image always pokes in
 * at the edge — inviting the swipe. On touch devices the native scroll IS the
 * swipe; on desktop the arrows and clicking a slide advance it. The dots stay
 * in sync by reading the scroll position.
 *
 * Data: uses product.images when the API provides them (real <img>); otherwise
 * shows 3 placeholder panels so the slider is visible today. When real
 * product_images URLs arrive, this switches to photos with no code change.
 */
import { useRef, useState } from "react";
import type { ProductDetail, ProductImage } from "@/lib/types";
import styles from "./ProductGallery.module.css";

export default function ProductGallery({
  product,
}: {
  product: ProductDetail;
}) {
  const accent = product.shop?.accentColor ?? "#8a8377";

  const realImages = product.images ?? [];
  const slides: ProductImage[] =
    realImages.length > 0
      ? realImages
      : [0, 1, 2].map((i) => ({
          id: `ph-${i}`,
          url: "",
          altText: `${product.name} — view ${i + 1}`,
          sortOrder: i,
        }));

  const trackRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const many = slides.length > 1;

  function goTo(i: number) {
    const track = trackRef.current;
    if (!track) return;
    const next = (i + slides.length) % slides.length; // wrap at the ends
    const step = track.scrollWidth / slides.length; // width of one slide + gap
    track.scrollTo({ left: next * step, behavior: "smooth" });
    setIndex(next);
  }

  // When the user swipes by hand, recompute which slide is centred so the dots
  // keep up.
  function onScroll() {
    const track = trackRef.current;
    if (!track) return;
    const step = track.scrollWidth / slides.length;
    setIndex(Math.round(track.scrollLeft / step));
  }

  // placeholder gradients (only used when there are no real photos)
  const gradients = [
    `linear-gradient(150deg, ${accent}, ${accent}bb)`,
    `linear-gradient(150deg, ${accent}cc, ${accent}80)`,
    `linear-gradient(330deg, ${accent}, ${accent}88)`,
  ];

  return (
    <div className={styles.wrap}>
      <div className={styles.track} ref={trackRef} onScroll={onScroll}>
        {slides.map((img, i) => (
          <div
            key={img.id}
            className={styles.slide}
            style={{
              background: img.url ? undefined : gradients[i % gradients.length],
            }}
            onClick={() => many && goTo(index + 1)}
          >
            {img.url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={img.url} alt={img.altText} className={styles.img} />
            ) : (
              <svg
                width="120"
                height="150"
                viewBox="0 0 64 80"
                fill="none"
                stroke="rgba(255,255,255,0.55)"
                strokeWidth="2"
              >
                <path d="M18 24 L22 12 L42 12 L46 24 Z" />
                <rect x="15" y="24" width="34" height="48" rx="5" />
                <line x1="15" y1="36" x2="49" y2="36" />
                <circle cx="32" cy="52" r="6" />
              </svg>
            )}
          </div>
        ))}
      </div>

      {many && (
        <>
          <button
            className={`${styles.arrow} ${styles.prev}`}
            onClick={() => goTo(index - 1)}
            aria-label="Previous image"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="m15 18-6-6 6-6" />
            </svg>
          </button>
          <button
            className={`${styles.arrow} ${styles.next}`}
            onClick={() => goTo(index + 1)}
            aria-label="Next image"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="m9 18 6-6-6-6" />
            </svg>
          </button>
          <div className={styles.dots}>
            {slides.map((_, i) => (
              <button
                key={i}
                className={`${styles.dot} ${i === index ? styles.dotOn : ""}`}
                onClick={() => goTo(i)}
                aria-label={`Go to image ${i + 1}`}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
