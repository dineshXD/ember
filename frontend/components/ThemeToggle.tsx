"use client";
/**
 * ThemeToggle — flips the whole app between light and dark.
 *
 * "use client" on the very first line is the switch that says: this component
 * runs in the BROWSER, not the server. It has to, because it reacts to a click
 * and reads/writes localStorage — both browser-only things. A Server Component
 * (the default) can't do onClick; the moment you need an event handler or a
 * hook like useState, that file becomes a client component.
 *
 * Notice what we deliberately do NOT do: we don't store the theme in React
 * state. The single source of truth is the `data-theme` attribute on <html>.
 * CSS already reacts to it (globals.css), so flipping that one attribute
 * restyles the entire app at once. Keeping a copy in React state too would be
 * a second source of truth that can drift — and would fight the no-flash
 * script in the layout, causing "hydration mismatch" warnings. Lesson:
 * not everything needs useState. Sometimes the DOM already holds the state.
 */
export default function ThemeToggle() {
  function toggle() {
    const html = document.documentElement; // the <html> element
    const next = html.getAttribute("data-theme") === "dark" ? "light" : "dark";
    html.setAttribute("data-theme", next); // CSS + tokens react instantly
    try {
      localStorage.setItem("ember-theme", next); // remember across refreshes
    } catch {
      /* localStorage can throw in private mode — safe to ignore */
    }
  }

  return (
    <button className="icon-btn" onClick={toggle} aria-label="Toggle theme">
      {/* Both icons are always in the DOM; CSS shows the right one based on
          the current data-theme (see globals.css). No JS icon-swapping. */}
      <svg
        className="theme-sun"
        width="19"
        height="19"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <circle cx="12" cy="12" r="4.5" />
        <path d="M12 2v2M12 20v2M4 12H2M22 12h-2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19" />
      </svg>
      <svg
        className="theme-moon"
        width="19"
        height="19"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      >
        <path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8z" />
      </svg>
    </button>
  );
}
