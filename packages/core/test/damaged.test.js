import { expect, it } from "vitest";
import { extractEntries } from "../src/files/index.js";

const bytes = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
it.each([
  ["a.xlsx", "\0\x01garbage"],
  ["a.xlsx", "PK\x03\x04 cut off"],
  ["a.csv", "PK\x03\x04renamed workbook"],
  ["a.txt", "abc\0\0\0def"],
])("names the file when %s is damaged", (name, content) => {
  expect(() => extractEntries(bytes(content), name)).toThrow(new RegExp(`^${name}`));
});
it("still reads UTF-16 text", () => {
  const s = "Jaundice\nFever\n";
  const b = new Uint8Array(2 + s.length * 2);
  b.set([0xff, 0xfe]);
  [...s].forEach((c, i) => (b[2 + i * 2] = c.charCodeAt(0)));
  expect(extractEntries(b, "a.txt").entries.map((e) => e.input)).toEqual(["Jaundice", "Fever"]);
});
