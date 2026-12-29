// Local axes are right, up, back. The camera and vehicles face -Z.
export const PI = Math.PI,
  TAU = PI * 2;
export const STEP = 72,
  ROAD = 9.2,
  BLOCKS = 7;
export function random(seed) {
  let x = ((seed | 0) ^ 0x4ef18a5a) || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const scale = (a, s) => a.map((k) => k * s);
export const mod = (x, y) => x - Math.floor(x / y) * y;
export const norm = (v) => scale(v, 1 / (Math.hypot(...v) || 1));
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a, b) => a.map((v, i) => v - b[i]);

export class Shape {
  vertices = [];
  cylinder(faces = 12) {
    for (let i = 0; i < faces; i++) {
      const rim = (t) => [Math.cos(TAU * t / faces), 0, Math.sin(TAU * t / faces)];
      const p = rim(i), q = rim(i + 1);
      const end = (n, y) => [n[0] * 0.5, y * 0.5, n[2] * 0.5];
      for (const [n, y] of [[p, -1], [p, 1], [q, 1], [q, 1], [q, -1], [p, -1]])
        this.vertices.push(...end(n, y), ...n, 0);
      this.triangle([0, 0.5, 0], end(q, 1), end(p, 1));
      this.triangle([0, -0.5, 0], end(p, -1), end(q, -1));
    }
    return this;
  }
  triangle(a, b, c, material = 0) {
    const n = norm(cross(sub(b, a), sub(c, a)));
    for (const v of [a, b, c]) this.vertices.push(...v, ...n, material);
  }
  quad(a, b, c, d, material = 0) {
    this.triangle(a, b, c, material);
    this.triangle(c, d, a, material);
  }
  box(x, y, z, w, h, d, mat = 0) {
    const a = x - w / 2,
      b = x + w / 2,
      l = y - h / 2,
      t = y + h / 2,
      n = z - d / 2,
      f = z + d / 2;
    this.quad([a, l, f], [b, l, f], [b, t, f], [a, t, f], mat);
    this.quad([b, l, n], [a, l, n], [a, t, n], [b, t, n], mat);
    this.quad([a, l, n], [a, l, f], [a, t, f], [a, t, n], mat);
    this.quad([b, l, f], [b, l, n], [b, t, n], [b, t, f], mat);
    this.quad([a, t, f], [b, t, f], [b, t, n], [a, t, n], mat);
    this.quad([a, l, n], [b, l, n], [b, l, f], [a, l, f], mat);
    return this;
  }
}

// Each record occupies four vec4s. 'kind' selects a surface shader, aux
// values are local to it. The final angle tilts local Y towards local Z.
// Solid material IDs match the GLSL switch in the surface pass.
// 0 metal / masonry, 1 facade, 2 emissive, 3 sign, 4 sidewalk, 5 signal,
// 6 shop, 7 fan, 8 beacon, 10 slats, 11 pedestrian signal, 12 fabric,
// 13 illuminated lattice / mast, 14 suspended cable, 15 tubular steel,
// 16 tactile paving.
export class Group {
  solid = [];
  glows = [];
  posts = [];
  leaves = [];
  box(x, y, z, w, h, d, col, kind = 0, yaw = 0, id = 0, a = 0, b = 0, c = 0, tilt = 0) {
    const stream = kind === 15 ? this.posts : this.solid;
    stream.push(x, y, z, yaw, w, h, d, kind, ...col, id, a, b, c, tilt);
  }
  beam(p, q, d, col, kind = 0, w = d) {
    const [x, y, z] = sub(q, p);
    this.box(
      p[0] + x * 0.5,
      p[1] + y * 0.5,
      p[2] + z * 0.5,
      w,
      Math.hypot(x, y, z),
      d,
      col,
      kind,
      Math.atan2(x, z),
      0,
      0,
      0,
      0,
      Math.atan2(Math.hypot(x, z), y),
    );
  }
  // Radius is in world units. Directional lights face local +Z.
  halo(x, y, z, r, col, strength = 1, dir = 0, mode = 0, data = 0) {
    this.glows.push(x, y, z, dir, r, r, 1, mode, ...col, strength, data, 0, 0, 0);
  }
  finish() {
    this.solid = new Float32Array(this.solid);
    this.posts = new Float32Array(this.posts);
    this.leaves = new Float32Array(this.leaves);
    this.glows = new Float32Array(this.glows);
    return this;
  }
}

// Sample a curved panel once per grid point, sharing its tangent frame
// between triangles. Faces run clockwise when seen from above.
function panel(m, at, cols, rows, material) {
  let prev;
  for (let j = 0; j <= rows; j++) {
    const row = [];
    for (let i = 0; i <= cols; i++) {
      const u = i / cols, v = j / rows;
      const du = sub(at(u + 0.001, v), at(u - 0.001, v));
      const dv = sub(at(u, v + 0.001), at(u, v - 0.001));
      row.push([...at(u, v), ...norm(cross(dv, du)), material]);
      if (j && i)
        m.vertices.push(...prev[i], ...prev[i - 1], ...row[i - 1], ...row[i - 1], ...row[i], ...prev[i]);
    }
    prev = row;
  }
}

