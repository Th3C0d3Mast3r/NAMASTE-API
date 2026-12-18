# NAMASTE ↔ ICD-11 Crosswalk — Core Implementation Plan (Slices 1–4)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up the offline stack (Neo4j + Next.js in Docker). Load NAMASTE and ICD-11 into a graph, embed everything, and serve `GET /api/match` with three-band results (CONFIRMED / COULD BE THAT / REJECTED).

**Architecture:**
- An npm-workspaces monorepo: `packages/core` (pure JS shared by every app, browser-safe), `scripts` (build/seed CLIs that write to Neo4j), and `apps/offline` (Next.js App Router; route handlers are the API).
- A one-shot `seed` container loads `data/raw/*` into Neo4j, embeds the nodes, creates the vector indexes, and precomputes the `MATCH` edges.

**Tech Stack:**
- Node 24, ESM JavaScript, npm workspaces
- Next.js 16 / React 19
- `neo4j-driver` 6, `@huggingface/transformers` 4
- SheetJS 0.20.3 from `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz` (the npm `xlsx` 0.18.5 is stale and has a known CVE; do not use it)
- `papaparse` 5, `fflate` (unzip)
- Vitest 5
- Neo4j Community image, Docker Compose

**Spec:** `docs/superpowers/specs/2026-12-18-namaste-icd-crosswalk-design.md`

**Scope note:**
- This plan covers slices 1–4 of the spec (§7).
- Slices 5–13 are listed at the end as a roadmap. They get their own detailed plan after slice 4, because the model choice, the thresholds and the TM2 data shape found in slices 3–4 change their details.

## Global Constraints

- One feature (slice) at a time. Each slice ends with `docs/slices/NN-<name>.md` holding the exact VM commands, then **STOP**: the user builds and tests on their VirtualBox Docker VM and commits. Do not commit for the user. Do not start the next slice until they say so.
- No internet and no WHO credentials at runtime. Network is allowed only in `scripts/bin/fetch-*.js` and during `docker build` (model prefetch).
- NAMASTE columns are mapped **by header name, never by position**. `.xls` must load without manual conversion.
- Re-running seed is idempotent: `MERGE` on unique keys, never random IDs.
- The band rules and thresholds live in `packages/core` (browser-safe, no Node-only imports), because the online app (slice 10) reuses them unchanged.
- Every match result shows its score and the text it matched on. Never a bare code.
- Unit tests run on the Windows host (`npm test`). Neo4j integration tests run on the VM: `docker compose run --rm seed npm run test:int`. They skip themselves when `NEO4J_URI` is unset.
- Neo4j image: `neo4j:${NEO4J_TAG}`, with `NEO4J_TAG` in `.env` defaulting to `2026.10.2-community`. Slice 1 verifies the tag exists with `docker pull` on the VM; if it doesn't, use the newest `*-community` tag on Docker Hub and update `.env.example`.
- **Neo4j vector-index scores for cosine are normalised to [0,1] as `(1 + cos) / 2`.** The core always works in raw cosine (`cos = 2·s − 1`) so offline and in-browser scores are identical. Task 4.3 verifies this.
- Leave the legacy `backend/` untouched, except for moving the sample sheet (Task 2.2).

## Review Focus

1. **A title row above the real header.** Portal downloads can put a sheet title or blank rows above `NAMC_CODE`. The reader must find the header row (scan the first 10 rows), not assume row 1. → Test in Task 2.1.
2. **Codes with a BOM, `\r`, padding or different case** (the bug behind the old "can't parse CSV codes" commit) must resolve to the same term. → Tests in Tasks 2.1 and 4.4.
3. **Re-running seed, including after a model change.** No duplicate nodes or edges. Embeddings are recomputed only for nodes whose `modelId` differs. → Test in Task 4.3.
4. **Neo4j down or still starting.** `/api/health` and `/api/match` return JSON 503, never a crash or an HTML error page. → Tests in Tasks 1.1 and 4.4.
5. **Empty, huge or non-Latin queries** (Devanagari/Tamil). Empty or over 500 characters → 400. Non-Latin input is processed without throwing (lexical tokenising is Unicode-aware). → Tests in Tasks 4.2 and 4.4.

---

## Slice 1 — Skeleton

### Task 1.1: Monorepo + Docker Compose + health endpoint

**Files:**
- Create: `package.json` (root, `"private": true`, `"type": "module"`, workspaces `["packages/*", "apps/*", "scripts"]`, scripts `test` → `vitest run`)
- Create: `vitest.config.js` (projects: `packages/core`, `scripts`, `apps/offline`)
- Create: `.nvmrc` (`24`), `.dockerignore` (node_modules, .next, backend, .git), `.env.example`
- Create: `apps/offline/package.json`, `apps/offline/next.config.mjs` (`output: 'standalone'`, `serverExternalPackages: ['neo4j-driver', '@huggingface/transformers', 'onnxruntime-node']`, `outputFileTracingRoot` = repo root)
- Create: `apps/offline/app/layout.js`, `apps/offline/app/page.js` (plain text: "NAMASTE Crosswalk — offline")
- Create: `apps/offline/lib/neo4j.js`, `apps/offline/lib/health.js`, `apps/offline/app/api/health/route.js`
- Create: `apps/offline/Dockerfile` (multi-stage: deps → build → runner on `node:24-slim`, copies `.next/standalone`; build context = repo root)
- Create: `docker-compose.yml`, `docs/slices/01-skeleton.md`
- Modify: root `.gitignore` (node_modules, .next, .env, data/bundle, /models)
- Test: `apps/offline/lib/health.test.js`

