import "./home.css";
import { Crosswalk, Footer, Header, Limits, Outcomes, Steps, Versions } from "@namaste/ui/landing";
import manifest from "../../../data/index/manifest.json";

const n = (x) => x.toLocaleString("en");
const official = manifest.outcomes.TM2.OFFICIAL;

const STEPS = [
  ["Give it a term", "Type a NAMASTE code, a name in Sanskrit or Tamil, or plain English. Or add whole files: CSV, TXT and Excel together."],
  ["It looks for the meaning", `${official} terms already have a published ICD-11 code, and those are used as they are. For the rest, a medical language model compares the meaning with ${n(manifest.counts.icd)} ICD-11 titles.`],
  ["You have the last word", "Confirm a match, reject it, or pick another code. Your decision is stored in the graph and stays there when the data is reloaded."],
];
const TOOLS = [
  ["/search", "Search", "One term, both codes, and the reason each was chosen."],
  ["/batch", "Match files", "A whole clinic list at once, sorted by how sure each match is."],
  ["/review", "Review", "Every doubtful match in one list, ready for a decision."],
  ["/graph", "Graph", "Follow a term to its codes and up the ICD-11 tree, or start from a code and see its terms."],
  ["/export", "Export", "FHIR R4 ConceptMap and CodeSystem files, or a plain table."],
];

export default function Home() {
  return (
    <div className="home">
      <Header home="/" links={[["#outcomes", "Three outcomes"], ["#how", "How it works"], ["#versions", "Offline or online"]]} action={["/search", "Open the app"]} />
      <main>
        <section className="hero">
          <div className="wrap">
            <div>
              <h1>From Ayush diagnosis to <span className="keep">ICD-11</span> code, on your own machine</h1>
              <p className="lead">
                {n(manifest.counts.terms)} Ayurveda and Siddha terms, each linked to its traditional medicine code and the closest
                biomedical one. Runs without internet.
              </p>
              <div className="cta">
                <a className="button primary big" href="/search">Search a term</a>
                <a className="button big" href="/batch">Match your files</a>
              </div>
            </div>
            <Crosswalk />
          </div>
        </section>
        <section className="entry" id="outcomes">
          <div className="wrap">
            <div><h2>It tells you when it isn’t sure</h2><p>Every match gets one of three outcomes, so a guess never looks like a fact.</p></div>
            <Outcomes />
          </div>
        </section>
        <section className="entry" id="how">
          <div className="wrap"><h2>How it works</h2><Steps steps={STEPS} /></div>
        </section>
        <section className="entry">
          <div className="wrap">
            <h2>What’s inside</h2>
            <ul className="tools">{TOOLS.map(([href, name, text]) => <li key={href}><a href={href}>{name}</a><p>{text}</p></li>)}</ul>
          </div>
        </section>
        <section className="entry" id="versions">
          <div className="wrap">
            <div><h2>Offline or online</h2><p>Both give the same matches. This one also remembers what you decide.</p></div>
            <Versions here="offline" />
          </div>
        </section>
        <section className="entry">
          <div className="wrap"><h2>What to keep in mind</h2><Limits><li>There is no login. Keep this app on a network you trust.</li></Limits></div>
        </section>
      </main>
      <Footer links={[["/search", "Search"], ["/batch", "Match files"], ["/review", "Review"], ["/export", "Export"]]} />
    </div>
  );
}
