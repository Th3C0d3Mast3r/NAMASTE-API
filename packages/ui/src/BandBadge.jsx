export const BAND_LABEL = { CONFIRMED: "Confirmed", COULD_BE: "Could be that", REJECTED: "Rejected" };
const MARK = { CONFIRMED: "✓", COULD_BE: "?", REJECTED: "×" };

/** The symbol and word carry the meaning; colour only repeats it. */
export function BandBadge({ band }) {
  return (
    <span className={`band band-${band.toLowerCase()}`}>
      <span aria-hidden="true">{MARK[band]}</span> {BAND_LABEL[band]}
    </span>
  );
}
