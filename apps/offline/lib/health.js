import pkg from "../package.json" with { type: "json" };

const DEFAULT_TIMEOUT_MS = 3000;

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Checks whether Neo4j answers. Never throws.
 * @param {import('neo4j-driver').Driver} driver
 * @param {{timeoutMs?: number}} [opts]
 * @returns {Promise<{status:'ok'|'degraded', neo4j:'up'|'down', version:string, error?:string}>}
 */
export async function checkHealth(driver, { timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  try {
    await withTimeout(Promise.resolve().then(() => driver.verifyConnectivity()), timeoutMs);
    return { status: "ok", neo4j: "up", version: pkg.version };
  } catch (err) {
    return { status: "degraded", neo4j: "down", version: pkg.version, error: err.message };
  }
}
