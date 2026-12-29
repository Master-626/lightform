import { PI, TAU, sin, cos, min, max, mix, rand, pick, brass, navy, cream, red, wood, dark } from './kit.js';
import { lantern } from './architecture.js';

function rope(b, start, end, sag = 0.082, bulbs = 0) {
  let n = bulbs || 12;
  let at = (t) => [
    mix(start[0], end[0], t),
    mix(start[1], end[1], t) - 4 * sag * t * (1 - t),
    mix(start[2], end[2], t),
  ];
  let pts = [];
  for (let i = 0; i <= n; i++) {
    let t = i / n;
    pts.push(at(t));
    if (bulbs && i > 0 && i < n) {
      let [x, y, z] = at(t);
      b.cyl(x, y - 0.048, z, 0.017, 0.023, 0.101, dark, 5);
      b.ball(x, y - 0.119, z, 0.054, 0.069, 0.054, 0xffc662, 8, { e: 6 });
      if (i % 2 === 1) b.light(x, y - 0.154, z, 0.55, 0.715);
    }
  }
  b.line(pts, bulbs ? 0.016 : 0.022, bulbs ? dark : 0xddb887, 5, { snow: .12, r: 1 });
}
export function lifering(b, x, y, z, r = 0.212, a = 0) {
  b.local(x, y, z, a, () => {
    b.ring(0, 0, 0, r, 0.31 * r, red, 0, 0, 32);
    for (let i = 0; i < 4; i++) b.ring(0, 0, 0, r, 0.334 * r, cream, 0, 0, 6, {}, 0.398, (i * PI) / 2 + 0.572);
  });
}
function crate(b, x, y, z, size, a) {
  b.local(
    x,
    y,
    z,
    a,
    () => {
      b.box(0, 0.24, 0, 0.452, 0.456, 0.452, 0xab5629, 0.015);
      for (let k of [-1, 1]) {
        for (let p of [-1, 1]) {
          b.box(k * 0.213, 0.24, p * 0.213, 0.064, 0.472, 0.064, 0xdf9051, 0.005);
          b.box(k * 0.217, 0.24 + 0.199 * p, 0, 0.057, 0.083, 0.472, 0xde9959, 0.005);
          b.box(0, 0.24 + 0.199 * k, p * 0.217, 0.411, 0.083, 0.055, 0xd79754, 0.005);
        }
        b.box(0, 0.241, 0.218 * k, 0.498, 0.064, 0.061, 0xe19b5b, 0.009, 0, 0, 0.736);
        b.box(k * 0.222, 0.24, 0, 0.052, 0.066, 0.489, 0xe19b5b, 0.009, 0.766);
      }
      b.box(0, 0.461, 0, 0.053, 0.056, 0.511, 0xe19b5b, 0, 0, 0.81);
    },
    0,
    0,
    size
  );
}
function barrel(b, x, y, z, s = 1) {
  b.local(
    x,
    y,
    z,
    0,
    () => {
      b.lathe(
        0,
        0,
        0,
        [
          [0, 0.211],
          [0.13, 0.24],
          [0.268, 0.247],
          [0.46, 0.243],
          [0.571, 0.209],
          [0.571, 0],
        ],
        0xb36133,
        12
      );
      for (let i = 0; i < 12; i++) {
        let a = (i * TAU) / 12;
        b.line(
          [
            [0.208 * cos(a), 0.02, 0.208 * sin(a)],
            [0.249 * cos(a), 0.216, 0.249 * sin(a)],
            [0.241 * cos(a), 0.436, 0.241 * sin(a)],
            [0.21 * cos(a), 0.566, 0.21 * sin(a)],
          ],
          0.007,
          0x64311d
        );
      }
      for (let k of [0.096, 0.44]) b.cyl(0, k, 0, 0.248, 0.248, 0.055, navy, 12);
      b.ring(0, 0.577, 0, 0.208, 0.019, 0xea8d4f, PI / 2, 0, 12);
    },
    0,
    0,
    s
  );
}

