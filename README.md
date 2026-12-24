<br />

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/logo-dark.svg" />
    <img src="docs/brand/logo.svg" alt="NAMASTE to ICD-11 logo: one term branching to two codes" width="112" />
  </picture>
</p>

<h1 align="center">NAMASTE to ICD-11</h1>

<p align="center">
  <b>Say it in Sanskrit. File it in ICD-11.</b><br />
  Gives every Ayurveda and Siddha diagnosis its traditional medicine code and the closest biomedical one.<br />
  Runs offline in Docker with a graph database, or entirely inside your browser.
</p>

<p align="center">
  <a href="data/README.md"><img alt="ICD-11 release 2026-01" src="https://img.shields.io/badge/ICD--11-2026--01-B87900?style=flat-square&labelColor=12332B" /></a>
  <a href="#fhir-and-csv"><img alt="FHIR R4" src="https://img.shields.io/badge/FHIR-R4-51635B?style=flat-square&labelColor=12332B" /></a>
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-51635B?style=flat-square&labelColor=12332B&logo=nextdotjs&logoColor=F1F6F2" />
  <img alt="Node.js 24" src="https://img.shields.io/badge/Node.js-24-51635B?style=flat-square&labelColor=12332B&logo=nodedotjs&logoColor=F1F6F2" />
  <a href="#the-graph"><img alt="Neo4j 2026.10" src="https://img.shields.io/badge/Neo4j-2026.10-51635B?style=flat-square&labelColor=12332B&logo=neo4j&logoColor=F1F6F2" /></a>
  <a href="#quick-start"><img alt="Docker Compose" src="https://img.shields.io/badge/docker-compose-51635B?style=flat-square&labelColor=12332B&logo=docker&logoColor=F1F6F2" /></a>
  <br />
  <a href="#how-good-is-it"><img alt="4,818 NAMASTE terms" src="https://img.shields.io/badge/NAMASTE%20terms-4%2C818-B87900?style=flat-square&labelColor=12332B" /></a>
  <a href="#how-it-works"><img alt="12,695 ICD-11 codes" src="https://img.shields.io/badge/ICD--11%20codes-12%2C695-51635B?style=flat-square&labelColor=12332B" /></a>
  <a href="#two-ways-to-run-it"><img alt="Works offline" src="https://img.shields.io/badge/works-offline-B87900?style=flat-square&labelColor=12332B" /></a>
  <a href="#security-and-privacy"><img alt="Files sent to a server by the online app: none" src="https://img.shields.io/badge/files%20uploaded-none-51635B?style=flat-square&labelColor=12332B" /></a>
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#a-tour">Tour</a> ·
  <a href="#two-ways-to-run-it">Offline or online</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#api">API</a> ·
  <a href="#limitations-the-honest-version">Limitations</a> ·
  <a href="#troubleshooting">Troubleshooting</a> ·
  <a href="#roadmap">Roadmap</a>
</p>

<br />

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/01-hero-dark.png" />
    <img src="docs/screenshots/01-hero-light.png" alt="Offline app landing page: 'From Ayush diagnosis to ICD-11 code, on your own machine', with madhumeha linked to SP60 and 5A14, both confirmed" width="900" />
  </picture>
</p>

> [!IMPORTANT]
> **This helps with coding, not with diagnosis.** Automatic matches are suggestions for a clinician or coder to check. The project is independent and is not run or endorsed by WHO or the Ministry of Ayush.

<br />

## Why NAMASTE to ICD-11?

India's Ayush systems record disease with NAMASTE codes. Hospitals, insurers and health statistics use ICD-11. Since ICD-11 gained a traditional medicine chapter (Module TM2), one diagnosis can need two codes, and looking both up by hand for thousands of Sanskrit and Tamil terms is slow. This does the looking up, and tells you when it isn't sure.

| | |
|---|---|
| **Two codes for every term** | The traditional medicine code (ICD-11 TM2) and the closest biomedical code (chapters 1–25), side by side. |
| **Three honest outcomes** | **Confirmed**, **Could be that** or **Rejected**. A guess never looks like a fact. |
| **Official mappings first** | 788 terms already carry a TM2 code in the published NAMASTE sheet. Those are used as they are. |
| **Matches by meaning** | A medical language model links "high blood pressure" to Essential hypertension, with no shared words. |
| **Several files at once** | CSV, TSV, TXT, XLS and XLSX, with codes or written diagnoses. |
| **You have the last word** | Confirm, reject or pick another code. The offline app remembers, even after the data is reloaded. |
| **A graph you can walk** | Follow a term to its codes and up the ICD-11 tree, or start from a code and see its terms. |
| **FHIR R4 out of the box** | ConceptMap and CodeSystem files, plus a plain CSV. |
| **No internet needed** | No WHO account, no API key, no cloud service while it runs. |

