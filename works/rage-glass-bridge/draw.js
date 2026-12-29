// Canvas primitives. Coordinates in logical pixels, with a separate camera per view.
export const canvas = document.querySelector('canvas');
export const c = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
export const { PI, sin, cos, min, max, abs, pow, floor, sqrt } = Math;
export const clamp = (x, lo = 0, hi = 1) => max(lo, min(x, hi));
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = (t) => t * t * (3 - 2 * t);
export const ramp = (a, b, t) => clamp((t - a) / (b - a));
export const wrap = (v, n) => ((v % n) + n) % n;
export const seed = (n) => {
  let s = n | 0 || 1;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) | 0) >>> 0) / 4294967296;
};
export function paint(fill, edge, width = 1) {
  if (fill) {
    c.fillStyle = fill;
    c.fill('evenodd');
  }
  if (edge) {
    c.strokeStyle = edge;
    c.lineWidth = width;
    c.stroke();
  }
}
export function path(pts, close = true) {
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  if (close) c.closePath();
}
export function poly(pts, fill, edge, width) {
  path(pts);
  paint(fill, edge, width);
}
export function line(pts, edge, w = 1) {
  path(pts, false);
  paint(null, edge, w);
}
export function rect(x, y, w, h, color) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
}
export function oval(x, y, rx, ry, fill, edge, w = 1, angle = 0) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, angle, 0, 2 * PI);
  paint(fill, edge, w);
}
export function round(x, y, w, h, r, color, edge, ew = 1) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  paint(color, edge, ew);
}
export function stops(g, colors) {
  colors.forEach((col, i) =>
    Array.isArray(col) ? g.addColorStop(...col) : g.addColorStop(i / (colors.length - 1), col),
  );
  return g;
}
export const grad = (x, y, u, v, ...colors) => stops(c.createLinearGradient(x, y, u, v), colors);
export const vg = (y, h, ...colors) => grad(0, y, 0, y + h, ...colors);
export const rad = (x, y, r, ...colors) => stops(c.createRadialGradient(x, y, 0, x, y, r), colors);
export function glow(x, y, rx, ry, col) {
  c.save();
  c.translate(x, y);
  c.scale(1, ry / rx);
  rect(-rx, -rx, 2 * rx, 2 * rx, rad(0, 0, rx, col, col.slice(0, 7) + '00'));
  c.restore();
}
export function sparkle(x, y, r, col = '#fff', a = 1) {
  if (r <= 0 || a <= 0) return;
  c.save();
  c.globalAlpha *= a;
  c.translate(x, y);
  c.scale(r, r);
  glow(0, 0, 2, 2, '#80fbff70');
  poly([-1.35, 0, -0.17, -0.12, 0, -1, 0.13, -0.12, 1.35, 0, 0.13, 0.12, 0, 1, -0.13, 0.12], col);
  c.restore();
}
export function shape(data, fill, edge, w = 1) {
  const p = typeof data === 'string' ? new Path2D(data) : data;
  if (fill) {
    c.fillStyle = fill;
    c.fill(p, 'evenodd');
  }
  if (edge) {
    c.lineWidth = w;
    c.strokeStyle = edge;
    c.stroke(p);
  }
}
export function group(x, y, scale, angle, draw) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(scale, scale);
  draw();
  c.restore();
}

