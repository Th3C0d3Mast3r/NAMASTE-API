import { defineConfig } from "vitest/config";

// Needs a seeded Neo4j: NEO4J_URI, NEO4J_USER, NEO4J_PASSWORD.
export default defineConfig({ test: { include: ["apps/*/test/int/**/*.test.js"], testTimeout: 60000, hookTimeout: 120000, fileParallelism: false } });
