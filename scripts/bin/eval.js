// Measures matching quality and suggests thresholds.
//   node scripts/bin/eval.js                      evaluate the configured model
//   node scripts/bin/eval.js --compare            evaluate every candidate model
//   node scripts/bin/eval.js --write              also save data/eval/REPORT.md
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  biomedicalText, clinicalText, config, createMemoryStore, isMatchable, quantize, rankCandidates, titleText, tm2Pool,
} from "@namaste/core";
import { createEmbedder } from "@namaste/core/embedder";
import { readTable } from "@namaste/core/files";
import { calibrate, hitRank } from "../src/eval.js";
import { DATA, MODELS } from "../src/paths.js";
import { loadIcd, loadNamaste } from "../src/sources.js";

const CANDIDATES = [
  { modelId: "Xenova/bge-small-en-v1.5", pooling: "cls", dim: 384, dtype: "q8" },
  { modelId: "Xenova/all-MiniLM-L6-v2", pooling: "mean", dim: 384, dtype: "q8" },
  { modelId: "Xenova/SapBERT-from-PubMedBERT-fulltext", pooling: "cls", dim: 768, dtype: "q8" },
];
const WEIGHTS = [1, 0.9, 0.8, 0.7];
const HUMOUR_COST = process.env.HUMOUR_COST ? Number(process.env.HUMOUR_COST) : undefined;
const only = process.argv.find((a) => a.startsWith("--model="))?.slice(8);
const models = process.argv.includes("--compare") ? CANDIDATES : only ? CANDIDATES.filter((m) => m.modelId.includes(only)) : [config.model];

const { icd } = await loadIcd();
const { terms } = await loadNamaste();
const targets = icd.filter(isMatchable);
const byCode = new Map(icd.map((r) => [r.code, r]));

// TM2 truth is published in the Ayurveda sheet. Rows with the exact ICD title would be free points,
// so only the "narrower" ones count, and each is hidden from the index while it is being tested.
const official = terms.filter((t) => t.tm2Code && t.text);
const buckets = [...new Set(official.map((t) => byCode.get(t.tm2Code)).filter((r) => r.residual))];
const tm2 = official.flatMap((t, i) => (t.relation === "narrower" ? [{ q: t.text, accepted: [t.tm2Code], self: i }] : []));
const goldBytes = new Uint8Array(await readFile(path.join(DATA, "eval/gold-bio.csv")));
const bio = readTable(goldBytes, "gold-bio.csv").rows.map((r) => ({ q: r.query, accepted: r.accepted_icd11_codes.split(";") }));
for (const code of bio.flatMap((g) => g.accepted)) {
  if (code !== "NONE" && !byCode.has(code)) console.warn(`gold-bio.csv: ${code} is not in this ICD-11 release`);
}

/** What the thresholds in config.json do with the test set. Entries without a right answer count as wrong if confirmed. */
function bandCounts(results, ranks) {
  const confirmed = results.map((r, i) => [r[0].band, ranks[i]]).filter(([band]) => band === "CONFIRMED");
  return {
    confirmed: confirmed.length, right: confirmed.filter(([, rank]) => rank === 1).length,
    couldBe: results.filter((r) => r[0].band === "COULD_BE").length,
    rejected: results.filter((r) => r[0].band === "REJECTED").length,
  };
}