// A hand-lettered, square-cut display alphabet. All caps share a ten unit cap height.
const glyphs = {
  A: 'M0 10L2.8 0H7.4L10 10H6.8L6.4 8H3.5L3 10ZM4 5.8H6L5 1.9Z',
  B: 'M0 0H7.3L9 1.5V4L7.8 4.9 9.2 6V8.5L7.6 10H0ZM3 2.2V4H5.7L6 3.7V2.5L5.7 2.2ZM3 6V7.8H5.9L6.2 7.5V6.3L5.9 6Z',
  C: 'M1.7 0H9V2.6H3.5L3 3.1V6.9L3.5 7.4H9V10H1.7L0 8.3V1.7Z',
  D: 'M0 0H7.2L9.3 2V8L7.2 10H0ZM3 2.5V7.5H5.6L6.2 6.9V3.1L5.6 2.5Z',
  E: 'M0 0H8.8V2.4H3V3.9H8V6H3V7.6H8.8V10H0Z',
  F: 'M0 0H8.7V2.6H3.1V4.2H8V6.7H3.1V10H0Z',
  G: 'M1.6 0H9.4V2.5H3.5L3.1 2.9V7.1L3.5 7.5H6.5V6.2H4.7V4H9.5V10H1.6L0 8.4V1.6Z',
  H: 'M0 0H3V3.65H6.1V0H9.1V10H6.1V6.3H3V10H0Z',
  I: 'M0 0H3.1V10H0Z',
  J: 'M2 0H8.4V8.3L6.7 10H0V7.3H4.8L5.3 6.8V2.5H2Z',
  K: 'M0 0H3V3.9L6 0H9.7L5.8 4.7 9.9 10H6.1L3 5.8V10H0Z',
  L: 'M0 0H3.1V7.35H8.5V10H0Z',
  M: 'M0 0H3.8L5.8 4.8 7.8 0H11.6V10H8.7V4L6.6 9H5L2.9 4V10H0Z',
  N: 'M0 0H3.1L6.6 5.2V0H9.5V10H6.5L2.9 4.7V10H0Z',
  O: 'M1.7 0H7.8L9.5 1.6V8.3L7.8 10H1.7L0 8.3V1.6ZM3.6 2.5L3 3.1V7L3.6 7.5H5.9L6.5 7V3.1L5.9 2.5Z',
  P: 'M0 0H7.4L9 1.6V5.7L7.5 7.3H3V10H0ZM3 2.4V4.9H5.6L6 4.5V2.8L5.6 2.4Z',
  Q: 'M1.7 0H7.8L9.5 1.6V7.6L10.5 10H1.7L0 8.3V1.6ZM3.6 2.5L3 3.1V7L3.6 7.5H6L5.3 6H6.5V3.1L5.9 2.5Z',
  R: 'M0 0H7.5L9.1 1.55V5L7.4 6.7 9.8 10H6.1L4.2 7H3V10H0ZM3 2.4V4.7H5.7L6 4.4V2.7L5.7 2.4Z',
  S: 'M1.6 0H9.15L8.8 2.5H3.4L3 2.9V3.5L3.4 3.9H7.65L9.15 5.3V8.4L7.55 10H0V7.5H5.8L6.2 7.1V6.5L5.8 6.1H1.55L0 4.6V1.6Z',
  T: 'M0 0H9V2.7H6V10H3V2.7H0Z',
  U: 'M0 0H3V6.8L3.6 7.4H5.6L6.2 6.8V0H9.2V8.3L7.5 10H1.7L0 8.3Z',
  V: 'M0 0H3.2L5 7.7 6.8 0H10L7.1 10H2.9Z',
  W: 'M0 0H3L4 6 5.6 0H8.4L10 6 11 0H14L12 10H8.3L7 5 5.7 10H2Z',
  X: 'M0 0H3.7L5.1 2.7 6.6 0H10.2L7 4.95 10.4 10H6.7L5.1 7.1 3.5 10H-.1L3.2 5Z',
  Y: 'M0 0H3.5L5.1 3.65 6.7 0H10.2L6.65 6.6V10H3.55V6.6Z',
  Z: 'M0 0H9.3V2.4L4.1 7.6H9.3V10H0V7.5L5.1 2.4H0Z',
  0: 'M1.6 0H7.4L9 1.6V8.4L7.4 10H1.6L0 8.4V1.6ZM3.4 2.3L3 2.7V7.3L3.4 7.7H5.6L6 7.3V2.7L5.6 2.3Z',
  1: 'M0 1.4L2.8 0H5.7V10H2.55V2.9L0 4Z',
  2: 'M0 0H7.35L9 1.6V4.8L7.4 6.35H3.5L3 6.85V7.6H9V10H0V5.45L1.5 4H5.6L6 3.6V2.8L5.6 2.4H0Z',
  3: 'M0 0H7.3L9 1.5V4L7.8 4.9 9.2 6V8.5L7.6 10H0V7.6H5.8L6.2 7.2V6.4L5.8 6H1.7V3.9H5.6L6 3.5V2.8L5.6 2.4H0Z',
  4: 'M1 0H4L2.8 5.55H5.7V1.8H8.6V5.55H10V8H8.6V10H5.7V8H0V5.3Z',
  5: 'M0 0H9V2.4H3V3.8H7.4L9 5.4V8.4L7.4 10H0V7.5H5.55L6 7.1V6.5L5.6 6.1H0Z',
  6: 'M1.6 0H8.8V2.4H3.5L3 2.9V3.8H7.4L9 5.3V8.4L7.4 10H1.6L0 8.4V1.6ZM3 6V7.4L3.4 7.8H5.6L6 7.4V6.4L5.6 6Z',
  7: 'M0 0H9.4V2.3L5 10H1.5L6 2.5H0Z',
  8: 'M1.65 0H7.5L9 1.5V4L8 5 9.15 6.1V8.5L7.6 10H1.55L0 8.5V6.1L1.15 5 .15 4V1.5ZM3.2 2.2V3.9H6V2.2ZM3 6V7.7H6.1V6Z',
  9: 'M1.6 0H7.4L9 1.6V8.4L7.4 10H0V7.6H5.6L6 7.2V6.2H1.6L0 4.6V1.6ZM3.4 2.2L3 2.6V3.6L3.4 4H6V2.6L5.6 2.2Z',
  '!': 'M0 0H3.5L3 6.5H.5ZM.25 7.4H3.25V10H.25Z',
  '?': 'M0 0H7.3L9 1.6V4.8L7.4 6.3H5.7V7H2.8V5.3L4 4.1H5.65L6 3.8V2.8L5.6 2.4H0ZM2.8 7.75H5.7V10H2.8Z',
  '/': 'M4 0H6.4L2.4 10H0Z',
  '-': 'M0 4H6V6.4H0Z',
  '+': 'M0 4H3V1H5.5V4H8.5V6.5H5.5V9.5H3V6.5H0Z',
  '.': 'M0 7.1H3V10H0Z',
  ':': 'M0 1H3V4H0ZM0 6H3V9H0Z',
  ' ': '',
};
const widths = {
  A: 10,
  B: 9.2,
  D: 9.3,
  E: 8.8,
  F: 8.7,
  G: 9.5,
  H: 9.1,
  I: 3.1,
  J: 8.4,
  K: 9.9,
  L: 8.5,
  M: 11.6,
  N: 9.5,
  O: 9.5,
  Q: 10.5,
  R: 9.8,
  S: 9.15,
  U: 9.2,
  V: 10,
  W: 14,
  X: 10.4,
  Y: 10.2,
  Z: 9.3,
  1: 5.7,
  4: 10,
  '!': 3.5,
  '/': 6.4,
  '-': 6,
  '.': 3,
  ':': 3,
  ' ': 4,
};
for (const k in glyphs) glyphs[k] = new Path2D(glyphs[k]);
const cache = new Map();
export function letters(text, gap = 1) {
  const k = text + '|' + gap;
  if (cache.has(k)) return cache.get(k);
  const p = new Path2D();
  let w = 0;
  for (const ch of String(text)) {
    if (glyphs[ch]) p.addPath(glyphs[ch], new DOMMatrix().translate(w, 0));
    w += (widths[ch] || 9) + gap;
  }
  if (cache.size > 250) cache.clear();
  const run = [p, w - gap];
  cache.set(k, run);
  return run;
}
export function text(s, x, y, h, fill = '#fff', maxW = Infinity, slant = 0.14, gap = 1.2, outline = 0) {
  if (/[\u3000-\u9fff]/.test(s)) {
    c.save();
    c.translate(x, y);
    c.transform(1, 0, -slant, 1, 0, 0);
    c.font = '1000 ' + h * 1.17 + 'px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    if (outline) {
      c.strokeStyle = '#0f1034';
      c.lineWidth = outline;
      c.strokeText(s, 0, 0, maxW);
    }
    c.fillStyle = c.strokeStyle = fill;
    c.lineWidth = h * 0.05;
    c.strokeText(s, 0, 0, maxW);
    c.fillText(s, 0, 0, maxW);
    c.restore();
    return;
  }
  const [p, w] = letters(s, gap),
    sx = min(h * 0.087, maxW / w);
  c.save();
  c.translate(x, y);
  c.transform(sx, 0, -slant * h * 0.1, h * 0.1, 0, 0);
  c.translate(-w * 0.5, -5);
  if (outline) shape(p, null, '#100c32', outline / sx);
  shape(p, fill);
  c.restore();
}
export function body(s, x, y, h, color, maxWidth = 1000) {
  c.save();
  c.font = 'bold ' + h + 'px system-ui, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = color;
  c.fillText(s, x, y, maxWidth);
  c.restore();
}