// A rounded body, inset cabin, paired lamps and two-tone wheels. Material
// numbers are local to the vehicle shader. Dimensions are in metres.
export function vehicle(style) {
  const m = new Shape(),
    suv = style === 1,
    cab = style === 2;
  const ring = (z0, z1, w, y, c = 0.15) => [
    [-w + c, y, z0],
    [w - c, y, z0],
    [w, y, z0 + c],
    [w, y, z1 - c],
    [w - c, y, z1],
    [-w + c, y, z1],
    [-w, y, z1 - c],
    [-w, y, z0 + c],
  ];
  function skin(a, b, mat, lower, upper) {
    // Share normals across each bumper radius without rounding the belt,
    // window seams or flat bonnet into the surrounding bodywork.
    const normal = (i, up) => {
      const front = i === 0 || i === 1 || i === 4 || i === 5;
      return norm([Math.sign(a[i][0]) * (front ? 0.21 : 1), up, Math.sign(a[i][2]) * (front ? 1 : 0.21)]);
    };
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      if (lower == null) m.quad(a[j], a[i], b[i], b[j], mat);
      else {
        for (const [ring, k] of [[a, j], [a, i], [b, i], [b, i], [b, j], [a, j]])
          m.vertices.push(...ring[k], ...normal(k, ring === a ? lower : upper), mat);
      }
    }
  }
  function cap(a, mat) {
    for (let i = 2; i < 8; i++) m.triangle(a[0], a[i], a[i - 1], mat);
  }
  const a = ring(-2.17, 2.13, 0.9, 0.17),
    b = ring(-2.25, 2.22, 0.94, 0.34),
    c = ring(-2.23, 2.2, 0.952, 0.68),
    seam = ring(-2.205, 2.192, 0.96, 0.738),
    d = ring(-2.08, 2.13, 0.906, suv ? 1.04 : 0.86, 0.225);
  // Drop the nose below the belt line.
  if (suv) for (let i of [0, 1, 2, 7]) d[i][1] = 0.89;
  skin(a, b, 2, -0.49, -0.09);
  skin(b, c, 0, -0.09, 0.017);
  skin(c, seam, 0, 0.017, 0.14);
  skin(seam, d, 0, 0.14, 0.72);
  cap(d, 0);
  const top = suv ? 1.72 : cab ? 1.525 : 1.46;
  const base = suv ? 0.963 : 0.855;
  const back = suv ? 2.015 : cab ? 1.59 : 1.73;
  const rear = suv ? 1.71 : cab ? 1.076 : 0.948;
  const blend = (a, b, t) => a + (b - a) * t;
  // Bow the panes in both directions. The A/C pillars wrap around the
  // corners between glass edges. A separate rolled shoulder meets the roof.
  const outline = (i, s, u, t) => {
    const v = Math.min(t, 1), arch = Math.max(0, t - 1);
    const bulge = 4 * v * (1 - v);
    const w = blend(0.887, 0.744, v) + 0.026 * bulge - arch * (0.03 + 0.071 * arch);
    const y = blend(base, top - 0.105, v) + arch * (0.13 - 0.058 * arch);
    const front = blend(-1.426, cab ? -0.68 : -0.62, v) - bulge * 0.051 + arch * 0.135;
    const end = blend(back, rear, v) + bulge * 0.033 - arch * 0.124;
    const cut = blend(0.137, 0.116, v) - arch * 0.066;
    const bow = 4 * u * (1 - u);
    const rise = suv ? (1 - v) * 0.083 : 0;
    if (i === 0)
      return [(2 * u - 1) * (w - cut), y + bow * 0.022 * t, front - bow * (0.12 - 0.049 * t)];
    if (i === 2)
      return [(1 - 2 * u) * (w - cut), y + bow * 0.022 * t + rise, end + bow * (0.092 - 0.035 * t)];
    const along = s === 1 ? u : 1 - u;
    const z = blend(front + cut * 1.08, end - cut * (suv ? 1.4 : 1.95), along);
    return [s * (w + bow * 0.017), y + bow * 0.028 * t + rise * along, z];
  };
  for (let i = 0; i < 4; i++) {
    const edge = (u, t) => outline(i, i === 1 ? 1 : -1, u, t);
    const corner = (u, t) => {
      const a = edge(1, t);
      const b = outline((i + 1) % 4, i === 0 ? 1 : -1, 0, t);
      const curl = u * (1 - u) * (1 - Math.max(0, t - 1) * 0.75);
      return [blend(a[0], b[0], u) + (i < 2 ? 1 : -1) * 0.092 * curl,
        blend(a[1], b[1], u), blend(a[2], b[2], u) + (i === 1 || i === 2 ? 1 : -1) * 0.108 * curl];
    };
    panel(m, edge, 5, 3, 1);
    panel(m, corner, 3, 3, 0);
    panel(m, (u, t) => edge(u, 1 + t), 5, 2, 0);
    panel(m, (u, t) => corner(u, 1 + t), 3, 2, 0);
    // A shallow crown closes the roof at the rolled edges.
    for (const [at, count] of [[edge, 5], [corner, 3]]) {
      for (let j = 0; j < count; j++)
        m.triangle([0, top + 0.052, (rear - 0.6) / 2], at((j + 1) / count, 2), at(j / count, 2));
    }
  }
  if (suv) m.box(0, top - 0.023, rear, 0.1 + 1.32, 0.081, 0.31, 0);
  for (let s of [-1, 1]) {
    m.box(0.948 * s, 1.033, -0.812, 0.231, 0.105, 0.155);
    m.box(0.976 * s, 1.029, -0.728, 0.172, 0.077, 0.02, 1);
    m.box(0.856 * s, 0.96, -0.79, 0.053, 0.146, 0.064, 2);
    m.box(0.892 * s, base + 0.007, 0.114, 0.039, 0.026, 2.704, 6);
    m.box(0.937 * s, 0.238, 0, 0.068, 0.095, 2.46, 2);
    if (suv) m.box(0.59 * s, top + 0.031, 0.58, 0.044, 0.099, 1.934, 6);
    for (const z of [-1.41, 1.39]) {
      const center = [s * 0.992, 0.341, z];
      for (let i = 0; i < 18; i++) {
        const p = (j, r, o) => [s * o, 0.341 + Math.cos((j * PI) / 9) * r, z + s * Math.sin((j * PI) / 9) * r];
        m.quad(p(i, 0.336, 0.79), p(i + 1, 0.336, 0.79), p(i + 1, 0.336, 0.993), p(i, 0.336, 0.993), 2);
        m.quad(p(i, 0.213, 0.993), p(i, 0.336, 0.993), p(i + 1, 0.336, 0.993), p(i + 1, 0.213, 0.993), 2);
        m.quad(p(i, 0.192, 0.979), p(i, 0.213, 0.997), p(i + 1, 0.213, 0.997), p(i + 1, 0.192, 0.979), 6);
        m.triangle(center, p(i, 0.192, 0.979), p(i + 1, 0.192, 0.979), 7);
        if (Math.cos((i + 0.5) * PI / 9) > -0.48)
          m.quad(p(i, 0.314, 0.966), p(i, 0.392, 0.966), p(i + 1, 0.392, 0.966), p(i + 1, 0.314, 0.966), 2);
      }
    }
    m.box(s * 0.603, 0.647, -2.232, 0.415, 0.16, 0.036, 2);
    m.box(s * 0.612, 0.684, -2.253, 0.364, 0.063, 0.022, 3);
    m.box(s * 0.714, 0.615, -2.26, 0.158, 0.025, 0.022, 3);
    m.box(s * 0.787, 0.642, -2.26, 0.027, 0.069, 0.022, 3);
    m.box(s * 0.792, 0.715, 2.05, 0.15, 0.035, 0.208, 9);
    m.box(s * 0.621, 0.649, 2.198, 0.445, 0.22, 0.056, 2);
    m.box(s * 0.618, 0.716, 2.224, 0.432, 0.063, 0.038, 4);
    m.box(s * 0.619, 0.624, 2.223, 0.393, 0.037, 0.029, 4);
    m.box(s * 0.678, 0.337, 2.219, 0.197, 0.034, 0.024, 4);
    m.box(s * 0.807, 0.657, 2.222, 0.058, 0.18, 0.056, 4);
    m.box(s * 0.701, 0.39, -2.25, 0.228, 0.04, 0.022, 6);
    for (let z of [-0.07, 1.09]) m.box(0.953 * s, 0.762, z, 0.026, 0.052, 0.189, 6);
  }
  m.box(0, 0.542, -2.248, 0.769, 0.232, 0.024, 2);
  for (let i = 0; i < 6; i++) m.box(0, 0.45 + i * 0.037, -2.267, 0.748, 0.01, 0.016, 6);
  m.box(0, 0.376, -2.257, 0.417, 0.128, 0.022, 5);
  m.box(0, 0.796, 2.139, 1.478, 0.025, 0.061, 6);
  m.box(0, 0.479, 2.228, 0.523, 0.221, 0.018, 2);
  m.box(0, 0.47, 2.243, 0.443, 0.168, 0.019, 5);
  m.box(0, 0.662, 2.212, 0.112, 0.058, 0.031, 6);
  m.box(0, 0.39, 2.224, 1.67, 0.032, 0.015, 2);
  if (suv) m.box(0, 0.767, 2.174, 1.43, 0.035, 0.027, 4);
  if (cab) {
    m.box(0, top + 0.063, 0.249, 0.572, 0.059, 0.284, 2);
    m.box(0, top + 0.165, 0.249, 0.51, 0.167, 0.27, 8);
    for (const s of [-1, 1]) m.box(s * 0.955, 0.667, 0.07, 0.019, 0.058, 2.01, 10);
  }
  return m;
}
