"use client";
/**
 * Cart drawer — renders the SERVER cart (cart.shopGroups + cart.totals).
 * Quantity steppers and remove call the API via the provider, which re-syncs.
 */
import Link from "next/link";
import { useCart } from "./CartProvider";
import { formatPaise } from "@/lib/money";
import styles from "./CartDrawer.module.css";

export default function CartDrawer() {
  const cart = useCart();
  const open = cart.isOpen;
  const groups = cart.cart?.shopGroups ?? [];
  const totals = cart.cart?.totals;
  const multiShop = (totals?.shopCount ?? 0) > 1;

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

        <div
          className={styles.body}
          style={{
            opacity: cart.busy ? 0.6 : 1,
            pointerEvents: cart.busy ? "none" : "auto",
          }}
        >
          {groups.length === 0 ? (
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
                  Your bag has beans from <b>{totals!.shopCount} roasters</b>.
                  They&apos;ll ship as{" "}
                  <b>{totals!.shopCount} separate orders</b>, each fresh from
                  its roaster.
                </div>
              )}

              {groups.map((group) => (
                <div key={group.shop.slug} className={styles.group}>
                  <div className={styles.groupHead}>
                    <span
                      className={styles.dot}
                      style={{ background: group.shop.accentColor }}
                    >
                      {group.shop.name[0]}
                    </span>
                    <span className={styles.gname}>{group.shop.name}</span>
                  </div>

                  {group.items.map((item) => (
                    <div key={item.id} className={styles.line}>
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
                          {item.productName}
                        </div>
                        <div className={styles.lineVar}>
                          {item.variant.grind} · {item.variant.size}
                        </div>
                        <div className={styles.lineBottom}>
                          <div className={styles.step}>
                            <button
                              onClick={() =>
                                cart.setQty(item.id, item.quantity - 1)
                              }
                              aria-label="Decrease"
                            >
                              –
                            </button>
                            <span>{item.quantity}</span>
                            <button
                              onClick={() =>
                                cart.setQty(item.id, item.quantity + 1)
                              }
                              aria-label="Increase"
                            >
                              +
                            </button>
                          </div>
                          <div className={styles.linePrice}>
                            {formatPaise(item.lineTotal)}
                          </div>
                        </div>
                        <button
                          className={styles.remove}
                          onClick={() => cart.remove(item.id)}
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
                        ? "Free ✦"
                        : formatPaise(group.shipping)}
                    </span>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>

        {groups.length > 0 && totals && (
          <div className={styles.foot}>
            <div className={styles.row}>
              <span>Subtotal</span>
              <span>{formatPaise(totals.subtotal)}</span>
            </div>
            <div className={styles.row}>
              <span>
                Shipping ({totals.shopCount}{" "}
                {multiShop ? "roasters" : "roaster"})
              </span>
              <span>
                {totals.shipping === 0 ? "Free" : formatPaise(totals.shipping)}
              </span>
            </div>
            <div className={styles.totalRow}>
              <span className={styles.totalLabel}>Total</span>
              <span className={styles.totalVal}>
                {formatPaise(totals.total)}
              </span>
            </div>
            <button className="btn btn-accent" style={{ width: "100%" }}>
              Checkout · {totals.shopCount} {multiShop ? "orders" : "order"}
            </button>
          </div>
        )}
      </aside>
    </>
  );
}
