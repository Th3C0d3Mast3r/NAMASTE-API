import "./home.css";
import { CopyCommands, Crosswalk, Footer, Header, Limits, Outcomes, REPO, Steps, Versions } from "@namaste/ui/landing";
import manifest from "../../../data/index/manifest.json";
import { APP, HOME } from "../components/paths.js";
import { TryBox } from "../components/TryBox.jsx";

const n = (x) => x.toLocaleString("en");
const STEPS = [
  ["Type or drop", "A NAMASTE code, a name in Sanskrit or Tamil, plain English, or several files at once."],
  ["Your browser matches it", `The term is compared with ${n(manifest.counts.icd)} ICD-11 titles inside this tab. ${manifest.outcomes.TM2.OFFICIAL} terms use the code already published in the NAMASTE sheet.`],
  ["Check and download", "Confirm or change what you see, then save a CSV table or a FHIR ConceptMap."],
];

export default function Home() {
  return (
    <div className="home">
      <Header home={HOME} links={[["#outcomes", "Three outcomes"], ["#how", "How it works"], ["#versions", "Online or offline"]]} action={[APP, "Open the app"]} />
      <main>
        <section className="band-top">
          <div className="wrap">
            <h1><span>Say it in Sanskrit.</span> <span>File it in <b className="keep">ICD-11.</b></span></h1>
            <p className="lead">
              Finds the traditional medicine code and the closest biomedical code for {n(manifest.counts.terms)} Ayurveda and Siddha
              terms, and for anything you describe in English.
            </p>
            <TryBox />
            <p className="aside">Have a list? <a href={`${APP}#files`}>Match your files</a>. They never leave your computer.</p>
          </div>
        </section>
        <section className="demo wrap" aria-label="Examples"><Crosswalk /></section>
        <section className="part wrap" id="outcomes">
          <h2>It tells you when it isn’t sure</h2>
          <p>Every match gets one of three outcomes, so a guess never looks like a fact.</p>
          <Outcomes />
        </section>
        <section className="part wrap" id="how"><h2>How it works</h2><Steps steps={STEPS} /></section>
        <section className="part wrap" id="versions">
          <h2>Use it here, or run your own</h2>
          <p>
            Both give the same matches. The offline version adds a database, so a team’s decisions are kept. It needs{" "}
            <a href="https://docs.docker.com/get-started/get-docker/">Docker</a> and about 4 GB of free memory.
          </p>
          <Versions here="online" />
          <CopyCommands lines={[`git clone ${REPO}.git`, "cd NAMASTE-API", "cp .env.example .env", "docker compose up --build"]} />
        </section>
        <section className="part wrap">
          <h2>What to keep in mind</h2>
          <Limits><li>The first free-text search downloads a 105 MB language model. Codes and exact NAMASTE names don’t need it.</li></Limits>
        </section>
      </main>
      <Footer links={[[APP, "Open the app"], [`${APP}#files`, "Match files"]]} />
    </div>
  );
}
