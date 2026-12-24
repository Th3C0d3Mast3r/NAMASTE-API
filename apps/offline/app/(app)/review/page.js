import { ReviewQueue } from "../../../components/ReviewQueue.jsx";

export const metadata = { title: "Review" };

export default function ReviewPage() {
  return (
    <>
      <h1>Review</h1>
      <p>Your decision overrules the automatic outcome, survives a data reload, and goes into the exports.</p>
      <ReviewQueue />
    </>
  );
}
