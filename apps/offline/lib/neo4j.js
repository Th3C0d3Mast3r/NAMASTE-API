import neo4j from "neo4j-driver";

let driver = null;

/** Lazy singleton driver configured from NEO4J_URI / NEO4J_USER / NEO4J_PASSWORD. */
export function getDriver() {
  if (!driver) {
    const uri = process.env.NEO4J_URI || "bolt://localhost:7687";
    const user = process.env.NEO4J_USER || "neo4j";
    const password = process.env.NEO4J_PASSWORD || "";
    driver = neo4j.driver(uri, neo4j.auth.basic(user, password), {
      connectionAcquisitionTimeout: 5000,
      connectionTimeout: 3000,
      maxTransactionRetryTime: 3000, // answer "database unavailable" quickly instead of retrying for 30 s
      disableLosslessIntegers: true,
    });
  }
  return driver;
}

/** Runs a query and returns plain objects. */
export async function query(text, params = {}) {
  const { records } = await getDriver().executeQuery(text, params);
  return records.map((r) => r.toObject());
}
