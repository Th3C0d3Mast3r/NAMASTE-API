const TM2_ROOT_TITLE = /^module ii$/i;

/**
 * Parses WHO's ICD-11 "SimpleTabulation" rows (file order matters: depth is written as "- - ").
 * kind: TM2 = chapter 26 Module II, TM1 = rest of chapter 26, BIO = chapters 01–25, OTHER = V and X.
 */
export function parseLinearization(rows) {
  const stack = [];
  let tm2Depth = null;
  return rows.map((row) => {
    const [, dashes, name] = row.Title.match(/^((?:-\s*)*)([\s\S]*)$/);
    const depth = (dashes.match(/-/g) ?? []).length;
    const title = name.trim();
    const chapter = row.ChapterNo;
    const code = row.Code || null;
    const key = code ?? (row.BlockId || `CH${chapter}`);

    if (tm2Depth !== null && depth <= tm2Depth) tm2Depth = null;
    if (chapter === "26" && TM2_ROOT_TITLE.test(title)) tm2Depth = depth;
    const kind =
      tm2Depth !== null ? "TM2" : chapter === "26" ? "TM1" : /^\d+$/.test(chapter) ? "BIO" : "OTHER";

    stack.length = depth;
    const parent = stack.findLast(Boolean) ?? null;
    const record = {
      key,
      code,
      uri: row["Linearization URI"] || row["Linearization (release) URI"] || "",
      title,
      depth,
      chapter,
      classKind: row.ClassKind.toLowerCase(),
      residual: /^true$/i.test(row.IsResidual),
      parentKey: parent?.key ?? null,
      parentTitle: parent?.title ?? "",
      kind,
    };
    stack[depth] = record;
    return record;
  });
}

/** Only real, codable concepts are offered as matches — not groupings or "other/unspecified" codes. */
export const isMatchable = (r) => Boolean(r.code) && !r.residual && (r.kind === "TM2" || r.kind === "BIO");
