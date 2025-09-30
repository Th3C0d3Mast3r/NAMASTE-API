import { processICDBatch, processNamasteBatch } from "./vectorizerHelper.js";

async function vectorizeAll() {
  let skip = 0;
  const batchSize = 10;

  console.log("🚀 Processing NAMASTE codes...");
  while (await processNamasteBatch(skip, batchSize)) {
    skip += batchSize;
    console.log(`Processed NAMASTE batch: ${skip}`);
  }

  skip = 0;
  console.log("🚀 Processing ICD codes...");
  while (await processICDBatch(skip, batchSize)) {
    skip += batchSize;
    console.log(`Processed ICD batch: ${skip}`);
  }

  console.log("🎉 All batches processed and vectors pushed to Qdrant!");
}

vectorizeAll().catch(console.error);
