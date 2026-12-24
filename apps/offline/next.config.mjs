import path from "node:path";
import { fileURLToPath } from "node:url";

// Native libraries the model needs. Next cannot see them because they are opened at runtime.
const native = [
  "sharp/**", "@img/**", "onnxruntime-common/**", "onnxruntime-node/package.json", "onnxruntime-node/dist/**",
  `onnxruntime-node/bin/*/${process.platform}/${process.arch}/**`,
].map((p) => `../../node_modules/${p}`);
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  outputFileTracingRoot: root,
  outputFileTracingIncludes: { "/api/**": native },
  // Mounted or copied separately; without this the image would hold the 105 MB model twice.
  outputFileTracingExcludes: { "/**": ["../../models/**", "../../data/**"] },
  turbopack: { root },
  transpilePackages: ["@namaste/core", "@namaste/ui"],
  serverExternalPackages: ["neo4j-driver", "@huggingface/transformers", "onnxruntime-node"],
};

export default nextConfig;
