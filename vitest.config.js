import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "packages/*/test/**/*.test.js",
      "apps/*/lib/**/*.test.js",
      "scripts/test/**/*.test.js",
    ],
    exclude: ["**/node_modules/**", "**/test/int/**", "backend/**"],
  },
});
