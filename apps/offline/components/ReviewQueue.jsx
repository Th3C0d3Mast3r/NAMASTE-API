"use client";
import { BAND_LABEL, BandBadge, MatchResult, useClient } from "@namaste/ui";
import { Fragment, useCallback, useEffect, useState } from "react";
import { call } from "./client.jsx";

const SIZE = 25;

export function ReviewQueue() {
  const client = useClient();
  const [f, setF] = useState({ kind: "TM2", band: "COULD_BE", system: "", done: "", page: 0 });
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(null);
  const set = (patch) => {
    setOpen(null);
    setF((old) => ({ ...old, page: 0, ...patch }));
  };
  const load = useCallback(() => {
    let current = true;
    call(`/api/review?${new URLSearchParams({ ...f, size: SIZE })}`).then(
      (d) => {
        if (!current) return;
        setError("");
        setData(d);
      },
      (err) => current && setError(err.message),
    );
    return () => {
      current = false;
    };
  }, [f]);
  useEffect(load, [load]);

  async function toggle(id, term) {
    if (open?.id === id) return setOpen(null);
    try {
      setOpen({ id, result: await client.match(term.code, { system: term.system }) });
    } catch (err) {
      setError(err.message);
    }
  }
  const select = (label, key, options) => (
    <label>
      {label}
      <select value={f[key]} onChange={(e) => set({ [key]: e.target.value })}>
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </label>
  );
  return (
    <>
      <div className="controls">
        {select("Side", "kind", [["TM2", "Traditional medicine (TM2)"], ["BIO", "Biomedicine"]])}
        {select("Outcome", "band", [["COULD_BE", BAND_LABEL.COULD_BE], ["CONFIRMED", BAND_LABEL.CONFIRMED], ["REJECTED", BAND_LABEL.REJECTED], ["", "All"]])}
        {select("System", "system", [["", "All"], ["ayurveda", "Ayurveda"], ["siddha", "Siddha"], ["unani", "Unani"]])}
        {select("Status", "done", [["", "Not reviewed"], ["1", "Reviewed"]])}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {data && <p role="status">{data.total.toLocaleString("en")} terms{f.done ? " reviewed" : " to review"}</p>}
      {data?.rows.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead><tr><th scope="col">NAMASTE term</th><th scope="col">Best match</th><th scope="col">Outcome</th></tr></thead>
            <tbody>
              {data.rows.map((r) => {
                const id = `${r.term.system}:${r.term.code}`;
                return (
                  <Fragment key={id}>
                    <tr>
                      <td>
                        <button type="button" className="link" aria-expanded={open?.id === id} onClick={() => toggle(id, r.term)}>
                          <span className="code">{r.term.code}</span> {r.term.term}
                        </button>
                        <small className="muted">{r.term.text}</small>
                      </td>
                      <td><span className="code">{r.icd.code}</span> {r.icd.title}</td>
                      <td><BandBadge band={r.band} />{r.score != null && <small className="muted">score {r.score.toFixed(2)}</small>}</td>
                    </tr>
                    {open?.id === id && (
                      <tr className="detail"><td colSpan={3}><MatchResult result={open.result} onChange={(result) => setOpen({ id, result })} /></td></tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {data && data.total > SIZE && (
        <nav className="pager" aria-label="Pages">
          <button type="button" disabled={f.page === 0} onClick={() => set({ page: f.page - 1 })}>Previous</button>
          <span>Page {f.page + 1} of {Math.ceil(data.total / SIZE)}</span>
          <button type="button" disabled={(f.page + 1) * SIZE >= data.total} onClick={() => set({ page: f.page + 1 })}>Next</button>
          <button type="button" onClick={() => { setOpen(null); load(); }}>Refresh</button>
        </nav>
      )}
    </>
  );
}
