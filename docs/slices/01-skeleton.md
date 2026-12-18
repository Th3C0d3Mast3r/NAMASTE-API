# Slice 1 — Skeleton: Neo4j + Next.js offline app + health check

What this slice gives you: `docker compose up` starts Neo4j and the offline Next.js app.
`/api/health` tells you whether the app can reach Neo4j.

## On the VirtualBox VM

```bash
# (on your host first: commit this slice on branch slice-01-skeleton and push it)
git fetch && git switch slice-01-skeleton
cp .env.example .env            # then edit NEO4J_PASSWORD (8+ chars)

# 1. Make sure the Neo4j image tag exists (if not, pick the newest *-community tag
#    from https://hub.docker.com/_/neo4j/tags and put it in .env as NEO4J_TAG)
docker pull neo4j:$(grep '^NEO4J_TAG=' .env | cut -d= -f2)

# 2. Build and start
docker compose up -d --build
docker compose ps               # neo4j: healthy, offline: running (neo4j takes ~30-60 s)

# 3. Health check: expect HTTP 200 and {"status":"ok","neo4j":"up","version":"0.1.0"}
curl -s -w '\nHTTP %{http_code}\n' localhost:3000/api/health

# 4. Failure path: stop Neo4j, expect HTTP 503 with {"status":"degraded","neo4j":"down",...}
docker compose stop neo4j
curl -s -w '\nHTTP %{http_code}\n' localhost:3000/api/health
docker compose start neo4j
```

Also open:
- `http://<vm-ip>:3000`: placeholder home page
- `http://<vm-ip>:7474`: Neo4j Browser (log in with `NEO4J_USER` / `NEO4J_PASSWORD`, connect URL `bolt://<vm-ip>:7687`)

## Unit tests (host or VM, needs Node 24)

```bash
npm ci
npm test          # 3 tests in apps/offline/lib/health.test.js
```

## Clean up / reset

```bash
docker compose down             # stop, keep data
docker compose down -v          # stop and delete the Neo4j volume
```

## Files in this slice

- `package.json`, `package-lock.json`, `vitest.config.js`, `.nvmrc`, `.gitignore`, `.dockerignore`, `.env.example`
- `docker-compose.yml`
- `apps/offline/`: `package.json`, `next.config.mjs`, `Dockerfile`, `app/layout.js`, `app/page.js`, `app/api/health/route.js`, `lib/neo4j.js`, `lib/health.js`, `lib/health.test.js`
- `docs/`: the design spec, the implementation plan, this file

Suggested commit message: `slice 1: monorepo skeleton, neo4j + next.js offline app with health check`
