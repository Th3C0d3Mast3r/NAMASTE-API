// Build-time only: downloads the official WHO ICD-11 MMS release (kept unmodified).
// Usage: node scripts/bin/fetch-icd.js [release]   e.g. 2026-01
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const release = process.argv[2] || "2026-01";
const url = `https://icdcdn.who.int/static/releasefiles/${release}/SimpleTabulation-ICD-11-MMS-en.zip`;
const dir = path.resolve(import.meta.dirname, "../../data/raw/icd11");

const res = await fetch(url);
if (!res.ok) throw new Error(`WHO answered HTTP ${res.status} for ${url}`);
const bytes = Buffer.from(await res.arrayBuffer());
if (bytes.length < 1_000_000) throw new Error(`Download is suspiciously small (${bytes.length} bytes)`);

await mkdir(dir, { recursive: true });
await writeFile(path.join(dir, "mms-en.zip"), bytes);
const sha256 = createHash("sha256").update(bytes).digest("hex");
await writeFile(
  path.join(dir, "SOURCE.json"),
  JSON.stringify({ release, url, downloadedAt: new Date().toISOString(), sha256 }, null, 2) + "\n",
);
console.log(`ICD-11 MMS ${release}: ${bytes.length} bytes, sha256 ${sha256}`);
