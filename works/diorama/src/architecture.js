import { T, PI, TAU, sin, cos, rand, pick, C, brass, navy, cream, red, wood, dark, warm } from './kit.js';

const ink = 0x252835,
  iron = 0x294559,
  plaster = 0xffedce;
export const beacon = [-2.42, 2.26, -1.53];
export const flameAt = [beacon[0], beacon[1] + 4.24, beacon[2]];

export function lantern(b, x, y, z, s = 1, power = 1) {
  b.local(
    x,
    y,
    z,
    0,
    () => {
      b.cyl(0, 0.19, 0, 0.108, 0.087, 0.24, 0xffc367, 8, { e: 5 });
      for (let i = 0; i < 4; i++) {
        let x = 0.071 * cos((i * PI) / 2 + 0.7),
          z = 0.071 * sin((i * PI) / 2 + 0.7);
        b.beam([x, 0.06, z], [x * 1.14, 0.32, z * 1.14], 0.009, ink, 5);
      }
      b.lathe(
        0,
        0,
        0,
        [
          [0, 0.04],
          [0.025, 0.106],
          [0.075, 0.106],
          [0.08, 0.06],
        ],
        iron,
        8
      );
      b.lathe(
        0,
        0,
        0,
        [
          [0.3, 0.08],
          [0.306, 0.14],
          [0.33, 0.14],
          [0.395, 0.045],
          [0.42, 0.025],
        ],
        iron,
        8
      );
      b.ball(0, 0.412, 0, 0.033, 0.043, 0.033, brass);
      b.light(0, 0.19, 0, power, 1.18 * s);
    },
    0,
    0,
    s
  );
}
export function lampPost(b, x, y, z, h = 1.25) {
  b.cyl(x, y + h / 2, z, 0.046, 0.069, h, iron, 10);
  b.cyl(x, y + 0.105, z, 0.088, 0.115, 0.21, navy, 10);
  for (let k of [0.2, h - 0.08, h]) b.cyl(x, y + k, z, 0.077, 0.077, 0.035, brass, 10);
  lantern(b, x, y + h, z, 1.09, 1.9);
}
function arch(b, w, h, d, c) {
  b.box(0, (h - w * 0.5) * 0.5, 0, w, h - w * 0.5, d, c, 0.012);
  b.cyl(0, h - w * 0.5, 0, w * 0.5, w * 0.5, d, c, 24, {}, new T.Quaternion(Math.SQRT1_2, 0, 0, Math.SQRT1_2));
}

