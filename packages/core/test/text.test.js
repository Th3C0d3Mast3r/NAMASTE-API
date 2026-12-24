import { describe, expect, it } from "vitest";
import { biomedicalText, clinicalText, codeKey, foldTerm, normalizeCode, normalizeText } from "../src/index.js";

describe("normalising", () => {
  it("cleans codes without changing case", () => {
    expect(normalizeCode("\uFEFFA1 \r")).toBe("A1");
    expect(codeKey(" sr48 (bd-1)\r")).toBe("SR48(BD-1)");
  });
  it("removes Latin diacritics but keeps Tamil and Devanagari vowel signs", () => {
    expect(normalizeText("Vaḷarcitai  Māṟṟa")).toBe("valarcitai marra");
    expect(normalizeText("நோய்")).toBe("நோய்");
    expect(normalizeText("ज्वरः")).toBe("ज्वरः".normalize("NFC"));
  });
  it.each([
    ["madhumēhaḥ", "Madhumeha"], ["madhumēhaḥ", "madhumeh"], ["jvaraḥ", "Jwara"],
    ["hr̥drōgaḥ", "hridroga"], ["śōphaḥ", "shopha"], ["ज्वरः", "ज्वर"],
  ])("folds %s and %s together", (a, b) => expect(foldTerm(a)).toBe(foldTerm(b)));
  it("does not fold different diseases together", () => {
    expect(foldTerm("kāsaḥ")).not.toBe(foldTerm("śvāsaḥ"));
  });
});

describe("clinical text", () => {
  it("puts Siddha and Sanskrit words into English", () => {
    expect(clinicalText("Severe thirst due to vali")).toBe("severe thirst due to vata");
    expect(clinicalText("irremediable jvara")).toBe("irremediable fever");
    expect(clinicalText("Dandruff disorder (TM2) ⇒")).toBe("dandruff disorder");
  });
  it.each([
    ["Severe thirst due to vali", "severe thirst"],
    ["cleft lip (due only to vātadōṣa)", "cleft lip"],
    ["Cardiac disease classified under Vali", "cardiac disease"],
    ["Bleeding piles due to azhal", "haemorrhoids"],
    ["Stupor caused by derangement of mukkutram", "stupor"],
    ["Jaundice caused by increased vali", "jaundice"],
    ["Epilepsy due to Vali aiyam", "epilepsy"],
    ["Ascites disorder due to three dosha (TM2) ⇒", "ascites disorder"],
    ["Eczema with boils around the ear due to increasing vali", "eczema with boils around the ear"],
  ])("drops humours for the biomedical side: %s", (a, b) => expect(biomedicalText(a)).toBe(b));
  it("keeps text that is only about humours", () => {
    expect(biomedicalText("increased vāta")).toBe("increased vata");
  });
});
