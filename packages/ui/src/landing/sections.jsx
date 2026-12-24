import { BandBadge } from "../BandBadge.jsx";
import { ThemeToggle } from "../theme.jsx";
import { CopyButton } from "./CopyButton.jsx";

export const REPO = "https://github.com/Th3C0d3Mast3r/NAMASTE-API";

export function Logo({ size = 32 }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" className="logo">
      <rect x="1.5" y="1.5" width="29" height="29" rx="7" className="logo-tile" />
      <path d="M9.5 16C16 16 15 9.8 22 9.8M9.5 16C16 16 15 22.2 22 22.2" fill="none" strokeWidth="2.2" strokeLinecap="round" className="logo-line" />
      <circle cx="9.5" cy="16" r="3.4" className="logo-source" />
      <circle cx="22.5" cy="9.8" r="2.6" className="logo-end" />
      <circle cx="22.5" cy="22.2" r="2.6" className="logo-end" />
    </svg>
  );
}

/** `links` are [href, label]; `action` is the one button. */
export function Header({ home, links = [], action }) {
  return (
    <header className="site-head">
      <div className="wrap">
        <a className="wordmark" href={home}><Logo /> NAMASTE to ICD-11</a>
        <nav aria-label="Main">
          {links.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
          <a href={REPO}>GitHub</a>
        </nav>
        <ThemeToggle />
        {action && <a className="button primary" href={action[0]}>{action[1]}</a>}
      </div>
    </header>
  );
}

export function Outcomes() {
  const rows = [
    ["CONFIRMED", "The score is high and clearly ahead of the next candidate, or the NAMASTE sheet already names the code.", "Madhumeha is SP60 in the sheet itself."],
    ["COULD_BE", "Something close was found, but not close enough to trust. ICD-11 search opens next to it so you can look for yourself.", "Jvara might be MG26, Fever of other or unknown origin."],
    ["REJECTED", "Nothing came near. You see that plainly instead of a wrong code.", "Ammai Nōy has no TM2 code, though Measles exists in biomedicine."],
  ];
  return (
    <dl className="outcomes">
      {rows.map(([band, meaning, example]) => (
        <div key={band}>
          <dt><BandBadge band={band} /></dt>
          <dd>{meaning}</dd>
          <dd className="outcome-example">{example}</dd>
        </div>
      ))}
    </dl>
  );
}

export const Steps = ({ steps }) => (
  <ol className="steps">
    {steps.map(([title, text]) => <li key={title}><h3>{title}</h3><p>{text}</p></li>)}
  </ol>
);

export function Versions({ here }) {
  const rows = [
    ["Starts with", "Opening a page", "docker compose up"],
    ["Your files", "Stay in the browser tab", "Stay on your machine"],
    ["Internet", "First visit, then optional", "Only while building"],
    ["Your decisions", "Until you close the page", "Saved in Neo4j"],
    ["Review list and graph", "No", "Yes"],
    ["CSV and FHIR files", "Yes", "Yes"],
  ];
  const head = (id, label) => <th scope="col" className={here === id ? "is-here" : undefined}>{label}{here === id && <small>You are here</small>}</th>;
  return (
    <div className="table-wrap">
      <table className="versions">
        <thead><tr><td />{head("online", "Online")}{head("offline", "Offline")}</tr></thead>
        <tbody>{rows.map(([k, a, b]) => <tr key={k}><th scope="row">{k}</th><td>{a}</td><td>{b}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

export function CopyCommands({ lines }) {
  return (
    <div className="commands">
      <pre tabIndex={0}><code>{lines.join("\n")}</code></pre>
      <CopyButton text={lines.join("\n")} />
    </div>
  );
}

export const Limits = ({ children }) => (
  <ul className="limits">
    <li>It helps with coding, not with diagnosis. A clinician should check automatic matches.</li>
    <li>ICD-11 titles are matched without WHO's synonym lists, so unusual wording often ends as “Could be that”.</li>
    <li>Ayurveda and Siddha are loaded. The Unani sheet is still to come.</li>
    {children}
  </ul>
);

export function Footer({ links = [] }) {
  return (
    <footer className="site-foot">
      <div className="wrap">
        <div>
          <p className="wordmark"><Logo size={26} /> NAMASTE to ICD-11</p>
          <p>
            An independent project, not run or endorsed by WHO or the Ministry of Ayush. ICD-11 © World Health Organization, CC BY-ND
            3.0 IGO. NAMASTE codes: Ministry of Ayush, Government of India.
          </p>
          <p>Made by <a href="https://deveshacharya.is-a.dev">Devesh Acharya</a></p>
        </div>
        <ul>
          {links.map(([href, label]) => <li key={href}><a href={href}>{label}</a></li>)}
          <li><a href={REPO}>Source code</a></li>
          <li><a href={`${REPO}/issues`}>Report a wrong match</a></li>
        </ul>
      </div>
    </footer>
  );
}