export function pier(b, foam) {
  function post(x, z, h, lit = false) {
    b.cyl(x, h * 0.44, z, 0.094, 0.119, h * 1.12, 0x78432d, 9);
    b.cyl(x, h - 0.054, z, 0.106, 0.106, 0.044, 0xd69c5e, 10);
    b.cyl(x, h + 0.012, z, 0.106, 0.106, 0.033, 0xe7b66f, 10);
    if (lit) lantern(b, x, h + 0.018, z, 1, 2.118);
    foam.rocks.push([x, z, 0.127]);
  }
  for (let i = 0; i < 5; i++) {
    let y = 1.042 - i * 0.112;
    b.box(1.526, y - 0.14, 2.335 + i * 0.186, 1.126, 0.222, 0.197, pick([0xb76834, 0xcd8750, 0xbb7141]), 0.013);
  }
  for (let k of [-1, 1]) {
    b.box(1.529 + k * 0.395, 0.325, 4.006, 0.147, 0.166, 2.217, wood, 0.013);
    b.box(2.867, 0.294, 4.616 + k * 0.325, 2.537, 0.17, 0.134, wood, 0.014);
  }
  for (let i = 0; i < 11; i++) {
    let z = 3.155 + i * 0.181;
    b.box(
      1.525,
      0.443 + rand(-0.009, 0.009),
      z,
      1.229 + rand(-0.051, 0.051),
      0.104,
      0.176,
      pick([0xc4763d, 0xb96739, 0xd5884b, 0xcc8754]),
      0.011
    );
    for (let x of [1.089, 1.961]) b.cyl(x, 0.505, z, 0.015, 0.015, 0.012, dark, 6);
  }
  for (let i = 0; i < 11; i++) {
    let x = 2.23 + i * 0.176;
    b.box(
      x,
      0.451 + rand(-0.008, 0.008),
      4.615,
      0.17,
      0.107,
      1.016 + rand(-0.03, 0.025),
      pick([0xb9713e, 0xb66631, 0xd1834d, 0xc87d4d]),
      0.01
    );
  }
  for (let k of [-1, 1]) {
    post(1.532 + k * 0.554, 2.256, 1.384);
    post(1.532 + k * 0.554, 3.136, 0.894);
    rope(b, [1.532 + k * 0.554, 1.295, 2.256], [1.532 + k * 0.554, 0.825, 3.136]);
  }
  for (let [x, z, h, l] of [
    [0.966, 4.102, 0.933],
    [2.078, 4.117, 0.867],
    [0.966, 5.021, 1.061, true],
    [2.062, 5.014, 0.925],
    [3.12, 5.033, 0.835],
    [4.061, 5.039, 0.839],
    [4.061, 4.191, 1.06, true],
  ])
    post(x, z, h, l);
  rope(b, [0.966, 0.796, 3.136], [0.966, 0.859, 4.102], 0.146);
  rope(b, [0.966, 0.859, 4.102], [0.966, 0.963, 5.021], 0.181);
  rope(b, [2.062, 0.833, 5.014], [3.12, 0.757, 5.033], 0.166);
  rope(b, [3.12, 0.757, 5.033], [4.061, 0.76, 5.039], 0.13);
  lifering(b, 1.569, 0.485, 5.075, 0.19);
  crate(b, 2.694, 0.498, 4.509, 1.03, 0.05);
  crate(b, 3.197, 0.498, 4.56, 0.887, 0.17);
  crate(b, 2.715, 0.98, 4.544, 0.689, -0.105);
  barrel(b, 3.703, 0.503, 4.406, 0.934);
  barrel(b, 3.455, 1.064, 1.74, 0.91);
  barrel(b, 3.033, 1.044, 1.77, 0.695);
  // Festoon lights loosely draped between the quay and two buildings.
  let points = [
    [-3.483, 2.589, -0.034],
    [-1.778, 1.976, 1.658],
    [-0.799, 2.636, 1.102],
    [1.414, 2.603, 1.724],
    [2.157, 2.262, 2.301],
    [4.476, 2.339, 1.597],
  ];
  for (let i = 0; i < points.length; i++) {
    let [x, y, z] = points[i];
    if (i === 1 || i === 4) b.cyl(x, (y + 0.824) / 2, z, 0.035, 0.054, y - 0.786, wood, 7);
    if (i && i !== 3) rope(b, points[i - 1], points[i], i === 4 ? 0.158 : 0.287, i === 4 ? 5 : 7);
  }
}

