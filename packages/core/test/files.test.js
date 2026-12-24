import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { extractEntries, readTable } from "../src/files/index.js";
import { detectSystem, mapNamasteRow, mapNamasteRows, NAMASTE_HEADER_HINT, parseNationalCode } from "../src/index.js";

const raw = (f) => new Uint8Array(readFileSync(new URL(`../../../data/raw/namaste/${f}`, import.meta.url)));
const enc = (s) => new TextEncoder().encode(s);
const sheet = (rows, bookType) => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "S");
  return new Uint8Array(XLSX.write(wb, { type: "array", bookType }));
};
const load = (f) => readTable(raw(f), f, { headerHint: NAMASTE_HEADER_HINT });

describe("NAMASTE sheets", () => {
  it("reads the Siddha .xls directly", () => {
    const t = load("siddha.xls");
    expect(t.rows).toHaveLength(1926);
    expect(detectSystem(t.headers)).toBe("siddha");
    const a = t.rows.map((r) => mapNamasteRow(r, "siddha")).find((r) => r.code === "A");
    expect(a).toMatchObject({ term: "Vaḷarcitai Māṟṟa Nōykaḷ".normalize("NFC"), termNative: "வளர்சிதை மாற்ற நோய்கள்".normalize("NFC"), text: "Metabolic disorders" });
  });
  it("reads the Ayurveda .xls with its own columns", () => {
    const t = load("ayurveda.xls");
    expect(t.rows).toHaveLength(2910);
    expect(detectSystem(t.headers)).toBe("ayurveda");
    const { terms, duplicates } = mapNamasteRows(t.rows, "ayurveda");
    expect(duplicates).toHaveLength(18); // the sheet repeats 18 rows word for word
    const d = terms.find((r) => r.nationalCode === "FA-4");
    expect(d).toMatchObject({ tm2Code: "SN91", relation: "equivalent", term: "dāruṇakaḥ", termNative: "दारुणकः", nameEnglish: "Dandruff disorder (TM2)", defShort: "" });
    expect(terms.filter((r) => r.tm2Code).length).toBeGreaterThan(780);
  });
  it("splits both spellings of the embedded TM2 code", () => {
    expect(parseNationalCode("SR48(BD-1)")).toEqual({ nationalCode: "BD-1", tm2Code: "SR48", relation: "equivalent" });
    expect(parseNationalCode("AAB-3 (SP9Y)")).toEqual({ nationalCode: "AAB-3", tm2Code: "SP9Y", relation: "narrower" });
    expect(parseNationalCode("EC-3.1")).toEqual({ nationalCode: "EC-3.1", tm2Code: null, relation: null });
  });
  it("returns null for rows without a code and unknown sheets", () => {
    expect(mapNamasteRow({ NAMC_CODE: " " }, "siddha")).toBeNull();
    expect(detectSystem(["foo", "bar"])).toBeNull();
  });
});

describe("readTable", () => {
  const rows = [["National Siddha Morbidity Codes"], [], ["Sr No.", "NAMC_CODE"], ["1", "A1"]];
  it.each(["xlsx", "biff8"])("finds the header under a title row (%s)", (type) => {
    const t = readTable(sheet(rows, type), type === "xlsx" ? "a.xlsx" : "a.xls", { headerHint: ["NAMC_CODE"] });
    expect(t.rows).toEqual([{ "Sr No.": "1", NAMC_CODE: "A1" }]);
  });
  it("reads CSV with BOM and CRLF", () => {
    expect(readTable(enc("\uFEFFNAMC_CODE,NAMC_TERM\r\nA1 ,Jvara\r\n"), "a.csv").rows).toEqual([{ NAMC_CODE: "A1", NAMC_TERM: "Jvara" }]);
  });
  it("rejects other file types by name", () => expect(() => readTable(enc("x"), "a.pdf")).toThrow(/a\.pdf/));
});

describe("extractEntries", () => {
  const inputs = (text, name) => extractEntries(enc(text), name).entries.map((e) => e.input);
  it("takes one entry per line of a txt, header words included", () => {
    expect(inputs("Fever\r\n\r\n  Amlapitta \n", "a.txt")).toEqual(["Fever", "Amlapitta"]);
  });
  it("uses the code column and falls back to the name", () => {
    expect(inputs("id,NAMC_CODE,diagnosis\n1,EC-3,x\n2,,Fever\n3,,\n", "a.csv")).toEqual(["EC-3", "Fever"]);
  });
  it("accepts headerless codes in rows or columns, ignoring numbers", () => {
    expect(inputs("AAA-1,EC-3\n12,BD-1\n", "a.csv")).toEqual(["AAA-1", "EC-3", "BD-1"]);
  });
  it("ignores unrelated columns and reports the file row", () => {
    const { entries, columns } = extractEntries(enc("patient,Diagnosis;x\n"), "a.csv");
    expect(columns).toBeNull();
    expect(entries).toHaveLength(2);
    expect(extractEntries(enc("age,Diagnosis\n40,Fever\n"), "b.csv").entries).toEqual([{ input: "Fever", file: "b.csv", row: 2 }]);
  });
  it("counts blank lines when reporting rows", () => {
    expect(extractEntries(enc("Diagnosis\n\nFever\n"), "b.csv").entries[0].row).toBe(3);
  });
  it("reads semicolon CSV, Windows-1252 and an empty file", () => {
    expect(inputs("age;diagnosis\n4;Fever\n", "a.csv")).toEqual(["Fever"]);
    expect(extractEntries(Uint8Array.from([0x63, 0x61, 0x66, 0xe9]), "a.txt").entries[0].input).toBe("café");
    expect(inputs("", "a.csv")).toEqual([]);
  });
});
