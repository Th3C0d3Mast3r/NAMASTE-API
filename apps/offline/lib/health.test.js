import { describe, it, expect } from "vitest";
import { checkHealth } from "./health.js";

describe("checkHealth", () => {
  it("returns up when verifyConnectivity resolves", async () => {
    const driver = {
      verifyConnectivity: async () => ({}),
      getServerInfo: async () => ({ protocolVersion: 5 }),
    };
    const res = await checkHealth(driver);
    expect(res.status).toBe("ok");
    expect(res.neo4j).toBe("up");
    expect(typeof res.version).toBe("string");
    expect(res.version.length).toBeGreaterThan(0);
  });

  it("returns down without throwing when Neo4j is unreachable", async () => {
    const driver = {
      verifyConnectivity: async () => {
        throw new Error("ECONNREFUSED");
      },
    };
    const res = await checkHealth(driver);
    expect(res).toMatchObject({ status: "degraded", neo4j: "down" });
  });

  it("returns down when Neo4j hangs past the timeout", async () => {
    const driver = { verifyConnectivity: () => new Promise(() => {}) };
    const res = await checkHealth(driver, { timeoutMs: 50 });
    expect(res).toMatchObject({ status: "degraded", neo4j: "down" });
  });
});
