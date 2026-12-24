const base = () => new URL(process.env.NEXT_PUBLIC_BASE_PATH || "/", window.location.origin).href.replace(/\/$/, "");

/** Keeps a copy of the site so it opens without internet next time. The app works without it. */
async function registerOfflineCopy() {
  if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
  await navigator.serviceWorker.register(`${base()}/sw.js`);
  // Data loaded before the service worker is in control would not be saved.
  if (!navigator.serviceWorker.controller) {
    await new Promise((resolve) => navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true }));
  }
}

export function startEngine(onStatus) {
  const worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
  const waiting = new Map();
  let next = 0;
  const failAll = (message) => {
    for (const { reject } of waiting.values()) reject(new Error(message));
    waiting.clear();
  };
  worker.onmessage = ({ data }) => {
    if (data.status) return onStatus(data.status);
    const job = waiting.get(data.id);
    waiting.delete(data.id);
    if (data.error) job?.reject(new Error(data.error));
    else job?.resolve(data.result);
  };
  worker.onerror = (e) => failAll(e.message || "The matching engine stopped. Reload the page.");
  const call = (action, ...args) =>
    new Promise((resolve, reject) => {
      waiting.set(++next, { resolve, reject });
      worker.postMessage({ id: next, action, args, base: base() });
    });
  const loaded = Promise.race([registerOfflineCopy().catch(() => {}), new Promise((r) => { setTimeout(r, 3000); })]).then(() => call("load"));
  return {
    loaded,
    match: (text, opts) => call("match", text, opts),
    matchMany: (texts) => call("matchMany", texts),
    searchIcd: (text, kind) => call("searchIcd", text, kind),
    stop: () => {
      failAll("stopped");
      worker.terminate();
    },
  };
}
