import glossary from "./glossary.json" with { type: "json" };

const WORDS = new Map([
  ...Object.entries(glossary.spelling),
  ...Object.entries(glossary.terms),
  ...Object.entries(glossary.humours),
]);

// Everyday English for the same condition; longest first so "bleeding piles" beats "piles".
const PHRASES = new RegExp(
  `\\b(?:${Object.keys(glossary.phrases).sort((a, b) => b.length - a.length).join("|")})\\b`,
  "g",
);
const HUMOUR = "(?:vata|pitta|kapha|three dosha|dosha|blood)";
const HUMOUR_PHRASE = new RegExp(
  `\\s*\\b(?:(?:classified|caused|due|because|predominant)\\s+)?(?:only\\s+)?(?:under|to|by|of|in)?\\s*(?:the\\s+)?` +
    `(?:(?:increas(?:ed|ing)|aggravated|vitiated|altered|excess(?: of)?|all the|(?:vitiation|aggravation|derr?angement|increase) (?:of|in))\\s+)?\\s*${HUMOUR}` +
    `(?:\\s*(?:and|or|,)?\\s*${HUMOUR})*(?:\\s+humours?)?\\b`,
  "g",
);

function stripMarkup(value) {
  return String(value ?? "")
    .replace(/\(TM[12]\)/gi, " ")
    .replace(/[⇒→]/g, " ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .trim();
}

/** Text compared with ICD-11 titles: "(TM2)" removed, Sanskrit/Siddha words put into English. */
export function clinicalText(value) {
  return stripMarkup(value)
    .toLowerCase()
    .replace(/[\p{L}\p{M}]+/gu, (w) => WORDS.get(w) ?? w)
    .replace(PHRASES, (p) => glossary.phrases[p])
    .replace(/\s+/g, " ")
    .replace(/^[-\s]+$/, "")
    .trim();
}

const DISEASE_WORDS = new Set(Object.keys(glossary.terms));

/** True when the English only exists because our own word list translated a disease name. */
export function isTranslated(value) {
  return (stripMarkup(value).toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? []).some((w) => DISEASE_WORDS.has(w));
}

/** Biomedical ICD-11 knows nothing about humours, so "…due to vata" is removed for that side. */
export function biomedicalText(value) {
  const text = clinicalText(value);
  const stripped = text
    .replace(HUMOUR_PHRASE, " ")
    .replace(/\(\s*\)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return /\p{L}{3}/u.test(stripped) ? stripped : text;
}

/** ICD title as shown to the model. */
export function titleText(title) {
  return stripMarkup(title).toLowerCase();
}
