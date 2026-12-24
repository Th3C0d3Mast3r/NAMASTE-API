import { biomedicalText, clinicalText, isTranslated } from "../text/clinical.js";
import { normalizeCode } from "../text/normalize.js";
import { applyReviews, overallBand } from "./bands.js";
import { mergeRoutes, rankCandidates, tm2Pool } from "./rank.js";

export const MAX_QUERY = 500;
const POOL = 60;

export class QueryError extends Error {
  name = "QueryError"; // class names are shortened in the browser build
}

const summary = (t) => ({
  system: t.system, code: t.code, nationalCode: t.nationalCode, term: t.term,
  termNative: t.termNative, text: t.text, nameEnglish: t.nameEnglish,
});

const brief = ({ key, code, title, kind, uri, parentTitle }) => ({ key, code, title, kind, uri, parentTitle });

/**
 * The one matching procedure. The offline app gives it a Neo4j store, the web app an in-memory one.
 *
 * store: resolve(input, system) → {how, terms}|null · suggest(input) → term[] · icdByCode(code) → icd|null
 *        storedMatches(term) → {TM2, BIO} · nearestIcd(vector, kind, n) → (icd & {cosine})[]
 *        nearestOfficial(vector, n) → (icd & {cosine, via})[] · nearestTerms(vector, n) → (term & {cosine})[] · titleSearch(q, kind, n) → icd[]
 */
export function createMatcher({ store, embed, settings }) {
  const vectorsFor = async (texts) => {
    const unique = [...new Set(texts)];
    const vectors = await embed(unique);
    return texts.map((t) => vectors[unique.indexOf(t)]);
  };

  async function match(rawInput, { k = 3, system = null } = {}) {
    const input = normalizeCode(rawInput);
    if (!input) throw new QueryError("q is required");
    if (input.length > MAX_QUERY) throw new QueryError("q too long");

    const found = await store.resolve(input, system);
    if (found) {
      const [term, ...others] = found.terms;
      const stored = await store.storedMatches(term);
      const TM2 = applyReviews(stored.TM2).slice(0, k);
      const BIO = applyReviews(stored.BIO).slice(0, k);
      return {
        input, resolvedBy: found.how, resolvedTerm: term, queryText: term.text, TM2, BIO,
        overall: { TM2: overallBand(TM2), BIO: overallBand(BIO) },
        sameName: others.slice(0, 8).map(summary), suggestions: [], similarTerms: [],
      };
    }

    const icd = await store.icdByCode(input);
    const source = icd?.title ?? input;
    const text = { TM2: clinicalText(source), BIO: biomedicalText(source) };
    if (!/[a-z]{2}/i.test(text.TM2)) {
      // The model only reads Latin script. Guessing from unknown characters would be noise.
      return {
        input, resolvedBy: "none", resolvedTerm: null, queryText: text.TM2, TM2: [], BIO: [],
        overall: { TM2: "REJECTED", BIO: "REJECTED" }, sameName: [],
        suggestions: (await store.suggest(input)).map(summary), similarTerms: [],
      };
    }
    const [vTm2, vBio] = await vectorsFor([text.TM2, text.BIO]);
    const nearTm2 = async (v) => (await Promise.all([store.nearestIcd(v, "TM2", POOL), store.nearestOfficial(v, POOL)])).flat();
    const [fullTm2, plainTm2, rawBio, similar, suggestions] = await Promise.all([
      nearTm2(vTm2),
      text.TM2 === text.BIO ? [] : nearTm2(vBio),
      store.nearestIcd(vBio, "BIO", POOL),
      store.nearestTerms(vTm2, 6),
      store.suggest(input),
    ]);
    const opts = { k, settings, translated: isTranslated(source) };
    const TM2 = rankCandidates(text.TM2, tm2Pool({ text: text.TM2, near: fullTm2 }, { text: text.BIO, near: plainTm2 }), "TM2", opts);
    const BIO = rankCandidates(text.BIO, rawBio, "BIO", opts);
    return {
      input, resolvedBy: icd ? "icd" : "text", resolvedTerm: null, queryText: text.TM2, TM2, BIO,
      overall: { TM2: overallBand(TM2), BIO: overallBand(BIO) },
      sameName: [],
      suggestions: suggestions.map(summary),
      similarTerms: similar.map((t) => ({ ...summary(t), cosine: t.cosine })),
    };
  }

  /** Explicit ICD-11 search: by code, by words in the title, then by meaning. */
  async function searchIcd(rawQuery, { kind = "BIO", limit = 20 } = {}) {
    const q = normalizeCode(rawQuery);
    if (!q) throw new QueryError("q is required");
    if (q.length > MAX_QUERY) throw new QueryError("q too long");
    const text = kind === "BIO" ? biomedicalText(q) : clinicalText(q);
    const byTitle = await store.titleSearch(q, kind, limit);
    if (!/[a-z]{2}/i.test(text)) return byTitle.map(brief);
    const [vector] = await embed([text]);
    const [titles, official] = await Promise.all([
      store.nearestIcd(vector, kind, POOL),
      kind === "TM2" ? store.nearestOfficial(vector, POOL) : [],
    ]);
    const byMeaning = mergeRoutes(titles, official);
    const ranked = rankCandidates(text, byMeaning, kind, { k: limit, settings });
    const seen = new Set(byTitle.map((c) => c.key));
    return [...byTitle, ...ranked.filter((c) => !seen.has(c.key))]
      .slice(0, limit)
      .map(brief);
  }

  return { match, searchIcd };
}
