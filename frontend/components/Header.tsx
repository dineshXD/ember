/**
 * The site Header. It sits at the top of every page.
 *
 * This is a SERVER COMPONENT (no "use client" at the top): it's just
 * structure and links, no interactivity, so it ships zero JavaScript.
 * The two genuinely interactive controls — the theme toggle and the cart —
 * we'll turn into small Client Components in the next lesson. For now they're
 * plain buttons that render but don't do anything yet.
 *
 * Styling lives in Header.module.css (a "CSS Module"). Importing it gives us
 * a `styles` object whose keys are our class names. `styles.nav` becomes a
 * unique, auto-generated class name at build time, so these styles can NEVER
 * leak out and collide with another component's `.nav`. That scoping is the
 * whole point of CSS Modules — the opposite of the prototype's one giant
 * global stylesheet where every class name was a landmine.
 */
import Link from "next/link";
import NavLinks from "./NavLinks";
import ThemeToggle from "./ThemeToggle";
import CartButton from "./CartButton";
import styles from "./Header.module.css";
import SearchBox from "./SearchBox";

export default function Header() {
  return (
    <header className={styles.header}>
      {/* `wrap` is our GLOBAL utility (from globals.css) — centres the row and
          caps its width. `styles.nav` is this component's SCOPED class. You can
          stack a global class and a module class on the same element. */}
      <div className={`wrap ${styles.nav}`}>
        {/* Brand → home. <Link> is Next's client-side navigation: it swaps the
            page without a full reload, and prefetches the target in the
            background so it feels instant. Use it instead of <a> for internal links. */}
        <Link href="/" className={styles.brand} aria-label="Ember home">
          <span className={styles.mark}>EMBER</span>
          <span className={styles.sub}>Coffee Marketplace</span>
        </Link>

        <NavLinks />

        {/* This group gets pushed to the far right — see margin-left:auto in the CSS. */}
        <div className={styles.right}>
          <SearchBox />
          <ThemeToggle />
          <CartButton />
        </div>
      </div>
    </header>
  );
}
