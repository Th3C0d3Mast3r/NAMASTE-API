import { applyReviews } from "@namaste/core";
import { query } from "./neo4j.js";

/** Every term with its matches, as the exporters expect them. */
export async function exportRows(system, run = query) {
  const rows = await run(
    `MATCH (t:NamasteTerm) WHERE $system IS NULL OR t.system = $system
     OPTIONAL MATCH (t)-[m:MATCH]->(e:IcdEntity)
     WITH t, collect(CASE WHEN m IS NULL THEN null ELSE
       {key: e.key, code: e.code, title: e.title, kind: e.kind, score: m.score, band: m.band, rank: m.rank,
        method: m.method, relation: m.relation, review: m.review} END) AS all
     RETURN t {.system, .code, .term, .termNative, .nameEnglish, .defShort, .defLong} AS term, all ORDER BY t.system, t.code`,
    { system },
  );
  const side = (all, kind) => applyReviews(all.filter((c) => c.kind === kind));
  return rows.map(({ term, all }) => ({ term, TM2: side(all, "TM2"), BIO: side(all, "BIO") }));
}

export async function icdVersion(run = query) {
  const [row] = await run("MATCH (e:IcdEntity) RETURN e.release AS release LIMIT 1");
  return row?.release ?? "unknown";
}

/** Canonical base for the FHIR resources; set FHIR_BASE_URL to a domain you control before publishing. */
export const fhirBase = () => (process.env.FHIR_BASE_URL || "http://localhost:3000/fhir").replace(/\/+$/, "");
export const today = () => new Date().toISOString().slice(0, 10);
