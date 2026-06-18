"use client";
/**
 * The slide-in cart drawer. It reads the SAME cart context as the button:
 * the button calls cart.open(), this reads cart.isOpen and slides in.
 *
 * We always render the drawer and overlay; we just toggle a `.show` class.
 * Why not conditionally render (mount/unmount) instead? Because keeping it
 * mounted lets CSS animate the slide in AND out. If we unmounted it, it would
 * vanish instantly with no exit animation.
 *
 * The empty state is all there is for now. Once product pages can add items,
 * the cart context will hold them and we'll render the per-shop groups here.
 */
/**
 * Cart drawer — now renders the real cross-shop cart: lines grouped by roaster,
 * each group with its own shipping, a "ships as N orders" note when more than
 * one roaster is involved, and the grand total. All of this comes straight
 * from the derived values in CartProvider — the drawer just displays them.
 */
import Link from "next/link";
import { useCart } from "./CartProvider";
import { formatPaise } from "@/lib/money";
import styles from "./CartDrawer.module.css";

export default function CartDrawer() {
  const cart = useCart();
  const open = cart.isOpen;
  const multiShop = cart.groups.length > 1;

  return (
    <>
      <div
        className={`${styles.overlay} ${open ? styles.show : ""}`}
        onClick={cart.close}
        aria-hidden={!open}
      />
      <aside
        className={`${styles.drawer} ${open ? styles.show : ""}`}
        aria-label="Your bag"
        aria-hidden={!open}
      >
        <div className={styles.head}>
          <h2 className={styles.title}>Your bag</h2>
          <button
            className="icon-btn"
            onClick={cart.close}
            aria-label="Close cart"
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
        </div>

        <div className={styles.body}>
          {cart.lines.length === 0 ? (
            <div className={styles.empty}>
              <p className={styles.big}>Your bag is empty</p>
              <p className={styles.muted}>
                Mix beans from any roaster — fresh from each.
              </p>
              <Link
                href="/browse"
                className={styles.browse}
                onClick={cart.close}
              >
                Browse coffee
              </Link>
            </div>
          ) : (
            <>
              {multiShop && (
                <div className={styles.split}>
                  Your bag has beans from <b>{cart.groups.length} roasters</b>.
                  They&apos;ll ship as{" "}
                  <b>{cart.groups.length} separate orders</b>, each fresh from
                  its roaster.
                </div>
              )}

              {cart.groups.map((group) => (
                <div key={group.shop.id} className={styles.group}>
                  <div className={styles.groupHead}>
                    <span
                      className={styles.dot}
                      style={{ background: group.shop.accentColor }}
                    >
                      {group.shop.name[0]}
                    </span>
                    <span className={styles.gname}>{group.shop.name}</span>
                    <span className={styles.gcity}>· {group.shop.city}</span>
                  </div>

                  {group.lines.map((line) => (
                    <div key={line.key} className={styles.line}>
                      <div
                        className={styles.lineImg}
                        style={{ background: group.shop.accentColor + "24" }}
                      >
                        <svg
                          width="26"
                          height="33"
                          viewBox="0 0 64 80"
                          fill="none"
                          stroke="color-mix(in srgb, var(--ink) 34%, transparent)"
                          strokeWidth="2"
                        >
                          <path d="M18 24 L22 12 L42 12 L46 24 Z" />
                          <rect x="15" y="24" width="34" height="48" rx="5" />
                          <line x1="15" y1="36" x2="49" y2="36" />
                          <circle cx="32" cy="52" r="6" />
                        </svg>
                      </div>
                      <div className={styles.lineInfo}>
                        <div className={styles.lineName}>
                          {line.product.name}
                        </div>
                        <div className={styles.lineVar}>
                          {line.variant.grind} · {line.variant.size}
                        </div>
                        <div className={styles.lineBottom}>
                          <div className={styles.step}>
                            <button
                              onClick={() =>
                                cart.setQty(line.key, line.quantity - 1)
                              }
                              aria-label="Decrease"
                            >
                              –
                            </button>
                            <span>{line.quantity}</span>
                            <button
                              onClick={() =>
                                cart.setQty(line.key, line.quantity + 1)
                              }
                              aria-label="Increase"
                            >
                              +
                            </button>
                          </div>
                          <div className={styles.linePrice}>
                            {formatPaise(line.variant.price * line.quantity)}
                          </div>
                        </div>
                        <button
                          className={styles.remove}
                          onClick={() => cart.remove(line.key)}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}

                  <div className={styles.ship}>
                    <span>Shipping</span>
                    <span className={group.shipping === 0 ? styles.free : ""}>
                      {group.shipping === 0
                        ? `Free over ${formatPaise(group.shop.freeShippingThreshold)} ✦`
                        : formatPaise(group.shipping)}
                    </span>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>

        {cart.lines.length > 0 && (
          <div className={styles.foot}>
            <div className={styles.row}>
              <span>Subtotal</span>
              <span>{formatPaise(cart.subtotal)}</span>
            </div>
            <div className={styles.row}>
              <span>
                Shipping ({cart.groups.length}{" "}
                {multiShop ? "roasters" : "roaster"})
              </span>
              <span>
                {cart.shippingTotal === 0
                  ? "Free"
                  : formatPaise(cart.shippingTotal)}
              </span>
            </div>
            <div className={styles.totalRow}>
              <span className={styles.totalLabel}>Total</span>
              <span className={styles.totalVal}>{formatPaise(cart.total)}</span>
            </div>
            <button className="btn btn-accent" style={{ width: "100%" }}>
              Checkout · {cart.groups.length} {multiShop ? "orders" : "order"}
            </button>
          </div>
        )}
      </aside>
    </>
  );
}
