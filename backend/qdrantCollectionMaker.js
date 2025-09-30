import { QdrantClient } from "@qdrant/js-client-rest";

const qdrant = new QdrantClient({ url: "http://localhost:6333" });

async function createCollections() {
  // NAMASTE collection
  await qdrant.createCollection("namaste_vectors",{
    size: 768,
    distance: "Cosine",
  });

  // ICD collection
  await qdrant.createCollection("icd_vectors",{
    size: 768,
    distance: "Cosine",
  });

  console.log("✅ Qdrant collections created: namaste_vectors & icd_vectors");
}

createCollections().catch(console.error);
