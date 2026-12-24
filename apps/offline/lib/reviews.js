import { NotFound } from "./http.js";
import { query } from "./neo4j.js";

/** Saves a person's decision on the graph. Confirming one code releases the previous one on that side. */
export async function saveReview({ system, code, key, decision, note = "" }, run = query) {
  const [row] = await run(
    `MATCH (t:NamasteTerm {system: $system, code: $code}), (e:IcdEntity {key: $key})
     CALL (t, e) {
       MATCH (t)-[old:MATCH {review: 'CONFIRMED'}]->(other:IcdEntity {kind: e.kind})
       WHERE $decision = 'CONFIRMED' AND other <> e
       SET old.review = null, old.reviewedAt = null, old.note = null
       WITH old WHERE old.method = 'manual' DELETE old
     }
     OPTIONAL MATCH (t)-[current:MATCH]->(:IcdEntity {kind: e.kind})
     WITH t, e, coalesce(max(current.rank), 0) + 1 AS nextRank
     MERGE (t)-[m:MATCH]->(e)
       ON CREATE SET m.method = 'manual', m.band = 'COULD_BE', m.rank = nextRank, m.matchedText = e.title
     SET m.review = $decision, m.reviewedAt = CASE WHEN $decision IS NULL THEN null ELSE datetime() END,
         m.note = CASE WHEN $note = '' THEN null ELSE $note END
     WITH m, m.method = 'manual' AND $decision IS NULL AS undone
     FOREACH (_ IN CASE WHEN undone THEN [1] ELSE [] END | DELETE m)
     RETURN undone`,
    { system, code, key, decision, note },
  );
  if (!row) throw new NotFound("No such NAMASTE term or ICD-11 code");
}

const EFFECTIVE = "coalesce(m.review, m.band)";

/** Best match per term on one side, doubtful ones first. */
export async function listReviews({ kind, band, system, done, page, size }, run = query) {
  const params = { kind, band, system, skip: page * size, size };
  const base = `
    MATCH (t:NamasteTerm)-[m:MATCH]->(e:IcdEntity {kind: $kind})
    WHERE ($system IS NULL OR t.system = $system)
    WITH t, m, e ORDER BY CASE m.review WHEN 'CONFIRMED' THEN 0 WHEN 'REJECTED' THEN 2 ELSE 1 END, m.rank
    WITH t, collect({m: m, e: e})[0] AS best, max(CASE WHEN m.review IS NULL THEN 0 ELSE 1 END) = 1 AS reviewed
    WITH t, best.m AS m, best.e AS e, reviewed
    WHERE ($band IS NULL OR ${EFFECTIVE} = $band) AND reviewed = ${done ? "true" : "false"} AND ${done ? "true" : "m.method <> 'official'"}`;
  const [rows, [{ total }]] = await Promise.all([
    run(
      `${base}
       RETURN t {.system, .code, .term, .termNative, .text} AS term, e {.key, .code, .title} AS icd,
              ${EFFECTIVE} AS band, m.score AS score, m.method AS method
       ORDER BY CASE ${EFFECTIVE} WHEN 'COULD_BE' THEN 0 WHEN 'CONFIRMED' THEN 1 ELSE 2 END, m.score DESC, t.system, t.code
       SKIP toInteger($skip) LIMIT toInteger($size)`,
      params,
    ),
    run(`${base} RETURN count(*) AS total`, params),
  ]);
  return { rows, total, page, size };
}

export async function stats(run = query) {
  const [rows, [totals], [state]] = await Promise.all([
    run(
      `MATCH (t:NamasteTerm)-[m:MATCH]->(e:IcdEntity)
       WITH t, e.kind AS kind, m ORDER BY CASE m.review WHEN 'CONFIRMED' THEN 0 WHEN 'REJECTED' THEN 2 ELSE 1 END, m.rank
       WITH t, kind, collect(m)[0] AS m
       RETURN kind, ${EFFECTIVE} AS band, count(*) AS n`,
    ),
    run(
      `RETURN COUNT { (:NamasteTerm) } AS terms, COUNT { ()-[m:MATCH]->() WHERE m.review IS NOT NULL } AS reviewed,
              COUNT { ()-[m:MATCH {method: 'official'}]->() } AS official`,
    ),
    run("MATCH (e:IcdEntity) RETURN e.release AS release LIMIT 1"),
  ]);
  const bands = { TM2: {}, BIO: {} };
  for (const r of rows) bands[r.kind][r.band] = r.n;
  return { ...totals, icdRelease: state?.release ?? null, bands };
}
