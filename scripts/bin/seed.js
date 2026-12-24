// Loads data/index into Neo4j. Safe to run again: unchanged data is skipped, human reviews survive.
import { buildIndex, indexIsCurrent, readIndex } from "../src/index-data.js";
import {
  awaitIndexes, clearState, connect, countAll, ensureSchema, prune, readState, writeIcd, writeMatches, writeState, writeTerms,
} from "../src/graph.js";
import { loadIcd } from "../src/sources.js";

const SCHEMA = "1"; // raise when the graph layout changes
const started = performance.now();
const log = (msg) => console.log(`[${((performance.now() - started) / 1000).toFixed(0).padStart(3)}s] ${msg}`);

if (!(await indexIsCurrent())) {
  log("data/raw, the model or the thresholds changed: rebuilding data/index (this can take several minutes)…");
  await buildIndex({ log });
}
const index = await readIndex();
const { manifest } = index;
const hash = [SCHEMA, manifest.sourceHash, manifest.settingsHash].join(":");
const driver = connect();
try {
  await driver.verifyConnectivity();
  await ensureSchema(driver, index.dim);
  if (!process.argv.includes("--force") && (await readState(driver)) === hash) {
    log("Neo4j already holds this data");
  } else {
    await clearState(driver); // a crash half-way must not look finished
    for (const s of manifest.sheets) log(`${s.system}: ${s.rows} rows → ${s.terms} terms (${s.duplicates} repeated rows)`);
    const { icd, release } = await loadIcd();
    const at = new Map(index.icd.map((r, i) => [r.key, i]));
    const limit = manifest.counts.icd;
    log(`ICD-11 ${release}: ${icd.length} entities…`);
    await writeIcd(driver, icd, (key) => (at.get(key) < limit ? index.vector(index.icdVectors, at.get(key)) : null), release);
    log(`NAMASTE: ${index.terms.length} terms…`);
    await writeTerms(driver, index.terms, (i) => index.vector(index.termVectors, i));
    log("matches…");
    await writeMatches(driver, index.matches);
    await prune(driver, index.terms, icd);
    log("vector indexes…");
    await awaitIndexes(driver);
    await writeState(driver, hash);
  }
  log(`done: ${JSON.stringify(await countAll(driver))}`);
} finally {
  await driver.close();
}
