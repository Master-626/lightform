import { TAU, sin, cos, sqrt, max, min, abs, mix, rand, pick, C, tone, cream, wood } from './kit.js';
import { lampPost } from './architecture.js';

const rockColors = [0x716871, 0x75636a, 0x928382, 0x5a5969, 0x625765, 0x8c7773, 0x514f5e];
const greens = [0x52843c, 0x6a963a, 0x7da23e, 0x325f3c, 0x306340, 0x87a139];
const shrubs = [0x749937, 0xa9b42a, 0x438342, 0x24634a, 0x82a544, 0x9fbb35, 0x488235];
const grassTop = 0x8ea63f;
export const shelves = [
  // x, z, x radius, z radius and height
  [0, -1.1, 5.97, 3.382, 1.012],
  [-2.721, -1.875, 2.154, 2.099, 2.24],
  [-4.892, -1.343, 1.573, 2.013, 1.335],
  [1.044, -2.868, 2.872, 1.608, 1.448],
  [4.192, -0.745, 2.041, 2.437, 1.065],
  [3.105, 1.462, 1.89, 1.212, 1.018],
  [-2.82, 0.652, 1.941, 1.246, 0.928],
  [-0.564, 1.392, 2.673, 1.052, 1.007],
];
function radial(t, i) {
  return 1 + 0.055 * sin(3 * t + i) * cos(2 * t) + 0.047 * sin(7 * t + i) + 0.027 * cos(11 * t - i * 0.25);
}
function limit(s, i, x, z) {
  let [a, b, w, d] = s,
    u = (x - a) / w,
    v = (z - b) / d;
  return (radial(Math.atan2(v, u), i) - sqrt(u * u + v * v)) * min(w, d);
}
function ground(x, z, border = 0.12) {
  let y = 0;
  shelves.forEach((s, i) => {
    if (limit(s, i, x, z) > border) y = max(y, s[4]);
  });
  return y;
}
function ledge(b, s, i) {
  let [x, z, w, d, h] = s;
  let n = i === 0 ? 74 : 49,
    ring = [];
  // Construct the turf in concentric loops so the rolled edge catches light.
  let p = [],
    index = [];
  const profile = [
    [-0.46, 1.028],
    [h - 0.294, 1.02],
    [h - 0.17, 1.002],
    [h - 0.064, 1],
    [h - 0.009, 0.964],
    [h, 0.924],
    [h, 0],
  ];
  for (let j = 0; j < n; j++) {
    let t = (TAU * j) / n,
      r = radial(t, i);
    let u = w * cos(t) * r,
      v = d * sin(t) * r;
    ring.push([x + u, z + v, t]);
    for (let k = 0; k < profile.length; k++) {
      let [y, m] = profile[k];
      p.push(x + u * m, y + (k === 2 ? rand(-0.102, 0.025) : 0), z + v * m);
      if (k === 0) continue;
      let a = j * profile.length + k,
        l = ((j + 1) % n) * profile.length + k;
      index.push(a - 1, a, l - 1, l - 1, a, l);
    }
  }
  // Keep a continuous normal along the grass lip.
  let g = [],
    stone = [];
  for (let k = 0; k < index.length; k += 6) {
    let dst = index[k] % profile.length < 2 ? stone : g;
    dst.push(...index.slice(k, k + 6));
  }
  b.raw(p, g, C(grassTop, rand(0.92, 1.05)));
  b.raw(p, stone, 0x695869);
  return ring;
}
function rock(b, x, y, z, sx, sy, sz, col, rot = rand(0, TAU)) {
  const sides = pick([5, 6, 6, 7]),
    shape = [];
  for (let k = 0; k < sides; k++) {
    let t = (k / sides) * TAU + rand(-0.14, 0.14);
    shape.push([cos(t) * rand(0.85, 1.15), sin(t) * rand(0.85, 1.15), rand(-0.082, 0.082)]);
  }
  b.local(x, y, z, rot, () => {
    let lean = rand(-0.18, 0.22),
      cap = rand(0.51, 0.761);
    let v = (k, i) => {
      const [a, j, delta] = shape[k],
        s = [0.78, 1, 0.904, cap][i],
        fy = [-0.813, -0.364, 0.274, 0.486][i];
      return [(a * s + fy * lean) * sx, (fy + delta) * sy, j * s * sz];
    };
    for (let k = 0; k < sides; k++) {
      let j = (k + 1) % sides,
        c = C(col, rand(0.875, 1.113));
      for (let i = 0; i < 3; i++) b.quad(v(k, i), v(k, i + 1), v(j, i + 1), v(j, i), C(c, [0.63, 0.918, 1.03][i]));
      b.tri(v(k, 3), [0, 0.52 * sy, 0], v(j, 3), C(col, 1.08));
    }
  });
}
function tuft(b, x, y, z, s, colors = greens) {
  const c = pick(colors);
  for (let k = 0; k < 7; k++) {
    let t = rand(0, TAU),
      r = rand(0.03, 0.117) * s,
      dx = cos(t),
      dz = sin(t),
      w = rand(0.018, 0.044) * s,
      h = rand(0.098, 0.29) * s;
    b.tri(
      [x + r * dx - dz * w, y - 0.024, z + dz * r + dx * w],
      [x + dx * r * 1.96, y + h, z + dz * r * 1.96],
      [x + r * dx + dz * w, y - 0.024, z + dz * r - dx * w],
      C(c, rand(0.79, 1.24)),
      { w: (p) => max(0, p.y - y) * 0.18 }
    );
  }
}
function flowers(b, x, y, z, s, petal) {
  for (let j = 0; j < 7; j++) {
    let dx = x + rand(-0.176, 0.176) * s,
      dz = z + rand(-0.171, 0.171) * s,
      h = rand(0.113, 0.304) * s;
    b.beam([dx, y - 0.021, dz], [dx, y + h, dz], 0.011 * s, 0x538538, 4, 0.007 * s);
    b.ball(dx, y + h, dz, 0.047 * s, 0.042 * s, 0.047 * s, petal, 0, { w: 0.016, e: 0.08 });
  }
}
function bush(b, x, y, z, s, c = pick(shrubs)) {
  for (let i = 0; i < 8; i++) {
    let a = rand(0, TAU),
      l = rand(0, 0.59),
      r = s * rand(0.404, 0.627);
    b.ball(
      x + l * s * cos(a),
      y + s * (0.451 - 0.51 * l),
      z + l * s * sin(a),
      r,
      r * rand(0.82, 1.21),
      r,
      C(c, rand(0.73, 1.15)),
      1,
      { fade: 0.37, w: (p) => (p.y + 1) * 0.008 },
      rand(0, TAU)
    );
  }
  for (let j = 0; j < 9; j++) {
    let t = rand(0, TAU),
      r = rand(0.069, 0.884),
      h = s * (0.891 - r * r * 0.61);
    b.ball(
      x + r * s * cos(t),
      y + h,
      z + r * s * sin(t),
      0.098 * s,
      0.197 * s,
      0.095 * s,
      C(c, rand(1.12, 1.47)),
      0,
      { w: 0.021 },
      cos(t)
    );
  }
}
function pine(b, x, y, z, h) {
  const width = rand(0.185, 0.243) * h;
  let c = pick([0x156457, 0x215953, 0x215653, 0x185341, 0x25564d, 0x387250, 0x1e5e53]);
  b.cyl(x, y + h * 0.255, z, h * 0.019, h * 0.039, h * 0.6, 0x603530, 9);
  let levels = rand() > 0.5 ? 4 : 5;
  for (let l = 0; l < levels; l++) {
    let f = l / (levels - 1),
      base = y + h * (0.115 + f * 0.6),
      r = width * (1 - 0.546 * f),
      height = h * (0.442 - 0.139 * f);
    let n = 22,
      points = [],
      ind = [],
      offset = rand(0, TAU);
    let profile = [
      [0.1, 0.1],
      [0.94, 0.018],
      [1, 0.082],
      [0.776, 0.259],
      [0.484, 0.492],
      [0.034, 1],
    ];
    for (let i = 0; i < n; i++) {
      let t = (TAU * i) / n + offset,
        ext = rand(0.932, 1.122) * (i % 2 ? 0.827 : 1.087),
        dy = rand(-0.083, 0.055) + (i % 2 ? 0.076 : -0.04);
      for (let j = 0; j < profile.length; j++) {
        let [u, v] = profile[j];
        points.push(x + cos(t) * u * ext * r, base + height * (v + u * dy), z + sin(t) * u * ext * r);
        if (j) {
          let a = i * profile.length + j,
            d = ((i + 1) % n) * profile.length + j;
          ind.push(a - 1, a, d - 1, d - 1, a, d);
        }
      }
    }
    let ramp = tone(c, 0x66a64a, f * 0.198);
    b.raw(points, ind, C(ramp, 0.78 + f * 0.26), { w: (p) => 0.019 * (p.y - y) });
  }
}
function autumn(b, x, y, z, h, col) {
  b.cyl(x, y + h * 0.315, z, 0.041 * h, 0.063 * h, h * 0.71, 0x693731, 9);

  for (let i = 0; i < 10; i++) {
    let a = i * 2.27,
      r = h * (i === 0 ? 0 : rand(0.109, 0.258)),
      dx = x + r * cos(a),
      dz = z + r * sin(a),
      dy = y + h * rand(0.571, 0.934) - r * 0.21;
    if (i === 0) dy = y + h * 0.941;
    b.beam([x, y + 0.244 * h, z], [dx, dy, dz], 0.038 * h, wood, 7, 0.011 * h);
    let R = rand(0.131, 0.225) * h;
    let colour = tone(col, 0xffcb38, rand(0.019, 0.257));
    b.ball(dx, dy, dz, R, R * 1.15, R, colour, 1, { fade: 0.29, w: 0.032 });
    for (let j = 0; j < 14; j++) {
      let a = rand(0, TAU),
        f = rand(-1, 1),
        k = sqrt(1 - f * f),
        r2 = rand(0.313, 0.524) * R;
      b.ball(
        dx + cos(a) * k * R * 0.891,
        dy + f * R * 0.851,
        dz + sin(a) * k * R * 0.861,
        r2,
        r2 * 0.968,
        r2,
        C(colour, rand(0.734, 1.186)),
        0,
        { w: 0.041, fade: 0.169 }
      );
    }
    for (let j = 0; j < 24; j++) {
      let a = rand(0, TAU),
        f = rand(-0.659, 1),
        k = sqrt(1 - f * f);
      let q = rand(0.123, 0.294) * R;
      let px = dx + cos(a) * k * R * 1.033,
        py = dy + f * R * 1.108,
        pz = dz + sin(a) * k * R * 1.031;
      b.ball(
        px,
        py,
        pz,
        q,
        q * 1.182,
        q * 0.686,
        C(colour, rand(0.861, 1.272)),
        0,
        { w: 0.046, fade: 0.311 },
        a,
        0.37,
        q * 5
      );
    }
  }
}