const out = [];
for (const model of models) {
  const started = performance.now();
  const { embed } = await createEmbedder(model, { cacheDir: MODELS });
  const cached = async (name, texts) => {
    const id = createHash("sha1").update(JSON.stringify([model, texts])).digest("hex").slice(0, 12);
    const file = path.join(MODELS, `.eval-${name}-${id}.bin`);
    try {
      return new Int8Array(await readFile(file));
    } catch {
      const packed = quantize(await embed(texts), model.dim);
      await writeFile(file, packed);
      return packed;
    }
  };
  const store = createMemoryStore({
    icd: [...targets, ...buckets], icdVectors: await cached("icd", targets.map((r) => titleText(r.title))),
    terms: official, termVectors: await cached("official", official.map((t) => clinicalText(t.text))), dim: model.dim,
  });
  const seconds = Math.round((performance.now() - started) / 1000);
  for (const [kind, gold, toText] of [["TM2", tm2, clinicalText], ["BIO", bio, biomedicalText]]) {
    const queries = gold.map((g) => toText(g.q));
    const qv = await embed(queries);
    const plain = gold.map((g) => biomedicalText(g.q));
    const pv = kind === "TM2" ? await embed(plain) : [];
    const pools = qv.map((v, i) => {
      if (kind === "BIO") return store.nearestIcd(v, kind, 60);
      const near = (x) => [...store.nearestIcd(x, kind, 60), ...store.nearestOfficial(x, 60, gold[i].self)];
      return tm2Pool({ text: queries[i], near: near(v) }, { text: plain[i], near: near(pv[i]) }, HUMOUR_COST);
    });
    for (const cos of WEIGHTS) {
      const settings = { weights: { cos, lex: +(1 - cos).toFixed(2) }, thresholds: config.thresholds };
      const results = pools.map((p, i) => rankCandidates(queries[i], p, kind, { k: 5, settings }));
      const ranks = results.map((r, i) => hitRank(r, gold[i].accepted));
      const real = ranks.filter((_, i) => gold[i].accepted[0] !== "NONE");
      const share = (k) => real.filter((r) => r && r <= k).length / real.length;
      const samples = results.map((r, i) => ({ score: r[0].score, second: r[1].score, correct: ranks[i] === 1 }));
      out.push({
        model: model.modelId.split("/")[1], kind, cos, n: real.length, top1: share(1), top3: share(3), top5: share(5),
        cal: calibrate(samples, { target: 0.9 }), seconds,
        inUse: bandCounts(results, ranks),
        misses: results.map((r, i) => (gold[i].accepted[0] !== "NONE" && ranks[i] !== 1 ? `${gold[i].q} → ${r[0].title} (${r[0].score.toFixed(2)})` : null)).filter(Boolean),
      });
    }
  }
}
const pct = (x) => `${(x * 100).toFixed(0)}%`;
const table = out.map((r) => ({
  model: r.model, kind: r.kind, "cos/lex": `${r.cos}/${(1 - r.cos).toFixed(1)}`, n: r.n, top1: pct(r.top1), top3: pct(r.top3), top5: pct(r.top5),
  confirm: r.cal ? `≥${r.cal.high} lead ${r.cal.margin}` : "–", precision: r.cal ? pct(r.cal.precision) : "–", confirmed: r.cal ? pct(r.cal.coverage) : "–", low: r.cal?.low ?? "–", s: r.seconds,
}));
console.table(table);
if (process.argv.includes("--misses")) for (const r of out.filter((r) => r.cos === config.weights.cos)) console.log(`\n${r.model} ${r.kind}\n  ${r.misses.join("\n  ")}`);

if (process.argv.includes("--write")) {
  const pick = (kind) => out.find((r) => r.kind === kind && r.cos === config.weights.cos && config.model.modelId.endsWith(r.model));
  await mkdir(path.join(DATA, "eval"), { recursive: true });
  const cols = Object.keys(table[0]);
  await writeFile(
    path.join(DATA, "eval/REPORT.md"),
    [
      "# Matching quality", "", `Model \`${config.model.modelId}\`, weights ${JSON.stringify(config.weights)}. Regenerate with \`npm run eval -- --write\`.`, "",
      "- **TM2**: truth is the mapping published in the Ayurveda sheet (rows filed under a broader code; each hidden from the index while tested).",
      "- **BIO**: truth is `gold-bio.csv`, drafted by the builder and **not yet checked by a clinician**.",
      "", "## With the thresholds in use", "",
      "Set in `packages/core/src/config.json`. They are stricter for BIO than the suggestion below: this test set is small and easy, and reading real matches showed many wrong ones under 0.85.", "",
      "| side | confirm from | margin | reject under | tested | confirmed | of those right | could be that | rejected |", "|---|---|---|---|---|---|---|---|---|",
      ...["TM2", "BIO"].map((k) => {
        const [t, u] = [config.thresholds[k], pick(k).inUse];
        return `| ${k} | ${t.high} | ${t.margin} | ${t.low} | ${u.confirmed + u.couldBe + u.rejected} | ${u.confirmed} | ${u.right} (${pct(u.right / (u.confirmed || 1))}) | ${u.couldBe} | ${u.rejected} |`;
      }), "",
      "## Ranking quality and suggested thresholds", "",
      "`confirm`, `precision` and `confirmed` are the loosest thresholds that keep 90% precision on this same data.", "",
      `| ${cols.join(" | ")} |`, `|${cols.map(() => "---").join("|")}|`, ...table.map((r) => `| ${cols.map((c) => r[c]).join(" | ")} |`), "",
      ...["TM2", "BIO"].flatMap((k) => [`## ${k}: best answer was not the expected one`, "", ...pick(k).misses.slice(0, 40).map((m) => `- ${m}`), ""]),
    ].join("\n"),
  );
}
