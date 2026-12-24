import { normalizeCode, normalizeText } from "../text/normalize.js";

export const SYSTEMS = ["ayurveda", "siddha", "unani"];
export const NAMASTE_HEADER_HINT = ["NAMC_CODE", "NUMC_CODE"];

const COMMON = {
  code: ["NAMC_CODE", "NUMC_CODE"],
  namcId: ["NAMC_ID", "NUMC_ID"],
  defShort: ["Short_definition"],
  defLong: ["Long_definition"],
  reference: ["Reference"],
  nameEnglish: ["Name English"],
};
// The Unani names are a best guess until that sheet is available; unknown columns land in `extra`.
const FIELDS = {
  siddha: { ...COMMON, term: ["NAMC_TERM"], termNative: ["Tamil_term"] },
  ayurveda: {
    ...COMMON,
    term: ["NAMC_term_diacritical", "NAMC_term"],
    termNative: ["NAMC_term_DEVANAGARI"],
  },
  unani: {
    ...COMMON,
    term: ["NUMC_TERM", "NAMC_TERM"],
    termNative: ["Arabic_term", "Urdu_term", "NUMC_term_Arabic", "NUMC_term_Urdu"],
  },
};
const IGNORED = new Set(["sr no"]);
const TM2_CODE = /^S[K-T][0-9A-Z]{2}(?:\.[0-9A-Z]{1,2})?$/;

export function detectSystem(headers, filename = "", sheetName = "") {
  const label = `${filename} ${sheetName ?? ""}`.toLowerCase();
  const byName = SYSTEMS.find((s) => label.includes(s));
  if (byName) return byName;
  const h = new Set(headers.map(normalizeText));
  if (h.has("tamil term")) return "siddha";
  if (h.has("namc term devanagari")) return "ayurveda";
  if ([...h].some((x) => /arabic|urdu|numc/.test(x))) return "unani";
  return null;
}

/**
 * The Ayurveda sheet publishes its ICD-11 TM2 mapping inside the code cell:
 * "SR48(BD-1)" = national code BD-1, same concept as SR48;
 * "AAB-3 (SP9Y)" = national code AAB-3, filed under the broader SP9Y.
 */
export function parseNationalCode(rawCode) {
  const m = normalizeCode(rawCode).match(/^(.*?)\s*\(([^()]+)\)\s*$/);
  if (m) {
    const [outer, inner] = [m[1].trim(), m[2].trim()];
    if (TM2_CODE.test(outer)) return { nationalCode: inner, tm2Code: outer, relation: "equivalent" };
    if (TM2_CODE.test(inner)) return { nationalCode: outer, tm2Code: inner, relation: "narrower" };
  }
  return { nationalCode: normalizeCode(rawCode), tm2Code: null, relation: null };
}

const clean = (v) => {
  const s = String(v ?? "").normalize("NFC").replace(/\s+/g, " ").trim();
  return s === "-" ? "" : s;
};

/** "(a) āsyavipākaḥ (b) mukhapākaḥ" → both names. */
export function splitSynonyms(term) {
  return clean(term)
    .split(/\([a-z]\)|[/;\n]/)
    .map((s) => s.replace(/^[\s,]+|[\s,]+$/g, ""))
    .filter(Boolean);
}

/** Maps one sheet row by header name. Returns null when the row has no code. */
export function mapNamasteRow(row, system) {
  const fields = FIELDS[system];
  if (!fields) throw new Error(`Unknown NAMASTE system: ${system}`);
  const byHeader = new Map(Object.entries(row).map(([h, v]) => [normalizeText(h), [h, v]]));
  const used = new Set(IGNORED);
  const out = { system };
  for (const [field, names] of Object.entries(fields)) {
    out[field] = "";
    for (const name of names) {
      const hit = byHeader.get(normalizeText(name));
      if (!hit) continue;
      if (!out[field] && clean(hit[1])) {
        out[field] = clean(hit[1]);
        used.add(normalizeText(name));
      }
    }
  }
  out.code = normalizeCode(out.code);
  if (!out.code) return null;
  Object.assign(out, parseNationalCode(out.code));
  const synonyms = splitSynonyms(out.term);
  out.term = synonyms.join(" / ");
  out.synonyms = synonyms;
  // Some English names cite the plain disease; without one, the definition is the best English we have.
  out.text = out.nameEnglish || out.defShort || out.defLong.slice(0, 200);
  out.extra = Object.fromEntries(
    [...byHeader].filter(([k, [, v]]) => !used.has(k) && clean(v)).map(([, [h, v]]) => [h, clean(v)]),
  );
  return out;
}

/** Maps all rows; the first record wins when a code repeats. */
export function mapNamasteRows(rows, system) {
  const seen = new Set();
  const terms = [];
  const duplicates = [];
  for (const row of rows) {
    const t = mapNamasteRow(row, system);
    if (!t) continue;
    if (seen.has(t.code)) duplicates.push(`${system}:${t.code}`);
    else {
      seen.add(t.code);
      terms.push(t);
    }
  }
  return { terms, duplicates };
}
