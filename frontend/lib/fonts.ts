/**
 * Fonts, loaded the Next.js way (next/font/google).
 *
 * Why not just a <link> to Google Fonts like the prototype did?
 *  - next/font downloads the font files at BUILD time and self-hosts them
 *    from your own domain. No runtime request to Google = faster + private.
 *  - It reserves the right amount of space so text doesn't visibly jump when
 *    the font finishes loading (this jump is called "layout shift" — CLS).
 *  - It hands us a CSS variable we can wire into our design tokens.
 *
 * Each call returns an object with a `.variable` className. We'll attach
 * those classNames to <html> in app/layout.tsx, which defines the CSS
 * variables --font-serif and --font-sans on the whole document.
 */
import { Instrument_Serif, Hanken_Grotesk } from "next/font/google";

// Editorial display serif — big headings, product names, the wordmark feel.
// Instrument Serif ships ONE weight (400) but has a real italic.
export const serif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-serif",
  display: "swap", // show fallback text immediately, swap in the font when ready
});

// UI / body sans — Hanken Grotesk is a variable font, so we can ask for
// the specific weights we use across the app.
export const sans = Hanken_Grotesk({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-sans",
  display: "swap",
});
