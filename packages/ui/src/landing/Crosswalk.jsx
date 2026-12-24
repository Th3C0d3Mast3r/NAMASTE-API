"use client";
import { useState } from "react";
import { BandBadge } from "../BandBadge.jsx";
import { EXAMPLES } from "./examples.js";

const SYSTEM = { ayurveda: "Ayurveda", siddha: "Siddha" };

function Slip({ match, side }) {
  return (
    <div className={`slip slip-${match.band.toLowerCase()}`}>
      <p className="slip-side">{side}</p>
      {match.code && <p className="slip-code">{match.code}</p>}
      <p className="slip-title">{match.title}</p>
      <p className="slip-why">
        <BandBadge band={match.band} />
        {match.official ? <span>official mapping</span> : match.score != null && <span>score {match.score.toFixed(2)}</span>}
      </p>
    </div>
  );
}

/** A NAMASTE term and the threads to its two codes. Drawn sideways where there is room, downwards where there is not. */
export function Crosswalk() {
  const [at, setAt] = useState(0);
  const e = EXAMPLES[at];
  const line = (m) => `thread thread-${m.band.toLowerCase()}`;
  const threads = (across, first, second) => (
    <svg className={`threads ${across ? "threads-across" : "threads-down"}`} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <path className={line(e.TM2)} d={first} />
      <path className={line(e.BIO)} d={second} />
    </svg>
  );
  return (
    <div className="crosswalk">
      <div className="picker" role="group" aria-label="Example term">
        {EXAMPLES.map((x, i) => (
          <button key={x.code} type="button" aria-pressed={i === at} onClick={() => setAt(i)}>{x.meaning}</button>
        ))}
      </div>
      <div className="weave" key={at} aria-live="polite">
        <div className="source">
          <p className="source-native" lang={e.lang}>{e.native}</p>
          <p className="source-term">{e.term}</p>
          <p className="source-code">{SYSTEM[e.system]} {e.code}</p>
        </div>
        {threads(true, "M0,50 C55,50 45,25 100,25", "M0,50 C55,50 45,75 100,75")}
        {threads(false, "M50,0 C50,55 25,45 25,100", "M50,0 C50,55 75,45 75,100")}
        <div className="slips">
          <Slip match={e.TM2} side="Traditional medicine" />
          <Slip match={e.BIO} side="Biomedicine" />
        </div>
      </div>
    </div>
  );
}
