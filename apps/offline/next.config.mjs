import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  outputFileTracingRoot: path.join(here, "../.."),
  serverExternalPackages: ["neo4j-driver", "@huggingface/transformers", "onnxruntime-node"],
};

export default nextConfig;
