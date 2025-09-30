// embedder.js
import { pipeline } from "@xenova/transformers";

let embedder=null;

/**
 * Lazy loads PubMedBERT embedder once and caches it
 */
async function loadModel(){
  if(!embedder){
    console.log("⏳ Loading PubMedBERT model...");
    embedder=await pipeline('feature-extraction', 'Xenova/bert-base-uncased', { revision: 'default' });
    console.log("✅ PubMedBERT model loaded successfully");
  }
  return embedder;
}

/**
 * Generates embeddings for given text using PubMedBERT
 * @param {string} text - Input text to embed
 * @returns {Promise<number[]>} Vector embedding (Float32Array converted to JS array)
 */
export async function embedText(text){
  if(!text||typeof text!=="string"){
    text="##NA##"
  }

  const model=await loadModel();
  console.log(model);
  try{
    const tensor=await model(text,{
      pooling:"mean",   // sentence-level embedding
      normalize:true    // cosine similarity works better with normalized embeddings
    });

    // HF Xenova returns a Tensor object:
    // Tensor { type: 'float32', data: Float32Array [...], dims: [1, 768/784] }
    return Array.from(tensor.data);
  }catch(err){
    console.error("🚨 Error generating embedding:",err.message);
    throw err;
  }
}

export default embedText;
