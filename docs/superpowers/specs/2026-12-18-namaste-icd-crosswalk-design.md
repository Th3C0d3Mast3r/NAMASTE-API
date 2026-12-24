# NAMASTE ↔ ICD-11 Crosswalk — Design

Date: 2026-12-18 · Status: draft, awaiting approval

## 1. Intent

Build a trustworthy crosswalk from NAMASTE morbidity codes (Ayurveda, Siddha, Unani) to ICD-11, usable **offline first**. For every NAMASTE term, the system shows:

- the matching **ICD-11 TM2** code (Traditional Medicine Module 2, the traditional-medicine view), and
- the closest **ICD-11 biomedical** code (the modern-medicine view),

with a confidence score, and sorts every match into one of three outcomes by threshold: **CONFIRMED**, **COULD BE THAT** (ask the user to search explicitly), or **REJECTED** (see §5.2). A human can override any outcome, and the result exports as FHIR (`CodeSystem` + `ConceptMap`), which is the form ABDM-style systems consume. In the original request, "ABHA codes" meant this FHIR output; ABHA itself is the patient ID and is not part of this work.

The project started as an SIH entry. It has to demo reliably with no network, and uploaded data may be clinical, so it should stay on the user's machine.

## 2. Goals / non-goals / anti-goals

**Goals**
- G1. An offline app (`docker compose up`) that needs no internet and no WHO credentials at runtime.
- G2. An online web app, hosted as a static site, where every match runs in the browser from a precomputed bundle. Uploaded files never leave the device.
- G3. Batch matching of uploaded files (CSV, TSV, TXT, XLSX). Inputs can be NAMASTE codes or free-text disease names and diagnoses, in English or transliterated Sanskrit/Tamil/Urdu.
- G4. A three-outcome classifier (CONFIRMED / COULD BE THAT / REJECTED) with tunable thresholds, in both apps. COULD BE THAT always offers an explicit search. In the offline app a human can override any outcome, and the override is recorded with a timestamp.
- G5. FHIR R4 export: a NAMASTE `CodeSystem` and a NAMASTE→ICD-11 `ConceptMap`, plus a CSV.
- G6. The offline and online apps look clearly different (palette, layout, type) but share one matching core. **The visual direction ("vibe") for each will be given by the user before the first UI slice.** Until then the UI slices use plain, unstyled components behind theme tokens, so restyling is cheap.
- G7. Built and delivered **one feature at a time**. Each slice can be run and tested with `docker compose` on the user's VirtualBox VM, and the user commits each slice.

**Non-goals**
- Medicines/drug codes.
- ABHA patient-ID handling or ABDM gateway integration.
- Multi-user accounts or auth (the offline app is single-user and local).
- Live calls to the WHO API at runtime.

**Anti-goals**
- Any match shown without a score and the text it matched on. Unexplained matches are worse than none.
- The online app sending uploaded content to any server.
- Requiring a manual "save as .xlsx in Excel" step.

## 3. Current state (what exists, what is reused)

- `backend/` is Express + EJS + Mongo.
  - The NAMASTE Excel upload reads columns by position. This is buggy for Ayurveda: its fields overlap Siddha's cells 5–8.
  - `ICDscript.py` downloads the WHO ICD-11 MMS and PCL "LinearizationMiniOutput" spreadsheets into Mongo.
  - Matching = splitting the definition into single words and calling the WHO search API per word. This is noisy and needs the network.
  - The Qdrant experiment uses `bert-base-uncased` with random IDs and is not wired into the UI.
- **Reused:** the ICD download/parse logic (ported), the knowledge of the NAMASTE sheet formats, and the sample Siddha sheet (1,926 rows; columns `Sr No., NAMC_ID, NAMC_CODE, NAMC_TERM, Tamil_term, Short_definition, Long_definition, Reference`).
- **Replaced:** Mongo, Qdrant, the EJS views, and the per-word WHO search. The old `backend/` stays untouched until the new stack reaches parity, then is removed in its own commit.

## 4. Approaches considered

| | Approach | Trade-off |
|---|---|---|
| A | Vector DB only (fix Qdrant) | Good meaning-based recall. Can't hold review state, links, or explanations; still needs Mongo alongside it. |
| B | Graph DB only (Neo4j, lexical matching) | Great for relationships and review. Fails on transliterations and loose definitions. |
| **C** | **Hybrid in Neo4j 5 (graph + native vector index)** | **Chosen by the user.** One container replaces Mongo + Qdrant. Vectors produce candidates; edges hold review state and the ICD hierarchy. Costs about 1 GB RAM and requires learning Cypher. |
| C′ | Same as C on Postgres + pgvector | Lighter, but no graph browsing. Kept as a fallback. |

