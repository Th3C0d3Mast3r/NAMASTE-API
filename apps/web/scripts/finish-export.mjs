// Runs after `next build`: tells the service worker which files make up this build.
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const out = path.join(import.meta.dirname, "../out");
const files = (await readdir(path.join(out, "_next/static"), { recursive: true, withFileTypes: true }))
  .filter((f) => f.isFile())
  .map((f) => path.relative(out, path.join(f.parentPath, f.name)).replaceAll("\\", "/"))
  .sort();
const sw = path.join(out, "sw.js");
const code = await readFile(sw, "utf8");
if (!code.includes("[]; /* build files */")) throw new Error("sw.js has no place for the file list");
await writeFile(sw, code.replace("[]; /* build files */", `${JSON.stringify(files)};`));
await writeFile(path.join(out, ".nojekyll"), ""); // GitHub Pages skips _next/ without this
console.log(`Offline copy: ${files.length} files listed`);
