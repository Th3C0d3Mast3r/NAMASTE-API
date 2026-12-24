import "../app.css";
import { Footer, Header } from "@namaste/ui/landing";
import { App } from "../../components/App.jsx";
import { HOME } from "../../components/paths.js";

export const metadata = { title: "Match terms to ICD-11" };

export default function AppPage() {
  return (
    <>
      <Header home={HOME} />
      <main className="wrap tool">
        <h1>Find the ICD-11 code</h1>
        <App />
      </main>
      <Footer />
    </>
  );
}