Online app: a hosted copy of the full stack was considered and rejected. The user chose a **precomputed static bundle + in-browser model** (offline-first, private, free hosting).

## 5. Architecture

```
NAMASTE-API/
  packages/core/        shared JS (ESM): file parsing, text normalisation, scoring, banding, FHIR builders
  apps/offline/         Next.js (App Router), standalone output: UI + route handlers (/api/*) → Neo4j + local model
  apps/web/             Next.js static export (output: 'export'): online app, matching in a Web Worker
  scripts/              build-time: fetch ICD-11, ingest, embed, export bundle
  data/raw/             vendored source files (ICD-11 spreadsheets, NAMASTE sheets)
  data/bundle/          generated: precomputed vectors + metadata for apps/web
  docker-compose.yml    neo4j + offline (+ one-shot "seed" job)
  backend/              legacy, removed at parity
```

**Frontend: Next.js for both apps (user's choice).**
- The offline app's API lives in Next.js route handlers. This removes the separate Express server: one Node container instead of two *(my call)*. `neo4j-driver` and `@huggingface/transformers` are listed in `serverExternalPackages` so the native ONNX runtime isn't bundled.
- The online app uses `output: 'export'`, so it stays a pure static site with no server.

**One language end to end: JavaScript (Node 20+, ESM).** The same `@huggingface/transformers` model runs in Node (indexing, offline API) and in the browser (online app), so query vectors and index vectors come from identical code. *(My call.)*

### 5.1 Graph model (Neo4j)

```
(:NamasteTerm {code, system, term, termNative, defShort, defLong, nameEnglish, text, embedding})
(:IcdEntity  {code, uri, title, synonyms[], chapter, kind: 'TM2'|'BIO', text, embedding})
(:IcdEntity)-[:CHILD_OF]->(:IcdEntity)                     ICD hierarchy
(:NamasteTerm)-[:MATCH {score, cosine, lexical, rank, band, review, reviewedAt, note, modelId}]->(:IcdEntity)
      band   ∈ CONFIRMED | COULD_BE | REJECTED      (automatic, from thresholds)
      review ∈ null | CONFIRMED | REJECTED          (human override; wins over band)
(:IcdEntity {kind:'TM2'})-[:RELATED_BIO {score, source}]->(:IcdEntity {kind:'BIO'})
```

- Vector indexes on `NamasteTerm.embedding` and `IcdEntity.embedding` (cosine).
- Unique constraints on `(system, code)` and `IcdEntity.key`. `key` = the ICD code, or the BlockId/chapter id for groupings that have no code (my call: the WHO file has rows without codes). Ingest uses `MERGE`, so re-running is idempotent. This fixes the duplicate-ID problem in the old Qdrant code.
- **Text that gets embedded.** NAMASTE: English fields (`nameEnglish`, `defShort`, then `defLong`), with the transliterated term as a lexical side channel. ICD: title + synonyms + short definition.

### 5.2 Matching

1. Normalise the input: strip BOM/CR and diacritics, lower-case.
2. If the input looks like a NAMASTE code, resolve it to that term and use the term's text.
3. Embed the text and run top-k vector search separately over TM2 and BIO entities.
4. Re-rank: `final = 0.8·cosine + 0.2·lexical` (token overlap on title and synonyms). The weights are tunable.
5. Return the top 3 TM2 + top 3 BIO candidates, each with its score, its matched text, and a **band**.
6. **Banding (three outcomes).** There are separate thresholds per target kind (TM2, BIO), because the score distributions differ:
   - `score ≥ T_high` **and** `score − score(next candidate) ≥ margin` → **CONFIRMED**
   - `score < T_low` → **REJECTED**
   - everything else, including a high score with a close runner-up (ambiguous) → **COULD BE THAT**

   A term's overall outcome per kind is the band of its top candidate.
   - In both UIs, a COULD BE THAT result opens an **explicit search**: the candidates are shown side by side, there's a free-text search box over ICD-11 pre-filled with the term's English text, and the user can pick a code.
   - In the offline app, picking or rejecting writes `review` on the edge.
   - In the online app, the choice is kept in the session and included in the export.
7. **Calibration.** `T_high`, `T_low` and `margin` live in `packages/core/thresholds.json`, which is shared by both apps and shipped in the bundle. They are tuned on the gold set so that CONFIRMED has ≥ 90 % top-1 precision (the target can be adjusted). Starting values come from the first evaluation run in slice 4.
8. All candidate edges are written (rank ≤ 3 per kind, with their band) so the review queue can filter by band.

`RELATED_BIO` links are built at indexing time as BIO nearest-neighbours of each TM2 entity, and are boosted where WHO data provides a cross-reference.

### 5.3 Offline app (apps/offline)

- `docker compose up` runs `neo4j:5-community`, then a one-shot `seed` job (ingest + embed from `data/raw`, skipped if already seeded), then `offline` (Next.js standalone) on port 3000.
- Model weights are baked into the image at build time, so there are no downloads at runtime.
- **Screens:**
  - Search (code or text)
  - Term detail with its TM2/BIO candidates, band badges, and override
  - Explicit-search panel for COULD BE THAT
  - Batch upload with a results table grouped by band, plus CSV and FHIR download
  - Review queue (filter: COULD BE THAT first)
  - Simple graph view of a term's neighbourhood
- Visual identity: to be set by the user (G6).

### 5.4 Online app (apps/web)

- A static build hostable on GitHub Pages or a Hugging Face Space.
- It loads `data/bundle/`:
  - `icd.json` (codes, titles, kind)
  - `namaste.json`
  - `icd.vec.bin` / `namaste.vec.bin`: int8-quantised vectors with a scale header (target ≤ 20 MB in total)
  - `manifest.json`: model id, dimension, data versions, and a checksum
- The model is fetched once and cached by the browser, so the app works offline after the first visit (service worker).
- Search is brute-force cosine in a Web Worker (about 30k vectors, fast enough without an ANN index).
- Multi-file upload (CSV/TSV/TXT/XLSX) is parsed in the browser. Results come back as a table plus CSV and FHIR ConceptMap download. Confirmed matches exported from the offline app are shipped in the bundle and shown as "confirmed".
- Results are grouped by band. COULD BE THAT rows open the same explicit-search panel, which runs entirely in the browser.
- Visual identity: to be set by the user (G6), and deliberately different from the offline app.

### 5.5 File parsing (shared, packages/core)

- XLSX via SheetJS, which reads `.xls` too and so removes the manual conversion step. CSV/TSV via Papa Parse. TXT is one entry per line.
- Column detection by header name: `NAMC_CODE`, `code`, `term`, `diagnosis`, … When no header matches, every non-empty cell is treated as an entry and classified as code or text.
- NAMASTE master sheets (Ayurveda/Siddha/Unani) are mapped **by header name, never by position**. This fixes the Ayurveda bug.

## 6. Data sources and constraints

- **ICD-11:** the WHO MMS linearization download (2025-01 release or later), vendored into `data/raw` by `scripts/fetch-icd`, a one-time online step at build time. **To verify in feature 3:** whether TM2 (chapter 26, the Ayurveda/Siddha/Unani section) is in that file. If it isn't, the fetch script pulls the TM2 entities once from the WHO API with the user's credentials, still at build time only.
- **ICD-11 licence:** CC BY-ND 3.0 IGO. Titles are shipped unmodified with attribution in both UIs. Derived vectors are our own artefact.
- **NAMASTE:** all three systems come from the NAMASTE portal's data downloads (**NAMASTE-dw**). The user downloads the Ayurveda and Unani sheets there; Siddha is already in the repo (`backend/uploads/…`, the "NATIONAL-SIDDHA-MORBIDITY-CODES" sheet). Files go in `data/raw/namaste/{ayurveda,siddha,unani}.*` as downloaded, `.xls` included, with no manual conversion.
  - Each system has its own column set: Siddha has `Tamil_term`; Ayurveda has `NAMC_term_diacritical`, `NAMC_term_DEVANAGARI`, `Name_English`, …; Unani's layout is unknown until the file arrives.
  - The parser maps known headers per system and keeps any unknown column as a raw property instead of dropping it.
  - Slice 2 starts with Siddha and adds Ayurveda and Unani as soon as their files are in `data/raw/namaste/`.
- **Embedding model:** must have ONNX weights usable by transformers.js in both Node and the browser, and be small enough for the browser (~≤ 130 MB quantised). Candidates: `Xenova/bge-small-en-v1.5` (384-d, ~33 MB) and a PubMedBERT-based sentence model if an ONNX build exists. Picked in feature 4 with a small evaluation (below).
- **Evaluation:** a gold set of about 40 NAMASTE→ICD pairs in `data/eval/gold.csv`, scored by top-1 and top-3 hit rate. This decides the model and the weights.

## 7. Delivery: feature slices

Each slice ends with: code, a short `docs/slices/NN-*.md` holding the exact VM test commands, and a stop for the user to build, test and commit.

1. **Skeleton:** monorepo layout, `docker-compose.yml` with Neo4j + a Next.js offline app exposing `/api/health`, which also checks Neo4j. Test: `docker compose up`, `curl /api/health`.
2. **NAMASTE ingest:** header-based parser (xls/xlsx/csv) → `NamasteTerm` nodes. Siddha first, then Ayurveda/Unani from NAMASTE-dw. Test: seed and check the counts in the Neo4j Browser.
3. **ICD-11 ingest:** fetch script + parser → `IcdEntity` with TM2/BIO kind and `CHILD_OF`. Verify TM2 coverage.
4. **Embeddings + vector index + banding:** model choice and threshold calibration via the gold set. `GET /api/match?q=` returns TM2/BIO candidates with bands.
5. **Offline UI: search + term detail + explicit search** (unstyled, behind theme tokens).
6. **Review workflow:** override bands, review queue sorted COULD BE THAT first.
7. **Batch upload:** multi-file, codes or free text, results grouped by band, plus CSV.
8. **FHIR export:** CodeSystem + ConceptMap, validated against the FHIR R4 JSON schema.
9. **Bundle export:** quantised vectors + metadata + thresholds into `data/bundle`.
10. **Online web app:** Next.js static export, in-browser model + worker, multi-file upload, explicit search, service worker.
11. **Graph view** in the offline UI.
12. **Styling pass** for both apps, once the user gives the visual direction (can happen earlier if the direction arrives sooner).
13. **Retire `backend/`**, update the README.

## 8. Left to the builder (marked as my calls)

- Next.js App Router in both apps, with styling through CSS variables (theme tokens) so the user's vibe can be applied later.
- Neo4j memory settings are tuned for a VM with about 4 GB RAM.
- The re-rank weights and the band thresholds (`T_high`, `T_low`, `margin`) come from the evaluation.
- What counts as "looks like a NAMASTE code": a regex based on observed codes, checked against the database.

## 9. Open items for the user

- The gold-set pairs need a domain check. The builder drafts them; the user or a domain expert corrects them.
- Ayurveda and Unani sheets: the user downloads them from NAMASTE-dw into `data/raw/namaste/`.
- Visual direction ("vibe") for each app: the user provides it before slice 12, or earlier.
- The precision target for CONFIRMED (default ≥ 90 % top-1 on the gold set).

## 10. Learning resources (Neo4j / graph databases)

Suggested order: free GraphAcademy courses with an in-browser sandbox, so nothing needs installing.
1. [Neo4j Fundamentals](https://graphacademy.neo4j.com/courses/neo4j-fundamentals/): what nodes, relationships and properties are (about 1 h).
2. [Cypher Fundamentals](https://graphacademy.neo4j.com/courses/cypher-fundamentals/): querying and creating data.
3. [Graph Data Modeling Fundamentals](https://graphacademy.neo4j.com/courses/modeling-fundamentals/): turning a domain into a graph. Covers relationship properties, which is how this project stores "edge weights" (`MATCH.score`).
4. [Importing CSV data into Neo4j](https://graphacademy.neo4j.com/courses/importing-cypher/): LOAD CSV, MERGE and batching, the same ideas as slices 2–3.
5. [Introduction to Vector Indexes and Unstructured Data](https://graphacademy.neo4j.com/courses/llm-vectors-unstructured/): embeddings and vector indexes in Neo4j (slice 4).
6. Video: [freeCodeCamp Neo4j Course for Beginners](https://www.freecodecamp.org/news/learn-neo4j-database-course/), about 5 h on YouTube.

Full catalog: https://graphacademy.neo4j.com/courses/

## As built (2026-12-24)

- **Model:** SapBERT (768 numbers per text). It beat bge-small and MiniLM on both sides; see `data/eval/REPORT.md`.
- **TM2 data:** included in WHO's bulk file, so no API or credentials are needed. 788 published TM2 codes come from the Ayurveda sheet itself.
- **Thresholds:** TM2 0.83 / 0.60, BIO 0.86 / 0.65, lead of 0.05 for both. BIO is stricter than the automatic suggestion after reading real matches.
- **FHIR:** automatic confirmed matches are exported as `relatedto`, not `equivalent`. Only published or human-confirmed ones are `equivalent`.
- **Web bundle:** 14 MB of data. The 105 MB model is fetched once, and only for free text. This is above the 20 MB target in the design.
- **TM2 to biomedical links:** both sides are matched directly from the term; there are no TM2-to-biomedicine edges.
- **Still open:** Unani sheet, clinician check of the BIO test set, final look of both apps, removal of `backend/`.