export function fence(b, pts, height = 0.46, c = cream) {
  for (let i = 0; i < pts.length; i++) {
    let [x, y, z] = pts[i];
    b.box(x, y + height * 0.482, z, 0.096, height * 1.13, 0.096, c, 0.008);
    b.cyl(x, y + height * 1.08, z, 0.022, 0.071, 0.073, c, 4);
    if (!i) continue;
    let [a, h, d] = pts[i - 1];
    for (let v of [0.32, 0.789]) b.beam([a, h + height * v, d], [x, y + height * v, z], 0.036, c, 6);
  }
}
function path(b, pts) {
  for (let j = 1; j < pts.length; j++) {
    let [x0, y0, z0] = pts[j - 1],
      [x1, y1, z1] = pts[j],
      n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.229),
      a = Math.atan2(x1 - x0, z1 - z0);
    for (let i = 0; i < n; i++) {
      let x = mix(x0, x1, i / n),
        y = mix(y0, y1, i / n),
        z = mix(z0, z1, i / n);
      b.local(x, y + 0.028, z, a, () => {
        let p = rand(-0.165, 0.165);
        for (let dir of [-1, 1])
          b.box(
            p + 0.5 * (dir * 0.367 - p),
            rand(-0.011, 0.011),
            0,
            0.352 - dir * p,
            0.081,
            0.233,
            pick([0xc6a683, 0xdeb989, 0xc59c7d, 0xd4ac86]),
            0.032,
            0,
            rand(-0.07, 0.07)
          );
      });
    }
  }
}

