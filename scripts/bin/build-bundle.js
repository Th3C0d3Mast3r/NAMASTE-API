// Copies the precomputed index and the browser runtime into the web app.
//   --with-model  also copies the language model (105 MB), so the site never contacts Hugging Face
import { createHash } from "node:crypto";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { config } from "@namaste/core";
import { buildIndex, indexIsCurrent } from "../src/index-data.js";
import { INDEX, MODELS, ROOT } from "../src/paths.js";

const withModel = process.argv.includes("--with-model");
const pub = path.join(ROOT, "apps/web/public");
const target = (d) => path.join(pub, d);

if (!(await indexIsCurrent())) {
  console.log("data/index is out of date, rebuilding it first…");
  await buildIndex();
}
for (const d of ["bundle", "ort", "models"]) await rm(target(d), { recursive: true, force: true });
await mkdir(target("bundle"), { recursive: true });
await mkdir(target("ort"), { recursive: true });

const hash = createHash("sha256");
for (const f of ["icd.json", "icd.vec", "terms.json", "terms.vec", "matches.json"]) {
  const data = await readFile(path.join(INDEX, f));
  hash.update(data);
  await writeFile(path.join(target("bundle"), f), data);
}
const require = createRequire(path.join(ROOT, "node_modules/@huggingface/transformers/package.json"));
const dist = path.dirname(require.resolve("onnxruntime-web"));
for (const ext of ["mjs", "wasm"]) await cp(path.join(dist, `ort-wasm-simd-threaded.asyncify.${ext}`), path.join(target("ort"), `ort.${ext}`));
if (withModel) await cp(path.join(MODELS, config.model.modelId), path.join(target("models"), config.model.modelId), { recursive: true });

const manifest = JSON.parse(await readFile(path.join(INDEX, "manifest.json"), "utf8"));
await writeFile(
  path.join(target("bundle"), "manifest.json"),
  JSON.stringify({ ...manifest, version: hash.digest("hex").slice(0, 12), localModel: withModel }),
);
console.log(`Web bundle ready${withModel ? ", model included" : ". The model is fetched from Hugging Face on first use"}.`);
