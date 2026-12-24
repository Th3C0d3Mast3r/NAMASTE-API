import path from "node:path";
import { createEmbedder } from "@namaste/core/embedder";

let loading = null;

/** Loads the model once. A failed load is forgotten so the next request can try again. */
export function getEmbedder() {
  loading ??= createEmbedder(undefined, {
    cacheDir: process.env.MODELS_DIR || path.resolve(process.cwd(), "../../models"),
    allowRemote: !process.env.MODELS_OFFLINE,
  }).catch((err) => {
    loading = null;
    throw err;
  });
  return loading;
}
