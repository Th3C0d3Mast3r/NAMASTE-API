import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  biomedicalText, clinicalText, config, createMemoryStore, hydrateMatches, isMatchable, isTranslated, quantize,
  rankCandidates, tm2Pool, titleText, unpack, withOfficial,
} from "@namaste/core";
import { INDEX, MODELS } from "./paths.js";
import { loadIcd, loadNamaste, sourceHash } from "./sources.js";

export const STORED = 3; // matches kept per term and side
const FILES = ["icd.json", "terms.json", "matches.json", "icd.vec", "terms.vec"];

async function readManifest() {
  try {
    return JSON.parse(await readFile(path.join(INDEX, "manifest.json"), "utf8"));
  } catch {
    return null;
  }
}

const settingsHash = () => createHash("sha256").update(JSON.stringify([config.weights, config.thresholds])).digest("hex");

/** Is data/index built from exactly the current raw files, model and thresholds? */
export async function indexIsCurrent() {
  const m = await readManifest();
  return Boolean(m) && m.sourceHash === (await sourceHash(config)) && m.settingsHash === settingsHash();
}

const slimIcd = (r) => ({
  key: r.key, code: r.code, title: r.title, kind: r.kind, uri: r.uri, parentTitle: r.parentTitle,
  ...(r.residual ? { residual: true } : {}),
});
const slimTerm = (t) => ({
  system: t.system, code: t.code, nationalCode: t.nationalCode, term: t.term, termNative: t.termNative, synonyms: t.synonyms,
  nameEnglish: t.nameEnglish, defShort: t.defShort, defLong: t.defLong, text: t.text, tm2Code: t.tm2Code, relation: t.relation,
  extra: t.extra["Primary Index Related"] ? { "Primary Index Related": t.extra["Primary Index Related"] } : {},
});
// Titles are looked up in icd.json by key (hydrateMatches in core).
const slimMatch = ({ key, title, score, cosine, lexical, band, rank, method, relation, matchedText }) => ({
  key, band, rank, method,
  ...(relation ? { relation } : {}),
  ...(matchedText !== title ? { via: matchedText } : {}),
  score: +score.toFixed(4),
  cosine: cosine == null ? null : +cosine.toFixed(4),
  lexical: lexical == null ? null : +lexical.toFixed(4),
});

/** Embeds texts, remembering results on disk so only new wording costs time. */
export async function embedCached(createEmbedder, texts, log = console.log) {
  const { dim, modelId, dtype } = config.model;
  const stem = path.join(MODELS, `.vectors-${modelId.replace(/\W+/g, "-")}-${dtype}`);
  let known = [];
  let packed = new Int8Array();
  try {
    known = JSON.parse(await readFile(`${stem}.json`, "utf8"));
    packed = new Int8Array(await readFile(`${stem}.bin`));
    if (packed.length !== known.length * dim) [known, packed] = [[], new Int8Array()];
  } catch {
    // no cache yet
  }
  const at = new Map(known.map((t, i) => [t, i]));
  // Similar lengths together: less padding, much faster.
  const missing = [...new Set(texts)].filter((t) => !at.has(t)).sort((a, b) => a.length - b.length);
  if (missing.length) {
    const { embed } = await createEmbedder(config.model, { cacheDir: MODELS, allowRemote: !process.env.MODELS_OFFLINE });
    const vectors = [];
    for (let i = 0; i < missing.length; i += 1024) {
      vectors.push(...(await embed(missing.slice(i, i + 1024))));
      log(`embedding: ${Math.min(i + 1024, missing.length)}/${missing.length}`);
    }
    const next = new Int8Array(packed.length + missing.length * dim);
    next.set(packed);
    next.set(quantize(vectors, dim), packed.length);
    missing.forEach((t, i) => at.set(t, known.length + i));
    packed = next;
    await mkdir(MODELS, { recursive: true });
    await writeFile(`${stem}.bin`, packed);
    await writeFile(`${stem}.json`, JSON.stringify([...at.keys()]));
  }
  return (t) => unpack(packed, dim, at.get(t));
}

