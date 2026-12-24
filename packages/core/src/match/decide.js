import { applyReviews, overallBand } from "./bands.js";

/**
 * Applies a person's decision to a match result without changing the original.
 * One code per side can be confirmed; confirming another releases the first.
 * @param {"CONFIRMED"|"REJECTED"|null} decision null takes the decision back
 */
export function applyDecision(result, kind, candidate, decision) {
  const at = result[kind].findIndex((c) => c.key === candidate.key);
  let list = result[kind].map((c) => {
    if (c.key === candidate.key) return { ...c, review: decision };
    return decision === "CONFIRMED" && c.review === "CONFIRMED" ? { ...c, review: null } : c;
  });
  if (at < 0 && decision) {
    const rank = Math.max(0, ...list.map((c) => c.rank)) + 1;
    list.push({
      ...candidate, score: null, cosine: null, lexical: null, band: "COULD_BE", rank, method: "manual",
      matchedText: candidate.title, review: decision,
    });
  }
  // A code picked by hand has no automatic match behind it, so undoing the pick removes it.
  list = applyReviews(list.filter((c) => c.review || c.method !== "manual"));
  return { ...result, [kind]: list, overall: { ...result.overall, [kind]: overallBand(list) } };
}