**Interfaces:**
- Produces:
  - `getDriver(): import('neo4j-driver').Driver`, a lazy singleton reading `NEO4J_URI`, `NEO4J_USER`, `NEO4J_PASSWORD`
  - `checkHealth(driver): Promise<{status:'ok'|'degraded', neo4j:'up'|'down', version:string}>`
  - `GET /api/health` → 200 when `neo4j:'up'`, otherwise 503, always JSON

`.env.example` keys: `NEO4J_TAG=2026.10.2-community`, `NEO4J_USER=neo4j`, `NEO4J_PASSWORD=change-me-please`, `NEO4J_URI=bolt://neo4j:7687`, `APP_PORT=3000`.

`docker-compose.yml`:
- `neo4j`:
  - ports 7474, 7687
  - `NEO4J_AUTH=${NEO4J_USER}/${NEO4J_PASSWORD}`
  - `NEO4J_server_memory_heap_max__size=1G`, `NEO4J_server_memory_pagecache_size=512M`
  - volume `neo4j-data:/data`
  - healthcheck `cypher-shell -u $NEO4J_USER -p $NEO4J_PASSWORD 'RETURN 1'`, interval 10s, retries 12
- `offline`: build `apps/offline/Dockerfile`, port `${APP_PORT}:3000`, `depends_on: neo4j: condition: service_healthy`

