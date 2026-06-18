/**
 * THE ROOT LAYOUT.
 *
 * In the App Router, `app/layout.tsx` is special: it renders ONCE and wraps
 * every page in the app. It's the only place we render <html> and <body>.
 * Whatever a route renders arrives here as `children`.
 *
 * This file is a SERVER COMPONENT. In Next's App Router, every component is
 * a Server Component by default: it runs on the server, produces HTML, and
 * ships ZERO JavaScript to the browser. That's great for content like our
 * storefront (fast, SEO-friendly). When we need interactivity (onClick,
 * useState — e.g. the cart drawer), we'll put "use client" at the top of
 * THAT component to opt it into the browser. Server by default, client on
 * purpose. (Notice there's no "use client" here — the layout is static.)
 */
import type { Metadata } from "next";
import { sans, serif } from "@/lib/fonts";
import "./globals.css";
import Header from "@/components/Header";
import { CartProvider } from "@/components/CartProvider";
import CartDrawer from "@/components/CartDrawer";

// Next reads this object to build the <head> (title, description, og tags…).
// No manual <head> juggling — it's data, and Next renders it.
export const metadata: Metadata = {
  title: "Ember — India's small-batch coffee roasters, in one place",
  description:
    "Browse beans from independent roasters across India, mix them in a single cart, and let each roaster ship you their freshest.",
};

// This tiny script runs BEFORE React and before the page paints. It reads the
// saved theme and sets data-theme on <html> immediately, so a returning
// dark-mode user never sees a white flash. dangerouslySetInnerHTML is React's
// way to inject a raw string as a script's contents — safe here because the
// string is our own static code, not user input.
const noFlashTheme = `try{var t=localStorage.getItem('ember-theme');if(t)document.documentElement.setAttribute('data-theme',t);}catch(e){}`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      data-theme="light"
      className={`${sans.variable} ${serif.variable}`}
    >
      <body suppressHydrationWarning>
        <script dangerouslySetInnerHTML={{ __html: noFlashTheme }} />
        {/* CartProvider must wrap everything that reads the cart: the Header's
            cart button, the pages, and the drawer all live inside it. */}
        <CartProvider>
          <Header />
          {children}
          <CartDrawer />
        </CartProvider>
      </body>
    </html>
  );
}
