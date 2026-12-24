import { codeKey, cosineFromNeo4j, createTermIndex, normalizeText } from "@namaste/core";

const ICD = "{.key, .code, .title, .kind, .uri, .parentTitle}";
const TERM = `{.system, .code, .nationalCode, .term, .termNative, .synonyms, .nameEnglish, .defShort, .defLong,
  .text, .tm2Code, .relation, .extraJson}`;
const toTerm = ({ extraJson, ...t }) => ({ ...t, extra: JSON.parse(extraJson ?? "{}") });

/** Matcher store backed by the graph. `query(text, params)` returns plain objects. */
export function createNeo4jStore(query) {
  let cache = { hash: null, index: null };

  /** Name lookup needs all names in memory; reload them when a new seed has run. */
  async function terms() {
    const [state] = await query("MATCH (s:SeedState {id: 1}) RETURN s.hash AS hash");
    const hash = state?.hash ?? "unseeded";
    if (cache.hash !== hash) {
      const rows = await query(`MATCH (t:NamasteTerm) RETURN t ${TERM} AS t ORDER BY t.system, t.code`);
      cache = { hash, index: createTermIndex(rows.map((r) => toTerm(r.t))) };
    }
    return cache.index;
  }

  const nearestLabel = (index, extra) => (vector, n, kind) =>
    query(
      `CALL db.index.vector.queryNodes($index, toInteger($pool), $vector) YIELD node, score ${extra}`,
      { index, pool: n, vector: Array.from(vector), n, kind },
    );

  return {
    resolve: async (input, system) => (await terms()).resolve(input, system),
    suggest: async (input) => (await terms()).suggest(input),
    async icdByCode(code) {
      const [row] = await query(`MATCH (e:IcdEntity {code: $code}) RETURN e ${ICD} AS e`, { code: codeKey(code) });
      return row?.e ?? null;
    },
    async storedMatches({ system, code }) {
      const rows = await query(
        `MATCH (:NamasteTerm {system: $system, code: $code})-[m:MATCH]->(e:IcdEntity)
         RETURN e ${ICD} AS e, properties(m) AS m ORDER BY m.rank`,
        { system, code },
      );
      const all = rows.map(({ e, m }) => ({
        ...e, score: m.score ?? null, cosine: m.cosine ?? null, lexical: m.lexical ?? null, band: m.band, rank: m.rank,
        method: m.method, relation: m.relation ?? null, matchedText: m.matchedText ?? e.title, review: m.review ?? null,
      }));
      return { TM2: all.filter((c) => c.kind === "TM2"), BIO: all.filter((c) => c.kind === "BIO") };
    },
    async nearestIcd(vector, kind, n) {
      // One index holds both kinds and TM2 is 4% of it, so TM2 is compared exactly instead (530 codes).
      const rows =
        kind === "TM2"
          ? await query(
              `MATCH (e:IcdEntity {kind: 'TM2'}) WHERE e.embedding IS NOT NULL
               WITH e, vector.similarity.cosine(e.embedding, $vector) AS score ORDER BY score DESC LIMIT toInteger($n)
               RETURN e ${ICD} AS e, score`,
              { vector: Array.from(vector), n },
            )
          : await nearestLabel("icd_vec", `WHERE node.kind = $kind RETURN node ${ICD} AS e, score ORDER BY score DESC LIMIT toInteger($n)`)(
              vector, n + 40, kind,
            );
      return rows.slice(0, n).map(({ e, score }) => ({ ...e, cosine: cosineFromNeo4j(score) }));
    },
    async nearestOfficial(vector, n) {
      // Follow the government's own link: similar NAMASTE term → the TM2 code it is filed under.
      const rows = await nearestLabel(
        "official_vec",
        `MATCH (node)-[:MATCH {method: 'official'}]->(e:IcdEntity)
         RETURN e ${ICD} AS e, node.text AS via, score ORDER BY score DESC`,
      )(vector, n);
      return rows.map(({ e, via, score }) => ({ ...e, via, cosine: cosineFromNeo4j(score) }));
    },
    async nearestTerms(vector, n) {
      const rows = await nearestLabel("term_vec", `RETURN node ${TERM} AS t, score ORDER BY score DESC`)(vector, n);
      return rows.map(({ t, score }) => ({ ...toTerm(t), cosine: cosineFromNeo4j(score) }));
    },
    async titleSearch(q, kind, n) {
      const code = codeKey(q);
      const words = normalizeText(q).split(" ").filter(Boolean);
      const rows = await query(
        `MATCH (e:IcdEntity {kind: $kind}) WHERE e.code IS NOT NULL AND NOT e.residual
           AND (($isCode AND e.code STARTS WITH $code)
             OR (size($words) > 0 AND all(w IN $words WHERE toLower(e.title) CONTAINS w)))
         RETURN e ${ICD} AS e ORDER BY size(e.title) LIMIT toInteger($n)`,
        { kind, code, words, isCode: code.length >= 3 && /\d/.test(code), n },
      );
      return rows.map((r) => r.e);
    },
  };
}
