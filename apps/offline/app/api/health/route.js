import { getDriver } from "../../../lib/neo4j.js";
import { checkHealth } from "../../../lib/health.js";

export const dynamic = "force-dynamic";

export async function GET() {
  let body;
  try {
    body = await checkHealth(getDriver());
  } catch (err) {
    // getDriver() itself can throw on a malformed NEO4J_URI
    body = { status: "degraded", neo4j: "down", error: err.message };
  }
  return Response.json(body, { status: body.status === "ok" ? 200 : 503 });
}
