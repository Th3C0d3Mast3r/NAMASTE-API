"use client";
import { createContext, useContext } from "react";

/**
 * What the components need from an app:
 *   match(text) → MatchResult · matchMany(texts) → (MatchResult | {error})[] · searchIcd(text, kind) → icd[]
 *   saveDecision?(term, kind, candidate, decision) → MatchResult   only the offline app can store decisions
 *   graphHref?(term) → string · fhir → {baseUrl, icdVersion}
 */
const ClientContext = createContext(null);
export const ClientProvider = ({ client, children }) => <ClientContext value={client}>{children}</ClientContext>;
export const useClient = () => useContext(ClientContext);
