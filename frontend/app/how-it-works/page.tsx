/**
 * How it works → route "/how-it-works". A SERVER COMPONENT with an accordion
 * and ZERO JavaScript.
 *
 * The accordion uses the native HTML <details>/<summary> elements: the browser
 * gives you expand/collapse, keyboard support, and screen-reader semantics for
 * free. You COULD build this with "use client" + useState, but you'd be
 * re-implementing a button the browser already ships — more code, less
 * accessible, and it would ship JS for something static. Lesson: reach for the
 * platform first; add React state only when the platform can't do it.
 */
import styles from "./page.module.css";

const STEPS = [
  {
    n: "01",
    t: "Browse across roasters",
    d: "Discover beans from independent Indian roasters all in one place — or dive straight into a roaster you already love.",
  },
  {
    n: "02",
    t: "Mix one cart",
    d: "Add beans from as many roasters as you like to a single bag, and check out just once.",
  },
  {
    n: "03",
    t: "Each roaster ships fresh",
    d: "Behind the scenes your order splits per roaster, so every one ships their own coffee freshly roasted, straight to you.",
  },
];

const FAQS = [
  {
    q: "I only drink instant — is this very different?",
    a: "Yes, in a good way. These are whole roasted beans you brew, where the grounds are then discarded — not powder that dissolves. It tastes fresher and far more complex. If you're starting out, pick a medium roast and brew it through a simple filter.",
  },
  {
    q: "Which grind should I choose?",
    a: "Match it to how you brew: Espresso (fine) for a machine, Moka pot (medium-fine) for a stovetop pot, Filter (medium) for pour-over or drip, or Whole bean if you grind at home. Tell us your method on the product page and we grind to suit.",
  },
  {
    q: "Why did my order arrive in separate parcels?",
    a: "Ember is a marketplace of independent roasters. When you mix beans from more than one, each roaster ships their own coffee fresh from their roastery — so you get separate parcels, and shipping is worked out per roaster.",
  },
  {
    q: "How fresh is the coffee?",
    a: "Roasters here work in small batches and ship soon after roasting, so beans reach you days — not months — off the roast. That freshness is the whole point of buying from small roasters.",
  },
  {
    q: "I'm new and don't know what to pick.",
    a: "Start in 'Most loved', choose a medium roast (balanced and crowd-pleasing), pick the grind that matches your brewer, and grab a 250g bag to try. From there you can explore lighter roasts (fruity, bright) or darker ones (bold, smoky).",
  },
];

export default function HowItWorksPage() {
  return (
    <main className="wrap">
      <section className={styles.hero}>
        <p className={styles.eyebrow}>How Ember works</p>
        <h1 className={styles.title}>
          One bag. Many roasters. Fresh from each.
        </h1>
        <p className={styles.lede}>
          Ember brings India&apos;s small-batch coffee roasters together in one
          place — so you can discover and mix great coffee without juggling a
          dozen websites.
        </p>
      </section>

      <section className={styles.steps}>
        {STEPS.map((s) => (
          <div key={s.n} className={styles.step}>
            <div className={styles.num}>{s.n}</div>
            <h3 className={styles.stepTitle}>{s.t}</h3>
            <p className={styles.stepText}>{s.d}</p>
          </div>
        ))}
      </section>

      <section className={styles.faq}>
        <div className={styles.faqLeft}>
          <h2 className={styles.faqHead}>Questions, answered</h2>
          <p className={styles.faqSub}>
            Everything a first-timer tends to ask before their first bag.
          </p>
        </div>
        <div className={styles.faqList}>
          {FAQS.map((f) => (
            // <details> is the disclosure container; <summary> is the clickable
            // row. Clicking toggles the `open` attribute — no JS from us.
            <details key={f.q} className={styles.item}>
              <summary className={styles.summary}>
                {f.q}
                <svg
                  className={styles.chev}
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="m6 9 6 6 6-6" />
                </svg>
              </summary>
              <p className={styles.answer}>{f.a}</p>
            </details>
          ))}
        </div>
      </section>
    </main>
  );
}
