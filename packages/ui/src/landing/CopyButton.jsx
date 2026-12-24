"use client";
import { useState } from "react";

export function CopyButton({ text }) {
  const [label, setLabel] = useState("Copy");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setLabel("Copied");
    } catch {
      setLabel("Select and copy"); // clipboard access needs HTTPS or localhost
    }
    setTimeout(() => setLabel("Copy"), 1800);
  }
  return <button type="button" className="copy" onClick={copy} aria-live="polite">{label}</button>;
}
