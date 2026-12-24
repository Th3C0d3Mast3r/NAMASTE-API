import { describe, expect, it } from "vitest";
import {
  applyReviews, assignBands, cosine, createMatcher, createMemoryStore, createTermIndex, csvCell, lexicalScore,
  nearest, norms, overallBand, parseLinearization, isMatchable, quantize, rankCandidates, resultsToCsv, unpack, withOfficial,
} from "../src/index.js";

const T = { TM2: { high: 0.8, low: 0.55, margin: 0.05 }, BIO: { high: 0.8, low: 0.55, margin: 0.05 } };
const bands = (...s) => assignBands(s.map((score) => ({ score })), "TM2", T);

describe("bands", () => {
  it.each([
    [[0.85, 0.7], ["CONFIRMED", "COULD_BE"]],
    [[0.85, 0.83], ["COULD_BE", "COULD_BE"]],
    [[0.8, 0.75], ["CONFIRMED", "COULD_BE"]],
    [[0.79, 0.6, 0.4], ["COULD_BE", "COULD_BE", "REJECTED"]],
    [[0.4], ["REJECTED"]],
    [[0.9], ["CONFIRMED"]],
    [[], []],
  ])("%j → %j", (scores, expected) => expect(bands(...scores)).toEqual(expected));
  it("lets a person overrule the threshold", () => {
    const list = [{ key: "a", band: "CONFIRMED", rank: 1, review: "REJECTED" }, { key: "b", band: "COULD_BE", rank: 2, review: "CONFIRMED" }];
    expect(applyReviews(list).map((c) => c.key)).toEqual(["b", "a"]);
    expect(overallBand(applyReviews(list))).toBe("CONFIRMED");
    expect(overallBand([])).toBe("REJECTED");
  });
});

describe("ranking", () => {
  const settings = { weights: { cos: 0.8, lex: 0.2 }, thresholds: T };
  const c = (key, title, cos) => ({ key, code: key, title, cosine: cos });
  it("uses word overlap to separate equal meanings", () => {
    const r = rankCandidates("dry cough", [c("A", "Fever", 0.8), c("B", "Dry cough", 0.8)], "TM2", { settings });
    expect(r.map((x) => x.key)).toEqual(["B", "A"]);
    expect(r[0]).toMatchObject({ band: "CONFIRMED", matchedText: "Dry cough", rank: 1 });
  });
  it("still sees the runner-up when only one result is asked for", () => {
    const r = rankCandidates("x", [c("A", "p", 1), c("B", "q", 0.99)], "TM2", { k: 1, settings: { ...settings, weights: { cos: 1, lex: 0 } } });
    expect(r).toHaveLength(1);
    expect(r[0].band).toBe("COULD_BE");
  });
  it("puts the published code first and only once", () => {
    const list = rankCandidates("fever", [c("SP51", "Fever", 0.99), c("SP5Y", "Other", 0.6)], "TM2", { settings });
    const r = withOfficial(list, { key: "SP5Y", code: "SP5Y", title: "Other" }, "narrower");
    expect(r.map((x) => [x.key, x.band, x.method])).toEqual([["SP5Y", "CONFIRMED", "official"], ["SP51", "COULD_BE", "vector"]]);
  });
  it("scores overlap, ignoring filler words and plurals", () => {
    expect(lexicalScore("Eye disorders", "Disorder of the eyes")).toBe(1);
    expect(lexicalScore("", "x")).toBe(0);
    expect(lexicalScore("மாற்ற நோய்", "மாற்ற")).toBeGreaterThan(0);
  });
});

describe("vectors", () => {
  it("keeps cosine within 0.01 after packing", () => {
    const rnd = (n) => Float32Array.from({ length: 384 }, (_, i) => Math.sin(i * n + n));
    const [a, b] = [rnd(1.3), rnd(1.31)];
    const m = quantize([a, b], 384);
    expect(Math.abs(cosine(unpack(m, 384, 0), unpack(m, 384, 1)) - cosine(a, b))).toBeLessThan(0.01);
  });
  it("returns the nearest rows in order", () => {
    const m = quantize([[1, 0], [0, 1], [1, 1]], 2);
    expect(nearest(m, norms(m, 2), 2, [1, 0], 2).map(([i]) => i)).toEqual([0, 2]);
  });
});

describe("ICD-11 parsing", () => {
  const row = (Title, Code, ChapterNo, BlockId = "", ClassKind = "Category", IsResidual = "False") => ({ Title, Code, ChapterNo, BlockId, ClassKind, IsResidual });
  const r = parseLinearization([
    row("Infections", "", "01", "", "Chapter"), row("- Gut", "", "01", "B1", "Block"), row("- - Cholera", "1A00", "01"),
    row("- - Gut, unspecified", "1A0Z", "01", "", "Category", "True"),
    row("Supplementary", "", "26", "", "Chapter"), row("- Module I", "", "26", "BlockL1-SA0", "Block"), row("- - Qi (TM1)", "SA00", "26"),
    row("- Module II", "", "26", "BlockL1-SK0", "Block"), row("- - Fever disorder (TM2)", "SP51", "26"),
    row("Functioning", "", "V", "", "Chapter"),
  ]);
  it("builds the tree and kinds", () => {
    expect(r.map((x) => [x.key, x.parentKey, x.kind])).toEqual([
      ["CH01", null, "BIO"], ["B1", "CH01", "BIO"], ["1A00", "B1", "BIO"], ["1A0Z", "B1", "BIO"], ["CH26", null, "TM1"],
      ["BlockL1-SA0", "CH26", "TM1"], ["SA00", "BlockL1-SA0", "TM1"], ["BlockL1-SK0", "CH26", "TM2"], ["SP51", "BlockL1-SK0", "TM2"],
      ["CHV", null, "OTHER"],
    ]);
  });
  it("matches only against real codes", () => expect(r.filter(isMatchable).map((x) => x.key)).toEqual(["1A00", "SP51"]));
});

