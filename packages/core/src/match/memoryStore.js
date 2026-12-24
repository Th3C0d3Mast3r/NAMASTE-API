import { nearest, norms } from "../embed/vectors.js";
import { codeKey, normalizeText } from "../text/normalize.js";
import { createTermIndex } from "./termIndex.js";

/** Titles containing every query word (or codes starting with it), shortest title first. */
export function titleSearch(icd, q, kind, n) {
  const code = codeKey(q);
  const words = normalizeText(q).split(" ").filter(Boolean);
  return icd
    .filter((r) => r.kind === kind)
    .filter((r) => {
      if (code.length >= 3 && /\d/.test(code) && r.code.startsWith(code)) return true;
      const title = normalizeText(r.title);
      return words.length > 0 && words.every((w) => title.includes(w));
    })
    .toSorted((a, b) => a.title.length - b.title.length)
    .slice(0, n);
}

/** Adds ICD-11 details back to the compact matches in data/index. */
export function hydrateMatches(compact, icd) {
  const byKey = new Map(icd.map((r) => [r.key, r]));
  const full = (c) => {
    const { residual, ...entity } = byKey.get(c.key);
    return { ...entity, ...c, review: null, matchedText: c.via ?? entity.title };
  };
  return Object.fromEntries(
    Object.entries(compact).map(([id, m]) => [id, { TM2: m.TM2.map(full), BIO: m.BIO.map(full) }]),
  );
}

/**
 * Store over plain arrays: used by the web app and while building the index.
 * @param {{icd: object[], icdVectors: Int8Array, terms: object[], termVectors: Int8Array, dim: number,
 *          matches?: Record<string, {TM2: object[], BIO: object[]}>}} data `icd`: matchable records first
 *   (one vector each), then any "other specified" records that official mappings point to
 */
export function createMemoryStore({ icd, icdVectors, terms, termVectors, dim, matches = {} }) {
  const icdNorms = norms(icdVectors, dim);
  const termNorms = norms(termVectors, dim);
  const index = createTermIndex(terms);
  const byCode = new Map(icd.map((r) => [codeKey(r.code), r]));
  const official = terms.map((t) => (t.tm2Code && t.text ? (byCode.get(codeKey(t.tm2Code)) ?? null) : null));
  return {
    resolve: (input, system) => index.resolve(input, system),
    suggest: (input) => index.suggest(input),
    icdByCode: (code) => byCode.get(codeKey(code)) ?? null,
    storedMatches: (t) => matches[`${t.system}:${t.code}`] ?? { TM2: [], BIO: [] },
    nearestIcd: (v, kind, n) =>
      nearest(icdVectors, icdNorms, dim, v, n, (i) => icd[i].kind === kind).map(([i, c]) => ({ ...icd[i], cosine: c })),
    nearestOfficial: (v, n, skip = -1) =>
      nearest(termVectors, termNorms, dim, v, n, (i) => i !== skip && official[i] !== null).map(([i, c]) => ({
        ...official[i], cosine: c, via: terms[i].text,
      })),
    nearestTerms: (v, n) =>
      nearest(termVectors, termNorms, dim, v, n, (i) => Boolean(terms[i].text)).map(([i, c]) => ({ ...terms[i], cosine: c })),
    titleSearch: (q, kind, n) => titleSearch(icd, q, kind, n),
  };
}
