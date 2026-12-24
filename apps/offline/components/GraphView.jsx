"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { layoutGraph } from "../lib/layout.js";
import { call } from "./client.jsx";

const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

export function GraphView() {
  const router = useRouter();
  const params = useSearchParams();
  const [state, setState] = useState({ status: "idle" });
  const [text, setText] = useState("");
  const address = params.toString();

  useEffect(() => {
    if (!address) return undefined;
    let current = true;
    setState({ status: "loading" });
    call(`/api/graph?${address}`).then(
      (data) => current && setState({ status: "done", data, graph: layoutGraph(data) }),
      (err) => current && setState({ status: "error", message: err.message }),
    );
    return () => {
      current = false;
    };
  }, [address]);

  async function find(e) {
    e.preventDefault();
    if (!text.trim()) return;
    try {
      const r = await call(`/api/match?${new URLSearchParams({ q: text })}`);
      const t = r.resolvedTerm ?? r.suggestions[0] ?? r.similarTerms[0];
      if (t) router.push(`/graph?${new URLSearchParams({ system: t.system, code: t.code })}`);
      else setState({ status: "error", message: "No NAMASTE term found." });
    } catch (err) {
      setState({ status: "error", message: err.message });
    }
  }
  const { data, graph } = state;
  return (
    <>
      <form className="search" onSubmit={find}>
        <label htmlFor="graph-q">NAMASTE code or term</label>
        <div className="row"><input id="graph-q" value={text} maxLength={500} onChange={(e) => setText(e.target.value)} /><button type="submit" className="primary">Show graph</button></div>
      </form>
      <div aria-live="polite">
        {state.status === "loading" && <p className="muted">Loading…</p>}
        {state.status === "error" && <p className="error">{state.message}</p>}
      </div>
      {state.status === "done" && (
        <>
          <p>
            <strong>{data.focus.type === "term" ? data.focus.term || data.focus.text : data.focus.title}</strong>{" "}
            {data.focus.type === "term" ? "and the ICD-11 codes it may match, up to their chapters. Choose a code to see every NAMASTE term linked to it." : `is linked to ${data.terms.length} NAMASTE terms. Choose one to see its matches.`}
          </p>
          <div className="legend muted">
            <span>Solid line: confirmed</span><span>Dashed: could be that</span><span>Dotted: rejected</span><span>Number: score</span>
          </div>
          <div className="graph" tabIndex={0} role="region" aria-label="Graph, scrollable">
            <svg width={graph.width} height={graph.height} role="img" aria-label="Term, matches and ICD-11 hierarchy">
              {graph.edges.map((e) => {
                const mid = (e.x1 + e.x2) / 2;
                return <path key={`${e.from}>${e.to}`} className={`edge ${e.band?.toLowerCase() ?? ""}`} d={`M${e.x1},${e.y1} C${mid},${e.y1} ${mid},${e.y2} ${e.x2},${e.y2}`} />;
              })}
              {graph.edges.filter((e) => e.label).map((e) => (
                // The label sits near the end that is unique to this edge, so labels never pile up.
                <text key={`l${e.from}>${e.to}`} className="edge-label" textAnchor={e.from === "focus" ? "end" : "start"} x={e.from === "focus" ? e.x2 - 6 : e.x1 + 6} y={(e.from === "focus" ? e.y2 : e.y1) - 6}>{e.label}</text>
              ))}
              {graph.nodes.map((n) => {
                const body = (
                  <g className={`node ${n.role}`} transform={`translate(${n.x},${n.y})`}>
                    <title>{`${n.code} ${n.title}`}</title>
                    <rect width={graph.box.w} height={graph.box.h} rx="4" />
                    <text x="10" y="18" className="node-code">{n.code || "Group"}</text>
                    <text x="10" y="36">{cut(n.title, 29)}</text>
                  </g>
                );
                return n.href ? <a key={n.id} href={n.href} onClick={(e) => { if (!e.ctrlKey && !e.metaKey) { e.preventDefault(); router.push(n.href); } }}>{body}</a> : <g key={n.id}>{body}</g>;
              })}
            </svg>
          </div>
        </>
      )}
    </>
  );
}