/** Embeds everything, matches every NAMASTE term and writes data/index (used by both apps). */
export async function buildIndex({ log = console.log } = {}) {
  const { createEmbedder } = await import("@namaste/core/embedder");
  const { icd, release } = await loadIcd();
  const { terms, report } = await loadNamaste();
  const byCode = new Map(icd.filter((r) => r.code).map((r) => [r.code, r]));
  const lost = terms.filter((t) => t.tm2Code && !byCode.has(t.tm2Code));
  if (lost.length) log(`warning: ${lost.length} published TM2 codes are not in ICD-11 ${release}: ${lost.slice(0, 5).map((t) => t.code)}`);

  const targets = icd.filter(isMatchable);
  const buckets = [...new Set(terms.map((t) => byCode.get(t.tm2Code)).filter((r) => r && !isMatchable(r)))];
  const dim = config.model.dim;
  const vectorOf = await embedCached(
    createEmbedder,
    [...targets.map((r) => titleText(r.title)), ...terms.flatMap((t) => [clinicalText(t.text), biomedicalText(t.text)])],
    log,
  );
  const icdVec = vectorOf;
  const termVec = vectorOf;
  const icdVectors = quantize(targets.map((r) => icdVec(titleText(r.title))), dim);
  const termVectors = quantize(terms.map((t) => termVec(clinicalText(t.text))), dim);

  const all = [...targets, ...buckets];
  const store = createMemoryStore({ icd: all, icdVectors, terms, termVectors, dim });
  const matches = {};
  const tally = { TM2: {}, BIO: {} };
  terms.forEach((t, i) => {
    let TM2 = [];
    let BIO = [];
    const text = { TM2: clinicalText(t.text), BIO: biomedicalText(t.text) };
    if (/[a-z]{2}/.test(text.TM2)) {
      const opts = { k: STORED, translated: isTranslated(t.text) };
      const near = (q) => [...store.nearestIcd(termVec(q), "TM2", 60), ...store.nearestOfficial(termVec(q), 60, i)];
      const pool = tm2Pool({ text: text.TM2, near: near(text.TM2) }, { text: text.BIO, near: text.BIO === text.TM2 ? [] : near(text.BIO) });
      TM2 = rankCandidates(text.TM2, pool, "TM2", opts);
      BIO = rankCandidates(text.BIO, store.nearestIcd(termVec(text.BIO), "BIO", 60), "BIO", opts);
    }
    TM2 = withOfficial(TM2, byCode.get(t.tm2Code) ?? null, t.relation, STORED);
    matches[`${t.system}:${t.code}`] = { TM2: TM2.map(slimMatch), BIO: BIO.map(slimMatch) };
    for (const [kind, list] of [["TM2", TM2], ["BIO", BIO]]) {
      const key = list[0]?.method === "official" ? "OFFICIAL" : (list[0]?.band ?? "REJECTED");
      tally[kind][key] = (tally[kind][key] ?? 0) + 1;
    }
  });

  await mkdir(INDEX, { recursive: true });
  const put = (name, data) => writeFile(path.join(INDEX, name), data);
  await put("icd.json", JSON.stringify(all.map(slimIcd)));
  await put("terms.json", JSON.stringify(terms.map(slimTerm)));
  await put("matches.json", JSON.stringify(matches));
  await put("icd.vec", icdVectors);
  await put("terms.vec", termVectors);
  const manifest = {
    icdRelease: release, model: config.model, sheets: report, counts: { icd: targets.length, terms: terms.length }, outcomes: tally,
    files: FILES, sourceHash: await sourceHash(config), settingsHash: settingsHash(), builtAt: new Date().toISOString(),
  };
  await put("manifest.json", JSON.stringify(manifest, null, 2) + "\n");
  return manifest;
}

/** Loads data/index with vectors unpacked on demand. */
export async function readIndex() {
  const json = async (f) => JSON.parse(await readFile(path.join(INDEX, f), "utf8"));
  const bin = async (f) => {
    const b = await readFile(path.join(INDEX, f));
    return new Int8Array(b.buffer, b.byteOffset, b.byteLength);
  };
  const [manifest, icd, terms, matches, icdVectors, termVectors] = await Promise.all([
    json("manifest.json"), json("icd.json"), json("terms.json"), json("matches.json"), bin("icd.vec"), bin("terms.vec"),
  ]);
  const { dim } = manifest.model;
  return { manifest, icd, terms, matches: hydrateMatches(matches, icd), icdVectors, termVectors, dim, vector: (m, i) => Array.from(unpack(m, dim, i)) };
}
