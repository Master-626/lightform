import {
  box,
  tube,
  panel,
  lathe,
  cable,
  disk,
  quad,
  rgb,
  tau,
  X,
  Y,
  Z,
  add,
  sub,
  mul,
  unit,
  cross,
} from './mesh.js';
import * as art from './art.js';

export const lights = [],
  volumes = [],
  vents = [];
export const contact = document.createElement('canvas');
contact.width = 384;
contact.height = 2048;
const brush = contact.getContext('2d');
function shade(x, z, w, d, alpha = 0.8) {
  brush.save();
  brush.translate(192 + x * 48, (z + 10) * 32);
  brush.scale(48 * w, 32 * d);
  const g = brush.createRadialGradient(0, 0, 0.25, 0, 0, 1);
  g.addColorStop(0, 'rgba(255,255,255,' + alpha + ')');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  brush.fillStyle = g;
  brush.fillRect(-1, -1, 2, 2);
  brush.restore();
}
let seed = 384634;
function rand() {
  seed = (seed * 48271) % 2147483647;
  return seed / 2147483647;
}
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const iron = 0x24303d,
  coal = 0x10151c,
  black = 0x080c10,
  steel = 0x5e6971,
  bone = 0xb1ada0;
const red = [6, 0.028, 0.12],
  pink = [5, 0.034, 0.66],
  coral = [6, 0.16, 0.065],
  orange = [5, 0.96, 0.18],
  gold = [5, 2.49, 0.94],
  cyan = [0.045, 3.4, 4.8],
  blue = [0.08, 0.8, 5.5],
  mint = [0.02, 4, 2.68],
  violet = [1.38, 0.24, 5.2],
  white = [3, 4.8, 5.5];
