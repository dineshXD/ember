"use client";
/**
 * NavLinks — the header navigation, with the current section highlighted.
 *
 * Knowing "which page am I on" requires the current URL, which only exists in
 * the browser, so this is a Client Component using Next's usePathname() hook.
 * The Header stays a Server Component and just renders this small island.
 *
 * Each link lists the path prefixes that count as "active" — e.g. a single
 * roaster's storefront (/shop/kettle) keeps the "Roasters" tab lit.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./Header.module.css";

const LINKS = [
  { href: "/browse", label: "Browse coffee", match: ["/browse"] },
  { href: "/roasters", label: "Roasters", match: ["/roasters", "/shop"] },
  { href: "/how-it-works", label: "How it works", match: ["/how-it-works"] },
];

export default function NavLinks() {
  const pathname = usePathname();

  return (
    <nav className={styles.links}>
      {LINKS.map((link) => {
        const active = link.match.some(
          (m) => pathname === m || pathname.startsWith(m + "/"),
        );
        return (
          <Link
            key={link.href}
            href={link.href}
            className={active ? styles.on : ""}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
