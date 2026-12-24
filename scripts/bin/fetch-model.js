// Downloads the language model into models/ (105 MB, once). Docker runs this while building the image.
import config from "@namaste/core/config" with { type: "json" };
import { createEmbedder } from "@namaste/core/embedder";
import { MODELS } from "../src/paths.js";

const { embed } = await createEmbedder(config.model, { cacheDir: MODELS });
const [v] = await embed(["fever"]);
if (v.length !== config.model.dim) throw new Error(`The model returned ${v.length} numbers instead of ${config.model.dim}`);
console.log(`Model ready: ${config.model.modelId}`);
