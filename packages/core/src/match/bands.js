import config from "../config.json" with { type: "json" };

export const BANDS = ["CONFIRMED", "COULD_BE", "REJECTED"];
const EPS = 1e-9;

/** Three outcomes from thresholds. `scored` must be sorted best first. */
export function assignBands(scored, kind, thresholds = config.thresholds) {
  const { high, low, margin } = thresholds[kind];
  return scored.map(({ score }, i) => {
    if (score < low - EPS) return "REJECTED";
    const lead = score - (scored[1]?.score ?? -Infinity);
    return i === 0 && score >= high - EPS && lead >= margin - EPS ? "CONFIRMED" : "COULD_BE";
  });
}

/** The band that counts: a human decision beats the automatic one. */
export const effectiveBand = (c) => c.review ?? c.band;

/** Puts human-confirmed candidates first and human-rejected ones last. */
export function applyReviews(candidates) {
  const weight = (c) => (c.review === "CONFIRMED" ? 0 : c.review === "REJECTED" ? 2 : 1);
  return candidates.toSorted((a, b) => weight(a) - weight(b) || (a.rank ?? 0) - (b.rank ?? 0));
}

export const overallBand = (candidates) => (candidates.length ? effectiveBand(candidates[0]) : "REJECTED");
