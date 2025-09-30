import { pipeline } from "@xenova/transformers";

// Load pipeline once (like Python’s global model)
let embedder = null;

async function loadModel() {
  if (!embedder) {
    console.log("⏳ Loading PubMedBERT model...");
    embedder = await pipeline("feature-extraction", "NeuML/pubmedbert-base-embeddings");
    console.log("✅ Model loaded");
  }
  return embedder;
}

export async function embedText(text) {
  const model = await loadModel();

  // Run inference
  const output = await model(text, {
    pooling: "mean",  // like Python mean pooling
    normalize: true   // cosine similarity works better with normalized embeddings
  });

  // Convert Tensor to JS array
  return Array.from(output.data);
}

export default embedText;