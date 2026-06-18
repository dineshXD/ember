import type { Paise } from "./types";

/**
 * Turn integer paise into a human ₹ string for display.
 *
 * Rule of the codebase: money travels and is calculated as paise (integers)
 * the whole way through. We convert to rupees ONLY here, at the display edge.
 *
 * Intl.NumberFormat is the browser's built-in, locale-aware number formatter.
 * "en-IN" gives Indian digit grouping (₹1,00,000 — note the lakh grouping),
 * and currency:"INR" prepends the ₹ symbol for us.
 */
const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0, // our prices are whole rupees → ₹650, not ₹650.00
});

export function formatPaise(paise: Paise): string {
  return inr.format(paise / 100);
}
