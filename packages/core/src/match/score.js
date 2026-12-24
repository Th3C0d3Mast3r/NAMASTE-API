import { normalizeText } from "../text/normalize.js";
import config from "../config.json" with { type: "json" };

const STOP = new Set(
  "a an and by due for from in into its of on or the to with other unspecified not elsewhere classified disorder disorders disease diseases pattern caused".split(" "),
);
const stem = (t) => (/^[a-z]{4,}$/.test(t) ? t.replace(/ies$/, "y").replace(/(?<![suia])s$/, "") : t);

export function tokens(text) {
  return new Set(normalizeText(text).split(" ").filter((t) => t && !STOP.has(t)).map(stem));
}

/** Word overlap in [0,1] (Dice): extra words on either side lower it. */
export function lexicalScore(query, candidate) {
  const q = tokens(query);
  const c = tokens(candidate);
  if (!q.size || !c.size) return 0;
  let shared = 0;
  for (const t of q) if (c.has(t)) shared++;
  return (2 * shared) / (q.size + c.size);
}

export function combineScore(cos, lex, w = config.weights) {
  return w.cos * cos + w.lex * lex;
}

/** Neo4j reports cosine similarity rescaled to 0–1; undo that so every app sees the same number. */
export const cosineFromNeo4j = (s) => 2 * s - 1;
