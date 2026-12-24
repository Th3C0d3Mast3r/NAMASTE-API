const W = 210;
const H = 46;
const COL = 300;
const ROW = 62;

/**
 * Places the graph in columns: focus → matches → ICD-11 parents, each parent level one column right.
 * Shared ancestors are drawn once. Returns plain boxes and lines for the SVG.
 */
export function layoutGraph(data) {
  const nodes = new Map();
  const edges = new Map();
  const columns = [];
  const add = (id, col, props) => {
    if (nodes.has(id)) return nodes.get(id);
    columns[col] ??= [];
    const node = { id, col, ...props };
    columns[col].push(node);
    nodes.set(id, node);
    return node;
  };
  const link = (from, to, props = {}) => edges.set(`${from}>${to}`, { from, to, ...props });

  if (data.focus.type === "term") {
    add("focus", 0, { role: "focus", code: data.focus.code, title: data.focus.term || data.focus.text });
    // The chapter goes in the last column so that both trees end on the same edge.
    const deepest = Math.max(0, ...data.matches.map((m) => m.ancestors.length));
    for (const m of data.matches) {
      add(m.icd.key, 1, { role: "match", code: m.icd.code, title: m.icd.title, href: `/graph?icd=${encodeURIComponent(m.icd.key)}` });
      link("focus", m.icd.key, { band: m.band, label: m.method === "official" ? "official" : m.method === "manual" ? "by hand" : m.score?.toFixed(2) });
      let child = m.icd.key;
      m.ancestors.forEach((a, i) => {
        add(a.key, 1 + deepest - (m.ancestors.length - 1 - i), { role: "parent", code: a.code ?? "", title: a.title });
        link(child, a.key);
        child = a.key;
      });
    }
  } else {
    add("focus", 1, { role: "focus", code: data.focus.code ?? "", title: data.focus.title });
    for (const t of data.terms) {
      const id = `${t.term.system}:${t.term.code}`;
      add(id, 0, { role: "match", code: t.term.code, title: t.term.term || t.term.text, href: `/graph?${new URLSearchParams({ system: t.term.system, code: t.term.code })}` });
      link(id, "focus", { band: t.band, label: t.method === "official" ? "official" : t.method === "manual" ? "by hand" : t.score?.toFixed(2) });
    }
  }
  const used = columns.filter(Boolean);
  const tallest = Math.max(1, ...used.map((c) => c.length));
  used.forEach((col, x) =>
    col.forEach((n, y) => {
      n.x = 16 + x * COL;
      n.y = 16 + ((tallest - col.length) / 2 + y) * ROW;
    }),
  );
  return {
    width: 32 + (used.length - 1) * COL + W, height: 32 + (tallest - 1) * ROW + H, box: { w: W, h: H },
    nodes: [...nodes.values()],
    edges: [...edges.values()].map((e) => {
      const [a, b] = [nodes.get(e.from), nodes.get(e.to)];
      return { ...e, x1: a.x + W, y1: a.y + H / 2, x2: b.x, y2: b.y + H / 2 };
    }),
  };
}
