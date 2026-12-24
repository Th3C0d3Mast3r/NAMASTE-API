"use client";
import { buildConceptMap, effectiveBand, resultsToCsv } from "@namaste/core";
import { Fragment, useId, useMemo, useRef, useState } from "react";
import { BAND_LABEL, BandBadge } from "./BandBadge.jsx";
import { useClient } from "./client.jsx";
import { MatchResult } from "./MatchResult.jsx";
import { saveFile } from "./saveFile.js";

const CHUNK = 25;
const PAGE = 100;
const MAX_ENTRIES = 20000;
const MAX_BYTES = 25 * 1024 * 1024;
const FILTERS = ["ALL", "COULD_BE", "CONFIRMED", "REJECTED"];

/** A row needs attention when either side is doubtful; it is rejected only when both sides are. */
function rowBand(r) {
  const bands = [r.overall.TM2, r.overall.BIO];
  if (bands.includes("COULD_BE")) return "COULD_BE";
  return bands.includes("CONFIRMED") ? "CONFIRMED" : "REJECTED";
}

function Cell({ result, kind }) {
  const best = result[kind][0];
  const band = result.overall[kind];
  return (
    <td>
      <BandBadge band={band} />
      {best && effectiveBand(best) !== "REJECTED" && (
        <div><span className="code">{best.code}</span> {best.title}</div>
      )}
    </td>
  );
}