// The hull is lofted between waterlines. Each cloth panel uses a triangular
// domain and curves out to catch the same breeze as the pennants.
export function sloop(b) {
  const curve = (t) => Math.pow(sin(PI * t), 0.695) * (0.774 + t * 0.408);
  function hull(t, y, w) {
    let k = 0.804 + clamp01(y + 0.18) * 0.421;
    return [mix(-1.294, 1.249, t) * k, 0.135 * (2 * t - 1) ** 2 + y, w * 0.472 * curve(t)];
  }
  for (let k of [-1, 1]) {
    let layers = [
      [-0.243, 0.56],
      [-0.026, 0.83],
      [0.101, 0.924],
      [0.156, 0.961],
      [0.337, 1],
      [0.39, 1.036],
    ];
    for (let i = 0; i < 24; i++) {
      const p = (a, j) => hull(a / 24, layers[j][0], layers[j][1] * k);
      for (let j = 0; j < 5; j++)
        b.quad(
          p(i, j),
          p(i, j + 1),
          p(i + 1, j + 1),
          p(i + 1, j),
          [0xb32616, 0x153a58, cream, 0x193d54, 0xe49340][j]
        );
      b.quad(p(i, 5), p(i + 1, 5), hull((i + 1) / 24, 0.39, 0), hull(i / 24, 0.39, 0), 0xad6331);
    }
  }
  for (let j = -2; j <= 2; j++) b.box(0.132 + j * 0.284, 0.432, 0, 0.109, 0.052, 0.676, 0xf1b976, 0.012);
  b.cyl(-0.214, 1.499, 0, 0.021, 0.046, 2.416, wood, 9);
  b.ball(-0.214, 2.724, 0, 0.048, 0.051, 0.048, brass);
  b.beam([-0.251, 0.715, 0], [1.05, 0.799, 0.119], 0.027, 0x7b4027);
  function sail(side, span, bottom, top) {
    const pt = (u, v) => {
      let w = (1 - v) * u,
        wind = 0.247 * sin(PI * u) * Math.pow(1 - v, 0.764) + 0.088 * sin(PI * v);
      return [-0.214 + side * (0.057 + span * w), mix(bottom, top, v) + 0.086 * w, wind + side * w * 0.082];
    };
    let rows = [0, 0.059, 0.145, 0.236, 0.396, 0.522, 0.728, 0.834, 1];
    for (let j = 1; j < rows.length; j++)
      for (let i = 0; i < 11; i++) {
        let a = i / 11,
          u = (i + 1) / 11,
          v = rows[j - 1],
          w = rows[j];
        let col = j === 2 && side === 1 ? 0xdf4331 : i % 4 === 0 ? 0xffe4ae : 0xfff0cc;
        b.quad(pt(a, v), pt(u, v), pt(u, w), pt(a, w), col);
      }
    b.beam([-0.214, top + 0.082, 0], [side * 1.169, 0.506, 0], 0.011, 0x755046, 5, 0.011, { r: 1 });
    for (let v of [0, 0.238, 0.522, 0.834]) {
      let pts = [];
      for (let i = 0; i <= 10; i++) pts.push(pt(i * 0.1, v));
      b.line(pts, 0.006, 0xddab65, 4);
    }
  }
  sail(1, 1.086, 0.774, 2.53);
  sail(-1, 0.809, 0.676, 2.236);
  b.tri([-0.205, 2.687, 0], [0.328, 2.548, 0.016], [-0.205, 2.429, 0], red, { w: (p) => 0.098 * (p.x + 0.21) });
  lifering(b, 0.366, 0.314, 0.471, 0.122);
  lantern(b, -0.968, 0.517, 0, 0.559, 0.891);
}
const clamp01 = (x) => min(1, max(0, x));
export function buoy(b) {
  b.lathe(
    0,
    0,
    0,
    [
      [-0.143, 0.114],
      [0, 0.218],
      [0.089, 0.21],
      [0.138, 0.143],
      [0.308, 0.095],
      [0.31, 0],
    ],
    red,
    16
  );
  b.cyl(0, 0.207, 0, 0.126, 0.143, 0.077, cream, 16);
  b.ring(0, 0.355, 0, 0.047, 0.016, navy, 0, 0, 9);
}

