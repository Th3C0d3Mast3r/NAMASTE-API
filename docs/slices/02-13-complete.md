# Slices 2 to 13: test on the VM

Give the VM at least 4 GB of RAM (6 is better) and 10 GB of free disk. The first build downloads packages and the 105 MB model.

```bash
git pull
cp .env.example .env          # skip if you have one; then set NEO4J_PASSWORD
docker compose up --build -d
docker compose logs -f seed   # wait for "done: {"terms":4818,"icd":19189,...}"
```

If Neo4j refuses the password, the volume still holds the one from slice 1. Use that password in `.env`.

| Check | Expected |
|---|---|
| `curl localhost:3000/api/health` | `"status":"ok","neo4j":"up"` |
| Open http://localhost:3000 | Landing page; "Open the app" leads to `/search` |
| Search `Madhumeha` | SP60 and 5A14, both Confirmed |
| Search `joint pain` | Could be that, with the explicit search open |
| Match files: any CSV, TXT and XLSX together | one table, CSV and FHIR downloads |
| Confirm a match, then `docker compose run --rm seed node scripts/bin/seed.js --force` | your decision is still there |
| Graph: `EC-3` | jvara linked to SP51 and its parents |
| `docker compose stop neo4j`, then search | "Neo4j is not reachable", no crash |
| Disconnect the VM's network, `docker compose restart`, search `burning urination` | still answers |

Online app: `docker compose --profile web up --build -d web`, then port 3001. Browsers allow the offline copy only on
`localhost` or HTTPS, so opening it by the VM's IP address works but does not survive a disconnect.

Tested on Windows without Docker: a real Neo4j 2026.10.2, both production builds, and the image steps in a clean folder. **The
Docker images themselves have not been built yet**; this run is the first.
