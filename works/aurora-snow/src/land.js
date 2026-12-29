import { generator } from './random.js';

// World coordinates use metres with +z looking across the lake, y=0 on the ice.
const sq = (x) => x * x;
const smooth = (x) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x));
const mix = (a, b, t) => a + (b - a) * t;
function noise(x, z) {
  const hash = (u, v) => {
    let n = Math.imul(u, 340571) + Math.imul(v, 128893);
    n = Math.imul(n ^ (n >>> 13), 198491317);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296 - 0.5;
  };
  const i = Math.floor(x),
    j = Math.floor(z),
    a = smooth(x - i),
    b = smooth(z - j);
  return mix(mix(hash(i, j), hash(i + 1, j), a), mix(hash(i, j + 1), hash(i + 1, j + 1), a), b);
}
const unit = ([x, y, z]) => {
  const d = Math.hypot(x, y, z) || 1;
  return [x / d, y / d, z / d];
};
const normal = (a, b, c) => {
  const x = b[0] - a[0],
    y = b[1] - a[1],
    z = b[2] - a[2],
    u = c[0] - a[0],
    v = c[1] - a[1],
    w = c[2] - a[2];
  return unit([y * w - z * v, z * u - x * w, x * v - y * u]);
};

export function landscape(mesh, rand, layerDepths) {
  let solid = [],
    trees = [],
    cards = [];
  const indices = [];
  function index(point) {
    if (point.index === undefined) {
      point.index = solid.length / 8;
      solid.push(...point);
    }
    return point.index;
  }
  function triangle(a, b, c) {
    indices.push(index(a), index(b), index(c));
  }
  function quad(a, b, c, d) {
    triangle(a, b, c);
    triangle(c, d, a);
  }
  // Separate banks also give the forest a succession of increasingly blue planes.
  function bank(side, x, z) {
    const ell = (a, b, w, d, h) => h * (1 - sq((x - a) / w) - sq((z - b) / d));
    let hill;
    if (side === 0)
      hill = Math.max(ell(21, 42, 12.8, 12.9, 1.61), ell(35, 61, 19, 29, 3.4), ell(73, 86, 51, 38, 4.7));
    if (side === 1)
      hill = Math.max(ell(-47, 61, 26, 22, 3.2), ell(-33, 58, 19.7, 12, 1.8), ell(-90, 87, 52, 37, 4.2));
    if (side === 2)
      hill = Math.max(
        ell(-12, 8.5, 8.1, 5.8, 1.58),
        ell(-7, 5.8, 6.8, 4.3, 1.18),
        ell(-17, 21.5, 7, 11.9, 1.87)
      );
    if (side === 3) hill = Math.max(ell(14, 5.8, 11.55, 4.83, 1.32), ell(17, 13, 6.5, 8, 1.45), ell(22, 22, 5.7, 9.4, 1.65));
    if (side === 4) hill = Math.max(ell(-127, 146, 105, 34, 4.2), ell(121, 148, 96, 34, 4.1));
    if (side === 5) hill = 1.6 + 0.054 * (z - 190) + 0.95 * Math.sin(x * 0.084) + 3 * noise(x * 0.05, z * 0.02);
    const f = side === 2 || side === 3 ? 1.75 : side > 3 ? 0.17 : 0.71;
    const u = x * f,
      v = z * f;
    const roll =
      noise(u * 0.44, v * 0.44) * 0.81 +
      noise(u * 1.23, v * 1.23) * 0.38 +
      noise(u * 3, v * 3) * 0.13 +
      noise(u * 9, v * 9) * 0.05;
    let y = hill + roll / (f + 0.19);
    if (side === 0) {
      const d = Math.max(Math.abs(x - 17), Math.abs(z - 37));
      y = mix(1.41 + 0.075 * roll, y, smooth((d - 4.6) / 2.8));
    }
    if (side === 5) y *= smooth((z - 177) / 17);
    return y;
  }
  function tree(side, x, z, h, dark = 1, type = Math.floor(rand() * 6), random = rand) {
    const y = bank(side, x, z);
    if (y < 0.19) return;
    const w = 0.38 + random() * 0.242,
      shade = (0.38 + random() * 0.61) * dark;
    if (side >= 4) {
      // Let low, wind-scoured clearings open between taller stands.
      const grove = noise(x * .079, z * .042);
      if (side === 4 && grove < -.34) return;
      h *= .59 + .64 * smooth((grove + .21) * 2.7);
    }
    trees.push([side, x, z, h]);
    const width = h < 2.3 ? w * 1.46 : w;
    const mirrored = noise(x * 14.2, z * 7.1) < 0;
    cards.push([x, y - h * 0.05, z, h, type, mirrored ? -width : width, shade]);
  }
  for (let i = 0; i < 3200; i++) {
    let x = rand() * 484 - 242,
      z = 183 + rand() * 44;
    tree(5, x, z, 2.3 + rand() ** 2 * 6.5, 0.41);
  }
  for (let i = 0; i < 1600; i++) {
    let x = rand() * 345 - 172,
      z = 108 + rand() * 44;
    tree(4, x, z, 1.9 + rand() ** 1.6 * 7.3, 0.42);
  }
  for (let i = 0; i < 1650; i++) {
    const s = i % 2;
    let z = 29 + rand() * 66,
      x = (s ? -1 : 1) * (9 + rand() * 84);
    if (!s && x < 24 && z < 43) continue;
    if (!s && x < 17 && z < 52 && rand() < 0.83) continue;
    let h = (2 + rand() ** 1.4 * (s ? 8 : 9.5)) * (s ? 0.54 + 0.37 * smooth((-x - 12) / 20) : 1);
    tree(s, x, z, h, x < 23 ? 0.8 : 0.6);
  }
  for (const [x, z, h] of [
    [10.7, 42, 6.7],
    [11.2, 40, 4.1],
    [12.4, 43, 9.3],
    [14.4, 45, 6.6],
    [11, 37, 2.7],
    [24.1, 34, 11.4],
    [23, 32, 5.5],
    [26, 37, 13],
    [26.6, 34, 8],
    [27, 36, 14.3],
    [23, 41, 9.9],
    [25, 45, 13.2],
  ])
    tree(0, x, z, h, 1.1);
  for (const [x, z, h, t] of [
    [-8.69, 11.7, 8.4, 3],
    [-9.1, 13.3, 5.36, 5],
    [-6.05, 10.5, 3.25, 1],
    [-7.42, 11.5, 4.37, 4],
    [-6, 8.8, 1.58, 2],
    [-4.8, 7.8, 1.37, 3],
    [-11.9, 12.4, 10.5, 1],
    [-11.7, 19.8, 6.5, 2],
    [-13.1, 19.1, 7.1, 4],
    [-13, 22.5, 5.6, 3],
    [-16.4, 23.3, 9, 0],
    [-15.9, 21.7, 7.5, 5],
    [-16.3, 20, 6.8, 2],
  ])
    tree(2, x, z, h, 1.2, t);
  for (let i = 0; i < 57; i++) tree(2, -10.3 - rand() * 10, 14 + rand() * 15, 2 + rand() * 6, 0.8);
  for (const [x, z, h] of [
    [11.9, 15.55, 7.45],
    [12.5, 13.6, 8.1],
    [13, 16.6, 3.15],
    [15.4, 19.8, 5.6],
    [11.56, 13.56, 1.32], [12.28, 12.61, 2.15], [12.91, 12.7, .9],
    [14.94, 12.8, 5.78], [14.64, 12.05, 2.17], [13.22, 10.35, 1.07],
    [15.94, 10.42, 8.51], [16.91, 9.86, 6.8], [16.52, 13.23, 4.56],
    [18.36, 18.2, 5.61], [19.8, 17.37, 6.25], [18.75, 16.69, 2.84],
    [17.25, 20.94, 3.34], [19.85, 22.1, 7.14], [20.18, 24.76, 4.04],
    [21.1, 25.97, 6.41], [23, 26.44, 7.87], [24.6, 25.43, 5.34],
  ])
    tree(3, x, z, h);
  for (let i = 0; i < 53; i++) {
    const z = 8 + rand() * 21;
    const x = 14 + rand() * 13;
    if (x > .8 * z) tree(3, x, z, 1.2 + rand() ** 1.6 * 6.25, .84);
  }
  for (const [x,z,h] of [[-16.6,51.5,1.38],[-17.7,51.2,1.08],[-22,49.8,1.51],
    [-22.9,49.7,1.16],[-6.9,9.6,.89],[-4.46,7.7,.71],[-5.86,8.12,.65]]) {
    tree(z > 40 ? 1 : 2, x, z, h, 1.12, 2);
  }
  // Dense pockets of young trees interrupt the long line at the water's edge.
  const sample = generator(432);
  for (const [x,z,h] of [
    [11.41,14.7,2.61], [11.94,13.47,1.92], [12.31,13.18,3.45],
    [11.23,14.14,1.19], [12.7,11.93,1.55], [13.36,11.1,1.34],
    [13.7,11.92,3.89], [15.34,10.14,2.21], [13.32,10.85,.79],
    [10.25,7.32,1.82], [11.28,7.93,2.49], [10.16,6.77,.83],
    [7.8,5.8,.96], [8.3,5.64,1.78], [8.06,5.92,.62],
  ]) tree(3, x, z, h, 1.28, sample() > .5 ? 2 : 5, sample);
  for (let i = 0; i < 114; ++i) {
    const x = i*2.82 - 161;
    const shore = 187 + 5.1*Math.sin(x*.092) + 6*noise(x*.15, 3);
    const count = Math.floor(10+15*noise(x*.079, 4));
    for (let j = 0; j < count; ++j) {
      tree(5, x+sample()*6, shore+7*sample(), .85+3.75*sample()**2, .58, j%6, sample);
    }
  }
  function surface(side, x0, z0, x1, z1, n, m) {
    const heights = new Float32Array((n + 1) * (m + 1));
    const occ = new Float32Array(heights.length);
    const dx = (x1 - x0) / n,
      dz = (z1 - z0) / m;
    for (const [id, x, z, h] of trees) {
      if (id !== side) continue;
      const a = (x - x0) / dx,
        b = (z - z0) / dz,
        w = h * 0.23;
      for (let j = Math.max(0, Math.floor(b - w / dz)); j <= Math.min(m, b + w / dz); j++) {
        for (let i = Math.max(0, Math.floor(a - w / dx)); i <= Math.min(n, a + w / dx); i++) {
          const f = Math.max(0, 1 - (sq(dx * (a - i)) + sq(dz * (b - j))) / (w * w));
          occ[i + j * (n + 1)] += f * f;
        }
      }
    }
    function get(i, j) {
      return heights[Math.min(m, Math.max(0, j)) * (n + 1) + Math.max(0, Math.min(n, i))];
    }
    for (let j = 0; j <= m; j++)
      for (let i = 0; i <= n; i++) heights[i + j * (n + 1)] = bank(side, x0 + dx * i, z0 + dz * j);
    function point(i, j) {
      const x = x0 + dx * i,
        z = z0 + dz * j,
        y = get(i, j);
      const nx = (get(i - 1, j) - get(i + 1, j)) / (2 * dx),
        nz = (get(i, j - 1) - get(i, j + 1)) / (2 * dz);
      let ao = 1 / (1 + 1.6 * occ[i + j * (n + 1)]);
      if (side === 0) ao *= 0.36 + 0.64 * smooth((Math.max(Math.abs(x - 17), Math.abs(z - 37)) - 2.8) / 1.7);
      return [x, y, z, ...unit([nx, 1, nz]), 0, ao];
    }
    let line = [];
    for (let j = 0; j <= m; j++) {
      let row = [];
      for (let i = 0; i <= n; i++) {
        const v = (row[i] = point(i, j));
        if (i && j && Math.max(v[1], row[i - 1][1], line[i][1], line[i - 1][1]) > 0)
          quad(line[i - 1], row[i - 1], v, line[i]);
      }
      line = row;
    }
  }
  surface(0, 6, 26, 50, 62, 155, 112);
  surface(0, 6, 62, 142, 128, 112, 35);
  surface(0, 50, 26, 142, 62, 60, 38);
  surface(1, -103, 36, -10, 100, 121, 73);
  surface(2, -20, 1, 1, 33.5, 157, 182);
  surface(3, 1, 1, 28, 32, 151, 170);
  surface(4, -211, 101, 199, 182, 176, 24);
  surface(5, -255, 177, 255, 240, 170, 21);
  // Rounded, uneven granite boulders with a cap of drifted snow.
  function rock(x, y, z, r) {
    const shape = 0.5 + rand() * 0.42;
    const rows = [];
    const count = 10,
      rotation = rand() * 6.28;
    for (let j = 0; j <= 7; j++) {
      const el = (j - 3) * 0.382;
      let row = [];
      for (let i = 0; i < count; i++) {
        let a = (i / count) * 6.283 + rotation;
        const s = Math.cos(el) * (1 + rand() * 0.27);
        const p = [Math.cos(a) * s, Math.sin(el), Math.sin(a) * s];
        const pos = [x + p[0] * r, y + (p[1] + 0.17 * rand()) * r * shape, z + p[2] * r * 0.77];
        row.push([...pos, ...unit([p[0], p[1] / shape, p[2]]), 1, p[1]]);
      }
      rows.push(row);
    }
    for (let j = 1; j < rows.length - 1; j++) {
      for (let i = 0; i < count; i++) {
        const p = rows[j][i];
        const n = normal(p, rows[j+1][i], rows[j][(i+1)%count]);
        p.splice(3, 3, ...unit(n.map((v,k) => mix(p[k+3], v, .55))));
      }
    }
    for (let j = 1; j < rows.length; j++) {
      for (let i = 0; i < count; i++) {
        const k = (i + 1) % count;
        quad(rows[j-1][i], rows[j][i], rows[j][k], rows[j-1][k]);
      }
    }
  }
  for (const p of [
    [-3.1, 0, 8.7, 0.64],
    [-3.79, 0, 9, 0.45],
    [-4.4, 0, 11, 0.81],
    [-5.1, 0, 12.2, 0.54],
    [-2.54, 0, 8.4, 0.22],
    [-4.86, 0, 13.4, 0.33],
    [-5.21, 0, 12.9, 0.2],
    [4.1, 0, 8.2, 0.32],
    [5.7, 0, 10, 0.77],
    [6.1, 0, 11, 0.21],
    [6.6, 0, 10.8, 0.36],
    [3.3, 0, 8.5, 0.18],
    [5.1, 0, 9.4, 0.29],
    [10.38, 0, 14.3, .59], [10.46, 0, 15.04, .26], [10.11, 0, 13.96, .37],
    [13.68, 0, 19.93, .62], [14.38, 0, 20.24, .34], [16.94, 0, 20.3, .82],
    [16.78, 0, 21.2, .52], [16.42, 0, 23.4, .37], [17.08, 0, 26.2, .74],
  ])
    rock(...p);
  for (let i = 0; i < 790; i++) {
    const s = i % 4;
    const x =
      s === 0 ? 8 + rand() * 25 : s === 1 ? -45 + rand() * 33 : s === 2 ? -7 + rand() * 5 : 2 + rand() * 8;
    const z = s === 0 ? 26 + rand() * 11 : s === 1 ? 40 + rand() * 18 : 6 + rand() * 8;
    let y = bank(s, x, z);
    if (y < 0.32 && y > -0.67) rock(x, 0, z, (0.07 + rand() ** 2 * 0.7) * (s > 1 ? 0.45 : 1.1));
  }
  // A few stands of dried, frost-covered stems break the lip of the snow.
  // Build them in world space so both cameras see the same silhouette.
  const sprout = generator(628);
  function brush(side, cx, cz, h) {
    for (let i = 0; i < 32; i++) {
      const x = cx + (sprout()-.5)*h*1.6;
      const z = cz + (sprout()-.5)*h*.7;
      const y = bank(side,x,z);
      if (y < .045) continue;
      const a = sprout()*Math.PI*2;
      const length = (.3+.84*sprout())*h;
      const bend = (.14+.63*sprout())*length;
      const width = .009+.011*sprout();
      const frost = sprout();
      const point = (t,sign) => [
        x+Math.sin(a)*bend*t*t+width*sign*(1-.69*t),
        y-.102+length*t,
        z+Math.cos(a)*bend*t*t,
        0,.25,-1,6,t*frost
      ];
      for (let k = 0; k < 3; ++k) {
        const s = k/3, t = (k+1)/3;
        quad(point(s,-1),point(s,1),point(t,1),point(t,-1));
      }
      if (frost > .43) {
        const bud = (s,v) => {
          const p = point(1,0);
          p[0] += width*s*1.56;
          p[1] += width*v;
          p[7] = .7+v*.21;
          return p;
        };
        quad(bud(-1,0),bud(0,1.6),bud(1,0),bud(0,-1));
      }
    }
  }
  for (const [x,z,h] of [[12.16,33.2,.58],[12.74,32.36,.38],
    [15.21,31.46,.3],[18.84,30.4,.49],[20.98,30.32,.39],[21.28,30.42,.68],
    [22.09,31.03,.38],[22.46,31.28,.62],[10.78,35.69,.63]]) brush(0,x,z,h);
  for (const [x,z,h] of [[-4.42,8.62,.58],[-4.12,8.56,.32],[-5.58,10.48,.49],
    [-4.84,10.27,.36],[-10.6,21.2,.61]]) brush(2,x,z,h);
  for (const [x,z,h] of [[10.92,14.12,.55],[11.09,14.55,.36],[5.52,8.96,.46],
    [5.08,8.73,.37],[10.53,10.03,.39],[6.08,8.83,.52]]) brush(3,x,z,h);
  // Composite distant branches first. Coverage at twig tips then blends
  // with the next tree, even in the overlapping stands by the shore.
  cards.sort((a, b) => b[0] ** 2 + b[2] ** 2 - a[0] ** 2 - a[2] ** 2);
  const corners = [
    [0, 0],
    [0, 1],
    [1, 1],
    [1, 1],
    [1, 0],
    [0, 0],
  ];
  const bands = Array.from({length: layerDepths.length+1}, () => []);
  for (const [x, y, z, h, type, w, shade] of cards) {
    let layer = 0;
    while (layer < layerDepths.length && z < layerDepths[layer]) layer++;
    for (const [u, v] of corners) bands[layer].push(x, y, z, u, v, h, type, w, shade);
  }
  const woods = bands.map((band) => mesh(band, [3, 3, 3]));
  cabin(triangle, quad, rand);
  return { ground: mesh(solid, [3, 3, 2], undefined, indices), woods };
}