const term = (o) => ({ system: "ayurveda", nationalCode: o.code, synonyms: [], termNative: "", nameEnglish: "", relation: null, extra: {}, ...o });
const terms = [
  term({ code: "EC-3.1", nameEnglish: "prodromes of jvara", text: "prodromes of jvara" }),
  term({ code: "SP51(EC-3)", nationalCode: "EC-3", synonyms: ["jvara"], term: "jvara", termNative: "ज्वरः", nameEnglish: "Fever disorder (TM2)", text: "Fever disorder (TM2)", relation: "equivalent" }),
  term({ code: "X-1", synonyms: ["jvaraḥ"], term: "jvaraḥ", text: "sub type of fever" }),
];

describe("finding NAMASTE terms", () => {
  const ix = createTermIndex(terms);
  it.each(["  ec-3\r", "SP51 (EC-3)", "Jwara", "ज्वर", "fever disorder"])("finds the fever term from %s", (q) => {
    expect(ix.resolve(q).terms[0].code).toBe("SP51(EC-3)");
  });
  it("prefers the main entry and lists the others", () => expect(ix.resolve("jvara").terms.map((t) => t.code)).toEqual(["SP51(EC-3)", "X-1"]));
  it("returns null for unknown names", () => expect(ix.resolve("zzz")).toBeNull());
});

describe("matcher", () => {
  const icd = [
    { key: "SP51", code: "SP51", title: "Fever disorder (TM2)", kind: "TM2" },
    { key: "MG26", code: "MG26", title: "Fever of other or unknown origin", kind: "BIO" },
  ];
  const v = quantize([[1, 0], [0.9, 0.1]], 2);
  const store = createMemoryStore({
    icd, icdVectors: v, terms, termVectors: quantize([[1, 0], [1, 0], [0, 1]], 2), dim: 2,
    matches: { "ayurveda:SP51(EC-3)": { TM2: [{ key: "SP51", code: "SP51", band: "CONFIRMED", rank: 1 }], BIO: [] } },
  });
  const m = createMatcher({ store, embed: async (ts) => ts.map(() => Float32Array.from([1, 0])) });
  it("answers known terms from stored matches", async () => {
    const r = await m.match("EC-3");
    expect(r).toMatchObject({ resolvedBy: "code", overall: { TM2: "CONFIRMED", BIO: "REJECTED" } });
  });
  it("matches free text by meaning, for any script", async () => {
    for (const q of ["high temperature", "x".repeat(500)]) {
      const r = await m.match(q);
      expect(r.resolvedTerm).toBeNull();
      expect(r.TM2[0]).toMatchObject({ code: "SP51", matchedText: "Fever disorder (TM2)" });
      expect(typeof r.TM2[0].score).toBe("number");
    }
  });
  it("does not guess at scripts the model cannot read", async () => {
    expect(await m.match("காய்ச்சல்")).toMatchObject({ TM2: [], BIO: [], resolvedBy: "none", overall: { BIO: "REJECTED" } });
  });
  it("never confirms a match that relied on our own translation", async () => {
    expect((await m.match("fever disorder in adults")).TM2[0].band).toBe("CONFIRMED");
    expect((await m.match("jvara in adults")).TM2[0].band).toBe("COULD_BE");
  });
  it("reaches a TM2 code through a term already filed under it", async () => {
    const filed = term({ code: "AAB-1(SP5Y)", tm2Code: "SP5Y", relation: "narrower", text: "Night chills disorder (TM2)" });
    const s = createMemoryStore({
      icd: [...icd, { key: "SP5Y", code: "SP5Y", title: "Other specified fever (TM2)", kind: "TM2", residual: true }],
      icdVectors: v, terms: [filed], termVectors: quantize([[0, 1]], 2), dim: 2,
    });
    const r = await createMatcher({ store: s, embed: async (ts) => ts.map(() => Float32Array.from([0, 1])) }).match("chills by night");
    expect(r.TM2[0]).toMatchObject({ code: "SP5Y", matchedText: "Night chills disorder (TM2)" });
  });
  it("rejects empty and oversized queries", async () => {
    await expect(m.match(" \r")).rejects.toThrow("q is required");
    await expect(m.match("x".repeat(501))).rejects.toThrow("q too long");
  });
  it("searches ICD-11 by code, title and meaning", async () => {
    expect((await m.searchIcd("mg26"))[0].code).toBe("MG26");
    expect((await m.searchIcd("unknown origin"))[0].code).toBe("MG26");
  });
});

describe("CSV", () => {
  it("quotes cells and defuses formulas", () => {
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("-1.5")).toBe("-1.5");
  });
  it("does not print a code for a rejected match", () => {
    const row = resultsToCsv([{ input: "q", result: { TM2: [{ code: "SP51", band: "REJECTED", title: "t", score: 0.1 }], BIO: [] } }]).split("\r\n")[1];
    expect(row).toContain("REJECTED");
    expect(row).not.toContain("SP51");
  });
});
