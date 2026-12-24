import { expect, it } from "vitest";
import { applyDecision } from "../src/index.js";

const base = {
  TM2: [], overall: { TM2: "REJECTED", BIO: "COULD_BE" },
  BIO: [{ key: "A", title: "a", band: "COULD_BE", rank: 1, method: "vector", review: null }, { key: "B", title: "b", band: "COULD_BE", rank: 2, method: "vector", review: null }],
};
const order = (r) => r.BIO.map((c) => [c.key, c.review]);

it("confirms, switches and undoes", () => {
  const one = applyDecision(base, "BIO", { key: "B" }, "CONFIRMED");
  expect(order(one)).toEqual([["B", "CONFIRMED"], ["A", null]]);
  expect(one.overall.BIO).toBe("CONFIRMED");
  const two = applyDecision(one, "BIO", { key: "A" }, "CONFIRMED");
  expect(order(two)).toEqual([["A", "CONFIRMED"], ["B", null]]);
  expect(order(applyDecision(two, "BIO", { key: "A" }, null))).toEqual(order(base));
  expect(order(base)).toEqual([["A", null], ["B", null]]);
});
it("adds a code found by explicit search and removes it on undo", () => {
  const r = applyDecision(base, "TM2", { key: "SP51", code: "SP51", title: "Fever" }, "CONFIRMED");
  expect(r.TM2[0]).toMatchObject({ code: "SP51", method: "manual", review: "CONFIRMED" });
  expect(r.overall.TM2).toBe("CONFIRMED");
  expect(applyDecision(r, "TM2", { key: "SP51" }, null).TM2).toEqual([]);
});
it("moves a rejected match out of the way", () => {
  const r = applyDecision(base, "BIO", { key: "A" }, "REJECTED");
  expect(order(r)).toEqual([["B", null], ["A", "REJECTED"]]);
  expect(r.overall.BIO).toBe("COULD_BE");
});
