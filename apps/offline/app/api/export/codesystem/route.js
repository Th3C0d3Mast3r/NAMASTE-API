import { buildCodeSystem, QueryError, SYSTEMS } from "@namaste/core";
import { exportRows, fhirBase, today } from "../../../../lib/export.js";
import { api, choice, download, NotFound } from "../../../../lib/http.js";

export const dynamic = "force-dynamic";

export const GET = api(async (request) => {
  const system = choice(new URL(request.url).searchParams.get("system"), SYSTEMS, "system");
  if (!system) throw new QueryError("system is required");
  const terms = (await exportRows(system)).map((r) => r.term);
  if (!terms.length) throw new NotFound(`No ${system} terms are loaded`);
  const cs = buildCodeSystem(terms, system, { baseUrl: fhirBase(), date: today() });
  return download(JSON.stringify(cs, null, 2), `CodeSystem-namaste-${system}.json`, "application/fhir+json");
});