// Cabin-local x runs across the gable and +z goes towards the back wall.
// Material numbers correspond to the cases in the surface shader.
function cabin(triangle, quad, rand) {
  const transform = ([x, y, z]) => [
    17 + 0.88 * (0.95534 * x - 0.29552 * z),
    y * 0.88 + 1.34,
    37 + 0.88 * (0.29552 * x + 0.95534 * z),
  ];
  function face(mat, points, value = 1) {
    let p = points.map(transform);
    const n = normal(...p);
    p = p.map((v) => [...v, ...n, mat, value]);
    if (p.length === 3) triangle(...p);
    else quad(...p);
  }
  function box(m, x, y, z, w, h, d, val = 1) {
    let a = x - w / 2,
      b = x + w / 2,
      c = y - h / 2,
      e = y + h / 2,
      f = z - d / 2,
      g = z + d / 2;
    face(
      m,
      [
        [a, c, f],
        [a, e, f],
        [b, e, f],
        [b, c, f],
      ],
      val
    );
    face(
      m,
      [
        [a, c, g],
        [b, c, g],
        [b, e, g],
        [a, e, g],
      ],
      val
    );
    face(
      m,
      [
        [a, c, f],
        [a, c, g],
        [a, e, g],
        [a, e, f],
      ],
      val
    );
    face(
      m,
      [
        [b, c, f],
        [b, e, f],
        [b, e, g],
        [b, c, g],
      ],
      val
    );
    face(
      m,
      [
        [a, e, f],
        [a, e, g],
        [b, e, g],
        [b, e, f],
      ],
      val
    );
    face(
      m,
      [
        [a, c, f],
        [b, c, f],
        [b, c, g],
        [a, c, g],
      ],
      val
    );
  }
  // Sill, plank walls, exposed joists and rolled snow on the roof.
  box(2, 0, 0.05, 0, 6.16, 0.65, 6.42, 0.4);
  box(2, 0, 1.69, 0, 5.9, 2.72, 6.3);
  for (let i = 0; i < 12; i++) {
    let y = 0.41 + 0.224 * i;
    for (let s of [-1, 1]) {
      box(2, s * 2.951, y, 0, 0.124, 0.204, 6.68, rand() * 0.37 + 0.63);
      box(2, 0, y, s * 3.153, 6.3, 0.201, 0.13, rand() * 0.31 + 0.69);
    }
  }
  for (let s of [-1, 1]) {
    const z = s * 3.15;
    face(2, [
      [-2.96, 3, z],
      [0, 5.27, z],
      [2.96, 3, z],
    ]);
    box(3, s * 2.927, 1.67, -3.238, 0.18, 2.75, 0.16);
    box(3, s * 2.927, 1.67, 3.238, 0.18, 2.75, 0.16);
    let w = 3.68 * s,
      front = -3.97,
      back = 3.86;
    const y = 2.56;
    face(3, [
      [0, 5.25, front],
      [w, y, front],
      [w, y, back],
      [0, 5.25, back],
    ]);
    for (const z of [front, back]) {
      face(3, [
        [0, 5.25, z],
        [w, y, z],
        [w, y + 0.22, z],
        [0, 5.47, z],
      ]);
    }
    box(3, w, y + 0.11, -0.04, 0.11, 0.225, 7.94, 0.65);
    // A continuous snow blanket wraps around the timber fascia. The last
    // rows curl underneath it. Shared normals remove striping down the slope.
    const rows = [];
    const lip = (z) => .129 * noise(0.84*z, s*3) + .077 * noise(2.53*z, 4);
    for (let j = 0; j <= 48; j++) {
      const row = [];
      const z = mix(front - .085, back + .085, j / 48);
      const edge = lip(z);
      for (let i = 0; i <= 30; i++) {
        const roll = Math.max(0, i - 26) * .64;
        const x = Math.min(i, 26) * 3.69 / 26 + Math.sin(roll) * (.166 + edge);
        const ridge = Math.sqrt(x*x + .057);
        const thickness = .204 * noise(x*s*.89, z*.64) + .075 * noise(x*s*2.1, z*1.84);
        const top = 6.024 - .741 * ridge + thickness + (.206 + edge) * (Math.cos(roll)-1);
        const overhang = .13 * noise(x*s*1.6, z) * (1 - smooth(Math.min(j,48-j)/4));
        row.push(transform([s*x, top, z+overhang]));
      }
      rows.push(row);
    }
    const point = (i,j) => rows[Math.max(0,Math.min(j,48))][Math.max(0,Math.min(i,30))];
    for (let j = 0; j <= 48; j++) {
      for (let i = 0; i <= 30; i++) {
        const diff = (a,b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]];
        const across = diff(point(i+1,j),point(i-1,j));
        const along = diff(point(i,j+1),point(i,j-1));
        const n = normal([0,0,0], along, across).map(v => v*s);
        point(i,j).push(...n, 0, 1-.28*smooth((i-27)/3));
        if (i && j) quad(point(i-1,j-1), point(i,j-1), point(i,j), point(i-1,j));
      }
    }
    for (const j of [0,48]) {
      const z = j ? back : front;
      let prev;
      for (let i = 0; i <= 30; i++) {
        const p = point(i,j);
        const x = 3.69 * Math.min(i,26)/26;
        const scallop = .09*noise(x*3*s, z) + .075*noise(x*1.42*s,z);
        const q = [...transform([s*x, 5.40 - .732*x + scallop, z]), 0, .04, j ? 1 : -1, 0, .78];
        if (i) quad(prev, q, p, point(i-1,j));
        prev = q;
      }
    }
    for (let i = 0; i < 46; i++) {
      const z = -3.92 + i * .171 + rand() * .126;
      const x = s*(3.826+lip(z));
      const h = 3.034 + .11*noise(z,s);
      const length = .16 + rand() ** 2 * (s < 0 ? .5 : .33);
      const r = .014 + .064 * length;
      face(0, [[x,h,z-r],[x,h,z+r],[x,h-length,z]], .83);
    }
  }
  // Inset panes and outer frames. Subpixel muntins are filtered in the shader.
  function window(x, y, z, w, h, side = false) {
    function part(m, u, v, r, dx, dy, dz, light) {
      if (side) box(m, x - r, y + v, z + u, dz, dy, dx, light);
      else box(m, x + u, y + v, z - r, dx, dy, dz, light);
    }
    part(3, 0, 0, 0, w + 0.24, h + 0.23, 0.17);
    part(4, 0, 0, 0.1, w, h, 0.064, 0.87 + rand() * 0.29);
    for (let s of [-1, 1]) part(2, s * (w / 2 + 0.024), 0, 0.12, 0.081, h + 0.14, 0.18);
    part(0, 0, h / 2 + 0.12, 0.11, w + 0.29, 0.112, 0.25, 0.68);
    part(0, 0, -h / 2 - 0.035, 0.15, w + 0.24, 0.095, 0.255, 0.74);
  }
  window(-1.74, 1.67, -3.232, 1.27, 1.3);
  window(1.82, 1.67, -3.232, 1.19, 1.27);
  window(0, 3.844, -3.18, 0.96, 0.85);
  window(-3.02, 1.69, -1.38, 1.43, 1.28, true);
  window(-3.02, 1.69, 1.34, 1.37, 1.28, true);
  box(3, 0, 1.44, -3.32, 1.27, 2.34, 0.22);
  box(2, 0, 1.45, -3.441, 1.02, 2.18, 0.055, 1.45);
  window(0, 2.011, -3.476, 0.65, 0.64);
  box(3, 0, 0.208, -3.89, 5.99, 0.33, 1.5);
  box(0, 0, 0.39, -3.92, 6.04, 0.094, 1.53, 0.65);
  for (let k = 0; k < 2; k++) {
    box(2, 0, 0.23 - k * 0.16, -4.87 - 0.33 * k, 1.68, 0.18, 0.32);
    box(0, 0, 0.32 - k * 0.16, -4.87 - 0.33 * k, 1.71, 0.07, 0.34, 0.82);
  }
  for (let s of [-1, 1]) {
    box(3, s * 2.67, 1.65, -3.875, 0.139, 2.89, 0.14);
    for (let u of [1.09, 1.87, 2.69]) box(3, u * s, 0.84, -4.54, 0.097, 0.94, 0.109);
    box(3, 1.89 * s, 1.23, -4.54, 1.744, 0.113, 0.132);
    box(0, 1.89 * s, 1.321, -4.54, 1.782, 0.094, 0.152, 0.83);
  }
  // Heavy eaves, individual rafters and small icicles under the snow.
  for (let i = 0; i < 10; i++) {
    const z = -3.76 + 0.823 * i;
    for (let side of [-1, 1]) box(3, 3.26 * side, 2.63, z, 0.73, 0.14, 0.106);
  }
  box(5, -1.48, 5.292, 0.93, 0.72, 2.44, 0.82);
  box(3, -1.48, 6.45, 0.93, 0.89, 0.18, 0.94);
  box(0, -1.48, 6.568, 0.93, 0.97, 0.105, 0.97, 0.75);
  // A lantern by the steps, and a short fence at the edge of the snow.
  function lantern(x, z) {
    box(3, x, 0.13, z, 0.094, 2.85, 0.094);
    box(3, x, 1.536, z, 0.29, 0.052, 0.29);
    box(4, x, 1.725, z, 0.217, 0.32, 0.217, 2.35);
    box(3, x, 1.932, z, 0.34, 0.087, 0.34);
    box(0, x, 2.014, z, 0.361, 0.098, 0.361, 0.74);
  }
  lantern(-5.96, 1.53);
  lantern(3.67, -5.68);
  for (let j = 0; j < 4; j++) {
    box(2, -4.19, 0.564, j * 1.57 - 5.14, 0.165, 1.57, 0.15);
    box(0, -4.19, 1.37, j * 1.57 - 5.14, 0.209, 0.117, 0.198, 0.86);
  }
  for (let h of [0.58, 1.06]) box(3, -4.19, h, -2.82, 0.11, 0.118, 4.77);
  box(0, -4.19, 1.17, -2.82, 0.127, 0.09, 4.79, 0.74);
  for (let i = 0; i < 7; i++) {
    let z = -1.05 + i * 0.31;
    for (let j = 0; j < 3; j++)
      box(2, -3.42 + rand() * 0.13, 0.17 + j * 0.245, z, 1, 0.24, 0.293, 0.45 + rand());
  }
  box(0, -3.39, 0.87, -0.132, 1.06, 0.156, 2.22, 0.68);
}

