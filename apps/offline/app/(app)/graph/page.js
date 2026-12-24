import { Suspense } from "react";
import { GraphView } from "../../../components/GraphView.jsx";

export const metadata = { title: "Graph" };

export default function GraphPage() {
  return (
    <>
      <h1>Graph</h1>
      <Suspense><GraphView /></Suspense>
    </>
  );
}
