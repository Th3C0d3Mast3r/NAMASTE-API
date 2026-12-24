"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useClient } from "./client.jsx";
import { MatchResult } from "./MatchResult.jsx";

const EXAMPLES = ["Madhumeha", "EC-3", "ज्वरः", "burning urination"];

/**
 * Search box and its result. The query lives in the address so a result can be bookmarked.
 * `inHash` keeps it behind "#", which browsers never send to the server hosting the page.
 */
export function SearchPanel({ ready = true, inHash = false }) {
  const client = useClient();
  const id = useId();
  const [text, setText] = useState("");
  const [state, setState] = useState({ status: "idle" });
  const latest = useRef(0);

  const run = useCallback(
    async (q, { system = null, push = true } = {}) => {
      const query = q.trim();
      if (!query) return;
      const ticket = ++latest.current;
      setText(query);
      setState({ status: "loading" });
      if (push) {
        const params = new URLSearchParams({ q: query, ...(system ? { system } : {}) });
        window.history.pushState(null, "", `${inHash ? "#" : "?"}${params}`);
      }
      try {
        const result = await client.match(query, { system });
        if (ticket === latest.current) setState({ status: "done", result });
      } catch (err) {
        if (ticket === latest.current) setState({ status: "error", message: err.message });
      }
    },
    [client, inHash],
  );

  useEffect(() => {
    if (!ready) return undefined;
    const fromAddress = () => {
      const p = new URLSearchParams(inHash ? window.location.hash.slice(1) : window.location.search);
      if (p.get("q")) run(p.get("q"), { system: p.get("system"), push: false });
      else setState({ status: "idle" });
    };
    fromAddress();
    window.addEventListener("popstate", fromAddress);
    return () => window.removeEventListener("popstate", fromAddress);
  }, [ready, run, inHash]);

  return (
    <div className="search">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          run(text);
        }}
      >
        <label htmlFor={id}>NAMASTE code, term or diagnosis</label>
        <div className="row">
          <input id={id} type="search" value={text} maxLength={500} autoComplete="off" onChange={(e) => setText(e.target.value)} />
          <button type="submit" className="primary" disabled={!ready || state.status === "loading"}>Find match</button>
        </div>
      </form>
      {state.status === "idle" && (
        <p className="examples">
          Try{" "}
          {EXAMPLES.map((x) => (
            <button key={x} type="button" className="chip" disabled={!ready} onClick={() => run(x)}>{x}</button>
          ))}
        </p>
      )}
      <div aria-live="polite">
        {state.status === "loading" && <p className="muted">Matching…</p>}
        {state.status === "error" && <p className="error">{state.message}</p>}
      </div>
      {state.status === "done" && (
        <MatchResult
          key={`${state.result.resolvedTerm?.system}:${state.result.resolvedTerm?.code ?? state.result.input}`}
          result={state.result}
          onChange={(result) => setState({ status: "done", result })}
          onSearch={(code, system) => {
            run(code, { system });
            window.scrollTo({ top: 0 });
          }}
        />
      )}
    </div>
  );
}
