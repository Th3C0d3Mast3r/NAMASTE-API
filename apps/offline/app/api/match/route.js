import { QueryError, SYSTEMS } from "@namaste/core";
import { api, choice, intParam } from "../../../lib/http.js";
import { matcher } from "../../../lib/matcher.js";

export const dynamic = "force-dynamic";
const MAX_BATCH = 50;

export const GET = api((request) => {
  const p = new URL(request.url).searchParams;
  return matcher.match(p.get("q"), { k: intParam(p.get("k"), 3, 1, 10), system: choice(p.get("system"), SYSTEMS, "system") });
});

/** { inputs: string[] } → { results: (MatchResult | {error})[] }. One bad line never fails the rest. */
export const POST = api(async (request) => {
  const { inputs } = await request.json();
  if (!Array.isArray(inputs) || !inputs.length || inputs.length > MAX_BATCH) {
    throw new QueryError(`inputs must be a list of 1 to ${MAX_BATCH} texts`);
  }
  const results = await Promise.all(
    inputs.map((q) =>
      matcher.match(q).catch((err) => {
        if (err instanceof QueryError) return { error: err.message };
        throw err;
      }),
    ),
  );
  return { results };
});
