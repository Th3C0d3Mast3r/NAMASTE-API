import { NotFound } from "./http.js";
import { query } from "./neo4j.js";

const BAND = "coalesce(m.review, m.band)";

/** Nodes and edges around one NAMASTE term, up the ICD-11 tree. */
export async function termGraph({ system, code }, run = query) {
  const [term] = await run(
    `MATCH (t:NamasteTerm {system: $system}) WHERE t.code = $code OR t.nationalCode = $code
     RETURN t {.system, .code, .term, .text} AS t LIMIT 1`,
    { system, code },
  );
  if (!term) throw new NotFound("No such NAMASTE term");
  const rows = await run(
    `MATCH (:NamasteTerm {system: $system, code: $code})-[m:MATCH]->(e:IcdEntity)
     MATCH path = (e)-[:CHILD_OF*0..8]->(root:IcdEntity) WHERE NOT (root)-[:CHILD_OF]->()
     RETURN e.key AS key, ${BAND} AS band, m.score AS score, m.method AS method, m.rank AS rank,
            [n IN nodes(path) | n {.key, .code, .title, .kind}] AS path
     ORDER BY e.kind DESC, m.rank`,
    { system, code: term.t.code },
  );
  return {
    focus: { type: "term", ...term.t },
    matches: rows.map(({ path, ...m }) => ({ ...m, icd: path[0], ancestors: path.slice(1) })),
  };
}

/** The reverse view: which NAMASTE terms point to this ICD-11 code. */
export async function icdGraph({ key }, run = query) {
  const [icd] = await run("MATCH (e:IcdEntity {key: $key}) RETURN e {.key, .code, .title, .kind} AS e", { key });
  if (!icd) throw new NotFound("No such ICD-11 code");
  const rows = await run(
    `MATCH (t:NamasteTerm)-[m:MATCH]->(:IcdEntity {key: $key}) WHERE ${BAND} <> 'REJECTED'
     RETURN t {.system, .code, .term, .text} AS term, ${BAND} AS band, m.score AS score, m.method AS method
     ORDER BY CASE ${BAND} WHEN 'CONFIRMED' THEN 0 ELSE 1 END, m.score DESC LIMIT 200`,
    { key },
  );
  return { focus: { type: "icd", ...icd.e }, terms: rows };
}
