"use client";
import { BatchPanel, ClientProvider, SearchPanel } from "@namaste/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { startEngine } from "./engine.js";

const FHIR_BASE = (process.env.NEXT_PUBLIC_FHIR_BASE_URL || "http://localhost:3000/fhir").replace(/\/+$/, "");

export function App() {
  const engine = useRef(null);
  const [tab, setTab] = useState("search");
  const [status, setStatus] = useState({ data: "loading" });

  useEffect(() => {
    if (window.location.hash === "#files") setTab("files");
  }, []);
  useEffect(() => {
    const e = startEngine((s) => setStatus((old) => ({ ...old, ...s })));
    engine.current = e;
    e.loaded.catch((err) => err.message !== "stopped" && setStatus({ data: "failed", message: err.message }));
    return () => e.stop();
  }, []);

  const client = useMemo(
    () => ({
      match: (...a) => engine.current.match(...a),
      matchMany: (...a) => engine.current.matchMany(...a),
      searchIcd: (...a) => engine.current.searchIcd(...a),
      fhir: { baseUrl: FHIR_BASE, icdVersion: status.release ?? "unknown" },
    }),
    [status.release],
  );
  const ready = status.data === "ready";
  return (
    <ClientProvider client={client}>
      <div className="switch" role="group" aria-label="What to match">
        <button type="button" aria-pressed={tab === "search"} onClick={() => setTab("search")}>One term</button>
        <button type="button" aria-pressed={tab === "files"} onClick={() => setTab("files")}>Files</button>
      </div>
      <div className="engine" role="status">
        {status.data === "loading" && "Loading the code lists (about 14 MB, kept for next time)…"}
        {status.data === "failed" && <span className="error">{status.message}</span>}
        {status.model === "loading" && (
          <>
            Getting the language model, needed once for free text (about 105 MB) <progress max="100" value={status.percent} />
          </>
        )}
      </div>
      <div hidden={tab !== "search"}><SearchPanel ready={ready} inHash /></div>
      <div hidden={tab !== "files"}><BatchPanel ready={ready} privacy="Files stay on this computer. Matching runs in this browser tab." /></div>
      <p className="note muted">Codes you confirm here last until you close the page. Download the CSV or FHIR file to keep them.</p>
    </ClientProvider>
  );
}
