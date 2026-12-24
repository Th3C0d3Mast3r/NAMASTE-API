import neo4j from "neo4j-driver";

export function connect() {
  const { NEO4J_URI, NEO4J_USER = "neo4j", NEO4J_PASSWORD = "" } = process.env;
  if (!NEO4J_URI) throw new Error("NEO4J_URI is not set");
  return neo4j.driver(NEO4J_URI, neo4j.auth.basic(NEO4J_USER, NEO4J_PASSWORD), { disableLosslessIntegers: true });
}

const run = async (driver, query, params) => (await driver.executeQuery(query, params)).records.map((r) => r.toObject());

async function inBatches(rows, size, fn) {
  for (let i = 0; i < rows.length; i += size) await fn(rows.slice(i, i + size));
}

const VECTOR_INDEXES = [
  ["icd_vec", "IcdEntity"],
  ["term_vec", "NamasteTerm"],
  ["official_vec", "OfficialTerm"],
];

export async function ensureSchema(driver, dim) {
  await run(driver, "CREATE CONSTRAINT term_key IF NOT EXISTS FOR (t:NamasteTerm) REQUIRE (t.system, t.code) IS UNIQUE");
  await run(driver, "CREATE CONSTRAINT icd_key IF NOT EXISTS FOR (e:IcdEntity) REQUIRE e.key IS UNIQUE");
  await run(driver, "CREATE INDEX icd_code IF NOT EXISTS FOR (e:IcdEntity) ON (e.code)");
  const existing = await run(driver, "SHOW VECTOR INDEXES YIELD name, options RETURN name, options");
  for (const [name, label] of VECTOR_INDEXES) {
    const old = existing.find((x) => x.name === name);
    if (old && old.options.indexConfig["vector.dimensions"] !== dim) await run(driver, `DROP INDEX ${name}`);
    await run(
      driver,
      `CREATE VECTOR INDEX ${name} IF NOT EXISTS FOR (n:${label}) ON n.embedding
       OPTIONS {indexConfig: {\`vector.dimensions\`: ${Number(dim)}, \`vector.similarity_function\`: 'cosine'}}`,
    );
  }
}

/** ICD-11 tree. Embeddings go only on codes that may be offered as a match. */
export async function writeIcd(driver, icd, embeddingOf, release) {
  await inBatches(icd, 500, (rows) =>
    run(
      driver,
      `UNWIND $rows AS r MERGE (e:IcdEntity {key: r.key})
       SET e += r.props, e.embedding = r.embedding, e.release = $release`,
      {
        release,
        rows: rows.map(({ key, code, title, kind, uri, parentTitle, chapter, residual, classKind }) => ({
          key, props: { code, title, kind, uri, parentTitle, chapter, residual, classKind }, embedding: embeddingOf(key),
        })),
      },
    ),
  );
  await run(driver, "MATCH (:IcdEntity)-[r:CHILD_OF]->() DELETE r");
  await inBatches(icd.filter((r) => r.parentKey), 2000, (rows) =>
    run(
      driver,
      `UNWIND $rows AS r MATCH (c:IcdEntity {key: r.key}), (p:IcdEntity {key: r.parentKey}) MERGE (c)-[:CHILD_OF]->(p)`,
      { rows: rows.map(({ key, parentKey }) => ({ key, parentKey })) },
    ),
  );
}

export async function writeTerms(driver, terms, embeddingAt) {
  const rows = terms.map((t, i) => {
    const { extra, ...props } = t;
    return { system: t.system, code: t.code, official: Boolean(t.tm2Code && t.text), props: { ...props, extraJson: JSON.stringify(extra) }, embedding: t.text ? embeddingAt(i) : null };
  });
  await inBatches(rows, 300, (batch) =>
    run(
      driver,
      `UNWIND $rows AS r MERGE (t:NamasteTerm {system: r.system, code: r.code})
       SET t += r.props, t.embedding = r.embedding
       FOREACH (_ IN CASE WHEN r.official THEN [1] ELSE [] END | SET t:OfficialTerm)`,
      { rows: batch },
    ),
  );
}

/** Replaces automatic matches. Anything a person reviewed is left exactly as it is. */
export async function writeMatches(driver, matches) {
  const session = driver.session(); // CALL … IN TRANSACTIONS only runs in an auto-commit transaction
  try {
    await session.run(
      `MATCH (:NamasteTerm)-[m:MATCH]->() WHERE m.review IS NULL CALL (m) { DELETE m } IN TRANSACTIONS OF 5000 ROWS`,
    );
  } finally {
    await session.close();
  }
  const rows = Object.entries(matches).flatMap(([id, m]) => {
    const at = id.indexOf(":");
    return [...m.TM2, ...m.BIO].map((c) => ({
      system: id.slice(0, at), code: id.slice(at + 1), key: c.key,
      props: {
        score: c.score, cosine: c.cosine, lexical: c.lexical, band: c.band, rank: c.rank, method: c.method,
        relation: c.relation ?? null, matchedText: c.matchedText,
      },
    }));
  });
  await inBatches(rows, 2000, (batch) =>
    run(
      driver,
      `UNWIND $rows AS r
       MATCH (t:NamasteTerm {system: r.system, code: r.code}), (e:IcdEntity {key: r.key})
       MERGE (t)-[m:MATCH]->(e) SET m += r.props`,
      { rows: batch },
    ),
  );
  return rows.length;
}

/** Removes terms and codes that are no longer in the source files, unless a person reviewed them. */
export async function prune(driver, terms, icd) {
  await run(
    driver,
    `MATCH (t:NamasteTerm) WHERE NOT (t.system + ':' + t.code) IN $ids
       AND NOT EXISTS { (t)-[m:MATCH]->() WHERE m.review IS NOT NULL } DETACH DELETE t`,
    { ids: terms.map((t) => `${t.system}:${t.code}`) },
  );
  await run(
    driver,
    `MATCH (e:IcdEntity) WHERE NOT e.key IN $keys
       AND NOT EXISTS { (e)<-[m:MATCH]-() WHERE m.review IS NOT NULL } DETACH DELETE e`,
    { keys: icd.map((r) => r.key) },
  );
}

export const readState = async (driver) => (await run(driver, "MATCH (s:SeedState {id: 1}) RETURN s.hash AS hash"))[0]?.hash ?? null;
export const writeState = (driver, hash) =>
  run(driver, "MERGE (s:SeedState {id: 1}) SET s.hash = $hash, s.at = datetime()", { hash });
export const clearState = (driver) => run(driver, "MATCH (s:SeedState) DELETE s");

export async function countAll(driver) {
  const [row] = await run(
    driver,
    `RETURN COUNT { (:NamasteTerm) } AS terms, COUNT { (:IcdEntity) } AS icd, COUNT { (:IcdEntity {kind: 'TM2'}) } AS tm2,
            COUNT { ()-[:MATCH]->() } AS matches, COUNT { ()-[:CHILD_OF]->() } AS tree`,
  );
  return row;
}

export const awaitIndexes = (driver) => run(driver, "CALL db.awaitIndexes(600)");
