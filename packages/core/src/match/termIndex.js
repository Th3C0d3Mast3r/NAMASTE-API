import { codeKey, foldTerm, normalizeText } from "../text/normalize.js";

const trigrams = (s) => {
  const p = `  ${s} `;
  return new Set(Array.from({ length: p.length - 2 }, (_, i) => p.slice(i, i + 3)));
};
const dice = (a, b) => {
  let n = 0;
  for (const g of a) if (b.has(g)) n++;
  return (2 * n) / (a.size + b.size);
};
// The sheet marks its main entry for a name; prefer it over sub-types that share the name.
const priority = (t) =>
  (t.relation === "equivalent" ? 0 : 2) + (/primary/i.test(t.extra?.["Primary Index Related"] ?? "") ? 0 : 1);

/** Finds NAMASTE terms by code or by name in any common spelling. */
export function createTermIndex(terms) {
  const byCode = new Map();
  const byName = new Map();
  const add = (map, key, t) => key && (map.get(key)?.push(t) ?? map.set(key, [t]));
  for (const t of terms) {
    for (const k of new Set([codeKey(t.code), codeKey(t.nationalCode)])) add(byCode, k, t);
    const names = [...(t.synonyms ?? []), t.termNative, normalizeText(t.nameEnglish.replace(/\(TM2\)/g, ""))];
    for (const k of new Set(names.map(foldTerm))) add(byName, k, t);
  }
  let grams = null;

  return {
    /** @returns {{how: 'code'|'name', terms: object[]}|null} */
    resolve(input, system = null) {
      const pick = (list) => list?.filter((t) => !system || t.system === system) ?? [];
      const codes = pick(byCode.get(codeKey(input)));
      if (codes.length) return { how: "code", terms: codes };
      const names = pick(byName.get(foldTerm(input)));
      if (names.length) return { how: "name", terms: names.toSorted((a, b) => priority(a) - priority(b)) };
      return null;
    },
    /** Similar spellings, for "did you mean". */
    suggest(input, n = 5) {
      const key = foldTerm(input);
      if (key.length < 4) return [];
      grams ??= [...byName].map(([k, ts]) => [trigrams(k), ts[0]]);
      const q = trigrams(key);
      const seen = new Set();
      return grams
        .map(([g, t]) => [dice(q, g), t])
        .filter(([s]) => s >= 0.55)
        .toSorted((a, b) => b[0] - a[0])
        .filter(([, t]) => !seen.has(t) && seen.add(t))
        .slice(0, n)
        .map(([, t]) => t);
    },
  };
}
