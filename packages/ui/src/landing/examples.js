// Real entries from data/index. packages/ui/test/examples.test.js fails if they stop matching it.
export const EXAMPLES = [
  {
    system: "ayurveda", code: "SP60 (EF-2.4.4)", term: "madhumehaḥ", native: "मधुमेहः", lang: "sa", meaning: "Diabetes mellitus",
    TM2: { code: "SP60", title: "Diabetes mellitus disorder (TM2)", band: "CONFIRMED", official: true },
    BIO: { code: "5A14", title: "Diabetes mellitus, type unspecified", band: "CONFIRMED", score: 0.96 },
  },
  {
    system: "ayurveda", code: "SP51(EC-3)", term: "jvara", native: "ज्वरः", lang: "sa", meaning: "Fever",
    TM2: { code: "SP51", title: "Fever disorder (TM2)", band: "CONFIRMED", official: true },
    BIO: { code: "MG26", title: "Fever of other or unknown origin", band: "COULD_BE", score: 0.76 },
  },
  {
    system: "siddha", code: "AB", term: "Mañcaḷ Nōy", native: "மஞ்சள்", lang: "ta", meaning: "Jaundice",
    TM2: { code: "SM41", title: "Jaundice disorder (TM2)", band: "CONFIRMED", score: 0.98 },
    BIO: { code: "ME10.1", title: "Unspecified jaundice", band: "CONFIRMED", score: 0.98 },
  },
  {
    system: "siddha", code: "JA", term: "Ammai Nōy", native: "அம்மை நோய்", lang: "ta", meaning: "Measles",
    TM2: { code: null, title: "No TM2 code came close enough", band: "REJECTED" },
    BIO: { code: "1F03", title: "Measles", band: "CONFIRMED", score: 1 },
  },
];