export function lighthouse(b) {
  b.local(...beacon, -0.12, () => {
    b.cyl(0, 0.045, 0, 1.14, 1.2, 0.15, 0x968778, 32);
    b.cyl(0, 0.18, 0, 1.04, 1.09, 0.16, iron, 32);
    b.cyl(0, 0.29, 0, 1.04, 1.04, 0.066, cream, 32);
    let radius = (y) => 1.016 - y * 0.105;
    const bands = [0.3, 1.28, 2.16, 2.92, 3.44];
    for (let i = 1; i < bands.length; i++) {
      let a = bands[i - 1],
        d = bands[i],
        c = i % 2 ? plaster : 0xe33623;
      b.cyl(0, (a + d) / 2, 0, radius(d), radius(a), d - a, c, 48, { fade: 0.14 });
      for (let j = 0; j < 16; j++) {
        let angle = rand(0, TAU),
          Y = rand(a + 0.05, d - 0.07);
        b.local(0, 0, 0, angle, () =>
          b.box(0, Y, radius(Y) - 0.002, rand(0.07, 0.17), 0.057, 0.012, C(c, rand(0.76, 0.96)), 0.004, -0.104, 0, 0, { snow: 0 })
        );
      }
    }
    for (let [angle, y] of [
      [0, 2.46],
      [1.4, 1.73],
      [-1.3, 1.73],
      [PI, 2.47],
      [2.68, 0.8],
      [-2.68, 0.8],
    ]) {
      b.local(0, 0, 0, angle, () => {
        b.local(
          0,
          y - 0.24,
          radius(y),
          0,
          () => {
            arch(b, 0.334, 0.57, 0.068, iron);
            b.local(0, 0.045, 0.037, 0, () => arch(b, 0.236, 0.465, 0.018, warm));
            b.box(0, 0.24, 0.055, 0.19, 0.34, 0.021, 0xffb348, 0, 0, 0, 0, { e: 2.2 });
            b.box(0, 0.26, 0.076, 0.022, 0.423, 0.025, iron);
            b.box(0, 0.27, 0.08, 0.228, 0.027, 0.03, iron);
            b.box(0, 0.006, 0.04, 0.411, 0.064, 0.18, cream, 0.012);
            b.light(0, 0.25, 0.16, 0.4, 0.7);
          },
          -0.105
        );
      });
    }
    b.local(0, 0.27, 0.947, 0, () => {
      arch(b, 0.71, 1.17, 0.145, iron);
      b.local(0, 0.025, 0.079, 0, () => arch(b, 0.557, 1.025, 0.029, 0x17616a));
      for (let i = -2; i <= 2; i++) b.box(i * 0.1, 0.354, 0.101, 0.092, 0.695, 0.018, 0x23848a, 0.006);
      b.ring(0, 0.807, 0.108, 0.152, 0.033, brass, 0);
      b.ball(0, 0.807, 0.102, 0.138, 0.138, 0.027, warm, 12, { e: 1.9 });
      b.ball(0.174, 0.397, 0.16, 0.041, 0.041, 0.041, brass, 8);
      for (let j = 0; j < 3; j++)
        b.box(0, 0.002 - j * 0.077, 0.063 + j * 0.102, 0.77 + j * 0.1, 0.088, 0.27, 0xd5b490, 0.018, 0, 0, 0, { snow: .12 + .15 * j });
      lantern(b, 0.464, 0.424, 0.04, 0.85);
    });
    // Cantilevered gallery
    b.lathe(
      0,
      0,
      0,
      [
        [3.3, 0.663],
        [3.34, 0.74],
        [3.41, 0.76],
        [3.5, 0.99],
        [3.55, 1.045],
        [3.63, 1.045],
        [3.64, 0],
      ],
      navy,
      48
    );
    b.cyl(0, 3.597, 0, 1.054, 1.054, 0.032, brass, 48);
    for (let i = 0; i < 20; i++) {
      b.local(0, 0, 0, (i * TAU) / 20, () => {
        b.cyl(0, 3.848, 0.948, 0.017, 0.021, 0.434, iron, 7);
        if (i % 2 === 0) {
          b.beam([0, 3.16, 0.657], [0, 3.55, 0.958], 0.044, navy, 6);
          b.ball(0, 4.07, 0.948, 0.034, 0.039, 0.034, brass);
        }
      });
    }
    for (let k of [3.78, 4.05]) b.ring(0, k, 0, 0.948, k > 4 ? 0.031 : 0.016, k > 4 ? brass : iron, PI / 2, 0, 40);
    b.cyl(0, 3.76, 0, 0.625, 0.648, 0.26, red, 24);
    b.cyl(0, 3.9, 0, 0.673, 0.673, 0.077, navy, 24);
    b.cyl(0, 3.953, 0, 0.59, 0.59, 0.034, brass, 24);
    b.cyl(0, 4.267, 0, 0.533, 0.533, 0.604, 0xffa447, 24, { e: 3.5 });
    b.ball(0, 4.25, 0, 0.568, 0.31, 0.568, 0xffd286, 16, { e: 5 });
    for (let i = 0; i < 10; i++) {
      let a = (i * TAU) / 10;
      b.cyl(cos(a) * 0.609, 4.27, sin(a) * 0.609, 0.036, 0.037, 0.66, navy, 8);
    }
    b.light(0, 4.24, 0, 3.07, 1.956);
    for (let k of [4.086, 4.453]) b.ring(0, k, 0, 0.606, 0.011, brass, PI / 2, 0, 32);
    b.cyl(0, 4.6, 0, 0.73, 0.675, 0.112, navy, 32);
    b.cyl(0, 4.674, 0, 0.776, 0.776, 0.054, brass, 32);
    const roof = [
      [4.691, 0.798],
      [4.75, 0.791],
      [4.785, 0.691],
      [4.912, 0.59],
      [5.045, 0.445],
      [5.128, 0.26],
      [5.23, 0.089],
      [5.23, 0],
    ];
    b.lathe(0, 0, 0, roof, 0xd23222, 32, { r: 0.45 });
    for (let i = 0; i < 12; i++) {
      let a = (i * PI) / 6;
      b.line(
        roof.slice(2, -1).map(([y, r]) => [r * cos(a), y + 0.007, r * sin(a)]),
        0.012,
        0xfe5430
      );
    }
    b.cyl(0, 5.406, 0, 0.019, 0.042, 0.5, navy, 10);
    b.ball(0, 5.238, 0, 0.096, 0.11, 0.096, brass, 12);
    b.ball(0, 5.64, 0, 0.045, 0.045, 0.045, brass, 8);
    b.tri([0, 5.61, 0], [0.578, 5.471, 0.043], [0, 5.36, 0], red, { w: (p) => p.x * 0.093 });
  });
}