export function terrain(b, foam) {
  let edges = shelves.map((s, i) => ledge(b, s, i));
  for (let i = 0; i < shelves.length; i++) {
    let [, , w, d, h] = shelves[i],
      ring = edges[i];
    foam.loops.push(ring);
    for (let j = 0; j < ring.length; j += i === 0 ? 1 : 2) {
      const [x, z, t] = ring[j];
      if (ground(x, z, -0.067) > h + 0.04) continue;
      if (i === 1 && z > -0.16 && x > -2.18) continue;
      let r = rand(0.317, 0.743),
        ht = h * rand(0.779, 1.097);
      if (i === 1 && z > -0.46) {
        ht *= 0.664;
      }
      let y0 = i === 1 && z > -0.4 ? 0.516 : -0.093;
      rock(b, x, y0 + ht * 0.456, z, r, ht, r * 0.913, pick(rockColors));
      if (y0 < 0) {
        foam.rocks.push([x, z, r * 0.964]);
        if (rand() < 0.737) {
          let xx = x + cos(t) * r,
            zz = z + sin(t) * r;
          rock(b, xx, 0.096, zz, r * 0.596, rand(0.198, 0.728), r * 0.72, pick(rockColors));
          foam.rocks.push([xx, zz, r * 0.62]);
        }
      }
    }
  }
  for (let [x, z, s] of [
    [-6.529, 1.348, 0.717],
    [-5.777, 2.072, 0.327],
    [-4.919, 2.563, 0.193],
    [5.722, 2.435, 0.794],
    [6.496, 2.028, 0.295],
    [6.05, -2.981, 0.491],
    [4.275, 3.127, 0.299],
    [-0.654, 2.931, 0.376],
    [-6.747, -2.267, 0.341],
  ]) {
    rock(b, x, 0.206 * s, z, s, s * 1.143, s * 0.996, pick(rockColors));
    foam.rocks.push([x, z, s]);
    for (let i = 0; i < 4; i++) {
      let a = rand(0, TAU),
        xx = x + s * cos(a),
        zz = z + s * sin(a),
        u = s * rand(0.204, 0.532);
      rock(b, xx, 0.019, zz, u, u, u, pick(rockColors));
      foam.rocks.push([xx, zz, u]);
    }
  }

  // Lighthouse stair and winding lane
  let stairs = [
    [-2.443, 2.224, -0.129],
    [-2.075, 2.08, 0.127],
    [-1.56, 1.57, 0.57],
    [-1.117, 1.048, 1.029],
  ];
  for (let i = 0; i < 11; i++) {
    let t = i / 10,
      y = mix(2.236, 1.032, t);
    let x = mix(-2.367, -1.053, t),
      z = mix(-0.123, 1.15, t);
    b.box(x, y - 0.142, z, 0.849, 0.339, 0.281, pick([0x9b8580, 0xbd9e85, 0xc5a589]), 0.026, 0, 0.795, 0, { snow: .41 });
  }
  fence(
    b,
    stairs.map(([x, y, z]) => [x - 0.311, y, z + 0.29]),
    0.454,
    0xd8a26a
  );
  fence(
    b,
    [
      [-4.225, 2.214, -2.726],
      [-4.431, 2.217, -2.002],
      [-4.456, 2.222, -1.369],
      [-4.056, 2.229, -0.743],
      [-3.551, 2.229, -0.318],
      [-3.006, 2.22, -0.123],
    ],
    0.469
  );
  fence(
    b,
    [
      [-1.493, 2.224, -0.422],
      [-1.128, 2.224, -0.776],
      [-0.914, 2.219, -1.28],
      [-0.781, 2.218, -1.934],
      [-1.012, 2.22, -2.635],
    ],
    0.464
  );
  path(b, [stairs[3], [-0.534, 1.015, 1.493], [0.197, 1.014, 1.864], [1.193, 1.014, 1.922], [1.576, 1.01, 2.253]]);
  path(b, [
    [1.318, 1.01, 1.846],
    [2.227, 1.031, 1.35],
    [3.062, 1.073, 0.956],
    [3.757, 1.068, 0.625],
  ]);
  for (let i = 0; i < 7; i++) {
    let x = 1.983 + i * 0.379;
    b.box(x, 0.536, 2.326 + 0.061 * sin(i), 0.408, 1.04, 0.423, pick([0x897576, 0x847276, 0x967f7a]), 0.045);
    b.box(x, 1.042, 2.326 + 0.061 * sin(i), 0.413, 0.113, 0.502, 0xbd9f84, 0.022);
  }
  fence(
    b,
    [
      [2.171, 1.094, 2.353],
      [2.748, 1.097, 2.41],
      [3.295, 1.097, 2.344],
      [3.823, 1.097, 2.29],
      [4.338, 1.025, 1.882],
      [4.766, 1.026, 1.58],
    ],
    0.435,
    wood
  );
  lampPost(b, -1.556, 2.21, -0.367, 0.881);
  lampPost(b, -0.779, 1, 1.966, 1.08);
  lampPost(b, 4.477, 1.049, 1.586, 1.3);

  for (let [x, z, h, y] of [
    [-5.763, -1.256, 2.762, 1.316],
    [-5.466, -2.185, 2.3, 1.269],
    [-6.039, -0.51, 1.935, 1.28],
    [-4.655, -2.594, 3.131, 1.364],
    [-4.147, -2.971, 2.297, 1.975],
    [-3.186, -3.238, 2.111, 2.186],
    [-1.667, -3.201, 2.71, 2.001],
    [-1.172, -3.651, 1.875, 1.405],
    [-0.513, -2.76, 2.022, 1.444],
    [2.528, -3.413, 2.399],
    [3.245, -3.096, 2.906],
    [4.049, -2.79, 3.014],
    [4.994, -2.326, 2.675],
    [5.71, -1.573, 2.344],
    [5.849, -0.824, 1.441],
    [5.173, 0.164, 1.872],
    [4.747, 1.11, 1.457],
    [-3.39, 0.378, 1.271, 0.96],
    [-4.089, 0.884, 1.338, 0.929],
  ]) {
    pine(b, x, y || ground(x, z, 0) || 0.86, z, h);
  }
  autumn(b, -0.699, 1.19, -1.289, 2.386, 0xdd3d12);
  autumn(b, 3.098, 1.175, -2.116, 2.535, 0xf07216);
  autumn(b, 5.023, 1.026, 0.703, 1.728, 0xe94916);
  autumn(b, -5.211, 1.301, 0.225, 1.627, 0xfb7014);
  for (let [x, z, r] of [
    [-3.261, 1.377, 0.491],
    [-3.668, 1.215, 0.374],
    [-2.644, 1.37, 0.49],
    [-2.122, 1.658, 0.227],
    [-1.509, 1.702, 0.289],
    [-0.047, 2.208, 0.251],
    [0.463, 2.211, 0.191],
    [2.036, 1.951, 0.229],
    [2.588, 1.882, 0.287],
    [3.468, 1.684, 0.332],
    [4.142, 1.347, 0.35],
    [4.796, 1.294, 0.324],
    [5.651, 0.195, 0.362],
    [-5.384, 0.311, 0.405],
    [-5.97, -0.263, 0.34],
    [-3.644, -0.761, 0.34],
    [-3.021, -0.273, 0.231],
    [-0.808, -0.59, 0.362],
    [-0.332, -0.869, 0.319],
    [2.644, 0.789, 0.231],
    [-1.341, -0.745, 0.311],
  ]) {
    bush(b, x, ground(x, z, 0) || 0.97, z, r);
  }
  for (let i = 0; i < shelves.length; i++) {
    const [x, z, w, d, h] = shelves[i];
    for (let j = 0; j < 32; j++) {
      let a = rand(0, TAU),
        r = radial(a, i) * rand(0.723, 0.946),
        xx = x + w * cos(a) * r,
        zz = z + d * sin(a) * r;
      if (abs(ground(xx, zz, 0) - h) > 0.08) continue;
      if ((zz > 1.094 && xx > -0.915 && xx < 1.915) || (xx < -0.78 && xx > -2.61 && zz > -0.331 && zz < 1.422))
        continue;
      if (j % 4 === 1) bush(b, xx, h - 0.04, zz, rand(0.122, 0.337));
      else if (j % 5 === 0)
        flowers(b, xx, h, zz, rand(0.721, 1.26), pick([0xfff3b0, 0xffcb3d, 0xff643b, 0xffa634]));
      else tuft(b, xx, h, zz, rand(0.54, 1.605));
    }
  }
  for (let [x, y, z] of [
    [-3.09, 0.931, 1.594],
    [-2.016, 0.941, 1.7],
    [-0.405, 1.013, 2.136],
    [2.336, 1.024, 1.919],
    [3.292, 1.027, 1.975],
    [4.122, 1.039, 1.749],
    [-3.353, 2.233, -0.297],
    [-1.699, 2.231, -0.639],
    [-4.556, 1.306, 0.424],
  ]) {
    flowers(b, x, y, z, 1.26, pick([0xfff8d1, 0xffad19, 0xff5c32]));
    tuft(b, x, y, z, 1.21);
  }
}

