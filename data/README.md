# Data

| Path | What | Source |
|---|---|---|
| `raw/namaste/` | National AYUSH Morbidity Codes, as downloaded | NAMASTE portal, Ministry of Ayush, Government of India |
| `raw/icd11/` | ICD-11 MMS linearization in English, unmodified | World Health Organization, see `SOURCE.json` |
| `index/` | Precomputed search index and matches, built by `npm run build-index` | this project |
| `eval/` | Test set and quality report | this project |

**ICD-11**: International Classification of Diseases, Eleventh Revision, © World Health Organization, licensed under
[CC BY-ND 3.0 IGO](https://creativecommons.org/licenses/by-nd/3.0/igo/). The codes and titles are unchanged. The links from
NAMASTE terms to ICD-11 were made by this project (except those marked *official*) and are not endorsed by WHO.

**NAMASTE**: check the portal's terms before redistributing the sheets.

**Language model**: `Xenova/SapBERT-from-PubMedBERT-fulltext`, downloaded from Hugging Face and not stored in this repository.
