import { expect, it } from "vitest";
import { layoutGraph } from "./layout.js";

const icd = (key) => ({ key, code: key, title: key });
it("draws shared parents once and never overlaps boxes", () => {
  const g = layoutGraph({
    focus: { type: "term", code: "T", term: "t" },
    matches: [
      { icd: icd("A"), ancestors: [icd("P"), icd("CH")], band: "CONFIRMED", score: 0.9 },
      { icd: icd("B"), ancestors: [icd("CH")], band: "COULD_BE", score: 0.7 },
    ],
  });
  expect(g.nodes.map((n) => n.id).sort()).toEqual(["A", "B", "CH", "P", "focus"]);
  expect(new Set(g.nodes.map((n) => `${n.x},${n.y}`)).size).toBe(5);
  expect(g.edges).toHaveLength(5);
  expect(g.edges.every((e) => e.x2 > e.x1)).toBe(true);
});
it("handles a term without matches and a code without terms", () => {
  expect(layoutGraph({ focus: { type: "term", code: "T" }, matches: [] }).nodes).toHaveLength(1);
  const g = layoutGraph({ focus: { type: "icd", code: "A", title: "a" }, terms: [] });
  expect(g.nodes[0].x).toBe(16);
});
