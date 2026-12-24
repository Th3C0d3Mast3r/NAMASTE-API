import { createMatcher } from "@namaste/core";
import { getEmbedder } from "./embedder.js";
import { query } from "./neo4j.js";
import { createNeo4jStore } from "./store.js";

export const store = createNeo4jStore(query);
export const matcher = createMatcher({ store, embed: async (texts) => (await getEmbedder()).embed(texts) });