function windowPane(b, x, y, z, w, h, shutters, trim, box = false) {
  b.local(x, y, z, 0, () => {
    b.box(0, 0, 0.024, w + 0.153, h + 0.16, 0.079, 0x452d30, 0.012);
    b.box(0, 0, 0.071, w + 0.095, h + 0.104, 0.059, trim, 0.009);
    b.box(0, 0, 0.106, w, h, 0.038, 0xffa547, 0.005, 0, 0, 0, { e: rand(1.31, 2.73) });
    let panes = w > 0.7 ? 3 : 2;
    for (let i = 1; i < panes; i++) b.box(w * (i / panes - 0.5), 0, 0.133, 0.033, h + 0.03, 0.032, wood);
    b.box(0, h * 0.083, 0.132, w + 0.04, 0.032, 0.03, wood);
    b.box(0, -h / 2 - 0.06, 0.076, w + 0.245, 0.07, 0.195, trim, 0.014);
    b.box(0, h / 2 + 0.08, 0.056, w + 0.185, 0.075, 0.156, wood, 0.01);
    if (shutters)
      for (let k of [-1, 1]) {
        let dx = k * (w / 2 + 0.158);
        b.box(dx, 0, 0.062, 0.176, h + 0.045, 0.096, shutters, 0.013, 0, k * 0.13);
        for (let j = -2; j <= 2; j++)
          b.box(dx, j * h * 0.175, 0.112, 0.143, 0.039, 0.028, C(shutters, 1.35), 0.005, 0.25);
      }
    if (box) {
      b.box(0, -h / 2 - 0.09, 0.164, w + 0.166, 0.166, 0.178, 0x854735, 0.021);
      for (let i = 0; i < 13; i++) {
        let xx = rand(-w * 0.53, w * 0.53),
          yy = -h / 2 + rand(0.01, 0.098);
        b.ball(xx, yy, 0.214, 0.076, 0.067, 0.082, pick([0x35643a, 0x629336, 0x779b38]), 0);
        b.ball(xx, yy + 0.056, 0.237, 0.041, 0.048, 0.046, pick([0xff5f42, 0xffdf83, 0xfff1ac, 0xff755d]), 0);
      }
    }
    b.light(0, 0, 0.268, (0.91 * w * h) / 0.34, 0.9);
  });
}

