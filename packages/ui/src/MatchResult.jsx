"use client";
import { applyDecision, effectiveBand } from "@namaste/core";
import { useId, useState } from "react";
import { BandBadge } from "./BandBadge.jsx";
import { useClient } from "./client.jsx";

const SIDES = [
  ["TM2", "Traditional medicine", "ICD-11 Module TM2"],
  ["BIO", "Biomedicine", "ICD-11 chapters 1–25"],
];
const SYSTEM = { ayurveda: "Ayurveda", siddha: "Siddha", unani: "Unani" };
const icdUrl = (uri) => (/\/(\d+)(?:\/(other|unspecified))?$/.test(uri ?? "") ? `https://icd.who.int/browse/latestrelease/mms/en#${uri.match(/\/(\d+(?:\/(?:other|unspecified))?)$/)[1]}` : null);

function Why({ c }) {
  if (c.method === "official") {
    return c.relation === "narrower"
      ? "Published in the NAMASTE sheet. The ICD-11 code is broader than this term."
      : "Published in the NAMASTE sheet as the same condition.";
  }
  if (c.method === "manual") return "Chosen by hand.";
  return (
    <>
      Score {c.score.toFixed(2)}, matched on “{c.matchedText}”
    </>
  );
}

function Candidate({ c, onDecide, busy }) {
  const href = icdUrl(c.uri);
  return (
    <li className={`candidate is-${effectiveBand(c).toLowerCase()}`}>
      <div className="candidate-main">
        <span className="code">{c.code}</span>
        <span className="title">{c.title}</span>
        <BandBadge band={effectiveBand(c)} />
      </div>
      <p className="why">
        <Why c={c} />
        {c.review && <strong> {c.review === "CONFIRMED" ? "Confirmed" : "Rejected"} by you.</strong>}
        {href && (
          <>
            {" "}
            <a href={href} target="_blank" rel="noreferrer">WHO page</a>
          </>
        )}
      </p>
      <div className="actions">
        {c.review ? (
          <button type="button" disabled={busy} onClick={() => onDecide(c, null)}>Undo</button>
        ) : (
          <>
            <button type="button" disabled={busy} onClick={() => onDecide(c, "CONFIRMED")}>Confirm</button>
            <button type="button" disabled={busy} onClick={() => onDecide(c, "REJECTED")}>Reject</button>
          </>
        )}
      </div>
    </li>
  );
}

