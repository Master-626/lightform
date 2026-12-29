// Conservative cylindrical horizon buffer. An opaque tower blocks an angular
// interval above the ground up to its roof. A query only uses silhouettes
// from a nearer distance band, and tests the entire width of the object.
const bins = 2048,
  ratio = bins / (2 * Math.PI);
const bands = [0, 15, 27, 43, 62, 86, 124, 166, 219, 290, 375, 486, 632, 820, 1066, 1400];
const cut = new Float32Array(bands.length * bins);
function band(d) {
  let l = 0;
  while (l + 1 < bands.length && d >= bands[l + 1]) l++;
  return l;
}
function arc(x, z, center) {
  const a = Math.atan2(z, x) * ratio;
  return a + Math.round((center - a) / bins) * bins;
}
export function visibility(view, chunks) {
  const [ex, ey, ez] = view.eye;
  cut.fill(-1e6);

  for (const { g } of chunks) {
    const a = g.solid;
    for (let i = 0; i < a.length; i += 16) {
      if (a[i + 7] !== 1) continue;
      const x = a[i] - ex,
        z = a[i + 2] - ez,
        h = a[i + 1] + a[i + 5] * 0.5 - ey;
      const w = a[i + 4] * 0.5 - 0.17,
        d = a[i + 6] * 0.5 - 0.17;
      // Only solid, ground-connected volumes can be occluders.
      if (w < 3 || d < 3 || a[i + 1] - a[i + 5] * 0.5 > 5) continue;
      const far = Math.hypot(Math.abs(x) + w, Math.abs(z) + d);
      const near = Math.hypot(Math.max(0, Math.abs(x) - w), Math.max(0, Math.abs(z) - d));
      if (near < 1) continue;
      const center = Math.atan2(z, x) * ratio;
      const a0 = arc(x - w, z - d, center),
        a1 = arc(x + w, z - d, center),
        a2 = arc(x - w, z + d, center),
        a3 = arc(x + w, z + d, center);
      const start = Math.ceil(Math.min(a0, a1, a2, a3)),
        end = Math.floor(Math.max(a0, a1, a2, a3));
      const slope = h / (h > 0 ? far : near);
      const base = (band(far) + 1) * bins;
      if (base >= cut.length) continue;
      for (let j = start; j < end; j++) {
        const col = base + (j & (bins - 1));
        cut[col] = Math.max(cut[col], slope);
      }
    }
  }
  for (let i = bins; i < cut.length; i++) cut[i] = Math.max(cut[i], cut[i - bins]);
  function visible(x, y, z, r, hh) {
    const dx = x - ex,
      dz = z - ez;
    const dist = Math.sqrt(dx * dx + dz * dz),
      near = dist - r;
    if (near < 1) return true;
    const along = dx * view.front[0] + dz * view.front[2];
    const side = Math.abs(dx * view.right[0] + dz * view.right[2]);
    const forward = along * view.up[1];
    // Use the union of the ordinary and reflected vertical frusta.
    const depth =
      forward + Math.max((y - ey) * view.front[1], (-y - ey) * view.front[1]) + Math.abs(view.front[1]) * hh;
    if (depth < -r || side > depth * view.horizontal + r * (1 + view.horizontal)) return false;
    const up = dx * view.up[0] + dz * view.up[2] - ey * view.up[1];
    if (Math.abs(Math.abs(up) - y * view.up[1]) > depth * view.vertical + hh + r * 1.5) return false;
    if (near < 15) return true;
    const h = y - ey + hh;
    const slope = h / (h > 0 ? near : dist + r);
    const base = band(near) * bins,
      center = Math.atan2(dz, dx) * ratio,
      half = Math.asin(r / dist) * ratio;
    for (let j = Math.floor(center - half); j <= center + half; j++) {
      if (slope >= cut[base + (j & (bins - 1))]) return true;
    }
    return false;
  }
  return visible;
}

// Keep the compacted instance records in reusable streams. The
// renderer uploads the returned views before the next visibility pass.
const streams = [4096, 1024, 512].map((n) => new Float32Array(n * 16));
export function filterGroups(chunks, test, eye, focalPixels = 540) {
  const used = [0, 0, 0];
  for (const { g } of chunks) {
    // A single visibility test keeps both decks, all trusses and all lamps
    // together. The GPU handles the small coverage of distant struts.
    if (g.landmark && !test(...g.landmark)) continue;
    for (let k = 0; k < 3; k++) {
      const src = k === 0 ? g.solid : k === 1 ? g.glows : g.posts;
      let dst = streams[k];
      let offset = used[k];
      for (let i = 0; i < src.length; i += 16) {
        const x = src[i],
          y = src[i + 1],
          z = src[i + 2],
          w = src[i + 4],
          h = src[i + 5],
          d = src[i + 6];
        const tilt = src[i + 15] !== 0;
        const dist2 = (x - eye[0]) ** 2 + (y - eye[1]) ** 2 + (z - eye[2]) ** 2;
        const radius = k !== 1 ? 0.5 * Math.sqrt(w * w + d * d + (tilt ? h * h : 0)) : w;
        const half = tilt ? radius : h * 0.5;
        if (!g.landmark) {
          const kind = src[i + 7];
          if (k !== 1 && kind !== 2 && kind !== 8 && kind !== 14 &&
              Math.max(w, h, d) ** 2 * focalPixels ** 2 < dist2 * 1.2) continue;
          if (!test(x, y, z, radius, half)) continue;
        }
        if (offset === dst.length) {
          const grown = new Float32Array(dst.length * 2);
          grown.set(dst);
          streams[k] = dst = grown;
        }
        for (let a = i; a < i + 16; a++) dst[offset++] = src[a];
      }
      used[k] = offset;
    }
  }
  return {
    solids: streams[0].subarray(0, used[0]),
    glows: streams[1].subarray(0, used[1]),
    posts: streams[2].subarray(0, used[2]),
  };
}
