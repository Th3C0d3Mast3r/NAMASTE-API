"use client";

const KEY = "namaste-theme";

/** Runs before the page is drawn, so a saved choice never flashes the other theme first. */
export const ThemeScript = () => (
  <script dangerouslySetInnerHTML={{ __html: `try{const t=localStorage.getItem("${KEY}");if(t)document.documentElement.dataset.theme=t}catch{}` }} />
);

export function ThemeToggle() {
  function change() {
    const root = document.documentElement;
    const now = root.dataset.theme ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    root.dataset.theme = now === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(KEY, root.dataset.theme);
    } catch {
      // private windows may refuse storage; the choice then lasts until the page closes
    }
  }
  return (
    <button type="button" className="theme-toggle" onClick={change} aria-label="Switch between light and dark" title="Light or dark">
      <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
        <circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M10 3a7 7 0 0 1 0 14z" fill="currentColor" />
      </svg>
    </button>
  );
}
