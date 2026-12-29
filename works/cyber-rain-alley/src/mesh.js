// A single interleaved static mesh, in metres. +Z points down the lane.
// Surface IDs match the GLSL material branches in shaders.js.
// 0 concrete, 1 metal, 2 light, 3 decal, 4 lit decal, 5 glass,
// 6 shutter, 7 canopy, 8 fabric, 9 distant facade, 10 raincoat.
export const vertices = [],
  indices = [];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const cross = ([x, y, z], [u, v, w]) => [y * w - z * v, z * u - x * w, x * v - y * u];
export const unit = (a) => mul(a, 1 / (Math.hypot(...a) || 1));
export const mix = (a, b, t) => add(a, mul(sub(b, a), t));
export const X = [1, 0, 0],
  Y = [0, 1, 0],
  Z = [0, 0, 1];
export const tau = Math.PI * 2;
export function rgb(c) {
  return typeof c === 'number' ? [(c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255] : c;
}
const rect = [0, 0, 1, 1];
function corner(p, n, c, m, u, v) {
  vertices.push(...p, ...n, ...c, m, u, v);
}
export function quad(a, b, c, d, n, col, m = 0, uv = rect) {
  const i = vertices.length / 12,
    [u, v, w, h] = uv,
    k = rgb(col);
  corner(a, n, k, m, u, v);
  corner(b, n, k, m, u + w, v);
  corner(c, n, k, m, u + w, v + h);
  corner(d, n, k, m, u, v + h);
  indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
}
export function panel(p, u, v, n, col, m, uv) {
  const a = sub(add(p, mul(v, 0.5)), mul(u, 0.5)),
    b = add(a, u);
  quad(a, b, sub(b, v), sub(a, v), n, col, m, uv);
}
export function box(x, y, z, w, h, d, c = 0x394453, m = 1) {
  const p = [x, y, z],
    a = mul(X, w),
    b = mul(Y, h),
    e = mul(Z, d);
  for (const s of [-1, 1]) {
    panel(add(p, mul(a, 0.5 * s)), e, b, mul(X, s), c, m);
    panel(add(p, mul(b, 0.5 * s)), a, e, mul(Y, s), c, m);
    panel(add(p, mul(e, 0.5 * s)), a, b, mul(Z, s), c, m);
  }
}
export function tube(a, b, r, c = 0x293340, m = 1, n = 7, end = r, caps = false, uv = rect) {
  const dir = unit(sub(b, a)),
    u = unit(cross(dir, Math.abs(dir[2]) < 0.88 ? Z : Y)),
    v = cross(dir, u);
  const [x, y, w, h] = uv,
    col = rgb(c);
  for (let j = 0; j <= n; j++) {
    const normal = add(mul(u, Math.cos((tau * j) / n)), mul(v, Math.sin((tau * j) / n))),
      i = vertices.length / 12;
    corner(add(a, mul(normal, r)), normal, col, m, x + (w * j) / n, y + h);
    corner(add(b, mul(normal, end)), normal, col, m, x + (w * j) / n, y);
    if (j) indices.push(i - 2, i - 1, i, i, i - 1, i + 1);
  }
  if (caps) {
    disk(a, u, v, r, mul(dir, -1), c, m);
    disk(b, u, v, end, dir, c, m);
  }
}
export function disk(p, u, v, r, n, c, m, uv = rect, sides = 32) {
  const [x, y, w, h] = uv,
    k = rgb(c),
    i = vertices.length / 12;
  corner(p, n, k, m, x + w / 2, y + h / 2);
  for (let j = 0; j <= sides; j++) {
    const a = Math.cos((tau * j) / sides),
      b = Math.sin((tau * j) / sides);
    corner(
      add(add(p, mul(u, a * r)), mul(v, b * r)),
      n,
      k,
      m,
      x + w * (0.5 + 0.5 * a),
      y + h * (0.5 - 0.5 * b),
    );
    if (j) indices.push(i, i + j, i + j + 1);
  }
}
export function cable(a, b, sag, r = 0.019, c = 0x0b1019, m = 1, n = 14, wind = 0) {
  let prev = a;
  for (let j = 1; j <= n; j++) {
    const f = j / n,
      l = 4 * (f - f * f),
      cur = add(mix(a, b, f), [0, -sag * l, wind * l]);
    tube(prev, cur, r, c, m, 4);
    prev = cur;
  }
}
// Horizontal ellipses with per-ring offsets for clothing, boots and hardware.
export function lathe(x, y, z, levels, c, m = 1, n = 12, uv = rect) {
  const [u, v, w, h] = uv;
  for (let j = 0; j < levels.length; j++) {
    const [dy, r, d = r, dx = 0, dz = 0] = levels[j],
      next = levels[Math.min(j + 1, levels.length - 1)],
      prev = levels[Math.max(j - 1, 0)];
    const s = (prev[1] - next[1]) / (next[0] - prev[0] || 0.001);
    for (let k = 0; k <= n; k++) {
      const co = Math.cos((tau * k) / n),
        si = Math.sin((tau * k) / n),
        i = vertices.length / 12;
      corner(
        [x + dx + co * r, y + dy, z + dz + si * d],
        unit([co, s, (si * r) / (d || 0.01)]),
        rgb(c),
        m,
        u + (w * k) / n,
        v + h * (1 - (dy - levels[0][0]) / (levels.at(-1)[0] - levels[0][0])),
      );
      if (j && k) indices.push(i, i - 1, i - n - 1, i - n - 2, i - n - 1, i - 1);
    }
  }
}
