import "../app.css";
import { OfflineClient } from "../../components/client.jsx";
import { Nav } from "../../components/Nav.jsx";
import { fhirBase, icdVersion } from "../../lib/export.js";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }) {
  const release = await icdVersion().catch(() => "unknown");
  return (
    <OfflineClient baseUrl={fhirBase()} icdVersion={release}>
      <div className="shell">
        <Nav />
        <main>
          {children}
          <p className="legal">
            For research and terminology work, not for diagnosis. ICD-11 © World Health Organization, CC BY-ND 3.0 IGO.
            NAMASTE codes: Ministry of Ayush, Government of India.
          </p>
        </main>
      </div>
    </OfflineClient>
  );
}
