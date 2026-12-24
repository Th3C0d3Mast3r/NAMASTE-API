import { api } from "../../../lib/http.js";
import { stats } from "../../../lib/reviews.js";

export const dynamic = "force-dynamic";
export const GET = api(() => stats());
