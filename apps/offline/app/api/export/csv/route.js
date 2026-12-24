import { resultsToCsv, SYSTEMS } from "@namaste/core";
import { exportRows } from "../../../../lib/export.js";
import { api, choice, download } from "../../../../lib/http.js";

export const dynamic = "force-dynamic";

export const GET = api(async (request) => {
  const rows = await exportRows(choice(new URL(request.url).searchParams.get("system"), SYSTEMS, "system"));
  const csv = resultsToCsv(rows.map(({ term, TM2, BIO }) => ({ input: term.code, result: { resolvedTerm: term, TM2, BIO } })));
  return download(csv, "namaste-icd11.csv", "text/csv");
});
