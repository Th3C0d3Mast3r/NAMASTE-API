import { BatchPanel } from "@namaste/ui";

export const metadata = { title: "Match files" };

export default function BatchPage() {
  return (
    <>
      <h1>Match files</h1>
      <BatchPanel privacy="Files are read in your browser and matched by this machine. Nothing goes to the internet." />
    </>
  );
}
