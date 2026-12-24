import Papa from "papaparse";
import * as XLSX from "xlsx";
import { normalizeText } from "../text/normalize.js";

const HEADER_SCAN_ROWS = 10;
const cell = (v) => String(v ?? "").replace(/[\uFEFF\r]/g, "").trim();
const isBlank = (row) => row.every((c) => c === "");

function decodeText(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes); // "CSV" saved by Excel on Windows
  }
}

const startsWith = (bytes, ...head) => head.every((b, i) => bytes[i] === b);
const isZip = (b) => startsWith(b, 0x50, 0x4b);
const isOle = (b) => startsWith(b, 0xd0, 0xcf, 0x11, 0xe0);
const isUtf16 = (b) => startsWith(b, 0xff, 0xfe) || startsWith(b, 0xfe, 0xff);

/** A damaged or renamed file would otherwise be read as rows of nonsense. */
function assertReadable(bytes, filename, isSheet) {
  const workbook = isZip(bytes) || isOle(bytes);
  // Some ".xls" downloads are really HTML or text, and those are fine; zero bytes mean binary data.
  const binary = !isUtf16(bytes) && bytes.subarray(0, 4096).includes(0);
  if (isSheet ? !workbook && binary : workbook || binary) {
    throw new Error(`${filename}: this file is damaged or not really a ${isSheet ? "spreadsheet" : "text file"}`);
  }
}

function openWorkbook(bytes, filename) {
  try {
    return XLSX.read(bytes, { type: "array" });
  } catch (err) {
    const why = /password/i.test(err.message) ? "it is password-protected" : "it may be damaged";
    throw new Error(`${filename}: could not open this spreadsheet, ${why}`);
  }
}

/** The separator used most on the first filled line (Excel writes ";" in many locales). */
function guessDelimiter(text) {
  const line = text.split("\n").find((l) => l.trim()) ?? "";
  const count = (d) => line.split(d).length;
  return [",", ";", "\t", "|"].reduce((best, d) => (count(d) > count(best) ? d : best));
}

/**
 * Reads .xls/.xlsx/.csv/.tsv/.txt into trimmed strings. Blank rows are dropped;
 * `lines` holds the original 1-based row number of every row kept.
 * @param {Uint8Array} bytes
 * @param {string} filename
 * @returns {{grid: string[][], lines: number[], sheetName: string|null}}
 */
export function readGrid(bytes, filename) {
  const ext = filename.toLowerCase().split(".").pop();
  let grid;
  let sheetName = null;
  const isSheet = ext === "xls" || ext === "xlsx";
  if (isSheet || ["csv", "tsv", "txt"].includes(ext)) assertReadable(bytes, filename, isSheet);
  if (isSheet) {
    const book = openWorkbook(bytes, filename);
    sheetName = book.SheetNames[0] ?? null;
    if (!sheetName) throw new Error(`${filename} has no sheets`);
    grid = XLSX.utils.sheet_to_json(book.Sheets[sheetName], { header: 1, raw: false, defval: "" });
  } else if (ext === "csv" || ext === "tsv") {
    const text = decodeText(bytes);
    grid = Papa.parse(text, { delimiter: ext === "tsv" ? "\t" : guessDelimiter(text) }).data;
  } else if (ext === "txt") {
    grid = decodeText(bytes).split("\n").map((line) => [line]);
  } else {
    throw new Error(`${filename}: unsupported file type (use CSV, TSV, TXT, XLS or XLSX)`);
  }
  const kept = grid.map((r, i) => [Array.from(r, cell), i + 1]).filter(([r]) => !isBlank(r));
  return { grid: kept.map(([r]) => r), lines: kept.map(([, n]) => n), sheetName };
}

/** Index of the first of the first ten rows containing one of the header names, or -1. */
export function findHeaderRow(grid, headerNames) {
  const wanted = new Set(headerNames.map(normalizeText));
  return grid.slice(0, HEADER_SCAN_ROWS).findIndex((row) => row.some((c) => wanted.has(normalizeText(c))));
}

/**
 * @param {Uint8Array} bytes
 * @param {string} filename
 * @param {{headerHint?: string[]}} [opts] names that identify the header row; without them row 1 is the header
 */
export function readTable(bytes, filename, { headerHint } = {}) {
  const { grid, sheetName } = readGrid(bytes, filename);
  const at = headerHint ? findHeaderRow(grid, headerHint) : 0;
  if (at < 0) throw new Error(`${filename}: no header row containing ${headerHint.join(" or ")}`);
  const headers = grid[at] ?? [];
  const rows = grid
    .slice(at + 1)
    .map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i] ?? ""]).filter(([h]) => h)));
  return { headers: headers.filter(Boolean), rows, sheetName };
}
