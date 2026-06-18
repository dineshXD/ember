"use client";
/**
 * SearchBox — the header search. Clicking the icon opens an overlay input;
 * submitting navigates to /browse?q=<term>, where the page filters. We reuse
 * the URL-as-state idea: the search result is just a browse URL with a query,
 * so it's shareable and the back button works.
 */
import { useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./SearchBox.module.css";

export default function SearchBox() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const router = useRouter();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const term = q.trim();
    if (!term) return;
    router.push(`/browse?q=${encodeURIComponent(term)}`);
    setOpen(false);
    setQ("");
  }

  return (
    <>
      <button
        className="icon-btn"
        onClick={() => setOpen(true)}
        aria-label="Search"
      >
        <svg
          width="19"
          height="19"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
        </svg>
      </button>

      {open && (
        <div className={styles.overlay} onClick={() => setOpen(false)}>
          {/* stopPropagation so clicking inside the bar doesn't close it */}
          <form
            className={styles.bar}
            onClick={(e) => e.stopPropagation()}
            onSubmit={submit}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              style={{ color: "var(--stone)", flexShrink: 0 }}
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search coffees, roasters, tasting notes…"
              className={styles.input}
            />
            <button type="submit" className="btn btn-accent">
              Search
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setOpen(false)}
              aria-label="Close search"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </form>
        </div>
      )}
    </>
  );
}