function light(x, y, z, color, power = 1, r = 1) {
  lights.push({ p: [x, y, z, r], c: mul(color, power) });
}
function cone(x, y, z, color, width = 0.42) {
  volumes.push({ p: [x, y, z, width], c: color });
}
function wall(s, x, y, z, w, h, c, m, tex) {
  panel([s * x, y, z], mul(Z, s * w), mul(Y, h), mul(X, -s), c, m, tex);
}
function front(x, y, z, w, h, c, m, tex) {
  panel([x, y, z], mul(X, w), mul(Y, h), [0, 0, -1], c, m, tex);
}
function air(s, x, y, z, k = 1) {
  box(s * x, y, z, 0.52 * k, 0.76 * k, 1.12 * k, 0x949694);
  wall(s, x - 0.27 * k, y, z - 0.14 * k, 0.68 * k, 0.68 * k, 0xbcbab6, 3, art.fan);
  for (let n = -3; n <= 3; n++)
    box(s * (x - 0.268 * k), y + n * 0.072 * k, z + 0.352 * k, 0.028, 0.033, 0.266 * k, iron);
  for (let a of [-1, 1]) box(s * x, y - 0.43 * k, z + a * 0.39 * k, 0.76 * k, 0.08, 0.073, iron);
  tube([s * x, y, z + 0.52 * k], [s * x, y - 0.26 * k, z + 0.73 * k], 0.034, coal);
  tube([s * x, y - 0.26 * k, z + 0.73 * k], [s * (x + 0.36 * k), y - 1.32 * k, z + 0.73 * k], 0.034, coal);
}
function building(s, i, z) {
  const x = 3.85 + rand() * 0.36,
    h = 12 + rand() * 17;
  const face = pick([0x424756, 0x838077, 0x494852, 0x454952, 0x656463, 0x3d4548]);
  box(s * (x + 2), h / 2 + 3.48, z + 2.5, 4, h, 5, face, 0);
  box(s * 5.5, 1.76, z + 2.5, 0.92, 3.54, 5, iron, 0);
  for (let floor = 0; floor < Math.min(h / 3, 5); floor++) {
    const y = 3.5 + floor * 3.08;
    box(s * (x - 0.05), y, z + 2.48, 0.34, 0.18, 5, iron);
    box(s * (x - 0.1), y + 0.115, z + 2.48, 0.42, 0.042, 5, steel);
    const balconies = rand() < 0.43;
    for (let j = 0; j < 2; j++) {
      const a = z + 1.34 + j * 2.23,
        w = 1.14 + 0.66 * rand();
      box(s * (x - 0.025), y + 1.51, a, 0.18, 1.74, w + 0.13, coal);
      const lit = rand() < 0.25;
      wall(
        s,
        x - 0.12,
        y + 1.51,
        a,
        w,
        1.58,
        lit ? mul(pick([cyan, orange, gold, white, violet]), rand() * 0.26 + 0.035) : 0x192433,
        lit ? 5 : 1,
      );
      box(s * (x - 0.15), y + 1.51, a, 0.075, 1.6, 0.054, iron);
      box(s * (x - 0.15), y + 1.92, a, 0.08, 0.046, w, iron);
      box(s * (x - 0.14), y + 0.65, a, 0.32, 0.12, w + 0.29, steel);
      if (floor < 2 && rand() < 0.54) air(s, x - 0.4, y + 0.67, a + 0.42);
    }
    if (balconies && i < 6 && !(floor === 0 && s === 1 && i === 1)) {
      box(s * (x - 0.39), y + 0.17, z + 2.5, 0.92, 0.12, 4.7, iron);
      for (let k = 0; k < 18; k++)
        box(s * (x - 0.81), y + 0.77, z + 0.2 + k * 0.27, 0.038, 1.2, 0.038, iron);
      box(s * (x - 0.81), y + 1.36, z + 2.5, 0.075, 0.09, 4.74, steel);
      box(s * (x - 0.81), y + 0.95, z + 2.5, 0.042, 0.042, 4.74, iron);
    }
  }
  for (let k = 0; k < 3; k++) {
    let a = z + 0.23 * k + 0.1;
    tube([s * 3.64, 0.1, a], [s * 3.64, 14, a], k ? 0.047 : 0.091, k ? iron : steel, 1, 7);
    if (i < 6)
      for (let j = 0; j < 5; j++)
        tube([s * 3.64, 1 + j * 2.1, a], [s * 3.64, 1.084 + j * 2.1, a], k ? 0.06 : 0.11, coal);
  }
  if (i < 6) {
    for (let j = 0; j < 3; j++) {
      const y = 3.84 + j * 0.14;
      tube([s * 3.59, y, z], [s * 3.59, y, z + 5], 0.045, steel);
      cable([s * 3.34, y, z], [s * 3.47, y, z + 5], rand() * 0.9, 0.022);
    }
    for (let j = 0; j < 2; j++) {
      const y = 0.62 + j * 0.5;
      box(s * 3.54, y, z + 0.21, 0.37, 0.47, 0.33, iron);
      wall(s, 3.347, y, z + 0.21, 0.185, 0.21, 0xaaa09b, 3, pick(art.posters));
    }
  }
}
function blade(s, x, y, z, w, h, c, id) {
  for (const f of [-0.35, 0.35]) {
    box(s * ((x + 3.94) * 0.5), y + f * h, z, 4.08 - x, 0.09, 0.18, iron);
    tube([s * 3.9, y + f * h + 0.33, z], [s * (x + 0.24), y + f * h, z], 0.035, steel);
  }
  box(s * x, y, z, w + 0.078, h + 0.083, 0.205, coal);
  box(s * x, y, z, w + 0.025, h + 0.025, 0.247, 0x58616a);
  front(s * x, y, z - 0.128, w, h, c, 4, art.blades[id % 6]);
  panel([s * x, y, z + 0.128], mul(X, -w), mul(Y, h), Z, c, 4, art.blades[id % 6]);
  box(s * (x - w * 0.5 - 0.046), y, z, 0.021, h * 0.95, 0.074, mul(c, 0.53), 2);
  light(s * (x - 0.04), y, z, c, id % 2 === 1 ? 0.44 : 0.72, h * 0.52);
  if (z < 23) cone(s * x, y - 0.45 * h, z, mul(c, 0.034), 0.44);
}
function medallion(s, x, y, z, r) {
  for (let j of [-0.36, 0.36]) box(s * ((x + 3.9) * 0.5), y + j, z, 3.9 - x, 0.073, 0.084, steel);
  tube([s * x, y, z - 0.098], [s * x, y, z + 0.098], r, iron, 1, 48);
  for (let f of [-1, 1]) {
    disk([s * x, y, z + f * 0.101], mul(X, -f), Y, r, mul(Z, f), [4, 3.9, 4.8], 4, art.koi, 64);
  }
  light(s * x, y, z, cyan, 0.89, 1.25);
  cone(s * x, y - r, z, mul(cyan, 0.042), 0.51);
}
function lantern(x, y, z, k = 1) {
  const pts = [
    [-0.32, 0.094],
    [-0.286, 0.14],
    [-0.23, 0.186],
    [-0.14, 0.204],
    [0.14, 0.204],
    [0.23, 0.186],
    [0.286, 0.14],
    [0.32, 0.094],
  ];
  lathe(
    x,
    y,
    z,
    pts.map((a) => mul([a[0], a[1], a[1]], k)),
    [5, 0.304, 0.058],
    4,
    18,
    art.lantern,
  );
  tube([x, y - 0.37 * k, z], [x, y + 0.36 * k, z], 0.118 * k, coal, 1, 12, 0.118 * k, true);
  tube([x, y + 0.28 * k, z], [x, 2.82, z], 0.018, coal);
  tube([x, y - 0.34 * k, z], [x, y - 0.47 * k, z], 0.017, 0xbb1616, 8);
}
function awning(s, z, c) {
  const rows = 22,
    span = 4.75 / rows;
  for (let j = 0; j < rows; j++) {
    const a = z + 0.13 + span * j,
      b = a + span;
    quad(
      [s * 3.84, 3.17, a],
      [s * 3.84, 3.17, b],
      [s * 2.46, 2.73, b],
      [s * 2.46, 2.73, a],
      [s * -0.304, 0.953, 0],
      j % 2 ? c : mul(rgb(c), 0.89),
      8,
    );
    if (j % 2) tube([s * 3.84, 3.17, a], [s * 2.46, 2.73, a], 0.017, coal, 1, 5);
  }
  box(s * 2.46, 2.652, z + 2.474, 0.085, 0.119, 4.731, c, 8);
  box(s * 2.47, 2.58, z + 2.51, 0.14, 0.045, 4.8, coal);
  for (let j of [0.17, 2.52, 4.84]) {
    tube([s * 2.48, 2.68, z + j], [s * 3.72, 2.42, z + j], 0.035, iron);
    tube([s * 2.49, 2.68, z + j], [s * 3.59, 3.53, z + j], 0.014, iron);
  }
}
function stall(s, z, i) {
  const a = z + 2.5;
  box(s * 4.846, 1.54, a, 0.23, 2.96, 4.65, 0x443124);
  box(s * 4.18, 1.62, z + 0.24, 1.49, 3.16, 0.26, 0x311b1b);
  box(s * 4.18, 1.62, z + 4.87, 1.49, 3.16, 0.26, 0x311b1b);
  wall(s, 4.704, 1.59, a, 4.33, 2.22, [0.925, 0.253, 0.05], 5);
  for (let k = 0; k < 4; k++) {
    box(s * 4.423, 0.84 + 0.55 * k, a, 0.49, 0.067, 4.422, 0x22160f);
    box(s * 4.305, 0.8 + 0.55 * k, a, 0.071, 0.028, 4.21, [4, 1.75, 0.371], 2);
    for (let j = 0; j < 20; j++) {
      const b = z + 0.59 + j * 0.201,
        v = 0.885 + 0.55 * k,
        h = 0.15 + 0.22 * Math.abs(Math.sin(k * 8.1 + j * 2.1));
      lathe(
        s * 4.39,
        v,
        b,
        [
          [0, 0.075],
          [h * 0.77, 0.067],
          [h * 0.88, 0.033],
          [h, 0.032],
        ],
        j % 3 ? 0x263829 : 0x724524,
        1,
        7,
      );
      tube(
        [s * 4.39, v + h * 0.24, b],
        [s * 4.39, v + h * 0.52, b],
        0.078,
        j % 4 ? 0xdfca9b : 0xbb1c11,
        1,
        7,
      );
    }
  }
  for (let k = 0; k < 11; k++) {
    let b = z + 0.44 + k * 0.394;
    box(s * 3.959, 2.028, b, 0.043, 0.59, 0.313, [1.48, 0.643, 0.206], 2);
    wall(s, 3.933, 2.022, b, 0.274, 0.49, 0xad6c30, 3, art.posters[k % 4]);
  }
  light(s * 3.92, 1.79, a, gold, 1.07, 1.15);
  box(s * 3.95, 2.74, a, 1.74, 0.12, 4.43, 0x1d1811);
  for (let j = 0; j < 3; j++) {
    let b = z + 1.021 + j * 1.33;
    lathe(
      s * 3.145,
      1.08,
      b,
      [
        [0, 0.056],
        [0.029, 0.056],
        [0.123, 0.148],
        [0.14, 0.152],
        [0.144, 0.132],
        [0.104, 0.083],
        [0.101, 0],
      ],
      0xebe1c7,
      1,
      14,
    );
    lathe(
      s * 3.218,
      1.08,
      b - 0.376,
      [
        [0, 0.061],
        [0.14, 0.062],
        [0.163, 0.066],
      ],
      0x563018,
    );
    for (let k = 0; k < 7; k++) {
      tube(
        [s * 3.21, 1.174, b - 0.4 + k * 0.009],
        [s * 3.21 + 0.028 * Math.cos(k), 1.349 + 0.025 * Math.sin(k * 8), b - 0.43 + k * 0.017],
        0.006,
        0xd6b483,
        1,
        4,
      );
    }
  }
  for (let k = 0; k <= 12; k++) {
    box(s * 3.64, 1.62, z + 0.44 + k * 0.34, 0.07, 2.24, k % 3 ? 0.015 : 0.093, 0x422722);
  }
  for (let h of [0.87, 1.08, 2.04, 2.15, 2.55]) box(s * 3.623, h, a, 0.13, 0.05, 4.34, 0x321916);
  box(s * 3.475, 0.52, a, 0.58, 0.97, 4.3, 0x602819, 8);
  box(s * 3.34, 1.02, a, 0.84, 0.11, 4.36, 0x8c4832);
  box(s * 3.24, 1.088, a, 0.55, 0.013, 4.1, 0xc4834a);
  for (let j = 0; j < 22; j++) {
    box(s * 3.166, 0.52, z + 0.47 + j * 0.19, 0.065, 0.9, 0.029, coal);
    const p = rand(),
      b = z + 0.47 + p * 3.96,
      h = 0.084 + rand() * 0.167;
    tube(
      [s * 3.39, 1.094, b],
      [s * 3.39, 1.094 + h, b],
      0.046,
      pick([0x30472b, 0xb17741, 0xefe9d1]),
      1,
      7,
      0.041,
      true,
    );
    tube([s * 3.39, 1.094 + h, b], [s * 3.39, 1.155 + h, b], 0.02, coal, 1, 6);
    tube([s * 3.39, 1.114, b], [s * 3.39, 1.15 + h * 0.14, b], 0.05, 0xbf933e, 1, 7);
  }
  for (let j = 0; j < 4; j++) {
    const b = z + 0.8 + j * 1.1;
    tube([s * 2.72, 0.11, b], [s * 2.72, 0.69, b], 0.046, iron);
    tube([s * 2.72, 0.64, b], [s * 2.72, 0.712, b], 0.188, 0x912419, 1, 16, 0.18, true);
    tube([s * 2.72, 0.105, b], [s * 2.72, 0.143, b], 0.177, coal, 1, 12, 0.16, true);
    if (j % 2 === 0 && (i !== 3 || j !== 2)) lantern(s * 2.56, 2.19, b, 0.99);
  }
  tube([s * 3.15, 2.51, z + 0.33], [s * 3.15, 2.51, z + 4.6], 0.027, gold, 2);
  for (let j = 0; j < 7; j++) {
    const t = z + 0.7 + j * 0.59,
      h = 0.63 + 0.11 * rand();
    box(s * 3.065, 2.46 - h / 2, t, 0.026, h, 0.562, 0x67151e, 8);
    wall(s, 3.045, 2.43 - h / 2, t, 0.48, 0.48, [0.96, 0.438, 0.21], 4, art.banner);
  }
  awning(s, z, 0x943334);
  light(s * 2.99, 1.61, a, orange, 1.24, 1.73);
  light(s * 2.24, 2.27, a, coral, 0.55, 2);
  wall(s, 3.57, 3.39, a, 3.7, 0.56, i === 1 ? [0.39, 0.052, 0.012] : [1.16, 0.105, 0.04], 4, art.wide[1]);
}
function shutter(s, z, i) {
  const a = z + 2.5,
    hue = pick([cyan, pink, orange, mint, blue]),
    c = mul(hue, i === 1 ? 0.17 : i === 2 ? 0.38 : 0.6);
  box(s * 3.81, 1.64, a, 0.28, 3.14, 4.43, coal);
  box(s * 3.65, 1.32, a + 0.44, 0.12, 2.44, 3.19, pick([0x525460, 0x656b74, 0x404954]), 6);
  box(s * 3.61, 0.18, a + 0.44, 0.14, 0.086, 3.22, steel);
  for (let b of [-1.99, -1.13, 2.09]) box(s * 3.58, 1.4, a + b, 0.19, 2.84, 0.121, steel);
  box(s * 3.6, 1.31, a - 1.59, 0.13, 2.46, 0.75, iron);
  for (let j = 0; j < 2; j++)
    wall(s, 3.52, 1.01 + j * 0.58, a - 1.57, 0.355, 0.47, bone, 3, pick(art.posters));
  box(s * 3.43, 2.69, a, 0.89, 0.13, 4.65, iron);
  box(s * 3.2, 2.61, a, 0.055, 0.043, 3.93, mul(hue, i === 1 ? 0.63 : 0.88), 2);
  box(s * 3.59, 3.11, a, 0.32, 0.72, 4.36, coal);
  wall(s, 3.42, 3.11, a, 4.16, 0.656, c, 4, pick(art.wide));
  light(s * 3, 2.52, a, hue, 0.68, 2.22);
  if (i % 2) air(s, 3.59, 4.36, a + 0.8, 1.07);
}
function machine(s, z) {
  const x = s * 3.075;
  box(x, 1.1, z, 0.93, 1.96, 1.25, 0x9a1e2a);
  box(x, 0.16, z, 0.84, 0.16, 1.12, black);
  box(x, 1.86, z, 0.963, 0.31, 1.14, 0x942133);
  wall(s, 2.585, 1.887, z, 1.02, 0.219, [3, 0.47, 0.36], 4, art.wide[3]);
  box(s * 2.61, 1.289, z, 0.094, 0.92, 1.157, coal);
  wall(s, 2.552, 1.289, z, 1.057, 0.86, [1.46, 1.71, 1.9], 4, art.drinks);
  box(s * 2.58, 0.442, z, 0.08, 0.256, 0.78, coal);
  box(s * 2.533, 0.47, z, 0.036, 0.126, 0.66, iron);
  box(s * 2.56, 0.612, z - 0.41, 0.059, 0.38, 0.219, iron);
  box(s * 2.531, 0.677, z - 0.419, 0.042, 0.051, 0.12, mint, 2);
  box(s * 2.57, 0.733, z + 0.11, 0.083, 0.034, 0.75, [1, 1.3, 1.4], 2);
  front(x, 1.39, z - 0.634, 0.66, 0.91, bone, 3, art.posters[0]);
  front(x, 0.79, z - 0.635, 0.31, 0.28, bone, 3, art.posters[1]);
  light(s * 2.36, 1.3, z, cyan, 0.26);
}
function prop(s, z) {
  const x = s * 2.34;
  lathe(
    x,
    0,
    z,
    [
      [0.0, 0.133],
      [0.073, 0.129],
      [0.091, 0.093],
      [0.108, 0.074],
      [0.652, 0.074],
      [0.68, 0.081],
      [0.716, 0.081],
      [0.733, 0.076],
      [0.812, 0.076],
      [0.832, 0.049],
      [0.852, 0],
    ],
    0x393b42,
  );
  for (let h of [0.562, 0.62]) tube([x, h, z], [x, h + 0.029, z], 0.077, 0xf4b557, 1, 12);
  tube([x, 0.711, z], [x, 0.735, z], 0.083, steel, 1, 12);
  shade(x, z, 0.27, 0.38);
}
function lamp(s, z) {
  const x = s * 2.47,
    u = s * 1.247;
  tube([x, 0.115, z], [x, 7.76, z], 0.085, 0x4f5357, 1, 9, 0.055, true);
  tube([x, 0.04, z], [x, 0.94, z], 0.136, coal, 1, 9, 0.11, true);
  for (let y of [0.41, 0.66, 3.86, 4.07, 6.66, 7.29])
    tube([x, y, z], [x, y + 0.105, z], y < 1 ? 0.135 : 0.103, y < 1 ? 0xc89145 : iron);
  tube([x, 4.44, z], [u, 4.44, z], 0.047, steel);
  tube([x, 3.82, z], [u, 4.44, z], 0.035, iron);
  tube([u, 4.43, z], [u, 4.26, z], 0.064, iron);
  tube([u, 4.21, z], [u, 4.41, z], 0.289, coal, 1, 16, 0.089, true);
  let c = s === 1 ? [1.4, 3.3, 4.4] : [4, 2.93, 1.89];
  tube([u, 4.177, z], [u, 4.22, z], 0.223, mul(c, 2.5), 2, 18, 0.262, true);
  light(u, 4, z, c, 0.7, 1);
  cone(u, 4.2, z, mul(c, 0.166), 0.405);
  for (let f of [0, 1]) {
    box(x, 6.82 + f * 0.54, z, 1.34, 0.091, 0.122, iron);
    for (let a = 0; a < 4; a++) {
      let w = x - 0.56 + a * 0.365;
      tube([w, 6.8 + f * 0.54, z], [w, 7.1 + f * 0.54, z], 0.057, iron, 1, 6, 0.047, true);
      cable(
        [w, 7.08 + f * 0.54, z],
        [w - s * 0.53, 7.09 + f * 0.54, z + 16.74],
        0.93 + a * 0.1,
        0.019,
        black,
        1,
        17,
      );
    }
  }
}
function grate(x, z, w = 1.18, d = 0.71) {
  box(x, 0.013, z, w, 0.026, d, 0x181e24);
  for (let j = 0; j < 15; j++) box(x + w * (j / 14 - 0.5), 0.032, z, 0.035, 0.045, d, steel);
  for (let j of [-0.51, 0.51]) box(x, 0.035, z + d * j, w + 0.05, 0.049, 0.048, steel);
  shade(x, z, w * 0.89, d * 1.08, 0.56);
  vents.push([x, 0.05, z]);
}
function bridge(z, y) {
  box(0, y, z, 8.3, 0.46, 2.65, iron);
  for (let f of [-1, 1]) {
    box(0, y + 0.11, z + f * 1.32, 8, 0.091, 0.12, steel);
    box(0, y - 0.198, z + f * 1.32, 8, 0.12, 0.12, coal);
    for (let a = 0; a < 40; a++) box(-3.9 + a * 0.2, y + 0.924, z + 1.3 * f, 0.043, 1.58, 0.043, iron);
    for (let a = 0; a < 5; a++)
      tube(
        [-4, y + 0.32 + a * 0.347, z + 1.3 * f],
        [4, y + 0.32 + a * 0.347, z + 1.3 * f],
        a === 4 ? 0.06 : 0.026,
        iron,
      );
    for (let j = 0; j < 6; j++)
      tube(
        [-3.9 + j * 1.3, y + 0.25, z + f * 1.31],
        [-2.6 + j * 1.3, y + 1.69, z + f * 1.31],
        0.039,
        steel,
      );
    tube([-3.6, y - 0.49, z + 0.937 * f], [3.6, y - 0.49, z + 0.937 * f], 0.166, steel);
    box(f * 2.17, y - 0.27, z - 1.406, 2.42, 0.069, 0.052, red, 2);
    box(f * 1.72, y - 0.356, z, 0.092, 0.13, 1.33, cyan, 2);
  }
  front(0, y + 0.53, z - 1.419, 2.76, 0.82, mul(coral, 0.65), 4, art.wide[5]);
  box(0, y + 0.53, z - 1.368, 2.83, 0.86, 0.077, coal);
  light(0, y - 1, z, blue, 1.76, 2.6);
}
function bicycle(x, z) {
  const pt = (a, b, c = 0) => [x - a * 0.29 + c, b + 0.115, z + a * 0.96];
  function wheel(center) {
    const hub = pt(center, 0.347),
      U = [-0.29, 0, 0.96],
      W = [0.96, 0, 0.29];
    let prev;
    for (let i = 0; i <= 36; i++) {
      const angle = (i * tau) / 36,
        radial = add(mul(U, Math.cos(angle)), mul(Y, Math.sin(angle)));
      if (prev) {
        for (const [r, w, c] of [
          [0.328, 0.029, 0x13161c],
          [0.296, 0.011, 0x828e91],
        ])
          tube(add(hub, mul(prev, r)), add(hub, mul(radial, r)), w, c, 1, 5);
        if (!(i % 2)) tube(hub, add(hub, mul(radial, 0.306)), 0.003, steel, 1, 3);
        if (i > 2 && i < 17)
          tube(add(hub, mul(prev, 0.371)), add(hub, mul(radial, 0.371)), 0.014, iron, 1, 5);
      }
      prev = radial;
    }
    tube(add(hub, mul(W, -0.072)), add(hub, mul(W, 0.072)), 0.036, steel, 1, 9, 0.033, true);
  }
  wheel(-0.573);
  wheel(0.563);
  const chain = pt(-0.105, 0.321),
    head = pt(0.387, 0.849),
    seat = pt(-0.188, 0.782);
  const front = pt(0.563, 0.347),
    rear = pt(-0.573, 0.347);
  const frame = 0x276d77;
  for (const [a, b] of [
    [chain, head],
    [chain, seat],
    [head, seat],
    [rear, chain],
    [rear, seat],
    [head, front],
  ])
    tube(a, b, 0.024, frame, 1, 7);
  tube(seat, pt(-0.237, 0.936), 0.018, steel);
  tube(pt(-0.332, 0.92), pt(-0.108, 0.919), 0.072, 0x592722, 1, 9, 0.03, true);
  tube(head, pt(0.313, 1.064), 0.018, steel);
  for (const s of [-1, 1]) {
    const u = pt(0.308, 1.064),
      v = pt(0.29, 1.084, 0.22 * s),
      w = pt(0.194, 1.09, 0.24 * s);
    tube(u, v, 0.018, steel);
    tube(v, w, 0.024, black, 1, 7, 0.024, true);
    cable(v, pt(0.484, 0.62), 0.187, 0.008);
    tube(add(chain, [s * 0.093, 0, 0]), pt(-0.105 + s * 0.143, 0.333, s * 0.093), 0.012, steel);
    tube(pt(-0.105 + s * 0.143, 0.333, s * 0.093), pt(-0.105 + s * 0.143, 0.333, s * 0.18), 0.022, coal);
  }
  for (let i = -3; i <= 3; i++) {
    const c = i * 0.049;
    tube(pt(0.545 + c, 0.801, -0.144), pt(0.545 + c, 0.801, 0.144), 0.005, steel);
    for (const s of [-1, 1]) {
      tube(pt(0.545 + c, 0.801, s * 0.144), pt(0.545 + c * 1.2, 1.028, s * 0.179), 0.005, steel);
      tube(pt(0.545 + s * 0.146, 0.801, c), pt(0.545 + s * 0.17, 1.028, c * 1.21), 0.005, steel);
    }
  }
  for (let j = 0; j < 4; j++) {
    const r = 0.144 + j * 0.0112,
      y = 0.801 + 0.076 * j;
    for (const s of [-1, 1]) {
      tube(pt(0.545 - r, y, s * r), pt(0.545 + r, y, s * r), 0.007, steel);
      tube(pt(0.545 + s * r, y, -r), pt(0.545 + s * r, y, r), 0.007, steel);
    }
  }
  box(x + 0.16, 0.878, z - 0.566, 0.228, 0.038, 0.52, iron);
  box(x + 0.184, 0.845, z - 0.852, 0.086, 0.053, 0.028, coral, 2);
  cable(pt(-0.552, 0.382), pt(-0.863, 0.733), -0.17, 0.013);
  shade(x, z, 0.42, 1.1, 0.9);
}
function walker(x, z) {
  const coat = 0x384056,
    boots = 0x16131e,
    trim = 0x796464;
  shade(x, z, 0.58, 0.91, 0.94);
  for (const f of [-1, 1]) {
    const u = x + f * 0.098;
    lathe(
      u,
      0,
      z,
      [
        [0.116, 0.071, 0.079, 0, f * 0.201],
        [0.213, 0.066, 0.074, 0.01, f * 0.187],
        [0.26, 0.084, 0.079, 0.01, f * 0.174],
        [0.294, 0.074, 0.073, 0.01, f * 0.167],
        [0.331, 0.077, 0.081, 0, f * 0.136],
        [0.46, 0.072, 0.075, 0, 0.056 + f * 0.12],
        [0.51, 0.086, 0.083, 0, 0.047 + f * 0.12],
        [0.54, 0.075, 0.089, 0, 0.051 + f * 0.106],
        [0.629, 0.099, 0.088, 0, 0.041 + f * 0.084],
        [0.91, 0.109, 0.11],
      ],
      0x202633,
      10,
    );
    lathe(
      u,
      0,
      z + f * 0.2,
      [
        [0.009, 0.058, 0.118, 0, 0.04],
        [0.047, 0.064, 0.132, 0, 0.044],
        [0.084, 0.062, 0.129, 0, 0.052],
        [0.136, 0.059, 0.082],
        [0.198, 0.068, 0.076],
        [0.25, 0.066],
      ],
      boots,
    );
    lathe(
      u,
      0,
      z + f * 0.2,
      [
        [0.001, 0.06, 0.123, 0, 0.044],
        [0.024, 0.068, 0.135, 0, 0.046],
        [0.03, 0.067, 0.132, 0, 0.046],
      ],
      0x08090c,
    );
    shade(u, z + f * 0.21, 0.181, 0.39, 1);
  }
  // Flared raincoat with progressively shallower folds up to the waist.
  const rings = [
    [0.566, 0.284, 0.212, -0.02, -0.05],
    [0.602, 0.277, 0.215, -0.02, -0.052],
    [0.73, 0.256, 0.19, -0.012, -0.024],
    [0.98, 0.203, 0.165, 0, -0.017],
    [1.023, 0.193, 0.149],
    [1.07, 0.209, 0.151],
    [1.128, 0.195, 0.146],
    [1.234, 0.206, 0.152],
    [1.32, 0.237, 0.165],
    [1.389, 0.242, 0.155],
    [1.428, 0.217, 0.131],
    [1.463, 0.141, 0.127],
    [1.493, 0.107, 0.105],
  ];
  function fold([y, w, d, dx = 0, dz = 0], a) {
    const k = Math.max(0, 1 - y * 0.69);
    const wave = Math.cos(a * 11 + y * 1.5) + 0.72 * Math.sin(7 * a - 1.4 * y);
    const r = 1 + k * wave * 0.092;
    return [x + dx + w * Math.cos(a) * r, y + 0.024 * k * wave, z + dz + d * Math.sin(a) * r];
  }
  for (let i = 1; i < rings.length; i++)
    for (let k = 0; k < 42; k++) {
      const a = (k * tau) / 42,
        b = ((k + 1) * tau) / 42,
        t = rings[i],
        l = rings[i - 1];
      const A = fold(t, a),
        B = fold(t, b),
        C = fold(l, b),
        D = fold(l, a);
      quad(A, B, C, D, unit(cross(sub(C, A), sub(D, B))), coat, 10);
      if (i === 1) tube(A, B, 0.005, iron, 1, 4);
    }
  // Rolled hood, collar and a little rim piping
  lathe(
    x,
    0,
    z,
    [
      [1.309, 0.043, 0.093, 0, -0.089],
      [1.379, 0.156, 0.159, 0, -0.067],
      [1.404, 0.177, 0.166, 0, -0.068],
      [1.445, 0.165, 0.137, 0, -0.071],
      [1.49, 0.146, 0.141, 0, -0.056],
      [1.535, 0.137, 0.137, 0, -0.032],
      [1.637, 0.132, 0.136, 0, 0.019],
      [1.702, 0.105, 0.103, 0, 0.034],
      [1.746, 0.047, 0.061, 0, 0.041],
      [1.756, 0.005, 0.006, 0, 0.041],
    ],
    0x222b39,
    10,
    19,
  );
  lathe(
    x,
    0,
    z,
    [
      [1.437, 0.171, 0.173, 0, -0.06],
      [1.456, 0.167, 0.167, 0, -0.061],
    ],
    0x674647,
    10,
  );
  for (let f of [-1, 1]) {
    lathe(
      x,
      0,
      z,
      [
        [1.069, 0.07, 0.065, f * 0.28, -0.037],
        [1.106, 0.079, 0.077, f * 0.27, -0.05],
        [1.149, 0.089, 0.078, f * 0.268, -0.038],
        [1.185, 0.072, 0.077, f * 0.254, -0.028],
        [1.224, 0.089, 0.079, f * 0.251, -0.018],
        [1.34, 0.093, 0.084, f * 0.21, -0.013],
        [1.393, 0.082, 0.074, f * 0.195, 0],
        [1.431, 0.046, 0.06, f * 0.183, 0],
        [1.456, 0.011, 0.037, f * 0.152, 0],
      ],
      coat,
      10,
    );
  }
  lathe(
    x,
    0,
    z,
    [
      [0.848, 0.062, 0.071, -0.318, -0.134],
      [0.887, 0.071, 0.068, -0.313, -0.132],
      [0.907, 0.061, 0.067, -0.307, -0.13],
      [0.969, 0.079, 0.071, -0.292, -0.119],
      [1.057, 0.07, 0.066, -0.278, -0.079],
      [1.109, 0.081, 0.074, -0.271, -0.054],
    ],
    coat,
    10,
  );
  lathe(
    x,
    0,
    z,
    [
      [0.749, 0.026, 0.037, -0.327, -0.118],
      [0.795, 0.044, 0.064, -0.329, -0.137],
      [0.865, 0.042, 0.057, -0.32, -0.13],
    ],
    0x22171c,
    1,
  );
  tube([x + 0.279, 1.109, z - 0.041], [x + 0.207, 1.351, z + 0.123], 0.077, coat, 10, 10, 0.065, true);
  tube([x + 0.209, 1.344, z + 0.127], [x + 0.18, 1.403, z + 0.129], 0.046, boots, 1, 9, 0.051, true);
  tube([x - 0.196, 1.435, z - 0.121], [x + 0.113, 0.97, z - 0.192], 0.022, trim);
  lathe(
    x + 0.112,
    0,
    z - 0.176,
    [
      [0.79, 0.118, 0.047],
      [0.819, 0.153, 0.066],
      [0.994, 0.155, 0.066],
      [1.031, 0.118, 0.051],
      [1.044, 0],
    ],
    0x452a24,
    10,
    12,
  );
  box(x + 0.112, 0.974, z - 0.244, 0.247, 0.091, 0.022, 0x69392e, 10);
  for (const f of [-1, 1]) {
    box(x + 0.112 + f * 0.078, 0.931, z - 0.259, 0.026, 0.14, 0.015, 0x382a28);
    box(x + 0.112 + f * 0.078, 0.936, z - 0.273, 0.032, 0.029, 0.011, 0xcaa57e);
  }
  // Segmented umbrella. Each gore sags slightly between the ribs.
  const top = [x + 0.086, 2.118, z + 0.054],
    handle = [x + 0.179, 1.302, z + 0.107];
  tube(handle, add(top, [-0.014, 0.064, 0]), 0.013, black, 1, 9);
  const up = unit(sub(top, handle)),
    u = unit(cross(up, Z)),
    v = unit(cross(u, up));
  function point(a, t, f) {
    return add(
      top,
      add(
        mul(up, -0.289 * t * t - 0.106 * t + Math.sin(f * Math.PI) * 0.027 * t * t),
        add(mul(u, 0.798 * t * Math.cos(a)), mul(v, 0.798 * t * Math.sin(a))),
      ),
    );
  }
  for (let i = 0; i < 16; i++) {
    const a = (tau * i) / 16;
    tube(add(top, mul(up, -0.28)), point(a, 0.76, 0), 0.0041, coal, 1, 4);
    const tip = point(a, 1, 0);
    tube(tip, add(tip, [0, -0.023, 0]), 0.008, steel, 1, 6, 0.005, true);
    if (i % 3 !== 1)
      tube(
        add(tip, [0, -0.024, 0]),
        add(tip, [0, -0.042, 0]),
        0.003,
        [0.29, 0.614, 0.829],
        2,
        6,
        0.007,
        true,
      );
    for (let j = 0; j < 5; j++)
      for (let k = 0; k < 4; k++) {
        const f = k / 4,
          b = a + (tau * f) / 16,
          b2 = b + tau / 64,
          t = j / 5,
          t2 = t + 0.2;
        const p = point(b, t, f),
          q = point(b2, t, f + 0.25),
          r = point(b2, t2, f + 0.25),
          s = point(b, t2, f);
        quad(
          p,
          q,
          r,
          s,
          unit(cross(sub(r, p), sub(s, q))),
          [0.71 + 0.22 * Math.abs(Math.sin(a * 2.5)) + rand() * 0.021, 0.027, 0.037],
          7,
        );
        if (!k) tube(p, s, 0.0058, 0x68343a, 1, 4);
        if (j === 4) tube(s, r, 0.006, 0x37111c, 1, 4);
      }
  }
}
export function build() {
  for (let s of [-1, 1]) {
    for (let i = -1; i < 10; i++) {
      const z = i * 5 - 3;
      building(s, i, z);
      if ((i === 1 && s === -1) || (i === 3 && s === 1) || (i === 5 && s === -1)) stall(s, z, i);
      else shutter(s, z, i);
      if (i >= 5 || i < 0)
        blade(
          s,
          2.58,
          3.75 + rand() * 1.74,
          z + 2,
          0.814,
          2.79,
          pick([pink, coral, cyan, orange, violet]),
          i + 6,
        );
      if (i >= 0 && i < 6) {
        for (let j = 0; j < 7; j++) {
          const a = z + rand() * 4.7;
          const x = 3.25 + rand() * 0.16,
            h = rand() * 0.5 + 0.28;
          box(s * x, 0.121 + h * 0.5, a, 0.43, h, 0.5, j % 2 ? 0x33404a : iron);
          box(s * x, 0.124 + h, a, 0.464, 0.044, 0.543, 0x495866);
          if (j % 3 !== 0)
            wall(s, x - 0.221, 0.107 + h * 0.6, a, 0.146, 0.132, 0xd6cfc3, 3, art.posters[j % 4]);
          for (let t of [-0.16, 0.16]) box(s * x, 0.121 + h * 0.5, a + t, 0.443, h, 0.018, coal);
        }
      }
    }
    for (let j = 0; j < 51; j++) {
      box(s * 3.24, 0.057, -6 + j, 1.443, 0.122, 0.986, 0x697380, 0);
      box(s * 2.53, 0.077, -6 + j, 0.18, 0.161, 0.985, 0x8a8a88, 0);
      if (j % 4 === 0) box(s * 2.433, 0.105, -6 + j, 0.025, 0.05, 0.23, 0xd9bf73);
    }
    for (let j = 0; j < 6; j++) {
      const z = 1.65 + j * 5.94;
      prop(s, z);
      prop(s, z + 1.36);
      tube([s * 2.34, 0.52, z], [s * 2.34, 0.52, z + 1.36], 0.039, iron);
    }
    for (let j = 0; j < 42; j++) {
      const z = -1 + rand() * 28,
        x = s * (1.23 + rand() * 1.131),
        w = rand() * 0.079 + 0.023;
      panel(
        [x, 0.008, z],
        [w * 1.5, 0, w],
        [-w, 0, w * 1.5],
        Y,
        pick([0x717074, 0x6c4443, 0x3e4450, 0xb59077]),
        8,
      );
    }
  }
  blade(-1, 2.319, 4.301, 7.92, 0.963, 3.289, [7, 0.048, 0.59], 0);
  blade(-1, 2.273, 8.438, 14.33, 0.78, 3.056, blue, 1);
  blade(-1, 2.16, 3.46, 13.2, 0.72, 2.84, orange, 4);
  blade(-1, 2.92, 4.22, 16.18, 0.77, 2.926, mul(blue, 0.6), 1);
  blade(-1, 2.62, 4.15, 20.3, 0.94, 3.976, violet, 2);
  blade(1, 2.261, 4.345, 9.86, 0.796, 3.4, cyan, 2);
  blade(1, 2.91, 6.43, 13.89, 0.797, 3.087, red, 1);
  blade(1, 2.47, 3.37, 15.702, 0.643, 2.29, pink, 0);
  blade(1, 2.3, 4.6, 22.21, 1.044, 3.81, mint, 1);
  medallion(1, 2.48, 3.343, 5.457, 0.826);
  blade(-1, 2.9, 2.57, 10.21, 0.54, 1.395, mul(red, 0.234), 3);
  machine(1, 5.338);
  machine(-1, 11.6);
  machine(1, 16.4);
  lamp(1, 9.804);
  lamp(-1, 14.13);
  lamp(1, 24.95);
  grate(1.728, 5.54, 1.083, 0.648);
  grate(-1.674, 8.281);
  grate(1.612, 13.802);
  grate(-1.89, 20.835);
  for (let j = 0; j < 7; j++) {
    const z = 6.54 + j * 4.09,
      h = 5.56 + rand() * 2.38 + (j === 2 ? 0.06 : 0);
    for (let k = 0; k < (j === 0 ? 8 : 6); k++)
      cable(
        [-3.74, h + rand() * 0.91, z + rand()],
        [3.65, h + rand() * 0.74, z + rand() * 3.8 - 1.64],
        0.512 + rand() * 1.554,
        0.005 + rand() * 0.017,
        black,
        1,
        20,
        rand() - 0.5,
      );
  }
  bridge(18.2, 5.142);
  bridge(34.1, 7.6);
  // The alley turns away beyond the foreground block.
  box(0, 2.84, 40, 9, 5.71, 0.28, iron, 6);
  for (let i = 0; i < 11; i++) box(-3.5 + i * 0.7, 3.93, 39.71, 0.037, 2.32, 0.085, coal);
  for (let i of [-1, 1]) {
    box(2.64 * i, 2.26, 38, 0.079, 4.63, 0.079, coal);
    box(2.64 * i, 3.24, 37.9, 0.13, 1.61, 0.13, cyan, 2);
  }
  cable([-3.8, 4.52, 36], [3.8, 5.22, 35], 1.8, 0.044);
  for (let k = 0; k < 34; k++) {
    const x = (rand() - 0.5) * 40,
      z = 38 + rand() * 33,
      w = 2 + rand() * 6,
      h = 11 + rand() * 54;
    box(x, h / 2, z, w, h, 6, 0x28333f, 9);
    box(x, h + 0.112, z, w, 0.096, 6, mul(pick([coral, cyan, pink]), 0.39), 2);
  }
  bicycle(2.978, 3.57);
  walker(-0.155, 9.21);
  light(2.38, 1.7, 3.58, cyan, 0.444, 1.48);
  light(0, 2.52, 15.82, cyan, 2.56, 2.7);
  light(-2, 1.72, 4.3, red, 0.78, 1.7);
  light(2.28, 2.91, 3.467, blue, 0.67, 1.62);
}
