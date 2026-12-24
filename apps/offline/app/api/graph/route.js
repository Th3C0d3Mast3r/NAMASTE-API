import { QueryError } from "@namaste/core";
import { icdGraph, termGraph } from "../../../lib/graph.js";
import { api } from "../../../lib/http.js";

export const dynamic = "force-dynamic";

export const GET = api((request) => {
  const p = new URL(request.url).searchParams;
  if (p.get("icd")) return icdGraph({ key: p.get("icd") });
  if (p.get("system") && p.get("code")) return termGraph({ system: p.get("system"), code: p.get("code") });
  throw new QueryError("give system and code, or icd");
});
