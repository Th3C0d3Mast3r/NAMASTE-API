import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { strFromU8, unzipSync } from "fflate";
import { detectSystem, mapNamasteRows, NAMASTE_HEADER_HINT, parseLinearization } from "@namaste/core";
import { readTable } from "@namaste/core/files";
import { RAW } from "./paths.js";

/** Reads every NAMASTE sheet in data/raw/namaste. */
export async function loadNamaste(dir = path.join(RAW, "namaste")) {
  const files = (await readdir(dir)).filter((f) => /\.(xlsx?|csv|tsv)$/i.test(f) && !f.startsWith("~$")).sort();
  if (!files.length) throw new Error(`No NAMASTE sheets in ${dir}`);
  const terms = [];
  const report = [];
  for (const file of files) {
    const table = readTable(new Uint8Array(await readFile(path.join(dir, file))), file, { headerHint: NAMASTE_HEADER_HINT });
    const system = detectSystem(table.headers, file, table.sheetName);
    if (!system) throw new Error(`${file}: cannot tell which system this is — put ayurveda, siddha or unani in the file name`);
    const mapped = mapNamasteRows(table.rows, system);
    if (report.some((r) => r.system === system)) throw new Error(`${file}: a second ${system} sheet — keep only one`);
    terms.push(...mapped.terms);
    report.push({ file, system, rows: table.rows.length, terms: mapped.terms.length, duplicates: mapped.duplicates.length });
  }
  return { terms, report };
}

/** Reads WHO's zip. Extension and functioning codes (X, V) are left out: they are not diagnoses. */
export async function loadIcd(dir = path.join(RAW, "icd11")) {
  const { release } = JSON.parse(await readFile(path.join(dir, "SOURCE.json"), "utf8"));
  const zip = unzipSync(new Uint8Array(await readFile(path.join(dir, "mms-en.zip"))), { filter: (f) => /MMS-en\.txt$/.test(f.name) });
  const [bytes] = Object.values(zip);
  if (!bytes) throw new Error("mms-en.zip does not contain the ICD-11 MMS text table");
  const [head, ...lines] = strFromU8(bytes).replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean);
  const cols = head.split("\t").map((c) => c.replace(/^"|"$/g, ""));
  // The file quotes cells containing quotes, as in """word""".
  const unquote = (s = "") => (/^".*"$/s.test(s) ? s.slice(1, -1).replaceAll('""', '"') : s);
  const rows = lines.map((l) => {
    const cells = l.split("\t");
    return Object.fromEntries(cols.map((c, i) => [c, unquote(cells[i])]));
  });
  const icd = parseLinearization(rows).filter((r) => r.kind !== "OTHER");
  if (!icd.some((r) => r.kind === "TM2")) throw new Error("This ICD-11 release has no TM2 module (needs 2025-01 or later)");
  return { icd, release };
}

/** Changes whenever anything that affects the precomputed index changes. */
export async function sourceHash(config, extra = "") {
  const hash = createHash("sha256").update(JSON.stringify(config.model)).update(extra);
  for (const sub of ["namaste", "icd11"]) {
    const dir = path.join(RAW, sub);
    for (const f of (await readdir(dir)).sort()) {
      if (/\.(xlsx?|csv|tsv|zip)$/i.test(f) && !f.startsWith("~$")) hash.update(f).update(await readFile(path.join(dir, f)));
    }
  }
  return hash.digest("hex");
}
