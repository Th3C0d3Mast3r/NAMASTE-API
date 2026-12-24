import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../..");

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "export", // plain files in out/, no server
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || "", // "/repo-name" on GitHub Pages
  trailingSlash: true, // every host can serve app/index.html
  turbopack: { root },
  transpilePackages: ["@namaste/core", "@namaste/ui"],
};

export default nextConfig;