- [ ] **Step 1: Write the failing tests** in `apps/offline/lib/health.test.js`
  - `checkHealth returns up when verifyConnectivity resolves`: fake driver `{verifyConnectivity: async () => ({}), getServerInfo: async () => ({protocolVersion: 5})}` → `{status:'ok', neo4j:'up'}`, and `version` is a non-empty string (the app's package.json version).
  - `checkHealth returns down without throwing when Neo4j is unreachable`: `verifyConnectivity` rejects `new Error('ECONNREFUSED')` → `{status:'degraded', neo4j:'down'}`.
- [ ] **Step 2: Run** `npm test -- apps/offline`. Expected: FAIL, `checkHealth` is not defined.
- [ ] **Step 3: Implement** `checkHealth` and `getDriver`, plus the route that maps `status` to 200/503. Wrap `verifyConnectivity` in a 3s timeout (`Promise.race`), so a hung Neo4j can't hang the request.
- [ ] **Step 4: Run** `npm test`. Expected: PASS, 2 tests.
- [ ] **Step 5: Local build check.** Run `npm run build -w apps/offline`. Expected: it builds, and `apps/offline/.next/standalone/` exists.
- [ ] **Step 6: Write `docs/slices/01-skeleton.md`** with the VM steps:
  ```
  cp .env.example .env   # set a real NEO4J_PASSWORD
  docker pull neo4j:$(grep NEO4J_TAG .env | cut -d= -f2)
  docker compose up -d --build
  docker compose ps                       # neo4j healthy, offline running
  curl -s localhost:3000/api/health       # {"status":"ok","neo4j":"up",...}
  docker compose stop neo4j && curl -si localhost:3000/api/health | head -1   # HTTP/1.1 503
  docker compose start neo4j
  ```
  Neo4j Browser: `http://<vm-ip>:7474`.
- [ ] **Step 7: STOP.** The user tests on the VM and commits. Suggested message: `slice 1: monorepo skeleton, neo4j + next.js offline app with health check`.

---

## Slice 2 — NAMASTE ingest

### Task 2.1: Table reader + NAMASTE row mapper (packages/core)

**Files:**
- Create: `packages/core/package.json` (name `@namaste/core`, `exports` `./src/index.js`; deps: SheetJS tarball URL, `papaparse`)
- Create: `packages/core/src/index.js`, `packages/core/src/text/normalize.js`, `packages/core/src/files/readTable.js`, `packages/core/src/namaste/headers.js`, `packages/core/src/namaste/mapNamasteRow.js`
- Create: `packages/core/test/fixtures/siddha.xlsx` (copy of `backend/uploads/3553253011a7289d64a086e61754aac2`)
- Test: `packages/core/test/readTable.test.js`, `packages/core/test/namaste.test.js`

**Interfaces:**
- Produces:
  - `normalizeCode(s: unknown): string`: strips BOM and `\r`, trims, keeps case.
  - `normalizeText(s: unknown): string`: NFD, strips combining marks, lowercases, turns everything except Unicode letters/digits into a space (`/[^\p{L}\p{N}]+/gu`), collapses spaces.
  - `readTable(bytes: Uint8Array, filename: string, opts?: {headerHint?: string[]}): {headers: string[], rows: Record<string,string>[], sheetName: string|null}`:
    - `.xlsx/.xls` via SheetJS, first sheet
    - `.csv/.tsv` via Papa Parse (delimiter from the extension)
    - `.txt`: one row per non-empty line, header `['text']`
    - The header row is the first of the first 10 rows that contains any `headerHint` (normalised compare). With no hint, row 1.
  - `detectSystem(headers: string[], filename: string, sheetName: string|null): 'ayurveda'|'siddha'|'unani'|null`: by filename or sheet name keyword first, then by distinctive header (`Tamil_term` → siddha, `NAMC_term_DEVANAGARI` → ayurveda, an `Arabic`/`Urdu` header → unani).
  - `mapNamasteRow(row: Record<string,string>, system): NamasteTermRecord | null`. Returns null when the code is empty.
  - `NamasteTermRecord = {system, code, namcId, term, termNative, defShort, defLong, nameEnglish, reference, extra: Record<string,string>, text}`
    - `text` = the first non-empty of `nameEnglish`, `defShort`, `term`, joined with `defLong` truncated to 300 characters. This is the text that gets embedded.

`headers.js` holds one alias table per system; keys are compared via `normalizeText` with `_` treated as a space:
- Common: `code ← NAMC_CODE`, `namcId ← NAMC_ID`, `term ← NAMC_TERM`, `defShort ← Short_definition`, `defLong ← Long_definition`, `reference ← Reference`
- siddha: `termNative ← Tamil_term`
- ayurveda: `termNative ← NAMC_term_DEVANAGARI`, `nameEnglish ← Name_English`. `NAMC_term_diacritical`, `Ontology_branches`, `Name_English_Under_Index` and `Primary_Index_Related` go into `extra` under their original header names.
- unani: `termNative ← NUMC_term_Arabic | Arabic_term | Urdu_term`; confirm when the file arrives.
- Any column not in the table → `extra`. `Sr No.` is dropped.

- [ ] **Step 1: Write the failing tests**
  - `readTable reads the Siddha fixture`: `headers` include `NAMC_CODE` and `Tamil_term`; `rows.length === 1926`; `sheetName === 'NATIONAL-SIDDHA-MORBIDITY-CODES'`.
  - `readTable finds a header below a title row`: build an xlsx in the test with SheetJS: row 1 `['National Siddha Morbidity Codes']`, row 2 empty, row 3 the headers, row 4 data. With `headerHint: ['NAMC_CODE']`, `rows.length === 1` and `rows[0].NAMC_CODE` is set.
  - `readTable reads .xls`: write the same sheet with `bookType: 'biff8'`, read it back, same rows.
  - `readTable reads csv with BOM and CRLF`: `'﻿NAMC_CODE,NAMC_TERM\r\nA1 ,Jvara\r\n'` → `headers[0] === 'NAMC_CODE'`, and `normalizeCode(rows[0].NAMC_CODE) === 'A1'`.
  - `readTable reads txt as one entry per line`: `'Madhumeha\n\n  Amlapitta \n'` → rows `[{text:'Madhumeha'},{text:'Amlapitta'}]`.
  - `mapNamasteRow maps Siddha row A`: from the fixture, `system:'siddha'`, `code:'A'`, `term:'Vaḷarcitai Māṟṟa Nōykaḷ'`, `termNative:'வளர்சிதை மாற்ற நோய்கள்'`, `defShort:'Metabolic disorders'`, and `text` starts with `'Metabolic disorders'`.
  - `mapNamasteRow maps Ayurveda by header name`: a synthetic row whose headers are in a *different order* than Siddha's, with `Name_English:'Fever'` → `nameEnglish:'Fever'`, `extra.Ontology_branches` kept, `text` starts with `'Fever'`.
  - `detectSystem` returns `siddha` for the fixture headers, `ayurveda` for the synthetic headers, and `null` for `['foo','bar']`.
  - `normalizeText('Vaḷarcitai  Māṟṟa')` → `'valarcitai marra'`, and `normalizeText('மாற்ற நோய்')` is non-empty (Tamil letters survive).
- [ ] **Step 2: Run** `npm test -- packages/core`. Expected: FAIL (modules missing).
- [ ] **Step 3: Implement** the five modules with the signatures above.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.

### Task 2.2: Graph schema + NAMASTE ingest + seed container

**Files:**
- Move: `backend/uploads/3553253011a7289d64a086e61754aac2` → `data/raw/namaste/siddha.xlsx` (`git mv`; the user commits)
- Create: `data/raw/namaste/README.md` (where to download Ayurveda/Unani on NAMASTE-dw, and the file naming)
- Create: `scripts/package.json` (name `@namaste/scripts`; deps `@namaste/core`, `neo4j-driver`; scripts `seed` → `node bin/seed.js`, `test:int` → `vitest run --dir test/int`)
- Create: `scripts/src/neo4j/driver.js`, `scripts/src/neo4j/schema.js`, `scripts/src/ingest/namaste.js`, `scripts/bin/seed.js`
- Create: `scripts/Dockerfile` (`node:24-slim`, copies the workspace, `npm ci`, `CMD ["node","bin/seed.js"]`)
- Modify: `docker-compose.yml`: add a `seed` service (build `scripts/Dockerfile`, `depends_on` neo4j healthy, mounts `./data:/app/data:ro`, `restart: "no"`), and make `offline` depend on `seed: condition: service_completed_successfully`
- Test: `scripts/test/int/namaste.int.test.js`

**Interfaces:**
- Consumes: `readTable`, `detectSystem`, `mapNamasteRow` (Task 2.1)
- Produces:
  - `ensureSchema(driver): Promise<void>`: constraints `namaste_key` (`(t:NamasteTerm) REQUIRE (t.system, t.code) IS NODE KEY`) and `icd_key` (`(e:IcdEntity) REQUIRE e.key IS UNIQUE`), all `IF NOT EXISTS`. Vector indexes are added in Task 4.3.
  - `ingestNamaste(driver, records: NamasteTermRecord[], {batchSize=500}): Promise<{written:number, duplicates:string[]}>`: `UNWIND $rows MERGE (t:NamasteTerm {system:r.system, code:r.code}) SET t += r.props`. `extra` is stored as a JSON string property `extraJson`. Duplicate `(system, code)` pairs within the input keep the first record and are reported.
  - `seed.js`: for every file in `data/raw/namaste/`, read → detect system (fail loudly naming the file if `null`) → map → ingest. Logs `siddha: 1926 rows → N terms (D duplicates)`. Exits non-zero on any error.

- [ ] **Step 1: Write the failing integration tests** (skipped unless `NEO4J_URI` is set; each test cleans up `MATCH (t:NamasteTerm {system:'test'}) DETACH DELETE t`)
  - `ingestNamaste is idempotent`: ingest 3 records with system `'test'` twice → `count(t) === 3`.
  - `ingestNamaste keeps first of duplicate codes`: 2 records with the same code and different terms → 1 node with the first term, and `duplicates` equals `['test:X']`.
  - `ensureSchema can run twice`: no error the second time.
- [ ] **Step 2: Implement** `driver.js`, `schema.js`, `namaste.js`, `seed.js` and the Dockerfile.
- [ ] **Step 3: Write `docs/slices/02-namaste-ingest.md`** with the VM steps:
  ```
  docker compose up -d --build
  docker compose logs seed            # "siddha: 1926 rows → ... terms"
  docker compose run --rm seed npm run test:int    # PASS
  # Neo4j Browser: MATCH (t:NamasteTerm) RETURN t.system, count(*)
  docker compose up seed              # run again → same counts (idempotent)
  ```
  The doc also says: drop `ayurveda.xls` and `unani.xls` from NAMASTE-dw into `data/raw/namaste/` and rerun the seed. If `detectSystem` or the Unani header aliases fail on the real file, fix `headers.js` (with a test using that file's real headers) before closing the slice.
- [ ] **Step 4: STOP.** The user tests on the VM and commits. Suggested message: `slice 2: header-based NAMASTE ingest into neo4j`.

---

## Slice 3 — ICD-11 ingest

### Task 3.1: Fetch ICD-11 MMS and find TM2

**Files:**
- Create: `scripts/bin/fetch-icd.js`: downloads `https://icd.who.int/dev11/Downloads/Download?fileName=LinearizationMiniOutput-MMS-en.zip` (the URL already used by `backend/ICDscript.py`), unzips it with `fflate`, and writes `data/raw/icd11/mms.xlsx` plus `data/raw/icd11/SOURCE.json` `{url, downloadedAt, sha256, release}`
- Create: `scripts/bin/inspect-icd.js`: prints the headers, the row count per `ChapterNo`, and every chapter-26 row with depth ≤ 2 (titles of the top groupings)
- Create: `data/raw/icd11/LICENSE-ICD11.md` (the CC BY-ND 3.0 IGO attribution text and link)
- Create: `docs/slices/03-icd-findings.md`

- [ ] **Step 1: Run** `node scripts/bin/fetch-icd.js` (on the host or the VM; this is the build-time network step). Expected: `data/raw/icd11/mms.xlsx` exists and is larger than 1 MB.
- [ ] **Step 2: Run** `node scripts/bin/inspect-icd.js`. Record in `03-icd-findings.md`:
  - the exact column headers
  - the release string
  - whether chapter 26 contains a Module II grouping covering Ayurveda/Siddha/Unani, with its BlockId or code and its title
  - the number of rows under it
- [ ] **Step 3: Decision gate.**
  - If TM2 is present, Task 3.3 is skipped.
  - If TM2 is absent, Task 3.3 runs.
  - Either way, note the outcome in the findings doc.
- [ ] **Step 4: Ask the user** before committing `mms.xlsx` to git. It's required for offline Docker builds, and the ND licence allows unmodified redistribution with attribution. Recommend committing it.

### Task 3.2: ICD linearization parser (packages/core)

**Files:**
- Create: `packages/core/src/icd/parseLinearization.js`
- Create: `packages/core/test/fixtures/icd-mini.csv`: about 15 rows hand-copied from the real `mms.xlsx` using the real headers. It must include:
  - a chapter row
  - a block without a code
  - nested codes at depths 1–3
  - one chapter-26 TM2 subtree (or the TM1 subtree if TM2 is absent)
  - one chapter-X (extension) row
- Test: `packages/core/test/icd.test.js`

**Interfaces:**
- Consumes: `readTable` (Task 2.1)
- Produces:
  - `parseLinearization(rows: Record<string,string>[], {tm2RootKeys: string[]}): IcdRecord[]`
  - `IcdRecord = {key, code|null, uri, title, depth, chapter, classKind, isLeaf, parentKey|null, kind:'TM2'|'TM1'|'BIO'|'OTHER'}`
  - `key` = `code` if present, else `BlockId`, else `CH<ChapterNo>`.
  - `title` has its leading dash-depth markers stripped. This is the same regex as `sanitizeTitle` in `backend/routes/mappings.js`; depth = the count of stripped `-`.
  - `parentKey` comes from a depth stack in file order.
  - `kind`:
    - a descendant of, or equal to, any `tm2RootKeys` → `TM2`
    - other chapter 26 → `TM1`
    - chapters 01–25 → `BIO`
    - V, X and everything else → `OTHER`
  - `tm2RootKeys` comes from the Task 3.1 findings and is stored in `packages/core/src/icd/tm2.json`.

- [ ] **Step 1: Write the failing tests** against `icd-mini.csv`:
  - The record count equals the fixture's row count.
  - The chapter row has `key` `CH01` (or the fixture's chapter) and `parentKey === null`.
  - A depth-2 code's `parentKey` is its depth-1 block's key.
  - The title `'- - Cholera due to Vibrio cholerae 01'` becomes `'Cholera due to Vibrio cholerae 01'` with depth 2. Use whatever real row the fixture has, and assert its exact stripped title.
  - The TM2 root and its descendants have `kind === 'TM2'`; the chapter-X row has `kind === 'OTHER'`; a chapter-01 code has `kind === 'BIO'`.
  - Every `parentKey` that isn't null exists as some record's `key`.
- [ ] **Step 2: Run** the tests. Expected: FAIL. **Step 3: Implement. Step 4: Run.** Expected: PASS.

### Task 3.3 (conditional, only if TM2 is absent from the MMS file): TM2 fetch via the WHO API at build time

**Files:**
- Create: `scripts/bin/fetch-tm2.js`. It uses `WHO_CLIENT_ID` / `WHO_CLIENT_SECRET` from `.env` with the token flow already in `backend/utils/icdMapper.js` (but with TLS verification **on**). It walks the TM2 root from `https://id.who.int/icd/release/11/<release>/mms/<id>` (`API-Version: v2`), and writes `data/raw/icd11/tm2.json` as rows with the same column names `parseLinearization` reads, plus `Synonyms` (joined with `|`).
- Modify: `scripts/bin/seed.js` to merge `tm2.json` rows into the MMS rows before parsing.
- Test: `packages/core/test/icd.test.js`. Add `parseLinearization accepts tm2.json-shaped rows` (one fixture row → `kind 'TM2'`).

- [ ] Steps: failing test → implement → run the fetch once → commit `tm2.json` (ask the user, as in 3.1) → the test passes.

### Task 3.4: ICD ingest + hierarchy edges

**Files:**
- Create: `scripts/src/ingest/icd.js`
- Modify: `scripts/bin/seed.js` (after NAMASTE: read `data/raw/icd11/mms.xlsx` → parse → ingest; log the counts per kind)
- Test: `scripts/test/int/icd.int.test.js`

**Interfaces:**
- Consumes: `parseLinearization`, `ensureSchema`
- Produces: `ingestIcd(driver, records: IcdRecord[], {batchSize=1000}): Promise<{nodes:number, edges:number, byKind:Record<string,number>}>`
  - Nodes: `MERGE (e:IcdEntity {key})`, with `SET` on all the other fields.
  - Edges: a second pass, `MERGE (c)-[:CHILD_OF]->(p)`.
  - `text` (what gets embedded) = `title`, plus `' | ' + synonyms` when they're present.

- [ ] **Step 1: Write the failing integration tests** (using the `icd-mini.csv` fixture, keys prefixed `test-`, cleaned up afterwards):
  - Ingesting twice → same node and edge counts.
  - `MATCH (c {key:<depth-2 key>})-[:CHILD_OF]->(p) RETURN p.key` equals the expected parent.
  - `byKind.TM2 > 0`.
- [ ] **Step 2: Implement. Step 3: Write `docs/slices/03-icd-ingest.md`.** VM steps: `docker compose up -d --build`; seed logs show the counts per kind; `npm run test:int` passes; and a Browser query `MATCH (e:IcdEntity {kind:'TM2'}) RETURN e LIMIT 25` shows the TM2 tree.
- [ ] **Step 4: STOP.** The user tests and commits. Suggested message: `slice 3: ICD-11 MMS + TM2 ingest with hierarchy`.

---

## Slice 4 — Embeddings, vector index, matching, three bands

### Task 4.1: Embedder (packages/core)

**Files:**
- Create: `packages/core/src/embed/model.json`: `{ "modelId": "Xenova/bge-small-en-v1.5", "pooling": "cls", "dim": 384, "queryPrefix": "", "dtype": "q8" }`. This is the starting choice; Task 4.5 may replace it.
- Create: `packages/core/src/embed/embedder.js`
- Test: `packages/core/test/embedder.test.js` (downloads the model on the first run; it's tagged `slow`, and `npm test` includes it)

**Interfaces:**
- Produces: `createEmbedder(cfg = model.json, {cacheDir?, allowRemote=true}): Promise<{modelId:string, dim:number, embed(texts:string[]): Promise<Float32Array[]>}>`
  - Uses the `feature-extraction` pipeline with `{pooling: cfg.pooling, normalize: true}`.
  - Batches internally (32 at a time).
  - `cosine(a: Float32Array, b: Float32Array): number` is exported from `packages/core/src/embed/cosine.js` (a dot product, since inputs are normalised).

- [ ] **Step 1: Write the failing tests**:
  - `embed returns dim-length unit vectors`: length 384, |norm − 1| < 1e-3.
  - `related terms score higher`: `cosine(e('diabetes mellitus'), e('high blood sugar disease')) > cosine(e('diabetes mellitus'), e('fracture of femur'))`.
  - `embed([]) returns []`.
- [ ] **Step 2–4:** fail → implement → pass.

### Task 4.2: Scoring + bands (packages/core)

**Files:**
- Create: `packages/core/src/match/lexical.js`, `packages/core/src/match/score.js`, `packages/core/src/match/bands.js`, `packages/core/src/match/thresholds.json`, `packages/core/src/match/looksLikeCode.js`
- Test: `packages/core/test/match.test.js`

**Interfaces:**
- Produces:
  - `lexicalScore(query: string, candidateText: string): number` in [0,1]: the token-set overlap `|Q∩C| / |Q|` over `normalizeText` tokens, with a small stopword list (`of, the, and, due, to, in, with, other, unspecified, disorder, disorders, disease, diseases`). Returns 0 when the query has no tokens.
  - `combineScore(cosine: number, lexical: number, w = {cos: 0.8, lex: 0.2}): number`
  - `assignBands(scored: {score:number}[], kind:'TM2'|'BIO', t = thresholds.json): Band[]`, where `Band = 'CONFIRMED'|'COULD_BE'|'REJECTED'`. The input is sorted descending. The rules (copied from spec §5.2):
    ```
    for each candidate i:
      if score < t[kind].low                                    → REJECTED
      else if i === 0 && score >= t[kind].high
              && score - (scored[1]?.score ?? -Infinity) >= t[kind].margin → CONFIRMED
      else                                                      → COULD_BE
    ```
  - `overallBand(bands: Band[]): Band` = `bands[0] ?? 'REJECTED'`
  - `thresholds.json` starts as `{"TM2":{"high":0.80,"low":0.55,"margin":0.05},"BIO":{"high":0.78,"low":0.50,"margin":0.05},"weights":{"cos":0.8,"lex":0.2},"calibrated":false}`. Task 4.5 overwrites it.
  - `looksLikeCode(s: string): boolean`: true when `normalizeCode(s)` matches `/^[A-Za-z]{1,6}([-.]?[A-Za-z0-9]{1,6}){0,4}$/` and contains no space. This is only a hint: the API confirms the code exists before treating it as one.

- [ ] **Step 1: Write the failing tests** (thresholds passed explicitly: `{TM2:{high:0.8,low:0.55,margin:0.05}}`):
  - `[0.85, 0.70]` → `['CONFIRMED','COULD_BE']`
  - `[0.85, 0.83]` → `['COULD_BE','COULD_BE']` (ambiguous)
  - `[0.80, 0.70]` → `['CONFIRMED','COULD_BE']` (`high` is inclusive)
  - `[0.79, 0.60, 0.40]` → `['COULD_BE','COULD_BE','REJECTED']`
  - `[0.40]` → `['REJECTED']`; `[0.90]` (a single candidate) → `['CONFIRMED']`; `[]` → `[]`, and `overallBand([])` is `'REJECTED'`
  - `lexicalScore('Metabolic disorders', 'Metabolic syndrome') === 1`, because "disorders" is a stopword.
  - `lexicalScore('', 'x') === 0`; `lexicalScore('மாற்ற நோய்', 'மாற்ற')` > 0 without throwing.
  - `looksLikeCode`: true for `'SM12'`, `' A1 '`, `'﻿AAA-1.2'`; false for `'Madhumeha disease'` and `''`.
- [ ] **Step 2–4:** fail → implement → pass.

### Task 4.3: Embed nodes + vector indexes in the seed; bake the model into images

**Files:**
- Create: `scripts/src/embed/indexVectors.js`, `scripts/bin/prefetch-model.js`
- Modify: `scripts/src/neo4j/schema.js`: add `ensureVectorIndexes(driver, dim)`
- Modify: `scripts/bin/seed.js`: after ingest, embed, then create the indexes
- Modify: `scripts/Dockerfile` and `apps/offline/Dockerfile`: `RUN node scripts/bin/prefetch-model.js` with `HF_HOME=/models`; at runtime set `allowRemote=false` and `cacheDir=/models`
- Test: `scripts/test/int/vectors.int.test.js`

**Interfaces:**
- Consumes: `createEmbedder`, `cosine`
- Produces:
  - `embedNodes(driver, embedder, {label:'NamasteTerm'|'IcdEntity', where?:string, batch=64}): Promise<{embedded:number, skipped:number}>`. It only processes nodes `WHERE n.embedding IS NULL OR n.modelId <> $modelId`, and for IcdEntity only `kind IN ['TM2','BIO']`. It sets `n.embedding` (a list of floats) and `n.modelId`.
  - `ensureVectorIndexes(driver, dim)`: creates `namaste_vec` and `icd_vec`:
    ```
    CREATE VECTOR INDEX icd_vec IF NOT EXISTS FOR (e:IcdEntity) ON e.embedding
    OPTIONS {indexConfig: {`vector.dimensions`: $dim, `vector.similarity_function`: 'cosine'}}
    ```
    If an index exists with a different dimension (after a model change), drop it and recreate it.
  - `cosineFromNeo4j(s: number): number` = `2*s − 1`, exported from `packages/core/src/match/score.js`.

- [ ] **Step 1: Write the failing integration tests**:
  - `embedNodes skips already-embedded nodes`: run twice; the second run has `embedded === 0`.
  - `embedNodes re-embeds on modelId change`: set one node's `modelId` to `'old'` → the next run has `embedded === 1`.
  - `neo4j cosine score normalisation`: query `db.index.vector.queryNodes('icd_vec', 1, <a node's own embedding>)` gives a top score `s` with `|cosineFromNeo4j(s) − 1| < 1e-3`. For a second node B, `|cosineFromNeo4j(score_B) − cosine(vecA, vecB)| < 1e-3`. **If this fails, stop and fix `cosineFromNeo4j` to match the observed formula before going on.**
- [ ] **Step 2–3:** implement; the tests pass on the VM.

### Task 4.4: Match service + precomputed MATCH edges + `/api/match`

**Files:**
- Create: `packages/core/src/match/rank.js`: pure ranking and banding over raw candidates (shared with the online app)
- Create: `apps/offline/lib/embedder.js` (singleton `getEmbedder()`), `apps/offline/lib/match.js`, `apps/offline/app/api/match/route.js`
- Create: `scripts/bin/precompute-matches.js` (also called at the end of `seed.js`)
- Test: `packages/core/test/rank.test.js`, `apps/offline/lib/match.test.js` (fake driver and embedder), `scripts/test/int/match.int.test.js`

**Interfaces:**
- Consumes: `assignBands`, `combineScore`, `lexicalScore`, `cosineFromNeo4j`, `looksLikeCode`, `normalizeCode`
- Produces:
  - `rankCandidates(queryText: string, raw: {key, code, title, kind, text, cosine}[], kind, {k=3, thresholds}): Candidate[]`, where `Candidate = {key, code, title, kind, cosine, lexical, score, band, matchedText}`, sorted by `score`, top `k`.
  - `matchText(driver, embedder, input: string, {k=3}): Promise<MatchResult>`, where `MatchResult = {input, resolvedTerm: {system, code, term, text}|null, queryText, TM2: Candidate[], BIO: Candidate[], overall: {TM2: Band, BIO: Band}}`.
    - If `looksLikeCode(input)`, look up `NamasteTerm` by `toUpper(code) = toUpper($code)` after `normalizeCode`. If found, `queryText = term.text`; if not found, treat the input as text.
    - Vector query: `db.index.vector.queryNodes('icd_vec', 60, $vec)`, then filter `node.kind = $kind`, convert the score with `cosineFromNeo4j`, then `rankCandidates`.
  - `GET /api/match?q=<string>&k=<1..10>` → 200 `MatchResult`.
    - 400 `{error:'q is required'}` for empty or whitespace input; 400 `{error:'q too long'}` for more than 500 characters.
    - 503 `{error:'database unavailable'}` when the driver throws a `ServiceUnavailable` or connection error.
  - `precomputeMatches(driver, embedder, {k=3}): Promise<{terms:number, edges:number}>`. For each NamasteTerm it deletes its existing `MATCH` edges **where `review IS NULL`** (human overrides survive), then `MERGE (t)-[m:MATCH]->(e)` with `SET m += {score, cosine, lexical, rank, band, modelId}` for TM2 and BIO top `k`. It uses the stored term embedding, so it never re-embeds.

- [ ] **Step 1: Write the failing tests**:
  - `rank.test.js`:
    - A higher cosine wins when lexical scores tie.
    - An equal cosine with a higher lexical wins.
    - It returns at most `k`.
    - Bands are attached, and `matchedText === raw.text`.
  - `match.test.js` (fake driver and embedder):
    - `'  sm12\r'` resolves the term with code `SM12`, and `queryText` is the term's text.
    - `'Madhumeha'` (not a code) has `resolvedTerm === null`, and `queryText === 'Madhumeha'`.
    - When the driver throws `Neo4jError` code `ServiceUnavailable`, the route handler returns status 503 with a JSON body.
    - `q=''` → 400; `q='x'.repeat(501)` → 400.
  - `match.int.test.js` (VM): after seed, `GET /api/match?q=Metabolic%20disorders` returns 1–3 TM2 and 1–3 BIO candidates, each with a `band` in the allowed set; running `precomputeMatches` twice leaves the same `MATCH` edge count; a `MATCH` edge with `review:'CONFIRMED'` set by hand survives a rerun.
- [ ] **Step 2–4:** fail → implement → pass (unit tests on the host, integration tests on the VM).

### Task 4.5: Gold set, model choice, threshold calibration

**Files:**
- Create: `data/eval/gold.csv`. Columns: `system,namc_code,namc_term,expected_tm2,expected_bio,verified,notes`.
  - The builder drafts about 40 Siddha rows, spread across categories (metabolic, fever, skin, joint, digestive, respiratory, mental), with ICD codes taken from the ingested data via `/api/match` plus the ICD browser.
  - Every row is `verified=false` until the user or a domain expert checks it.
- Create: `scripts/bin/eval.js`, `scripts/src/eval/metrics.js`
- Test: `scripts/test/eval.test.js` (unit, pure metrics)
- Create: `docs/slices/04-eval.md` (generated report)

**Interfaces:**
- Produces:
  - `topKHit(results: Candidate[], expectedCode: string, k: number): boolean`
  - `calibrate(samples: {score:number, secondScore:number|null, correct:boolean}[], {targetPrecision=0.90}): {high:number, low:number, margin:number, precision:number, coverage:number}`.
    - It grid-searches `high ∈ [0.50, 0.95]`, step 0.01, and `margin ∈ {0, 0.02, 0.05, 0.08}`.
    - It picks the combination with the largest coverage (the share of samples banded CONFIRMED) whose CONFIRMED precision is ≥ the target.
    - `low` = the largest value below which ≤ 5 % of samples are correct.
  - `eval.js --models <id,id,...>`: for each model, rebuilds the embeddings in a scratch Neo4j database (or the in-memory cosine from `packages/core`; the builder decides, but it must not touch the live index), then reports top-1 and top-3 per kind and runs `calibrate`. It writes the winning model to `model.json` and its thresholds to `thresholds.json` with `"calibrated": true, "goldVerified": <all rows verified>`.
  - Models to compare: `Xenova/bge-small-en-v1.5`, `Xenova/all-MiniLM-L6-v2`, plus any PubMedBERT-family sentence model with ONNX weights the builder finds on the Hub. It must load in transformers.js and be ≤ 130 MB quantised.

- [ ] **Step 1: Write the failing tests** for `topKHit` (a hit at rank 3 counts for k=3, not for k=1) and `calibrate` (on a synthetic set where every score ≥ 0.8 is correct and every score below it is wrong, it returns `high` 0.80 ± 0.01 with precision 1.0).
- [ ] **Step 2–4:** fail → implement → pass.
- [ ] **Step 5: Run** `node scripts/bin/eval.js` on the VM. `04-eval.md` shows a table of model × kind × top-1 / top-3, the chosen thresholds, and a confusion of bands against correctness.
- [ ] **Step 6: Write `docs/slices/04-matching.md`** with the VM steps (rebuild; the seed logs embedding counts; `curl 'localhost:3000/api/match?q=Madhumeha'` and `?q=A`; `npm run test:int`). Then point the user to `gold.csv` to verify. Once they've verified it, rerun `eval.js` so `goldVerified` becomes `true`.
- [ ] **Step 7: STOP.** The user tests and commits. Suggested message: `slice 4: embeddings, vector search, three-band matching`.

---

## Roadmap: slices 5–13 (detailed plan written after slice 4)

Each one keeps the same pattern: a test-first task in `packages/core` where the logic is shareable, a thin Next.js layer, `docs/slices/NN-*.md`, then STOP.

| # | Slice | Deliverable | Acceptance |
|---|---|---|---|
| 5 | Offline UI: search + term detail + explicit search | `/` search box (code or text) → result page with TM2/BIO candidates, band badges, matched text; COULD BE THAT opens a panel with side-by-side candidates and an ICD free-text search (`GET /api/icd/search?q=`) | Unstyled, theme tokens only (`app/theme.css` CSS vars) |
| 6 | Review workflow | `POST /api/review {system, code, icdKey, decision}` sets `MATCH.review/reviewedAt/note`; `/review` queue ordered COULD_BE → CONFIRMED → REJECTED | Override survives reseed (already pinned in 4.4) |
| 7 | Batch upload | `/upload` takes multiple CSV/TSV/TXT/XLS/XLSX (`readTable`, column auto-detect: code-like columns vs text columns); results grouped by band; CSV download | 1,000-row file finishes with a progress indicator; malformed file reports its name and the row, doesn't kill the batch |
| 8 | FHIR export | `packages/core/src/fhir/{codeSystem,conceptMap}.js`; `GET /api/export/fhir?type=codesystem|conceptmap`; ConceptMap `equivalence`: CONFIRMED → `equivalent`, COULD_BE → `relatedto` (only if reviewed or opted in), REJECTED excluded | Validates against the FHIR R4 JSON schema in tests |
| 9 | Bundle export | `scripts/bin/export-bundle.js` → `data/bundle/{manifest.json, icd.json, namaste.json, icd.vec.bin, namaste.vec.bin, thresholds.json, confirmed.json}`, int8 + per-vector scale | Round-trip test: dequantised cosine within 0.01 of float; total ≤ 20 MB |
| 10 | Online web app | `apps/web` Next.js `output:'export'`; Web Worker loads the bundle + model, brute-force cosine, `rankCandidates` from core; multi-file upload; explicit search; service worker for offline after first visit | Network tab shows no request carrying file content; same top-3 as `/api/match` for 10 sample queries |
| 11 | Graph view | Term neighbourhood (term → MATCH edges → ICD → CHILD_OF ancestors), via a small client graph lib | Renders the 1-hop + ancestors of any term |
| 12 | Styling pass | Applies the user's "vibe" to both apps via theme tokens | Blocked until the user gives the direction |
| 13 | Retire `backend/` | Delete legacy, rewrite README (offline compose quickstart, online link, data sources, licence attribution) | Nothing imports from `backend/` |

Optional, after slice 4 if TM2/BIO top-3 is weak: `scripts/bin/enrich-icd.js`, a one-time WHO API pull of synonyms and definitions into `data/raw/icd11/enrich.json`, folded into `IcdEntity.text`. MiniOutput has titles only, and the spec's "title + synonyms + definition" text needs this.
