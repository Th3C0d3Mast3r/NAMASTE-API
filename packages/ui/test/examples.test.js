import { expect, it } from "vitest";
import { readIndex } from "../../../scripts/src/index-data.js";
import { EXAMPLES } from "../src/landing/examples.js";

it("the landing pages only show matches that are really in the index", async () => {
  const { terms, matches } = await readIndex();
  for (const e of EXAMPLES) {
    const term = terms.find((t) => t.system === e.system && t.code === e.code);
    expect(term.term).toContain(e.term);
    expect(term.termNative).toContain(e.native);
    for (const kind of ["TM2", "BIO"]) {
      const best = matches[`${e.system}:${e.code}`][kind][0];
      const shown = e[kind];
      expect(best.band).toBe(shown.band);
      if (!shown.code) continue;
      expect([best.code, best.title]).toEqual([shown.code, shown.title]);
      if (shown.official) expect(best.method).toBe("official");
      else expect(best.score).toBeCloseTo(shown.score, 1);
    }
  }
});