function entry(b, x, z, paint) {
  b.local(x, 0, z, 0, () => {
    b.box(0, 0.56, 0.055, 0.677, 1.12, 0.141, dark, 0.02);
    b.box(0, 0.535, 0.136, 0.543, 1.067, 0.057, paint, 0.015);
    b.box(0, 0.761, 0.169, 0.36, 0.406, 0.024, 0xffad51, 0.006, 0, 0, 0, { e: 2 });
    for (let i of [-1, 1]) b.box(0.116 * i, 0.322, 0.171, 0.186, 0.321, 0.037, C(paint, 1.24), 0.011);
    b.box(0, 0.76, 0.193, 0.032, 0.43, 0.028, paint);
    b.box(0, 0.764, 0.19, 0.386, 0.034, 0.029, paint);
    b.box(0, 1.132, 0.09, 0.786, 0.083, 0.246, cream, 0.013);
    b.ball(0.181, 0.483, 0.213, 0.04, 0.04, 0.046, brass, 8);
    b.box(0, 0.027, 0.173, 0.834, 0.095, 0.349, 0xae9481, 0.016, 0, 0, 0, { snow: .22 });
  });
}
// Enamel coffee plaque above the blue door.
function plaque(b, x, y, z) {
  b.local(x, y, z, 0, () => {
    b.box(0, 0, 0, 0.629, 0.283, 0.068, brass, 0.04);
    b.box(0, 0, 0.029, 0.578, 0.236, 0.049, 0x143a47, 0.029);
    b.lathe(
      -0.021,
      -0.08,
      0.056,
      [
        [0, 0.064],
        [0.023, 0.084],
        [0.111, 0.095],
        [0.111, 0],
      ],
      cream,
      12,
      { e: 0.292 }
    );
    b.ring(0.07, -0.021, 0.077, 0.04, 0.014, cream, 0, 0, 10);
    b.box(-0.008, -0.082, 0.074, 0.29, 0.018, 0.082, cream, 0.006);
    for (let dx of [-0.042, 0.009])
      b.line(
        [
          [dx, 0.044, 0.075],
          [dx - 0.011, 0.068, 0.071],
          [dx + 0.005, 0.092, 0.071],
        ],
        0.009,
        cream
      );
    for (let side of [-1, 1]) b.ball(0.209 * side, 0.003, 0.066, 0.018, 0.018, 0.012, brass, 6, { e: 0.413 });
  });
}
function canopy(b, x, y, z, width, depth) {
  b.local(x, y, z, 0, () => {
    let n = 9,
      w = width / n;
    for (let i = 0; i < n; i++) {
      let c = i % 2 ? plaster : red,
        x = (i - (n - 1) / 2) * w;
      b.box(x, -depth * 0.205, depth * 0.5, w + 0.005, 0.047, depth * 1.1, c, 0.01, 0.39);
      b.box(x, -depth * 0.413 - 0.049, depth, w, 0.131, 0.052, c, 0.011);
      b.ball(x, -depth * 0.413 - 0.1, depth, 0.5 * w, 0.059, 0.027, c, 10);
    }
    for (let k of [-1, 1]) {
      let dx = k * (width * 0.5 - 0.052);
      b.beam([dx, -depth * 0.94, 0], [dx, -depth * 0.443, depth - 0.06], 0.019, iron);
    }
  });
}

// Ridge runs along local Z. Courses overlap like fish scales and vary in hue.
function gable(b, w, d, h, rise, roof, trim, tiles = true) {
  let x = w * 0.5 + 0.156,
    z = d / 2 + 0.18;
  let angle = Math.atan2(rise, w / 2),
    len = x / cos(angle),
    midY = h + rise - (x * Math.tan(angle)) / 2;
  for (let k of [-1, 1]) {
    b.local(
      k * x * 0.5,
      midY,
      0,
      0,
      () => {
        b.box(0, 0, 0, len + 0.04, 0.157, 2 * z, dark, 0.026);
        if (tiles) {
          let rows = Math.ceil(len / 0.228),
            cols = Math.ceil((2 * z) / 0.263),
            rw = len / rows,
            cw = (2 * z) / cols;
          for (let i = 0; i < rows; i++)
            for (let j = 0; j < cols + (i % 2); j++) {
              let half = i % 2 && (j === 0 || j === cols);
              let u = rw * (i + 0.5) - len * 0.5,
                v = -z + cw * (j + 0.5 - (i % 2) * 0.5) + (half ? (j === 0 ? 1 : -1) * cw * 0.25 : 0);
              b.box(
                u,
                0.101 + rand(-0.006, 0.007),
                v,
                rw + 0.041,
                0.084,
                cw * (half ? 0.5 : 1) - 0.005,
                C(pick(roof), rand(0.92, 1.085)),
                0.024,
                0,
                0,
                k * 0.138
              );
            }
        } else b.box(0, 0.087, 0, len + 0.044, 0.06, 2 * z, roof[0], 0.014);
        for (let j of [-1, 1]) b.box(0, 0.033, j * (z + 0.023), len + 0.094, 0.152, 0.076, trim, 0.013);
        b.box(k * len * 0.496, -0.009, 0, 0.129, 0.16, z * 2 + 0.098, trim, 0.024);
      },
      0,
      -k * angle
    );
  }
  for (let i = 0, n = Math.ceil((z * 2) / 0.315); i < n; i++) {
    let l = (2 * z) / n;
    b.beam(
      [0, h + rise + 0.116, i * l - z - 0.037],
      [0, h + rise + 0.116, (i + 1) * l - z + 0.014],
      0.099,
      pick(roof),
      10,
      0.082
    );
  }
}
function shell(b, w, d, h, rise, walls) {
  b.box(0, h / 2, 0, w, h, d, walls, 0.047, 0, 0, 0, { fade: 0.33 });
  for (let k of [-1, 1]) {
    let z = (k * d) / 2;
    b.tri([-w / 2, h - 0.026, z], [w / 2, h - 0.026, z], [0, h + rise, z], walls);
    b.box(k * (w / 2 - 0.042), h / 2, z - 0.044 * k, 0.136, h, 0.13, wood, 0.01);
    b.box(-k * (w / 2 - 0.042), h / 2, z - 0.044 * k, 0.136, h, 0.13, wood, 0.01);
  }
}

