import { config, createMatcher, createMemoryStore, cosine } from "@namaste/core";
import { createEmbedder } from "@namaste/core/embedder";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readIndex } from "../../../../scripts/src/index-data.js";
import { exportRows } from "../../lib/export.js";
import { icdGraph, termGraph } from "../../lib/graph.js";
import { getDriver, query } from "../../lib/neo4j.js";
import { listReviews, saveReview, stats } from "../../lib/reviews.js";
import { createNeo4jStore } from "../../lib/store.js";

let index, graph, memory, embed;
beforeAll(async () => {
  index = await readIndex();
  ({ embed } = await createEmbedder(config.model, { cacheDir: "models" }));
  graph = createMatcher({ store: createNeo4jStore(query), embed });
  memory = createMatcher({ store: createMemoryStore(index), embed });
});
afterAll(() => getDriver().close());

const brief = (list) => list.map((c) => [c.code, c.band, c.score == null ? null : Number(c.score.toFixed(2))]);

describe("graph store", () => {
  it("converts Neo4j's score back to plain cosine", async () => {
    const store = createNeo4jStore(query);
    const [v] = await embed(["fever"]);
    for (const kind of ["TM2", "BIO"]) {
      const [hit] = await store.nearestIcd(v, kind, 1);
      const at = index.icd.findIndex((r) => r.key === hit.key);
      expect(hit.cosine).toBeCloseTo(cosine(v, index.vector(index.icdVectors, at)), 2);
    }
  });
  it.each(["Madhumeha", "EC-3", "burning urination", "high blood pressure", "joint pain", "ज्वरः", "SP51", "asdkjh qwe"])(
    "gives the same answer as the web app for %s",
    async (q) => {
      const [a, b] = await Promise.all([graph.match(q), memory.match(q)]);
      expect(a.resolvedBy).toBe(b.resolvedBy);
      expect(a.overall).toEqual(b.overall);
      for (const kind of ["TM2", "BIO"]) expect(brief(a[kind])).toEqual(brief(b[kind]));
    },
  );
});

describe("reviews", () => {
  const SYSTEM = "siddha";
  const bio = async (code) => (await graph.match(code, { system: SYSTEM })).BIO;
  it("confirms, switches, adds by hand, undoes, and leaves no trace", async () => {
    const { rows } = await listReviews({ kind: "BIO", band: "COULD_BE", system: SYSTEM, done: false, page: 0, size: 1 });
    const { code } = rows[0].term;
    const before = await bio(code);
    const save = (key, decision) => saveReview({ system: SYSTEM, code, key, decision });
    await save(before[0].key, "CONFIRMED");
    expect((await bio(code))[0]).toMatchObject({ key: before[0].key, review: "CONFIRMED" });
    const used = new Set(before.map((c) => c.key));
    const other = index.icd.find((r) => r.kind === "BIO" && !used.has(r.key));
    await save(other.key, "CONFIRMED");
    const switched = await bio(code);
    expect(switched[0]).toMatchObject({ key: other.key, method: "manual", review: "CONFIRMED" });
    expect(switched.filter((c) => c.review)).toHaveLength(1);
    const row = (await exportRows(SYSTEM)).find((r) => r.term.code === code);
    expect(row.BIO[0].key).toBe(other.key);
    expect((await listReviews({ kind: "BIO", band: null, system: SYSTEM, done: true, page: 0, size: 50 })).rows.map((r) => r.term.code)).toContain(code);
    await save(other.key, null);
    expect(await bio(code)).toEqual(before);
  });
  it("refuses unknown terms", async () => {
    await expect(saveReview({ system: SYSTEM, code: "nope", key: "nope", decision: "CONFIRMED" })).rejects.toThrow(/No such/);
  });
});

it("draws both directions of the graph and counts everything", async () => {
  const s = await stats();
  expect(s.terms).toBe(index.terms.length);
  const sum = (o) => Object.values(o).reduce((a, b) => a + b, 0);
  expect(sum(s.bands.TM2)).toBeLessThanOrEqual(s.terms);
  const t = index.terms.find((x) => x.tm2Code);
  const g = await termGraph(t);
  const official = g.matches.find((m) => m.method === "official");
  expect(official.ancestors.length).toBeGreaterThan(0);
  const back = await icdGraph({ key: official.icd.key });
  expect(back.terms.some((x) => x.term.code === t.code)).toBe(true);
});
