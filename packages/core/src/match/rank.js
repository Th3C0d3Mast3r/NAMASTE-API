import { assignBands } from "./bands.js";
import { combineScore, lexicalScore } from "./score.js";
import { clinicalText, titleText } from "../text/clinical.js";
import config from "../config.json" with { type: "json" };

/**
 * Scores raw nearest neighbours, keeps the best k and gives each a band.
 * `translated`: the query relied on our glossary, so nothing may be confirmed without a person.
 */
export function rankCandidates(queryText, raw, kind, { k = 3, settings = config, translated = false } = {}) {
  const scored = raw
    .map((c) => {
      const matchedText = c.via ?? c.title;
      const lexical = lexicalScore(c.query ?? queryText, c.via ? clinicalText(c.via) : titleText(c.title));
      return { ...c, lexical, score: combineScore(c.cosine, lexical, settings.weights), matchedText };
    })
    .toSorted((a, b) => b.score - a.score || a.key.localeCompare(b.key))
    .slice(0, Math.max(k, 2)); // the runner-up decides whether the best one is ambiguous
  const bands = assignBands(scored, kind, settings.thresholds).map((b) =>
    translated && b === "CONFIRMED" ? "COULD_BE" : b,
  );
  return scored.slice(0, k).map((c, i) => ({ ...c, band: bands[i], rank: i + 1, method: "vector", review: null }));
}

/**
 * Merges the routes that lead to one TM2 code: its own title, NAMASTE terms the government already
 * filed under it (they act as extra names), and both again with "…due to vata" left out of the query.
 * The closest route wins for each code.
 */
export function mergeRoutes(...routes) {
  const best = new Map();
  for (const c of routes.flat()) {
    if (!best.has(c.key) || c.cosine > best.get(c.key).cosine) best.set(c.key, c);
  }
  return [...best.values()];
}

/** Puts the TM2 code published in the NAMASTE sheet first; nothing else may outrank it. */
export function withOfficial(candidates, official, relation, k = 3) {
  if (!official) return candidates;
  const top = {
    ...official, cosine: null, lexical: null, score: 1, band: "CONFIRMED", rank: 1,
    method: "official", relation, review: null, matchedText: official.title,
  };
  const rest = candidates
    .filter((c) => c.key !== official.key)
    .slice(0, k - 1)
    .map((c, i) => ({ ...c, rank: i + 2, band: c.band === "CONFIRMED" ? "COULD_BE" : c.band }));
  return [top, ...rest];
}

/** Leaving the humour out of the query loses information, so those matches cost a little. */
const DROPPED_HUMOUR_COST = 0.03;

/**
 * Candidate pool for TM2.
 * @param {{text: string, near: object[]}} full query as written
 * @param {{text: string, near: object[]}} plain query without humours (may be the same text)
 */
export function tm2Pool(full, plain, cost = DROPPED_HUMOUR_COST) {
  if (full.text === plain.text) return mergeRoutes(full.near);
  return mergeRoutes(full.near, plain.near.map((c) => ({ ...c, cosine: c.cosine - cost, query: plain.text })));
}
