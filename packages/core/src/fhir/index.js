import { effectiveBand } from "../match/bands.js";

export const ICD11_SYSTEM = "http://id.who.int/icd/release/11/mms";
const LABEL = { ayurveda: "Ayurveda", siddha: "Siddha", unani: "Unani" };
const LANG = { ayurveda: "sa-Deva", siddha: "ta", unani: "ur" };
const cap = (s) => s[0].toUpperCase() + s.slice(1);

/** FHIR R4 CodeSystem for one NAMASTE system. */
export function buildCodeSystem(terms, system, { baseUrl, date, version = "1" }) {
  return {
    resourceType: "CodeSystem",
    id: `namaste-${system}`,
    url: `${baseUrl}/CodeSystem/namaste-${system}`,
    version,
    name: `Namaste${LABEL[system]}`,
    title: `NAMASTE ${LABEL[system]} morbidity codes`,
    status: "draft",
    experimental: true,
    date,
    description: "Built from the National AYUSH Morbidity Codes sheet. Not an official publication.",
    caseSensitive: true,
    content: "complete",
    count: terms.length,
    concept: terms.map((t) => ({
      code: t.code.replace(/\s+/g, " "),
      display: t.term || t.nameEnglish || t.defShort || t.code,
      ...(t.defLong || t.defShort || t.nameEnglish ? { definition: t.defLong || t.defShort || t.nameEnglish } : {}),
      ...(t.termNative ? { designation: [{ language: LANG[system], value: t.termNative }] } : {}),
    })),
  };
}

/** How sure we may sound in FHIR: only the published mapping or a person can say "equivalent". */
function toEquivalence(c) {
  if (c.review === "CONFIRMED") return { equivalence: "equivalent", comment: "Confirmed by a reviewer" };
  if (c.method === "official") {
    return c.relation === "narrower"
      ? { equivalence: "wider", comment: "Published in the NAMASTE sheet; the ICD-11 code is broader" }
      : { equivalence: "equivalent", comment: "Published in the NAMASTE sheet" };
  }
  const score = c.score == null ? "" : `, score ${c.score.toFixed(3)}`;
  return effectiveBand(c) === "CONFIRMED"
    ? { equivalence: "relatedto", comment: `Automatic match above threshold${score}` }
    : { equivalence: "inexact", comment: `Could be that — needs review${score}` };
}

/**
 * FHIR R4 ConceptMap NAMASTE → ICD-11.
 * @param {{term: object, TM2: object[], BIO: object[]}[]} rows
 * @param {{baseUrl: string, date: string, icdVersion: string, includeCouldBe?: boolean}} opts
 */
export function buildConceptMap(rows, { baseUrl, date, icdVersion, includeCouldBe = false }) {
  const keep = (c) => {
    const band = effectiveBand(c);
    return band === "CONFIRMED" || (includeCouldBe && band === "COULD_BE");
  };
  const groups = new Map();
  for (const { term, TM2, BIO } of rows) {
    const target = [...TM2, ...BIO].filter(keep).map((c) => ({ code: c.code, display: c.title, ...toEquivalence(c) }));
    if (!target.length) continue;
    if (!groups.has(term.system)) groups.set(term.system, []);
    groups.get(term.system).push({
      code: term.code.replace(/\s+/g, " "),
      display: term.term || term.nameEnglish || term.code,
      target,
    });
  }
  return {
    resourceType: "ConceptMap",
    id: "namaste-to-icd11",
    url: `${baseUrl}/ConceptMap/namaste-to-icd11`,
    version: "1",
    name: "NamasteToIcd11",
    title: "NAMASTE to ICD-11 (TM2 and biomedicine)",
    status: "draft",
    experimental: true,
    date,
    description: "Contains automatic matches. Have a clinician review it before clinical use.",
    ...(groups.size
      ? {
          group: [...groups].map(([system, element]) => ({
            source: `${baseUrl}/CodeSystem/namaste-${system}`,
            target: ICD11_SYSTEM,
            targetVersion: icdVersion,
            element,
          })),
        }
      : {}),
  };
}

export const systemLabel = (s) => LABEL[s] ?? cap(s);
