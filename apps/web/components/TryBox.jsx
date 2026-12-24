"use client";
import { APP } from "./paths.js";

/** The query goes behind "#", so it is never sent to the server that hosts this page. */
export function TryBox() {
  return (
    <form
      className="try"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        const q = new FormData(e.currentTarget).get("q").trim();
        window.location.href = q ? `${APP}#${new URLSearchParams({ q })}` : APP;
      }}
    >
      <input name="q" type="search" aria-label="NAMASTE code, term or diagnosis" placeholder="Madhumeha, EC-3, joint pain" maxLength={500} autoComplete="off" />
      <button type="submit">Find the code</button>
    </form>
  );
}
