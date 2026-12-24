import path from "node:path";

export const ROOT = path.resolve(import.meta.dirname, "../..");
export const DATA = process.env.DATA_DIR || path.join(ROOT, "data");
export const RAW = path.join(DATA, "raw");
export const INDEX = path.join(DATA, "index");
export const MODELS = process.env.MODELS_DIR || path.join(ROOT, "models");
