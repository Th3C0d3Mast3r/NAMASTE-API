import { QdrantClient } from "@qdrant/js-client-rest";

// Connect to local Qdrant (Docker default port)
const qdrant = new QdrantClient({
  url: "http://localhost:6333", // Docker Qdrant REST API
  apiKey: "", // leave empty if no API key
});

/**
 * Push a single embedding to local Qdrant
 * @param {string} collectionName - Name of your Qdrant collection
 * @param {string|number} id - Unique identifier (e.g., ICD/NAMASTE code)
 * @param {Array<number>} vector - 784-dim embedding
 * @param {Object} payload - Metadata, e.g., { codeType, title }
 */
export async function pushVectorToQdrant(collectionName, id, vector, payload) {
  try {
    await qdrant.upsert(collectionName,{
      wait: true,
      points: [
        {
          id: id,
          vector: vector,
          payload: payload,
        },
      ],
    });
    console.log(`✅ Pushed vector for ID: ${id}`);
  } catch (err) {
    console.error("❌ Error pushing vector to Qdrant:", err);
  }
}
