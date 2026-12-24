import { findHeaderRow, readGrid } from "./readTable.js";
import { normalizeText } from "../text/normalize.js";

const CODE_HEADERS = ["NAMC_CODE", "namaste code", "namaste", "code", "ayush code", "numc code"];
const TEXT_HEADERS = [
  "diagnosis", "disease", "disease name", "condition", "term", "NAMC_TERM", "name", "text", "problem",
  "complaint", "chief complaint", "description", "Name English", "Short_definition", "disorder", "illness",
];
const CODES = new Set(CODE_HEADERS.map(normalizeText));
const TEXTS = TEXT_HEADERS.map(normalizeText);
const hasLetter = (s) => /\p{L}/u.test(s);

/**
 * Turns any uploaded file into things to look up. Recognised columns win; otherwise every
 * cell that contains a letter is an entry (so a headerless list of codes still works).
 * @returns {{entries: {input: string, file: string, row: number}[], columns: string[]|null}}
 */
export function extractEntries(bytes, filename) {
  const { grid, lines } = readGrid(bytes, filename);
  const at = filename.toLowerCase().endsWith(".txt") ? -1 : findHeaderRow(grid, [...CODE_HEADERS, ...TEXT_HEADERS]);
  const entries = [];
  const push = (input, row) => input && entries.push({ input, file: filename, row });

  if (at < 0) {
    grid.forEach((r, i) => r.filter(hasLetter).forEach((c) => push(c, lines[i])));
    return { entries, columns: null };
  }
  const header = grid[at].map(normalizeText);
  const codeCol = header.findIndex((h) => CODES.has(h));
  const textCol = TEXTS.map((h) => header.indexOf(h)).find((i) => i >= 0) ?? -1;
  grid.slice(at + 1).forEach((r, i) => {
    push((codeCol >= 0 && r[codeCol]) || (textCol >= 0 && r[textCol]) || "", lines[at + 1 + i]);
  });
  return { entries, columns: [codeCol, textCol].filter((i) => i >= 0).map((i) => grid[at][i]) };
}
