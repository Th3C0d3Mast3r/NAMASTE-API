/** Packs vectors as int8 (each scaled to its own maximum; cosine does not depend on scale). */
export function quantize(vectors, dim) {
  const out = new Int8Array(vectors.length * dim);
  vectors.forEach((v, i) => {
    let max = 0;
    for (const x of v) max = Math.max(max, Math.abs(x));
    for (let j = 0; j < dim; j++) out[i * dim + j] = max ? Math.round((v[j] / max) * 127) : 0;
  });
  return out;
}

/** Row i of a packed matrix as a unit-length float vector. */
export function unpack(matrix, dim, i) {
  const v = Float32Array.from(matrix.subarray(i * dim, (i + 1) * dim));
  const n = Math.hypot(...v) || 1;
  return v.map((x) => x / n);
}

export function norms(matrix, dim) {
  const out = new Float32Array(matrix.length / dim);
  for (let i = 0; i < out.length; i++) {
    let s = 0;
    for (let j = i * dim; j < (i + 1) * dim; j++) s += matrix[j] * matrix[j];
    out[i] = Math.sqrt(s) || 1;
  }
  return out;
}

export function cosine(a, b) {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na * nb) || 1);
}

/** Indices of the n most similar rows, best first: [index, cosine][]. `query` must be unit length. */
export function nearest(matrix, rowNorms, dim, query, n, accept = () => true) {
  const best = [];
  for (let i = 0; i < rowNorms.length; i++) {
    if (!accept(i)) continue;
    let dot = 0;
    for (let j = 0, o = i * dim; j < dim; j++) dot += matrix[o + j] * query[j];
    const c = dot / rowNorms[i];
    if (best.length < n || c > best[best.length - 1][1]) {
      let at = best.length;
      while (at > 0 && best[at - 1][1] < c) at--;
      best.splice(at, 0, [i, c]);
      if (best.length > n) best.pop();
    }
  }
  return best;
}