export const landVertex = `
layout(location=0) in vec3 xyz;
layout(location=1) in vec3 norm;
layout(location=2) in vec2 type;
out vec3 position,normal;
out vec2 material;
void main(){
    position=xyz;normal=norm;material=type;
    gl_Position=project(xyz);
}`;

export const winterLight = `
uniform sampler2D bounce;
vec3 auroraLight(vec3 p) {
    float u=(atan(p.x,p.z)-yaw)/SPAN+.5;
    return texture(bounce,vec2(u,.5)).rgb;
}
vec3 localCabin(vec3 p){
    vec3 q=(p-vec3(17.,1.34,37.))/.88;
    q.xz=mat2(.95534,-.29552,.29552,.95534)*q.xz;
    return q;
}
vec3 fire(vec3 p){
    vec3 q=localCabin(p);
    vec3 r=q;
    r.y-=1.65;
    vec3 porch = vec3(abs(r.x)-1.75,r.y,r.z+3.5);
    vec3 side = vec3(r.x+3.3,r.y,abs(r.z)-1.37);
    vec3 lamp=q-vec3(q.x<0.?-5.96:3.67,1.725,q.x<0.?1.53:-5.68);
    float amber=.64*exp(-.17*dot(porch,porch))+.68*exp(-.18*dot(side,side));
    amber+=.37*exp(-.23*dot(q-vec3(0.,3.7,-3.4),q-vec3(0.,3.7,-3.4)));
    amber+=(.78*exp(-.85*dot(lamp,lamp))+.146*exp(-.29*dot(lamp,lamp)))*(.93+.06*sin(time*5.5)+.08*sin(time*3.2));
    float roof = 1.-smoothstep(2.38,2.74,q.y);
    float under = max(roof, .31*bell((q.y-3.8)*2.)*bell(q.x*.77));
    return vec3(1.,.296,.058)*amber*under;
}
vec3 fog(vec3 c,vec3 p){
    float d=length(p*vec3(1.,flip,1.)-eye);
    float haze=1.-exp(-d*.00234);
    float mist=exp(-max(0.,p.y)*.253)*smoothstep(37.,194.,d);
    mist*=.78+.62*noise2(p.xz*.053+vec2(-time*.02,.31)).r;
    vec3 base=mix(vec3(.019,.044,.099),vec3(.087,.167,.219),mist);
    return mix(c,base,saturate(haze+mist*.56));
}`;
export const landFragment =
  winterLight +
  `
in vec3 position,normal;
in vec2 material;
float contact(vec3 q){
    // Shadows of the porch skirt, steps, fence rail and both lanterns.
    vec2 deck=max(abs(q.xz)-vec2(3.,4.67),0.);
    vec2 stepEdge=max(abs(q.xz)-vec2(.84,5.32),0.);
    float shade=.71*bell(length(deck)/.43)+.7*bell(length(stepEdge)/.31);
    vec2 post=q.xz+vec2(4.19,5.14);
    post.y-=1.57*clamp(round(post.y/1.57),0.,3.);
    shade+=.82*bell(length(post)/.265);
    shade+=.37*bell((q.x+4.19)/.43)*bell((q.z+2.82)/2.53);
    // Project the fence posts away from the lit side windows.
    float trail=-q.x-4.19;
    float penumbra=.065+.14*max(0.,trail);
    float slant=q.z+5.14+.44*trail;
    float bar=slant-1.57*clamp(round(slant/1.57),0.,3.);
    shade+=.52*bell(bar/penumbra)*smoothstep(0.,.09,trail)*(1.-smoothstep(.35,1.69,trail));
    vec2 lamp=q.xz-(q.x<0.?vec2(-5.96,1.53):vec2(3.67,-5.68));
    shade+=.9*bell(length(lamp)/.22);
    return 1.-min(.88,shade)*(1.-smoothstep(.12,.39,q.y));
}
void main(){
    vec3 p=position;
    if(p.y<0.)discard;
    vec3 n=normalize(normal);
    float val=material.y;
    float up=max(0.,n.y);
    float moon=clamp(dot(n,vec3(.69,.61,.34)),0.,1.);
    float sand=noise2(p.xz*89.+p.y*24.).x*(1.-smoothstep(6.,32.,length(p-eye)));
    float fogline=smoothstep(.0,.19,p.y);
    vec3 warm=fire(p);
    vec3 col;
    if(material.x<1.5){
        vec3 snow=vec3(.023,.049,.088)*(.3+up*.82)+moon*vec3(.117,.187,.23);
        snow+=vec3(.025,.043,.065)*noise2(p.xz*4.9).y+vec3(.022)*sand;
        snow+=warm*(.43+1.46*up);
        vec3 bounceColor=auroraLight(p);
        snow+=bounceColor*(.32+.35*moon)*up;
        snow*=.81+.19*smoothstep(.7,1.5,p.y);
        float high=smoothstep(3.4,5.2,p.y);
        float drifts=fractal(p.xz*vec2(4.5,8.6));
        snow*=1.+.128*drifts;
        snow+=vec3(.009,.014,.018)*noise2(p.xz*32.).x;
        vec2 shadow=p.xz-vec2(15.52,37.4);
        float chimney=bell((shadow.x+.62)/1.2)*bell(shadow.y/.63);
        snow*=1.-.51*high*chimney;
        // Rim light along convex snow and the drift on the roof.
        float rim=pow(1.-abs(dot(n,normalize(eye-p))),3.);
        snow+=(vec3(.045,.088,.161)+.48*bounceColor)*rim*(.45+.55*up);
        snow+=vec3(.045,.077,.106)*high;
        snow*=1.-.18*high*(1.-smoothstep(3.9,6.25,p.y));
        if(material.x<.5){
            if (abs(p.x-17.)<8. && abs(p.z-37.)<8. && p.y<1.7)
                snow*=contact(localCabin(p));
            col=snow*val*mix(.36,1.,fogline);
            vec2 tile=p.xz*23.;
            vec3 grain=texelFetch(randomMap,ivec2(floor(tile))&255,0).rgb;
            float glitter=grain.r;
            vec2 offset=fract(tile)-grain.gb*.59-.205;
            float weight=exp(-dot(offset,offset)*18.);
            float glint=weight*smoothstep(.962,1.,glitter)*(.71+.67*cos(43.*p.x+p.z+time*1.86));
            glint*=1.-smoothstep(.57,2.4,length(fwidth(tile)));
            col+=glint*smoothstep(0.,5.,16.-distance(eye,p))*val;
        }else{
            vec3 rock=vec3(.004,.008,.015)*(.67+moon+.7*sand)+.17*warm;
            float cap=val+.22*noise2(p.xz*6.).x+.36*noise2(p.xz*1.44).r;
            col=mix(rock,snow,smoothstep(.2,.49,cap))*mix(.48,1.,fogline);
        }
    }else if(material.x<3.5){
        vec3 q=localCabin(p);
        float planks=fract((q.y-.298)/.224);
        float bark=noise2(vec2(1.62*(p.x+p.z),p.y*53.)).x;
        float w=material.x<2.5?val*(.47+.69*planks*(2.-planks)+.32*bark):.21;
        float trim=1.-.39*smoothstep(2.01,2.57,q.y)*smoothstep(1.,3.,abs(q.x));
        col=(vec3(.025,.014,.017)+warm*vec3(.21,.126,.075))*w*trim;
        col+=max(n.y,0.)*vec3(.019,.024,.039);
    }else if(material.x<4.5){
        vec3 q=localCabin(p);
        // Sheer curtains at the outer jambs leave a bright centre in each pane.
        bool side=q.x< -3., attic=q.y>3., door=abs(q.x)<.8&&!attic;
        vec2 center=side ? vec2(q.z<0.?-1.38:1.34,1.69) :
                    attic ? vec2(0.,3.844) : door ? vec2(0.,2.011) :
                    vec2(q.x<0.?-1.74:1.82,1.67);
        vec2 pane=vec2(side?q.z:q.x,q.y)-center;
        float u=pane.x;
        float edge=smoothstep(.28,.59,abs(u)+.053*sin(q.y*5.2));
        float drape=1.-edge*(.49+.24*sin(38.*u));
        float light=.81+.31*sin(p.y*3.35+.4)+.041*sin(time*2.26+q.x)+.18*sand;
        col=mix(vec3(2.95,1.07,.23),vec3(2.12,.5,.07),edge)*val*light*drape;
        vec2 px=max(vec2(.001),fwidth(pane));
        vec2 hi=clamp((pane+.036)/px+.5,0.,1.);
        vec2 lo=clamp((pane-.036)/px+.5,0.,1.);
        vec2 glass=1.-(hi-lo);
        col=mix(vec3(.055,.018,.009),col,glass.x*glass.y);
        if(val>2.) col=vec3(5.1,2.21,.51)*light;
    }else if(material.x<5.5){
        float row=floor(p.y*6.);
        float stone=noise2(vec2(dot(p.xz,vec2(1.86,-2.04)),row)).r;
        float mortar=smoothstep(.04,.133,fract(p.y*6.));
        col=vec3(.024,.033,.049)*(.63+.37*mortar+.34*stone+.84*moon);
    }else{
        col=vec3(.016,.011,.013)+vec3(.117,.194,.261)*val*val;
        col+=warm*(.18+.83*val)+auroraLight(p)*.22*val;
    }
    frag=vec4(encodeLight(fog(max(col,vec3(.001)),p)),1.);
}`;