<p align="center">
  <img src="docs/screenshots/09-examples.png" alt="Four real results: madhumeha is SP60 and 5A14, both confirmed. Jvara is SP51 confirmed and MG26 could be that. Mancal noy is SM41 and ME10.1, both confirmed. Ammai noy has no TM2 match and is 1F03 Measles, confirmed" width="880" />
</p>

<br />

## Quick start

You need **Docker** with Compose, about 4 GB of free memory and 8 GB of disk.

```sh
git clone https://github.com/Th3C0d3Mast3r/NAMASTE-API.git
cd NAMASTE-API
cp .env.example .env
docker compose up --build
```

Change the password in `.env` before the first start. Open **http://localhost:3000** once the `seed` service has finished loading the data. The commands are the same in PowerShell.

Only want the online app? It needs **Node.js 24** and no database:

```sh
npm install
npm run bundle
npm run dev -w apps/web
```

Open **http://localhost:3001**.

<br />

## Two ways to run it

Both use the same matching code and give the same matches.

| | Offline app | Online app |
|---|---|---|
| **Runs in** | Docker: Neo4j and Next.js | Your browser, from static files |
| **Internet** | Only while building the images | First visit, then optional |
| **Your files** | Stay on your machine | Stay in the browser tab |
| **Your decisions** | Saved in Neo4j | Kept until you close the page |
| **Review list and graph** | Yes | No |
| **CSV and FHIR files** | Yes | Yes |
| **Best for** | A team building a checked mapping | Looking up a term or a list right now |

<p align="center">
  <img src="docs/screenshots/02-online.png" alt="Online app landing page: 'Say it in Sanskrit. File it in ICD-11.' with a search box and the madhumeha example" width="860" />
</p>

<br />

## A tour

### 1 · Search a term

Type a NAMASTE code, a name in Sanskrit or Tamil (with or without diacritics), or plain English. Each side shows its best code, the score and what it matched on.

<p align="center"><img src="docs/screenshots/03-search.png" alt="Search result for Madhumeha: SP60 confirmed as the published mapping, 5A14 confirmed with score 0.96, type 2 and type 1 diabetes as could be that" width="860" /></p>

### 2 · Decide when it isn't sure

When nothing is close enough to trust, you get **Could be that** and an ICD-11 search box opens right there.

<p align="center"><img src="docs/screenshots/04-could-be-that.png" alt="Search for joint pain: biomedical side confirmed as ME82 Pain in joint with 0.99, traditional medicine side could be that, with three candidates and an open search box" width="860" /></p>

### 3 · Match whole files

Drop a clinic list. Columns are found by their headings, and `.txt` files are read line by line. Filter by outcome, open any row to change it, then download.

<p align="center"><img src="docs/screenshots/05-files.png" alt="A CSV and a TXT file matched together in the online app: 11 entries, 7 confirmed and 4 could be that, each with its TM2 and biomedical code" width="860" /></p>

### 4 · Review and explore (offline app)

<table>
<tr>
<td width="50%"><img src="docs/screenshots/06-review.png" alt="Review list with 1,965 doubtful traditional medicine matches, filterable by side, outcome, system and status" /></td>
<td width="50%">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/07-graph-dark.png" />
    <img src="docs/screenshots/07-graph.png" alt="Graph of jvara: a solid line to SP51 as official mapping, dashed and dotted lines to weaker candidates, and their ICD-11 parent groups" />
  </picture>
</td>
</tr>
<tr>
<td>Every doubtful match in one list, ready for a decision.</td>
<td>A term, its candidates and their place in the ICD-11 tree.</td>
</tr>
</table>

### 5 · Export

<p align="center"><img src="docs/screenshots/08-export.png" alt="Export page with FHIR ConceptMap, CodeSystem for Ayurveda and Siddha, and a CSV table" width="820" /></p>

<br />

## How it works

```mermaid
flowchart LR
  S["NAMASTE sheets"] --> B["build-index"]
  I["ICD-11 list from WHO"] --> B
  M["SapBERT language model"] --> B
  B --> X["data/index<br/>vectors and matches"]
  X -->|seed| N[("Neo4j")]
  N --> O["Offline app"]
  X -->|bundle| W["Online app<br/>matching in a web worker"]
  O --> F["FHIR R4 and CSV"]
  W --> F
```

