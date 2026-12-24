// Rebuilds data/index from data/raw. Needed after changing a sheet, the model or the thresholds.
import { buildIndex, indexIsCurrent } from "../src/index-data.js";

if (!process.argv.includes("--force") && (await indexIsCurrent())) {
  console.log("data/index is up to date (use --force to rebuild)");
} else {
  const { counts, outcomes, sheets } = await buildIndex();
  console.log(counts, sheets, outcomes);
}
