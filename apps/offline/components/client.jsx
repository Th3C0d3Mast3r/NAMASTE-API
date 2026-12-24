"use client";
import { ClientProvider } from "@namaste/ui";
import { useMemo } from "react";

export async function call(path, init) {
  let res;
  try {
    res = await fetch(path, init);
  } catch {
    throw new Error("The app is not reachable. Is the container still running?");
  }
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) {
    throw new Error(body?.error === "database unavailable" ? "Neo4j is not reachable. It may still be starting." : (body?.error ?? `HTTP ${res.status}`));
  }
  return body;
}
const post = (path, data) => call(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
const qs = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v != null && v !== "")).toString();

const client = {
  match: (q, { system } = {}) => call(`/api/match?${qs({ q, system })}`),
  matchMany: async (inputs) => (await post("/api/match", { inputs })).results,
  searchIcd: async (q, kind) => (await call(`/api/icd?${qs({ q, kind })}`)).results,
  saveDecision: (term, candidate, decision) => post("/api/review", { system: term.system, code: term.code, key: candidate.key, decision }),
  graphHref: (t) => `/graph?${qs({ system: t.system, code: t.code })}`,
};
export function OfflineClient({ baseUrl, icdVersion, children }) {
  const value = useMemo(() => ({ ...client, fhir: { baseUrl, icdVersion } }), [baseUrl, icdVersion]);
  return <ClientProvider client={value}>{children}</ClientProvider>;
}