export function BatchPanel({ ready = true, privacy }) {
  const client = useClient();
  const id = useId();
  const stop = useRef(false);
  const [over, setOver] = useState(false);
  const [problems, setProblems] = useState([]);
  const [entries, setEntries] = useState([]);
  const [results, setResults] = useState(() => new Map()); // input text → MatchResult | {error}
  const [progress, setProgress] = useState(null);
  const [filter, setFilter] = useState("ALL");
  const [open, setOpen] = useState(null);
  const [page, setPage] = useState(0);
  const running = progress !== null;

  async function start(fileList) {
    const files = [...fileList];
    if (!files.length || running) return;
    stop.current = false;
    setProblems([]);
    setEntries([]);
    setResults(new Map());
    setOpen(null);
    setPage(0);
    setFilter("ALL");
    setProgress({ done: 0, total: 0 });
    const { extractEntries } = await import("@namaste/core/files");
    const found = [];
    const bad = [];
    for (const file of files) {
      try {
        if (file.size > MAX_BYTES) throw new Error("larger than 25 MB");
        const { entries: list } = extractEntries(new Uint8Array(await file.arrayBuffer()), file.name);
        if (!list.length) bad.push(`${file.name}: nothing to match in this file`);
        found.push(...list);
      } catch (err) {
        bad.push(err.message.startsWith(file.name) ? err.message : `${file.name}: ${err.message}`);
      }
    }
    if (found.length > MAX_ENTRIES) {
      bad.push(`Only the first ${MAX_ENTRIES.toLocaleString("en")} of ${found.length.toLocaleString("en")} rows were used`);
      found.length = MAX_ENTRIES;
    }
    setProblems(bad);
    setEntries(found);
    const inputs = [...new Set(found.map((e) => e.input))];
    const map = new Map();
    for (let i = 0; i < inputs.length && !stop.current; i += CHUNK) {
      const chunk = inputs.slice(i, i + CHUNK);
      setProgress({ done: i, total: inputs.length });
      try {
        const out = await client.matchMany(chunk);
        chunk.forEach((q, j) => map.set(q, out[j]));
      } catch (err) {
        setProblems((p) => [...p, `Stopped after ${i} of ${inputs.length}: ${err.message}`]);
        break;
      }
      setResults(new Map(map));
    }
    setProgress(null);
  }

  const rows = useMemo(
    () => entries.filter((e) => results.has(e.input)).map((e, i) => ({ ...e, id: i, result: results.get(e.input) })),
    [entries, results],
  );
  const good = useMemo(() => rows.filter((r) => !r.result.error), [rows]);
  const counts = useMemo(() => {
    const c = { ALL: rows.length, COULD_BE: 0, CONFIRMED: 0, REJECTED: 0 };
    for (const r of good) c[rowBand(r.result)]++;
    return c;
  }, [rows, good]);
  const visible = filter === "ALL" ? rows : good.filter((r) => rowBand(r.result) === filter);
  const shown = visible.slice(page * PAGE, (page + 1) * PAGE);
  const named = useMemo(() => {
    const byTerm = new Map();
    for (const { result } of good) if (result.resolvedTerm) byTerm.set(`${result.resolvedTerm.system}:${result.resolvedTerm.code}`, result);
    return [...byTerm.values()];
  }, [good]);

  function exportFhir() {
    const map = buildConceptMap(
      named.map((r) => ({ term: r.resolvedTerm, TM2: r.TM2, BIO: r.BIO })),
      { ...client.fhir, date: new Date().toISOString().slice(0, 10) },
    );
    saveFile(JSON.stringify(map, null, 2), "ConceptMap.json", "application/fhir+json");
  }

  return (
    <div className="batch">
      <div
        className={`drop${over ? " is-over" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (ready) start(e.dataTransfer.files);
        }}
      >
        <label htmlFor={id} className="primary button" aria-disabled={!ready || running}>Choose files</label>
        <input
          id={id} type="file" multiple accept=".csv,.tsv,.txt,.xls,.xlsx" className="visually-hidden" disabled={!ready || running}
          onChange={(e) => {
            start(e.target.files);
            e.target.value = "";
          }}
        />
        <p>or drop them here. CSV, TSV, TXT, XLS and XLSX, with NAMASTE codes or written diagnoses.</p>
        {privacy && <p className="muted">{privacy}</p>}
      </div>

      {problems.length > 0 && (
        <ul className="error" role="alert">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
      )}
      {running && (
        <div className="progress" role="status">
          <progress value={progress.done} max={progress.total || 1} />
          <span>{progress.total ? `${progress.done} of ${progress.total} different entries` : "Reading files…"}</span>
          <button type="button" onClick={() => { stop.current = true; }}>Stop</button>
        </div>
      )}

      {rows.length > 0 && (
        <>
          <div className="toolbar">
            <div className="filters" role="group" aria-label="Filter by outcome">
              {FILTERS.map((f) => (
                <button key={f} type="button" className="chip" aria-pressed={filter === f} onClick={() => { setFilter(f); setPage(0); setOpen(null); }}>
                  {f === "ALL" ? "All" : BAND_LABEL[f]} {counts[f]}
                </button>
              ))}
            </div>
            <div className="exports">
              <button type="button" disabled={running} onClick={() => saveFile(resultsToCsv(rows), "namaste-icd11-matches.csv", "text/csv")}>Download CSV</button>
              <button type="button" disabled={running || !named.length} title={named.length ? undefined : "FHIR needs rows that are NAMASTE terms"} onClick={exportFhir}>Download FHIR</button>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th scope="col">Your entry</th><th scope="col">NAMASTE</th><th scope="col">TM2</th><th scope="col">Biomedicine</th></tr></thead>
              <tbody>
                {shown.map((r) => (
                  <Fragment key={r.id}>
                    <tr className={open === r.id ? "is-open" : undefined}>
                      <td>
                        <button type="button" className="link" aria-expanded={open === r.id} disabled={Boolean(r.result.error)} onClick={() => setOpen(open === r.id ? null : r.id)}>{r.input}</button>
                        <small className="muted">{r.file}, row {r.row}</small>
                      </td>
                      {r.result.error ? (
                        <td colSpan={3} className="error">{r.result.error}</td>
                      ) : (
                        <>
                          <td>{r.result.resolvedTerm ? <><span className="code">{r.result.resolvedTerm.code}</span> {r.result.resolvedTerm.term}</> : <span className="muted">by meaning</span>}</td>
                          <Cell result={r.result} kind="TM2" />
                          <Cell result={r.result} kind="BIO" />
                        </>
                      )}
                    </tr>
                    {open === r.id && (
                      <tr className="detail">
                        <td colSpan={4}>
                          <MatchResult result={r.result} onChange={(next) => setResults((m) => new Map(m).set(r.input, next))} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          {visible.length > PAGE && (
            <nav className="pager" aria-label="Pages">
              <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
              <span>{page * PAGE + 1}–{Math.min(visible.length, (page + 1) * PAGE)} of {visible.length}</span>
              <button type="button" disabled={(page + 1) * PAGE >= visible.length} onClick={() => setPage(page + 1)}>Next</button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
