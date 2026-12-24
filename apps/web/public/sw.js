// Makes the site open without internet. FILES is filled in by scripts/finish-export.mjs after each build,
// so a new build is noticed and saved as a whole.
const CACHE = "namaste-v1";
const FILES = []; /* build files */
const DATA = ["icd.json", "terms.json", "matches.json", "icd.vec", "terms.vec"];
const scope = self.registration.scope;

async function keep(request, response) {
  if (!response.ok) return;
  const cache = await caches.open(CACHE);
  await cache.put(request, response);
  const url = new URL(request.url ?? request, scope);
  if (!url.pathname.includes("/bundle/")) return;
  // Only the newest version of each data file stays.
  for (const old of await cache.keys()) {
    const o = new URL(old.url);
    if (o.pathname === url.pathname && o.search !== url.search) await cache.delete(old);
  }
}

self.addEventListener("install", (e) => {
  // The page may have asked for its data before this worker took over, so the data is saved here too.
  const save = async () => {
    const at = (f) => new URL(f, scope).href;
    const manifest = await fetch(at("bundle/manifest.json"), { cache: "no-cache" });
    const { version } = await manifest.clone().json();
    const cache = await caches.open(CACHE);
    await cache.addAll(["", "app/", ...FILES, ...DATA.map((f) => `bundle/${f}?v=${version}`)].map(at));
    await cache.put(at("bundle/manifest.json"), manifest);
    await self.skipWaiting();
  };
  e.waitUntil(save());
});
self.addEventListener("activate", (e) => {
  const current = new Set(FILES.map((f) => new URL(f, scope).href));
  const tidy = async () => {
    const cache = await caches.open(CACHE);
    for (const r of await cache.keys()) if (r.url.includes("/_next/static/") && !current.has(r.url)) await cache.delete(r);
  };
  e.waitUntil(tidy().then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const { request } = e;
  const url = new URL(request.url);
  // The language model has its own cache (transformers.js).
  if (request.method !== "GET" || !request.url.startsWith(scope) || url.pathname.includes("/models/")) return;
  const fresh = async () => {
    const res = await fetch(request);
    e.waitUntil(keep(request.mode === "navigate" ? url.origin + url.pathname : request, res.clone()));
    return res;
  };
  // A copy without its own address takes the requested one. Next's worker reads its settings from the
  // "#params=" part of that address, which a saved response would lose.
  const saved = async (options) => {
    const hit = await caches.match(request, options);
    return hit && new Response(hit.body, { status: hit.status, headers: hit.headers });
  };
  const changing = request.mode === "navigate" || url.pathname.endsWith("/manifest.json");
  e.respondWith(
    changing
      ? fresh().catch(async () => (await saved({ ignoreSearch: true })) ?? Response.error())
      : saved().then((hit) => hit ?? fresh()),
  );
});
