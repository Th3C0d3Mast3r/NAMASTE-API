import { describe, expect, it } from "vitest";
import { buildCodeSystem, buildConceptMap } from "../src/index.js";

const opts = { baseUrl: "http://x/fhir", date: "2026-12-24", icdVersion: "2026-01" };
const term = { system: "ayurveda", code: "SP51(EC-3)", term: "jvara", termNative: "ज्वरः", nameEnglish: "Fever disorder (TM2)", defLong: "", defShort: "" };
const c = (o) => ({ code: "A", title: "a", band: "CONFIRMED", method: "vector", score: 0.9, review: null, ...o });
const eq = (cand, o = {}) => buildConceptMap([{ term, TM2: [cand], BIO: [] }], { ...opts, ...o }).group?.[0].element[0].target[0].equivalence;

describe("FHIR", () => {
  it("builds a CodeSystem", () => {
    const cs = buildCodeSystem([term], "ayurveda", opts);
    expect(cs).toMatchObject({ resourceType: "CodeSystem", count: 1, content: "complete" });
    expect(cs.concept[0]).toMatchObject({ code: "SP51(EC-3)", display: "jvara", designation: [{ language: "sa-Deva", value: "ज्वरः" }] });
  });
  it("only claims equivalence for published or human-confirmed matches", () => {
    expect(eq(c({ method: "official", relation: "equivalent" }))).toBe("equivalent");
    expect(eq(c({ method: "official", relation: "narrower" }))).toBe("wider");
    expect(eq(c({ review: "CONFIRMED", band: "COULD_BE" }))).toBe("equivalent");
    expect(eq(c({}))).toBe("relatedto");
  });
  it("leaves out doubtful and rejected matches unless asked", () => {
    expect(eq(c({ band: "COULD_BE" }))).toBeUndefined();
    expect(eq(c({ band: "COULD_BE" }), { includeCouldBe: true })).toBe("inexact");
    expect(eq(c({ review: "REJECTED" }), { includeCouldBe: true })).toBeUndefined();
  });
});
