// All matching happens here, off the page's main thread. Nothing in this file sends data anywhere.
import { config, createMatcher, createMemoryStore, hydrateMatches } from "@namaste/core";

let ready = null;
const status = (s) => self.postMessage({ status: s });

async function load(base) {
  const get = async (file, version, as) => {
    const res = await fetch(`${base}/bundle/${file}?v=${version}`);
    if (!res.ok) throw new Error(`Could not load ${file} (HTTP ${res.status})`);
    return res[as]();
  };
  const manifest = await get("manifest.json", Date.now(), "json").catch(() => get("manifest.json", "", "json"));
  const v = manifest.version;
  const [icd, terms, matches, icdVec, termVec] = await Promise.all([
    get("icd.json", v, "json"), get("terms.json", v, "json"), get("matches.json", v, "json"),
    get("icd.vec", v, "arrayBuffer"), get("terms.vec", v, "arrayBuffer"),
  ]);
  const store = createMemoryStore({
    icd, terms, matches: hydrateMatches(matches, icd), dim: manifest.model.dim,
    icdVectors: new Int8Array(icdVec), termVectors: new Int8Array(termVec),
  });

  let model = null;
  const getModel = () => {
    model ??= loadModel(base, manifest).catch((err) => {
      model = null;
      status({ model: "failed" });
      console.error(err);
      throw new Error("The language model could not be loaded. Codes and exact NAMASTE names still work. Check the connection and try again.");
    });
    return model;
  };
  status({ data: "ready", release: manifest.icdRelease, terms: manifest.counts.terms });
  return createMatcher({ store, embed: async (texts) => (await getModel()).embed(texts) });
}

async function loadModel(base, manifest) {
  status({ model: "loading", percent: 0 });
  const { createEmbedder } = await import("@namaste/core/embedder");
  const embedder = await createEmbedder(config.model, {
    allowRemote: !manifest.localModel,
    // A path, not a full address: transformers.js only looks up local models that way.
    localPath: manifest.localModel ? `${new URL(base).pathname.replace(/\/$/, "")}/models/` : undefined,
    wasmPaths: { mjs: `${base}/ort/ort.mjs`, wasm: `${base}/ort/ort.wasm` },
    onProgress: (p) => {
      if (p.status === "progress" && p.file.endsWith(".onnx")) status({ model: "loading", percent: Math.floor(p.progress) });
    },
  });
  status({ model: "ready" });
  return embedder;
}

const actions = {
  match: (m, text, opts) => m.match(text, opts),
  // One bad line never fails the rest; a missing model fails the whole batch.
  matchMany: (m, texts) =>
    Promise.all(texts.map((t) => m.match(t).catch((err) => {
      if (err.name === "QueryError") return { error: err.message };
      throw err;
    }))),
  searchIcd: async (m, text, kind) => m.searchIcd(text, { kind }),
};

self.onmessage = async ({ data: { id, action, args, base } }) => {
  try {
    if (action === "load") {
      ready ??= load(base).catch((err) => {
        ready = null;
        throw err;
      });
      await ready;
      return self.postMessage({ id });
    }
    self.postMessage({ id, result: await actions[action](await ready, ...args) });
  } catch (err) {
    self.postMessage({ id, error: err.message });
  }
};