// Succulents and little trails of round leaves breaking up the stone ledges.
function vine(b, x, y, z, s) {
  for (let i = 0; i < 3; i++) {
    let r = rand(0.59, 1.036),
      a = (i - 1) * 0.137;
    let p = (t) => [
      x + s * (a * (1 + t * 0.67) + 0.039 * sin(7 * t + i)),
      y + s * (0.059 - r * t),
      z + s * (0.08 + 0.118 * sin(t * 4.08)),
    ];
    let pts = [];
    for (let j = 0; j < 9; j++) {
      let t = j / 9,
        pt = p(t),
        side = j % 2 ? 1 : -1;
      let size = s * rand(0.048, 0.096) * (1.04 - 0.457 * t);
      pts.push(pt);
      b.ball(
        pt[0] + side * size * 0.73,
        pt[1],
        pt[2],
        size,
        size * 1.243,
        size * 0.772,
        pick([0x588332, 0x73973b, 0x346b45, 0x487e46]),
        0,
        { w: 0.009 * t },
        0.341,
        0.145,
        -0.921 * side
      );
    }
    b.line(pts, s * 0.012, 0x447349, 4);
  }
}
function rosette(b, x, y, z, r) {
  for (let i = 0; i < 11; i++) {
    let a = (TAU * i) / 11,
      dx = cos(a),
      dz = sin(a),
      l = rand(0.671, 1.31);
    let dy = rand(0.541, 1.427),
      w = 0.293 * r;
    b.quad(
      [x, y, z],
      [x + r * dx * 0.54 + w * dz, y + r * dy * 0.5, z + r * dz * 0.54 - w * dx],
      [x + r * dx * l, y + r * dy, z + r * dz * l],
      [x + r * dx * 0.54 - w * dz, y + r * dy * 0.5, z + r * dz * 0.54 + w * dx],
      pick([0x49a586, 0x459a6b, 0x80ba62, 0x317c60]),
      { w: 0.011 }
    );
  }
}
export function seasideGarden(b) {
  for (let [x, y, z, s] of [
    [-0.32, 1.019, 2.381, 0.701],
    [-3.035, 0.968, 1.845, 0.482],
    [-1.775, 0.957, 1.94, 0.486],
    [4.396, 1.068, 2.36, 0.571],
    [-5.586, 1.339, 0.581, 0.677],
    [-3.396, 2.244, -0.148, 0.49],
    [3.13, 1.104, 2.544, 0.433],
  ]) {
    vine(b, x, y, z, s);
    rosette(b, x, y, z, 0.176 * s);
  }
  for (let [x, y, z] of [
    [-3.372, 0.946, 1.567],
    [-0.678, 1.057, 2.036],
    [0.931, 1.006, 2.146],
    [-2.124, 0.944, 1.579],
    [2.475, 1.036, 1.852],
    [4.529, 1.048, 1.442],
    [4.669, 1.043, 1.213],
    [-3.512, 2.239, -0.551],
    [5.683, 1.061, 0.37],
    [-5.781, 1.328, 0.027],
  ]) {
    rosette(b, x, y, z, 0.179);
    flowers(b, x + 0.132, y, z - 0.052, 0.788, 0xffbd4a);
  }
}