function dormer(b, x, y, z, k, roof) {
  b.local(x, y, z, (k * PI) / 2, () => {
    shell(b, 0.676, 0.682, 0.46, 0.351, cream);
    windowPane(b, 0, 0.269, 0.34, 0.324, 0.323, 0, wood);
    gable(b, 0.676, 0.682, 0.46, 0.351, roof, wood, true);
  });
}
function chimney(b, x, y, z, smoke) {
  b.box(x, y - 0.5, z, 0.335, 1.276, 0.372, 0xb76549, 0.025);
  for (let j = 0; j < 6; j++) {
    b.box(x, y - 0.007 - j * 0.156, z, 0.359, 0.024, 0.391, 0xdf9b79, 0.004);
    b.box(x + ((j % 2) - 0.5) * 0.139, y - 0.083 - j * 0.156, z, 0.022, 0.143, 0.39, 0xdf9b79);
  }
  b.box(x, y + 0.076, z, 0.43, 0.142, 0.478, cream, 0.022);
  b.cyl(x, y + 0.221, z, 0.123, 0.144, 0.18, 0x612f26, 12);
  b.cyl(x, y + 0.312, z, 0.156, 0.156, 0.061, 0x9c4f3d, 12);
  b.cyl(x, y + 0.347, z, 0.104, 0.104, 0.019, ink, 12);
  smoke.push(b.point(x, y + 0.362, z));
}

const tileRed = [0xc93319, 0xd9441f, 0xf2652a, 0xdf3f20, 0xbd2f1c, 0xdc481c];
const ochre = [0xd66b1b, 0xe47726, 0xe08f29, 0xf59c33, 0xda5d14];
const slate = [0x215067, 0x286e77, 0x1d5063, 0x31818e, 0x296483];
export const houses = [
  // x, y, z, yaw, width, depth, eave, rise, wall, roof palette, shutters
  [0.64, 1.051, 0.383, -0.294, 2.32, 1.969, 1.67, 1.21, 0xffdd9f, tileRed, 0x12717a],
  [3.48, 1.088, -0.61, 0.698, 1.995, 2.206, 2.174, 1.066, 0x569da4, ochre, 0x9f3627],
  [1.05, 1.44, -2.394, 1.36, 1.918, 2.549, 2.275, 1.041, 0xffb553, tileRed, 0x1e646a],
  [-4.452, 1.371, -0.596, 0.47, 1.618, 1.67, 1.311, 0.875, 0xca4531, slate, 0x396364],
];