/** Lets a person look through ICD-11 themselves when the automatic answer is not certain. */
function ExplicitSearch({ kind, initial, onPick, busy }) {
  const client = useClient();
  const id = useId();
  const [text, setText] = useState(initial);
  const [state, setState] = useState({ status: "idle", results: [] });

  async function search(e) {
    e.preventDefault();
    if (!text.trim()) return;
    setState({ status: "loading", results: [] });
    try {
      setState({ status: "done", results: await client.searchIcd(text, kind) });
    } catch (err) {
      setState({ status: "error", results: [], message: err.message });
    }
  }
  return (
    <div className="explicit">
      <form onSubmit={search}>
        <label htmlFor={id}>Search {kind === "TM2" ? "TM2" : "ICD-11"} yourself</label>
        <div className="row">
          <input id={id} value={text} maxLength={500} onChange={(e) => setText(e.target.value)} />
          <button type="submit" disabled={state.status === "loading"}>Search</button>
        </div>
      </form>
      <div aria-live="polite">
        {state.status === "loading" && <p className="muted">Searching…</p>}
        {state.status === "error" && <p className="error">{state.message}</p>}
        {state.status === "done" && !state.results.length && <p className="muted">No code found. Try fewer or simpler words.</p>}
      </div>
      {state.results.length > 0 && (
        <ul className="found">
          {state.results.map((r) => (
            <li key={r.key}>
              <span className="code">{r.code}</span>
              <span className="title">
                {r.title} <small className="muted">{r.parentTitle}</small>
              </span>
              <button type="button" disabled={busy} onClick={() => onPick(r, "CONFIRMED")} aria-label={`Use ${r.code} ${r.title}`}>Use</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Side({ result, kind, name, detail, onDecide, busy }) {
  const list = result[kind];
  const outcome = result.overall[kind];
  const certain = outcome === "CONFIRMED";
  // Below the threshold there is nothing worth reading, so those stay folded away.
  const shown = certain || outcome === "COULD_BE" ? list.filter((c) => effectiveBand(c) !== "REJECTED" || c.review) : [];
  const hidden = list.filter((c) => !shown.includes(c));
  return (
    <section className="side">
      <header>
        <h3>{name}</h3>
        <small className="muted">{detail}</small>
        <BandBadge band={outcome} />
      </header>
      {shown.length > 0 ? (
        <ol className="candidates">
          {shown.map((c) => <Candidate key={c.key} c={c} busy={busy} onDecide={(x, d) => onDecide(kind, x, d)} />)}
        </ol>
      ) : (
        <p className="muted">Nothing in ICD-11 came close enough.</p>
      )}
      {hidden.length > 0 && (
        <details>
          <summary>{hidden.length} rejected</summary>
          <ol className="candidates">
            {hidden.map((c) => <Candidate key={c.key} c={c} busy={busy} onDecide={(x, d) => onDecide(kind, x, d)} />)}
          </ol>
        </details>
      )}
      <details key={outcome} open={outcome === "COULD_BE"}>
        <summary>{certain ? "Choose a different code" : "Search explicitly"}</summary>
        <ExplicitSearch kind={kind} busy={busy} onPick={(c, d) => onDecide(kind, c, d)} initial={(result.queryText || result.input).replace(/\(TM2\)|⇒/g, "").trim().slice(0, 120)} />
      </details>
    </section>
  );
}

/** One looked-up entry with both ICD-11 sides. `onChange` receives the result after a decision. */
export function MatchResult({ result, onChange, onSearch }) {
  const client = useClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const t = result.resolvedTerm;

  async function decide(kind, candidate, decision) {
    setError("");
    const next = applyDecision(result, kind, candidate, decision);
    if (!t || !client.saveDecision) return onChange(next);
    setBusy(true);
    try {
      await client.saveDecision(t, candidate, decision);
      onChange(next);
    } catch (err) {
      setError(`Not saved: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }
  const pick = (s) => onSearch && (
    <button type="button" className="link" onClick={() => onSearch(s.code, s.system)}>
      <span className="code">{s.code}</span> {s.term || s.text}
    </button>
  );
  return (
    <article className="result">
      <header className="term">
        {t ? (
          <>
            <p className="eyebrow">{SYSTEM[t.system]} <span className="code">{t.code}</span></p>
            <h2>
              {t.term || t.nameEnglish || t.code} {t.termNative && <span className="native">{t.termNative}</span>}
            </h2>
            {(t.nameEnglish || t.defShort) && <p>{(t.nameEnglish || t.defShort).replace(/\s*\(TM2\)\s*⇒?/g, "")}</p>}
            {t.defLong && (
              <details>
                <summary>Definition</summary>
                <p>{t.defLong}</p>
              </details>
            )}
            {client.graphHref && <a href={client.graphHref(t)}>Show in graph</a>}
          </>
        ) : (
          <>
            <p className="eyebrow">{result.resolvedBy === "icd" ? "ICD-11 code" : "Not a NAMASTE term, matched by meaning"}</p>
            <h2>{result.input}</h2>
            {result.resolvedBy === "none" && <p>This script can only be looked up by exact name, and no NAMASTE term has this one. Try the name in Latin letters or in English.</p>}
          </>
        )}
      </header>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="sides">
        {SIDES.map(([kind, name, detail]) => <Side key={kind} {...{ result, kind, name, detail, busy }} onDecide={decide} />)}
      </div>
      {onSearch && (result.sameName?.length > 0 || result.suggestions?.length > 0 || result.similarTerms?.length > 0) && (
        <footer className="related">
          {result.sameName.length > 0 && (
            <div><h3>Same name, other codes</h3><ul>{result.sameName.map((s) => <li key={s.system + s.code}>{pick(s)}</li>)}</ul></div>
          )}
          {result.suggestions.length > 0 && (
            <div><h3>Similar spelling</h3><ul>{result.suggestions.map((s) => <li key={s.system + s.code}>{pick(s)}</li>)}</ul></div>
          )}
          {result.similarTerms.length > 0 && (
            <div><h3>NAMASTE terms with a similar meaning</h3><ul>{result.similarTerms.map((s) => <li key={s.system + s.code}>{pick(s)} <small className="muted">{s.text.replace(/\s*\(TM2\)\s*⇒?/g, "").slice(0, 80)}</small></li>)}</ul></div>
          )}
        </footer>
      )}
    </article>
  );
}
