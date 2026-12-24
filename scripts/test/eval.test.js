import { describe, expect, it } from "vitest";
import { calibrate, hitRank } from "../src/eval.js";

describe("evaluation", () => {
  it("finds the rank, accepting sub-codes", () => {
    const r = [{ code: "MD12" }, { code: "5A11" }, { code: "1F03.0" }];
    expect(hitRank(r, ["5A11"])).toBe(2);
    expect(hitRank(r, ["1F03"])).toBe(3);
    expect(hitRank(r, ["5A1"])).toBe(0);
    expect(hitRank(r, ["NONE"])).toBe(0);
  });
  it("finds the cut between right and wrong answers", () => {
    const s = Array.from({ length: 100 }, (_, i) => ({ score: i / 100, second: 0, correct: i >= 80 }));
    const c = calibrate(s, { target: 1 });
    expect(c.high).toBeCloseTo(0.8, 2);
    expect(c.precision).toBe(1);
    expect(c.low).toBeCloseTo(0.8, 1);
  });
  it("reports when the target cannot be met", () => {
    expect(calibrate([{ score: 0.9, second: 0, correct: false }])).toBeNull();
  });
});