export function cottages(b, smoke) {
  houses.forEach(([x, y, z, a, w, d, h, rise, wall, roof, shutter], id) => {
    b.local(x, y, z, a, () => {
      b.box(0, -0.174, 0, w + 0.155, 0.503, d + 0.155, 0x726765, 0.062);
      b.box(0, 0.087, 0, w + 0.152, 0.124, d + 0.152, 0xd5b996, 0.017);
      shell(b, w, d, h, rise, wall);
      if (id === 1 || id === 3) {
        for (let i = 0.23; i < h; i += 0.133) b.box(0, i, 0, w + 0.022, 0.028, d + 0.019, C(wall, 0.77), 0.006);
      } else {
        for (let j = 0; j < 24; j++) {
          let xx = rand(-w * 0.45, w * 0.45),
            yy = rand(0.2, h - 0.1);
          b.box(xx, yy, d * 0.5, 0.139, 0.063, 0.021, C(wall, rand(0.68, 0.87)), 0.008);
        }
      }
      let timber = id === 1 || id === 3 ? plaster : wood;
      for (let back of [0, PI])
        b.local(0, 0, 0, back, () => {
          let front = d * 0.5;
          b.box(0, h - 0.03, front, w, 0.11, 0.098, timber, 0.012);
          b.box(0, h + rise * 0.82, front, 0.091, rise * 0.4, 0.072, timber, 0.008);
          for (let k of [-1, 1]) {
            let u = k * w * 0.222;
            b.box(u, h + rise * 0.26, front, 0.076, rise * 0.526, 0.069, timber, 0.008);
            b.box(k * w * 0.484, h * 0.5, front, 0.123, h, 0.099, timber, 0.008);
          }
          if (id === 0 || id === 3) {
            windowPane(b, 0, h + 0.293, front, id === 3 ? 0.301 : 0.501, id === 3 ? 0.33 : 0.542, 0, cream, true);
          } else {
            b.ring(0, h + 0.336, front + 0.047, 0.216, 0.039, timber, 0);
            b.ball(0, h + 0.336, front + 0.035, 0.209, 0.209, 0.028, warm, 16, { e: 2.4 });
            b.box(0, h + 0.336, front + 0.071, 0.032, 0.387, 0.037, timber);
            b.box(0, h + 0.336, front + 0.071, 0.391, 0.033, 0.037, timber);
          }
          if (!back && id === 0) {
            entry(b, -0.642, front, shutter);
            plaque(b, -0.642, 1.381, front + 0.057);
            windowPane(b, 0.376, 0.814, front, 0.889, 0.78, 0, cream, true);
            canopy(b, 0.386, 1.474, front, 1.29, 0.498);
            lantern(b, -1.026, 0.948, front + 0.169, 0.706);
          } else {
            if (!back) entry(b, -0.387, front, id === 3 ? 0x205462 : shutter);
            else windowPane(b, -0.436, 0.724, front, 0.474, 0.612, 0, cream);
            windowPane(b, 0.391, 0.717, front, 0.465, 0.549, 0, cream, true);
            if (h > 2)
              for (let k of [-1, 1]) windowPane(b, k * 0.446, 1.606, front, 0.414, 0.51, shutter, cream, true);
          }
        });
      for (let k of [-1, 1])
        b.local(0, 0, 0, (PI / 2) * k, () => {
          if (id === 3) windowPane(b, 0, 0.704, w / 2, 0.563, 0.516, shutter, cream, true);
          else {
            for (let i of [-1, 1]) {
              windowPane(b, i * d * 0.227, 0.765, w / 2, 0.454, 0.557, shutter, cream, true);
              if (h > 2) windowPane(b, i * d * 0.227, 1.621, w / 2, 0.46, 0.516, shutter, cream);
            }
            if (h > 2) b.box(0, 1.194, w / 2, d, 0.073, 0.106, timber, 0.009);
          }
        });
      gable(b, w, d, h, rise, roof, timber);
      if (id !== 3) dormer(b, (id === 0 ? 1 : -1) * w * 0.303, h + rise * 0.37, 0.226, id === 0 ? 1 : -1, roof);
      if (id !== 3) chimney(b, id === 1 ? 0.501 : -0.454, h + rise + 0.26, -d * 0.284, smoke);
    });
  });
}
