"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo, ThemeToggle } from "@namaste/ui/landing";
import { call } from "./client.jsx";

const PAGES = [["/search", "Search"], ["/batch", "Match files"], ["/review", "Review"], ["/graph", "Graph"], ["/export", "Export"]];

export function Nav() {
  const path = usePathname();
  const [status, setStatus] = useState("Connecting…");
  useEffect(() => {
    call("/api/stats").then(
      (s) => setStatus(s.terms ? `${s.terms.toLocaleString("en")} terms, ICD-11 ${s.icdRelease}, ${s.reviewed} reviewed` : "Neo4j is empty. Run the seed step."),
      (err) => setStatus(err.message),
    );
  }, [path]);
  return (
    <nav className="nav" aria-label="Main">
      <Link className="wordmark" href="/"><Logo size={28} /> NAMASTE to ICD-11</Link>
      <ul>
        {PAGES.map(([href, name]) => (
          <li key={href}><Link href={href} aria-current={path === href ? "page" : undefined}>{name}</Link></li>
        ))}
      </ul>
      <div className="nav-foot"><p className="status" role="status">{status}</p><ThemeToggle /></div>
    </nav>
  );
}
