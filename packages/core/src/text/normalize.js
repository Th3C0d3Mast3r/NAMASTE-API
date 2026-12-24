/** Strips BOM, CR and surrounding whitespace. Keeps case. */
export function normalizeCode(value) {
  return String(value ?? "").replace(/[\uFEFF\r]/g, "").trim();
}

/** Lookup key for codes: case-insensitive, and "SR48 (BD-1)" equals "SR48(BD-1)". */
export function codeKey(value) {
  return normalizeCode(value).replace(/\s+/g, "").toUpperCase();
}

/**
 * Lowercases and removes Latin diacritics (ā → a). Only U+0300–036F is stripped:
 * Devanagari and Tamil vowel signs are combining marks too, and must survive.
 */
export function normalizeText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
}

function foldLatinWord(word) {
  const w = word
    .replace(/(?<=[aiu])h$/, "") // visarga: madhumehah → madhumeha
    .replace(/am$/, "a")
    .replace(/x/g, "ks")
    .replace(/w/g, "v")
    .replace(/aa/g, "a")
    .replace(/ee/g, "i")
    .replace(/oo/g, "u")
    .replace(/([bcdgjkpstz])h/g, "$1") // aspirates and sh/ch/zh
    .replace(/([bcdghjkmnpstv])ri/g, "$1r") // hridroga = hṛdroga
    .replace(/(.)\1+/g, "$1");
  return w.length > 3 ? w.replace(/a$/, "") : w; // Hindi drops the final a: prameh
}

/**
 * Key that makes common spellings of one Indic term equal:
 * "Madhumēhaḥ", "madhumeha" and "Madhumeh" all fold to the same string.
 */
export function foldTerm(value) {
  return normalizeText(value)
    .split(" ")
    .filter(Boolean)
    .map((w) => (/^[a-z]+$/.test(w) ? foldLatinWord(w) : w.replace(/(ः|म्|ं)$/u, "")))
    .join("");
}
