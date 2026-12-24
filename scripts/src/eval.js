/** Rank (1-based) of the first accepted code, or 0. A child of an accepted code counts as a hit. */
export function hitRank(results, accepted) {
  const ok = (code) => accepted.some((a) => code === a || code.startsWith(a.includes(".") ? a : `${a}.`));
  return results.findIndex((r) => ok(r.code)) + 1;
}

/**
 * Picks the confirm threshold: the most samples confirmed while at least `target` of them are right.
 * `low` is the highest cut that loses at most 5% of queries whose best answer was right.
 * @param {{score:number, second:number, correct:boolean}[]} samples
 */
export function calibrate(samples, { target = 0.9 } = {}) {
  const steps = (from, to, by) => Array.from({ length: Math.round((to - from) / by) + 1 }, (_, i) => +(from + i * by).toFixed(3));
  let best = null;
  for (const margin of [0, 0.01, 0.02, 0.03, 0.05, 0.08]) {
    for (const high of steps(0.4, 0.98, 0.01)) {
      const taken = samples.filter((s) => s.score >= high && s.score - s.second >= margin);
      if (!taken.length) continue;
      const precision = taken.filter((s) => s.correct).length / taken.length;
      if (precision < target) continue;
      const coverage = taken.length / samples.length;
      if (!best || coverage > best.coverage + 1e-9) best = { high, margin, precision, coverage };
    }
  }
  const right = samples.filter((s) => s.correct).map((s) => s.score).sort((a, b) => a - b);
  const low = Math.floor((right[Math.floor(right.length * 0.05)] ?? 0.5) * 100) / 100;
  return best && { ...best, low: Math.min(low, best.high) };
}