// The harbour cat sits on the crate nearest the end of the quay.
export function dockCat(b) {
  const fur = 0xffc062,
    white = 0xffecd1,
    tabby = 0xb24e21,
    eye = 0x1b1924;
  b.local(
    3.19,
    0.954,
    4.576,
    -0.055,
    () => {
      b.ball(0, 0.146, -0.018, 0.142, 0.16, 0.162, fur, 10);
      b.ball(0, 0.203, 0.049, 0.104, 0.14, 0.105, white, 10);
      for (let k of [-1, 1]) {
        b.ball(k * 0.108, 0.107, -0.012, 0.061, 0.094, 0.094, fur, 9);
        b.ball(k * 0.064, 0.111, 0.103, 0.041, 0.112, 0.044, fur, 9);
        b.ball(k * 0.064, 0.027, 0.128, 0.051, 0.038, 0.062, white, 8);
      }
      b.ring(0, 0.276, 0.043, 0.107, 0.016, 0x008d94, PI / 2, 0, 16);
      b.ball(0, 0.257, 0.168, 0.023, 0.025, 0.021, brass, 7, { e: 0.33 });
      b.local(
        0,
        0.382,
        0.059,
        -0.073,
        () => {
          b.ball(0, 0, 0, 0.164, 0.133, 0.149, fur, 14);
          for (let k of [-1, 1]) {
            b.beam([k * 0.095, 0.063, -0.011], [k * 0.144, 0.182, 0.011], 0.073, fur, 5, 0.008);
            b.tri([k * 0.079, 0.084, 0.064], [k * 0.137, 0.098, 0.052], [k * 0.137, 0.157, 0.036], 0xee836e);
            b.ball(k * 0.067, 0.004, 0.136, 0.019, 0.024, 0.013, eye, 8);
            b.ball(k * 0.062, 0.013, 0.148, 0.006, 0.006, 0.005, white, 6, { e: 0.36 });
            b.ball(k * 0.033, -0.044, 0.13, 0.051, 0.039, 0.027, white, 9);
            b.ball(k * 0.039, 0.096, 0.099, 0.012, 0.04, 0.01, tabby, 6, -0.475, 0, 0.188 * k);
          }
          b.ball(0, -0.025, 0.162, 0.017, 0.012, 0.012, tabby, 7);
        },
        -0.15
      );
      const curl = [
        [0.114, 0.081, -0.058],
        [0.181, 0.071, -0.04],
        [0.247, 0.092, 0],
        [0.278, 0.158, 0],
        [0.291, 0.218, -0.007],
        [0.326, 0.281, 0],
        [0.371, 0.281, 0],
      ];
      for (let i = 1; i < curl.length; i++) {
        const c = i > 5 ? white : i % 2 ? fur : tabby;
        b.beam(curl[i - 1], curl[i], 0.032, c, 8);
        b.ball(...curl[i], 0.032, 0.032, 0.032, c, 7);
      }
    },
    0,
    0,
    1.16
  );
}
