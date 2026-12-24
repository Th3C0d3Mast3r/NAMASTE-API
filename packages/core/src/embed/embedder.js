import { env, pipeline } from "@huggingface/transformers";
import config from "../config.json" with { type: "json" };

/**
 * @param {{modelId:string, pooling:string, dim:number, dtype:string}} [model]
 * @param {{cacheDir?:string, localPath?:string, allowRemote?:boolean, onProgress?:Function, device?:string,
 *   wasmPaths?:{mjs:string, wasm:string}}} [opts] wasmPaths: where the browser finds the runtime (default is a public CDN)
 */
export async function createEmbedder(model = config.model, opts = {}) {
  if (opts.cacheDir) env.cacheDir = opts.cacheDir;
  if (opts.localPath) {
    env.localModelPath = opts.localPath;
    env.allowLocalModels = true;
  }
  if (opts.wasmPaths) env.backends.onnx.wasm.wasmPaths = opts.wasmPaths;
  env.allowRemoteModels = opts.allowRemote ?? true;
  const extract = await pipeline("feature-extraction", model.modelId, {
    dtype: model.dtype,
    progress_callback: opts.onProgress,
    ...(opts.device ? { device: opts.device } : {}),
  });
  return {
    modelId: model.modelId,
    dim: model.dim,
    async embed(texts, { batchSize = 32 } = {}) {
      const out = [];
      for (let i = 0; i < texts.length; i += batchSize) {
        const t = await extract(texts.slice(i, i + batchSize), { pooling: model.pooling, normalize: true });
        for (let r = 0; r < t.dims[0]; r++) out.push(Float32Array.from(t.data.subarray(r * model.dim, (r + 1) * model.dim)));
      }
      return out;
    },
  };
}
