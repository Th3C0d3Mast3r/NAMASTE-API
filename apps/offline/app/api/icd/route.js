import { api, choice, intParam } from "../../../lib/http.js";
import { matcher } from "../../../lib/matcher.js";

export const dynamic = "force-dynamic";

export const GET = api(async (request) => {
  const p = new URL(request.url).searchParams;
  const kind = choice(p.get("kind"), ["TM2", "BIO"], "kind") ?? "BIO";
  return { results: await matcher.searchIcd(p.get("q"), { kind, limit: intParam(p.get("limit"), 20, 1, 50) }) };
});
