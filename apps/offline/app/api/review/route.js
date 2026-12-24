import { BANDS, QueryError, SYSTEMS } from "@namaste/core";
import { api, choice, intParam } from "../../../lib/http.js";
import { matcher } from "../../../lib/matcher.js";
import { listReviews, saveReview } from "../../../lib/reviews.js";

export const dynamic = "force-dynamic";

export const GET = api((request) => {
  const p = new URL(request.url).searchParams;
  return listReviews({
    kind: choice(p.get("kind"), ["TM2", "BIO"], "kind") ?? "TM2",
    band: choice(p.get("band"), BANDS, "band"),
    system: choice(p.get("system"), SYSTEMS, "system"),
    done: p.get("done") === "1",
    page: intParam(p.get("page"), 0, 0, 100000),
    size: intParam(p.get("size"), 25, 1, 100),
  });
});

/** { system, code, key, decision: "CONFIRMED" | "REJECTED" | null, note? } → the updated MatchResult */
export const POST = api(async (request) => {
  const { system, code, key, decision = null, note } = await request.json();
  if (![system, code, key].every((v) => typeof v === "string" && v)) throw new QueryError("system, code and key are required");
  choice(system, SYSTEMS, "system");
  choice(decision, ["CONFIRMED", "REJECTED"], "decision");
  await saveReview({ system, code, key, decision, note: String(note ?? "").slice(0, 1000) });
  return matcher.match(code, { system });
});
