import { effectiveBand, overallBand } from "./match/bands.js";

/** Quotes a cell and defuses spreadsheet formulas ("=…" from an uploaded file must stay text). */
export function csvCell(value) {
  let s = String(value ?? "");
  if (/^[=+\-@\t]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

const HEAD = [
  "file", "row", "input", "namaste_system", "namaste_code", "namaste_term",
  "tm2_outcome", "tm2_code", "tm2_title", "tm2_score", "tm2_method",
  "bio_outcome", "bio_code", "bio_title", "bio_score", "bio_method",
];
const side = (list) => {
  const c = list[0];
  if (!c || effectiveBand(c) === "REJECTED") return [overallBand(list), "", "", "", ""];
  return [effectiveBand(c), c.code, c.title, c.score?.toFixed(3) ?? "", c.review ? "reviewed" : c.method];
};

/** @param {{file?:string,row?:number,result?:object,error?:string,input:string}[]} items */
export function resultsToCsv(items) {
  const lines = items.map(({ file, row, input, result: r }) => {
    const t = r?.resolvedTerm;
    return [file, row, input, t?.system, t?.code, t?.term, ...side(r?.TM2 ?? []), ...side(r?.BIO ?? [])];
  });
  // The BOM makes Excel read the Sanskrit and Tamil text correctly.
  return "\uFEFF" + [HEAD, ...lines].map((l) => l.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
