export const metadata = { title: "Export" };

const ITEMS = [
  ["FHIR ConceptMap, confirmed matches", "All systems, NAMASTE to ICD-11", "/api/export/conceptmap"],
  ["FHIR ConceptMap, including “could be that”", "Doubtful matches are marked as inexact", "/api/export/conceptmap?couldBe=1"],
  ["FHIR CodeSystem, Ayurveda", "Codes, names and definitions", "/api/export/codesystem?system=ayurveda"],
  ["FHIR CodeSystem, Siddha", "Codes, names and definitions", "/api/export/codesystem?system=siddha"],
  ["Table (CSV)", "Every term with its best match on each side", "/api/export/csv"],
];

export default function ExportPage() {
  return (
    <>
      <h1>Export</h1>
      <p>Files are FHIR R4 and marked as draft. Only published or human-confirmed matches are called equivalent; automatic ones are “related to”.</p>
      <ul className="downloads">
        {ITEMS.map(([title, detail, href]) => (
          <li key={href}><div><strong>{title}</strong><br /><small className="muted">{detail}</small></div><a className="button" href={href} download>Download</a></li>
        ))}
      </ul>
    </>
  );
}
