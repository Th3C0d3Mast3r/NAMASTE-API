import { buildConceptMap, SYSTEMS } from "@namaste/core";
import { exportRows, fhirBase, icdVersion, today } from "../../../../lib/export.js";
import { api, choice, download } from "../../../../lib/http.js";

export const dynamic = "force-dynamic";

export const GET = api(async (request) => {
  const p = new URL(request.url).searchParams;
  const rows = await exportRows(choice(p.get("system"), SYSTEMS, "system"));
  const map = buildConceptMap(rows, {
    baseUrl: fhirBase(), date: today(), icdVersion: await icdVersion(), includeCouldBe: p.get("couldBe") === "1",
  });
  return download(JSON.stringify(map, null, 2), "ConceptMap-namaste-to-icd11.json", "application/fhir+json");
});