1. **Published mapping.** The Ayurveda sheet already contains 788 TM2 codes. They are used directly.
2. **Meaning.** Everything else is compared with ICD-11 titles by [SapBERT](https://huggingface.co/Xenova/SapBERT-from-PubMedBERT-fulltext), a model trained on medical synonyms (90% of the score), plus word overlap (10%). A term can also reach a TM2 code through a similar term that has a published mapping.
3. **Thresholds.** The score and its lead over the second-best answer decide the outcome.
4. **People.** Your decision overrules the automatic outcome and survives data reloads.

| Side | Confirmed | Could be that | Rejected |
|---|---|---|---|
| **Traditional medicine** | 0.83 or more, and 0.05 ahead | 0.60 or more | under 0.60 |
| **Biomedicine** | 0.86 or more, and 0.05 ahead | 0.65 or more | under 0.65 |

Matches that depend on this project's own Sanskrit word list are never confirmed automatically.

### How good is it?

| Side | Tested | Confirmed automatically | Of those, right |
|---|---|---|---|
| **Traditional medicine** | 431 | 71 | 66 (93%) |
| **Biomedicine** | 89 | 52 | 51 (98%) |

It confirms little, and what it confirms is usually right. The thresholds were set on this same data, so expect slightly lower numbers on new terms. The full report is in [data/eval/REPORT.md](data/eval/REPORT.md).

### The graph

```
(:NamasteTerm)-[:MATCH {score, band, method, review}]->(:IcdEntity)-[:CHILD_OF]->(:IcdEntity)
```

Open Neo4j Browser at http://localhost:7474 and ask which terms share a confirmed TM2 code:

```cypher
MATCH (a:NamasteTerm)-[m:MATCH]->(e:IcdEntity {kind: 'TM2'})
WHERE coalesce(m.review, m.band) = 'CONFIRMED'
RETURN e.code, e.title, collect(a.term)[..5] AS terms, count(*) AS n
ORDER BY n DESC LIMIT 20
```

<br />

## FHIR and CSV

Exports are FHIR R4 and marked as draft. The wording is careful on purpose:

| Match | Written in the ConceptMap as |
|---|---|
| Published as the same condition, or confirmed by a person | `equivalent` |
| Published under a broader code | `wider` |
| Confirmed automatically | `relatedto` |
| Could be that (only if you ask for them) | `inexact` |

<br />

## API

The offline app answers these at `http://localhost:3000`.

| Request | What it does |
|---|---|
| `GET /api/match?q=Madhumeha` | Matches one term. Optional: `system`, `k` (1 to 10 candidates). |
| `POST /api/match` | Matches up to 50 at once: `{"inputs": ["EC-3", "joint pain"]}`. |
| `GET /api/icd?q=fever&kind=TM2` | Searches ICD-11. `kind` is `TM2` or `BIO`. |
| `GET /api/review` | Lists matches. Filters: `kind`, `band`, `system`, `done`, `page`, `size`. |
| `POST /api/review` | Saves a decision: `system`, `code`, `key`, `decision`, `note`. |
| `GET /api/graph?system=ayurveda&code=…` | The graph around a term. Use `icd=` to start from an ICD-11 entity. |
| `GET /api/export/conceptmap` | FHIR ConceptMap. `couldBe=1` adds doubtful matches. |
| `GET /api/export/codesystem?system=siddha` | FHIR CodeSystem of one system. |
| `GET /api/export/csv` | Every term with its best match on each side. |
| `GET /api/health` | 200 when Neo4j answers, 503 when it doesn't. |

<br />

## Configuration

Settings live in `.env`:

| Variable | Default | Meaning |
|---|---|---|
| `NEO4J_PASSWORD` | `change-me-please` | Database password. At least 8 characters, no `$` or quotes. |
| `NEO4J_TAG` | `2026.10.2-community` | Neo4j image version. |
| `APP_PORT` | `3000` | Port of the offline app. |
| `WEB_PORT` | `3001` | Port of the online app in Docker. |
| `FHIR_BASE_URL` | `http://localhost:3000/fhir` | Address written into the FHIR files. Use a domain you control before publishing them. |

Thresholds, weights and the model are in [packages/core/src/config.json](packages/core/src/config.json).

### Adding Unani, or a newer sheet

Put the `.xls` from the [NAMASTE portal](https://namaste.ayush.gov.in) into `data/raw/namaste/`, with the system in its file name (`unani.xls`). No conversion to `.xlsx` is needed. Then:

```sh
npm run build-index
docker compose up --build
```

Without Node on your machine, skip the first command: Docker does it while building.

### Hosting the online app

```sh
docker compose --profile web up --build web
```

Or run `npm run build:web` and put `apps/web/out` on any static host. A site under a sub-path, such as GitHub Pages, needs `NEXT_PUBLIC_BASE_PATH=/repo-name` during the build. The *Publish online app* workflow sets that for you and runs only when you start it. Pages builds fetch the 105 MB language model from Hugging Face on the first free-text search, because GitHub refuses files over 100 MB.

### Commands

| Command | What it does |
|---|---|
| `npm test` | Unit tests |
| `npm run test:int` | Tests against a seeded Neo4j (`NEO4J_URI`, `NEO4J_USER`, `NEO4J_PASSWORD`) |
| `npm run eval -- --write` | Measures matching quality and writes the report |
| `npm run seed` | Loads Neo4j. `-- --force` reloads it. |
| `npm run bundle -- --with-model` | Prepares the online app's data, including the language model |
| `npm run fetch-icd` | Downloads the ICD-11 list again |

<br />

## Project structure

```
NAMASTE-API/
├── apps/
│   ├── offline/        # Next.js app and API on top of Neo4j
│   └── web/            # static online app, matching in a web worker
├── packages/
│   ├── core/           # matching, thresholds, file reading, FHIR
│   └── ui/             # screens and landing sections shared by both apps
├── scripts/            # download, index, seed and evaluate
├── data/
│   ├── raw/            # NAMASTE sheets and the ICD-11 list, unmodified
│   ├── index/          # precomputed vectors and matches
│   └── eval/           # test set and quality report
├── docs/               # design, test guides, logo and screenshots
├── backend/            # the first Mongo and Express version, no longer used
├── Dockerfile          # seed, offline and web images
└── docker-compose.yml
```

Each app's colours and fonts sit in its own `app/theme.css`.

<br />

## Security and privacy

- **Online app:** files and search text are matched in the browser tab and never sent anywhere. The text you type stays behind `#` in the address, which browsers don't send to the server.
- **Offline app:** nothing leaves your machine. There is no login, so keep it on a network you trust.
- **Neo4j ports** 7474 and 7687 are open on the machine that runs Docker. Change the default password.

<br />

## Limitations: the honest version

1. **A person still has to check.** Most terms end as "Could be that" or "Rejected".
2. **The biomedical test set is small.** It has 89 entries, and no clinician has checked it yet.
3. **Unani is missing.** The reader supports it, but the sheet isn't included yet.
4. **No synonyms from WHO.** Only ICD-11 titles are used, so unusual wording often misses.
5. **English and transliterated names work best.** Free text in Hindi or Tamil only matches when it is a NAMASTE name.
6. **One shared set of decisions.** The offline app has no user accounts and doesn't record who decided.

<br />

## Troubleshooting

<details>
<summary><b>"copy .env.example to .env first"</b></summary>

Docker Compose found no password. Run `cp .env.example .env`, change the password and start again.
</details>

<details>
<summary><b>The offline app doesn't open yet</b></summary>

It waits until Neo4j is healthy and the data is loaded. Run `docker compose logs -f seed` to watch. If Neo4j keeps restarting, give Docker at least 4 GB of memory.
</details>

<details>
<summary><b>Neo4j rejects the password after I changed it</b></summary>

Neo4j keeps the password from its first start. Use the old one, or change it in Neo4j Browser. `docker compose down -v` also resets it, but **deletes every review decision**.
</details>

<details>
<summary><b>The first free-text search in the online app is slow</b></summary>

It downloads the 105 MB language model once and keeps it in the browser. Codes and exact NAMASTE names work without it.
</details>

<details>
<summary><b>Port 3000 is already in use</b></summary>

Set `APP_PORT` in `.env` to a free port and start again.
</details>

<br />

## Roadmap

| Version | What | Status |
|---|---|---|
| First version | Word-by-word search through the WHO API, with Mongo and Express | Replaced |
| Current | Neo4j graph, matching by meaning, offline and online apps, FHIR export | In this repository |
| Next | Unani sheet | Planned |
| Next | Clinician-checked test set | Planned |
| Later | WHO synonyms for better recall | Idea |

<br />

## Data and licences

| What | Source | Terms |
|---|---|---|
| **ICD-11** | World Health Organization | [CC BY-ND 3.0 IGO](https://creativecommons.org/licenses/by-nd/3.0/igo/), codes and titles unchanged |
| **NAMASTE codes** | Ministry of Ayush, Government of India | Check the portal's terms before redistributing the sheets |
| **SapBERT** | Hugging Face | Downloaded while building, not stored here |

Details are in [data/README.md](data/README.md). The code in this repository has no licence yet.

<br />

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/logo-dark.svg" />
    <img src="docs/brand/logo.svg" alt="" width="40" />
  </picture><br />
  Designed and built by <a href="https://deveshacharya.is-a.dev"><b>Devesh Acharya</b></a><br />
  <sub>with an early contribution from Rayan Jain</sub>
</p>
