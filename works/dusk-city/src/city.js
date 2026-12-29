import { Group, STEP, ROAD, BLOCKS, PI, random, scale } from './geometry.js';
import { StreetLight, signColor } from './art.js';
import { phase } from './traffic.js';

const iron = [0.094, 0.117, 0.162],
  black = [0.034, 0.045, 0.063],
  zinc = [0.37, 0.39, 0.435],
  cement = [0.29, 0.28, 0.27],
  ivory = [0.87, 0.83, 0.71],
  enamel = [0.13, 0.255, 0.287],
  hot = [1, 0.125, 0.036],
  frost = [0.24, 0.68, 1],
  gold = [1, 0.56, 0.23];
const walls = [
  [0.21, 0.26, 0.31],
  [0.07, 0.135, 0.21],
  [0.115, 0.124, 0.148],
  [0.31, 0.27, 0.255],
  [0.48, 0.435, 0.36],
  [0.165, 0.23, 0.24],
  [0.19, 0.16, 0.145],
  [0.29, 0.34, 0.37],
  [0.067, 0.085, 0.105],
];
const colors = [gold, hot, frost, ivory, [0.035, 1, 0.72], [1, 0.05, 0.27]];
const pick = (r, list) => list[Math.floor(r() * list.length)];
const HALF = STEP / 2,
  WIDTH = STEP - ROAD * 2;
const towerX = -32,
  towerZ = -256;

// A local facade coordinate system: u runs across the shop, v up, w out.
function face(g, x, z, angle) {
  const nx = Math.sin(angle),
    nz = Math.cos(angle);
  const pos = (u, y, w) => [x + nz * u + nx * w, y, z - nx * u + nz * w];
  return {
    pos,
    part(u, y, w, width, h, d, col, type = 0, id = 0, a = 0, b = 0, c = 0, rot = 0) {
      g.box(...pos(u, y, w), width, h, d, col, type, angle + rot, id, a, b, c);
    },
  };
}

function shop(g, lights, r, x, z, angle, len, height, main, corner) {
  const { pos, part } = face(g, x, z, angle);
  const count = len > 18 ? 2 : 1;
  // Keep the original bay count (and thus the seed sequence) when reserving
  // the last part of a corner lot for the return wall and its canopy.
  const inset = corner ? 1.8 : 0;
  const width = (len - inset) / count;
  if (corner) {
    const end = (len - inset) * 0.5 * corner;
    part(end, 2.25, 0.088, inset, 4.19, 0.39, iron, 10);
    part(end, 3.66, 0.306, 0.81, 0.096, 0.08, scale(gold, 0.69), 2);
    part(end, 0.42, 0.153, inset, 0.45, 0.52, cement);
  }
  for (let i = 0; i < count; i++) {
    const u = (i + 0.5 - count * 0.5) * width - corner * inset * 0.5,
      warm = r() < 0.73,
      id = 16 + Math.floor(r() * 16);
    const inside = warm ? [1, 0.52, 0.218] : [0.34, 0.67, 0.85],
      hue = signColor(id);
    part(u, 1.73, 0.114, width - 0.35, 3.1, 0.288, inside, 6, r() * 115);
    part(u, 3.68, 0.26, width - 0.1, 1.18, 0.71, black);
    part(u, 3.69, 0.644, Math.min(8.8, width - 0.4), 1.08, 0.09, hue, 3, id, 0, 1.4);
    part(u, 3.115, 0.76, width - 0.09, 0.19, 1.66, r() < 0.66 ? black : scale(hue, 0.52));
    part(u, 2.994, 1.06, width - 0.24, 0.056, 0.673, scale(inside, 1.15), 2);
    for (let sign of [-1, 1]) part(u + sign * (width * 0.5 - 0.213), 1.68, 0.276, 0.329, 3.18, 0.59, iron);
    // A recessed entrance interrupts each window display. Some restaurants
    // hang short fabric curtains under the canopy.
    const door = u + 0.21 * width * (id % 2 ? 1 : -1);
    part(door, 1.57, 0.312, 2.13, 2.784, 0.138, black);
    part(door, 1.6, 0.399, 1.976, 2.583, 0.055, scale(inside, 0.36), 6, id + 0.4);
    part(door, 1.55, 0.475, 0.081, 2.686, 0.097, iron);
    part(door, 1.39, 0.521, 0.375, 0.097, 0.103, zinc);
    part(door, 0.213, 0.644, 2.28, 0.104, 1.23, cement);
    if (id === 25 || id === 18 || id === 28 || id === 31 || id === 17) {
      for (let j = -2; j <= 2; j++)
        part(
          door + j * 0.537,
          2.45,
          1.28,
          0.512,
          1.18,
          0.064,
          id % 2 ? [0.062, 0.145, 0.232] : [0.53, 0.045, 0.013],
          12,
        );
    } else {
      part(u, 2.913, 0.219, width - 0.37, 0.34, 0.32, iron, 10);
    }
    if (id === 20 || id === 23 || id === 26) {
      for (let j = 0; j < 3; j++) {
        part(u + (j - 1) * width * 0.32, 2.705, 0.38, width * 0.236, 0.156, 0.083, scale(hue, 1.68), 2);
      }
    }
    if (r() < 0.3) {
      for (let j = -2; j <= 2; j++) {
        part(u + j * 0.81, 2.55, 1.33, 0.38, 0.616, 0.375, [1.78, 0.156, 0.042], 2);
        part(u + j * 0.81, 2.215, 1.33, 0.27, 0.068, 0.271, black);
        part(u + j * 0.81, 2.55, 1.33, 0.39, 0.133, 0.388, [0.52, 0.021, 0.01], 2);
      }
    }
    const [lx, , lz] = pos(u, 0, 1.8);
    lights.pool(lx, lz, inside, width * 0.83, 0.48, 1.12, angle);
    lights.pool(lx, lz, hue, width * 0.74, 0.39, 1.07, angle);
  }
  const chance = main ? 0.93 : 0.38;
  if (r() < chance) {
    // Distinguish the two facing café signs along the eastern row of shops.
    const tile = Math.floor(r() * 16);
    const id = tile === 14 && z > 0 ? 5 : tile,
      hc = signColor(id),
      side = r() < 0.5 ? -1 : 1;
    const h = Math.min(5 + r() * 5.8, height - 4.6, id === 5 ? 5.61 : Infinity),
      aspect = 0.205 + r() * 0.127,
      w = h * (id === 5 ? 0.47 : aspect),
      u = (len * 0.5 - 1.3) * side;
    const clearance = id === 5 ? 0.98 : 5;
    const v = h * 0.5 + 4.53 + r() * Math.max(0, Math.min(clearance, height - h - 4.53));
    for (let j of [-0.38, 0.38]) part(u, v + h * j, 1.02, 0.12, 0.13, 2.13, iron);
    part(u, v, w * 0.5 + 0.63, 0.46, h + 0.21, w + 0.16, iron);
    part(u, v, w * 0.5 + 0.63, w, h, 0.51, hc, 3, id, 1, 2.8, 0, PI * 0.5);
    part(u, v, w + 0.734, 0.214, h, 0.116, scale(hc, 0.49), 2);
    const [lx, , lz] = pos(u, 0, w + 1);
    lights.pool(lx, lz, hc, 10, 0.63);
    g.halo(...pos(u, v, w + 1), 5, hc, 0.09);
  }
  if (r() < 0.44 && height > 15 && len > 12) {
    const wide = Math.min(len - 3, 5 + r() * 8),
      high = Math.min(height - 6.25, wide * (0.72 + r() * 0.68));
    let mid = height - high * 0.5 - 0.8;
    part(0, mid, 0.38, wide + 0.4, high + 0.55, 0.82, black);
    part(0, mid, 0.83, wide, high, 0.11, ivory, 3, 40 + Math.floor(8 * r()), 0, 1.2);
    for (let i = -1; i <= 1; i++) part(i * wide * 0.35, mid + high * 0.5 + 0.22, 1.08, 0.62, 0.12, 0.83, iron);
  } else if (r() < 0.68) {
    // Offset balconies, sun shades, and condenser boxes.
    const count = Math.min(8, Math.floor((height - 4.44) / 3.35));
    const span = len * (0.5 + r() * 0.41),
      off = r() * (len - span - 1) - (len - span - 1) * 0.5;
    const balconies = r() < 0.51;
    for (let i = 0; i < count; i++) {
      const y = i * 3.35 + 4.76;
      part(off, y, 0.416, span, 0.156, 0.87, zinc);
      if (balconies) {
        part(off, y + 0.48, 0.85, span, 0.84, 0.098, enamel, 10);
        part(off, y + 0.95, 0.85, span, 0.07, 0.11, iron);
      } else if (r() < 0.7) {
        part(off - span * 0.38, y + 0.48, 0.356, 1.26, 0.819, 0.58, zinc, 7);
      }
    }
  }
}

function roof(g, r, x, z, w, d, y, level, accent, sx, sz) {
  const near = level === 2;
  const lip = 0.22 + r() * 0.43;
  g.box(x, y + 0.14, z, w + 0.37, 0.31, d + 0.37, zinc);
  if (near || y > 55) {
    for (let s of [-1, 1]) {
      g.box(x, y + 0.45, z + s * (d * 0.5 - 0.08), w, lip, 0.21, iron);
      g.box(x + s * (w * 0.5 - 0.08), y + 0.45, z, 0.21, lip, d, iron);
    }
  }
  const rw = w * (0.25 + r() * 0.25),
    rd = d * (0.22 + r() * 0.24),
    h = 1.9 + r() * 3.18;
  const ax = x + (w - rw) * (0.5 - r()) * 0.65,
    az = z + (d - rd) * (0.5 - r()) * 0.76;
  g.box(ax, y + 0.25 + h / 2, az, rw, h, rd, pick(r, walls), 10);
  g.box(ax, y + h + 0.35, az, rw + 0.23, 0.24, rd + 0.23, zinc);
  if (level > 0) {
    const count = 1 + Math.floor(r() * 4);
    for (let j = 0; j < count; j++) {
      const off = (0.5 - (j + 0.5) / count) * Math.min(w - 2, 11);
      g.box(x + off, y + 0.86, z + d * 0.32, Math.min((w - 2) / count - 0.1, 2.48), 1.12, 2.3, zinc, 7);
    }
    if (r() < 0.48 && w > 10) {
      const u = x + w * 0.38;
      for (let i = 0; i < 2; i++) g.box(u - i * 0.42, y + 0.5, z, 0.24, 0.3, d * 0.81, iron);
    }
  }
  if (r() < 0.48 || y > 65) {
    const aerial = r() * 8 + (y > 55 ? 6.2 : 3.2);
    const height = Math.max(Math.abs(x), Math.abs(z)) < 28 ? aerial * .41 : aerial,
      py = y + h;
    g.box(ax, py + height / 2, az, 0.144, height, 0.144, iron);
    g.box(ax, py + height * 0.21, az, 0.396, height * 0.44, 0.396, zinc);
    if (level > 0) {
      for (let i = 0; i < 3; i++)
        g.box(ax, py + height * (0.56 + i * 0.158), az, 1.8 - i * 0.41, 0.084, 0.093, iron);
    }
    if (y > 40) {
      g.box(ax, py + height, az, 0.37, 0.46, 0.37, [5, 0.021, 0.009], 8, 0, y);
      g.halo(ax, py + height + 0.26, az, 2.9, hot, 1.4, 0, 3, y);
    }
  }
  if (y > 48 && r() < 0.509) {
    const glow = scale(accent, 1.06);
    g.box(x, y - 0.43, z, w + 0.12, 0.32, d + 0.12, glow, 2);
    if (r() < 0.72) {
      g.box(x, y - 1.03, z, w + 0.093, 0.1, d + 0.093, glow, 2);
    }
  }
  if (level > 0 && r() < 0.271) {
    const side = sx && (!sz || d > w * 1.24);
    const yaw = side ? sx * PI / 2 : sz < 0 ? PI : 0;
    const span = side ? d : w, edge = (side ? w : d) * 0.47;
    const { pos, part } = face(g, x, z, yaw);
    const h = Math.min(3.36, span * 0.18);
    const mark = r();
    // Keep the central crossing's original signs. The outer districts draw
    // from a wider set of names, excluding the parking tile at index 56.
    const id = Math.abs(x) < 60 && Math.abs(z) < 60 ? 48 + Math.floor(mark * 8)
      : 48 + Math.floor(mark * 15) + Number(mark >= 8 / 15);
    part(0, y + h * 0.5 + 0.62, edge, span * 0.78, h, 0.33, accent, 3, id, 0, 1.56);
    part(0, y + h * 0.5 + 0.62, edge - 0.19, span * 0.791, h + 0.078, 0.072, iron, 10);
    for (const u of [-0.34, 0, 0.34]) {
      part(u * span, y + 0.53, edge, 0.132, 0.97, 0.14, iron);
      g.beam(pos(u * span, y + 0.23, edge - 2), pos(u * span, y + h + 0.42, edge - 0.23), 0.12, iron);
    }
  }
}

function building(g, lights, r, x, z, w, d, h, sx, sz, level) {
  let style = Math.floor(r() * 6),
    color = pick(r, walls),
    accent = pick(r, colors);
  const seed = r() * 2000;
  const central = Math.abs(x) < 50;
  const rows = 3.35,
    bay = 1.42 + r() * 1.53;
  if (h > 46) {
    style = pick(r, [1, 2, 4, 5]);
    color = pick(r, [walls[0], walls[1], walls[5], walls[8]]);
  }
  const setback = h > 37 && r() < 0.69 ? Math.round((h * 0.66) / rows) * rows + 1.1 : h;
  const deck = level > 0 ? 4.46 : 0;
  function shaft(yy, high) {
    g.box(x, yy + high * 0.5, z, w, high, d, color, 1, 0, seed, style, bay, rows);
    // Secondary piers break up large spans without adding geometry per window.
    if (high > 31 && level > 0 && (style === 1 || style === 5 || style === 4)) {
      for (const side of [-1, 1]) {
        for (let j = -1; j <= 1; j += 2) {
          g.box(
            x + j * w * 0.269,
            yy + high * 0.5,
            z + side * (d * 0.5 + 0.097),
            0.31,
            high,
            0.326,
            style === 1 ? enamel : zinc,
          );
          g.box(
            x + side * (w * 0.5 + 0.097),
            yy + high * 0.5,
            z + j * d * 0.269,
            0.321,
            high,
            0.31,
            style === 1 ? enamel : zinc,
          );
        }
      }
    }
    if (high > 56 && (style === 2 || style === 1)) {
      for (let y = yy + 13.1; y < yy + high - 1; y += 13.4) {
        g.box(x, y, z, w + 0.18, 0.268, d + 0.18, iron, 10);
      }
    }
    if (high > 26 && r() < 0.46) {
      const start = yy + high * 0.17,
        end = yy + high + 0.1;
      const led = r() < 0.45,
        col = led ? scale(accent, 0.87) : zinc;
      for (let a of [-1, 1])
        for (let b of [-1, 1]) {
          g.box(
            x + a * (w * 0.5 - 0.16),
            (start + end) * 0.5,
            z + b * (d * 0.5 - 0.14),
            0.45,
            end - start,
            0.45,
            col,
            led ? 2 : 0,
          );
        }
    }
  }
  shaft(deck, setback - deck);
  if (level > 0) {
    g.box(x, 2.25, z, w - 0.14, 4.5, d - 0.14, iron);
    g.box(x, 4.42, z, w + 0.49, 0.32, d + 0.49, color);
  }
  if (level === 2) {
    if (sx) shop(g, lights, r, x + sx * w * 0.5, z, PI * 0.5 * sx, d, setback, central, -sx * sz);
    if (sz) shop(g, lights, r, x, z + sz * d * 0.5, sz > 0 ? 0 : PI, w, setback, central, sx * sz);
  }
  if (setback < h) {
    g.box(x, setback, z, w + 0.32, 0.54, d + 0.32, zinc);
    w *= 0.68 + r() * 0.237;
    d *= 0.67 + r() * 0.248;
    shaft(setback, h - setback);
  }
  if (h > 57 && seed % 4 < 1.41) {
    const count = 2 + Math.floor(seed % 3);
    for (let j = 0; j < count; j++) {
      w *= 0.796;
      d *= 0.796;
      const crown = 3.35 * (1 + Math.floor(seed % 2));
      g.box(x, h + crown * 0.5, z, w, crown, d, color, 1, 0, seed, 2, bay, 3.35);
      g.box(x, h + crown - 0.14, z, w + 0.184, 0.28, d + 0.18, scale(accent, 0.7), seed % 5 > 1.68 ? 2 : 0);
      h += crown;
    }
  }
  roof(g, r, x, z, w, d, h, level, accent, sx, sz);
}

function block(g, lights, r, cx, cz, level) {
  const detailed = level === 2;
  if (level > 0) g.box(cx, 0.098, cz, WIDTH, 0.196, WIDTH, [0.23, 0.245, 0.26], 4);
  const midX = Math.abs(cx) < 37,
    midZ = Math.abs(cz) < 37;
  const n = midZ && detailed ? 3 : 2,
    m = midX && detailed ? 3 : 2;
  const gap = STEP - 25.4;
  const cuts = (length, cells) =>
    Array.from(
      { length: cells + 1 },
      (_, i) =>
        -length * 0.5 + (length * i) / cells + (i && i !== cells ? (((r() - 0.5) * length) / cells) * 0.39 : 0),
    );
  let X = cuts(gap, n),
    Z = cuts(gap, m);
  if (cx === -36 && cz === -252) {
    tower(g, lights);
    return;
  }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const x = cx + (X[i] + X[i + 1]) * 0.5,
        z = cz + (Z[j] + Z[j + 1]) * 0.5,
        w = X[i + 1] - X[i] - 0.6 - r() * 1.8,
        d = Z[j + 1] - Z[j] - 0.6 - r() * 2.08;
      const sx = i === 0 ? -1 : i === n - 1 ? 1 : 0,
        sz = j === 0 ? -1 : j === m - 1 ? 1 : 0;
      const roll = r(),
        density = Math.exp(-Math.hypot(x - 65, z + 147) / 394);
      let stories = 3 + Math.floor(roll ** 2 * (6 + 35 * density));
      if (midX || midZ) stories = 3 + Math.floor(roll ** 2 * 10);
      if (Math.abs(x) < 37 && (Math.abs(z) < 185 || z < 0)) {
        stories = 3 + Math.floor(roll ** 2 * 5);
        if (x < 0 && z < -106) stories = Math.min(stories, 5);
        if (x > 0 && z < -160) stories += Math.floor(roll * 7);
      }
      if (Math.abs(z) < 27 && Math.abs(x) < 110) stories = 3 + Math.floor(roll ** 2 * 5);
      if (x > 32 && x < 67 && z < -84 && z > -158) stories = 12 + Math.floor(roll * 12);
      if (x > 30 && x < 69 && z < -158 && z > -204) stories = 30 + Math.floor(roll * 18);
      if (x < -32 && x > -68 && z < -127 && z > -61) stories = 12 + Math.floor(roll * 12);
      building(g, lights, r, x, z, w, d, 4.46 + 3.35 * stories, sx, sz, level);
    }
}

function tower(g, lights) {
  // Treat the landmark as one piece at every viewing distance.
  g.landmark = [towerX, 72, towerZ, 31, 73];
  const x = towerX,
    z = towerZ;
  const orange = [1.96, 0.205, 0.024],
    cream = [2.03, 1.16, 0.63];
  const lamp = (x, y, z, r) => {
    g.box(x, y, z, 0.77, 0.8, 0.77, [6, 0.005, 0.001], 8, 0, 1);
    g.halo(x, y, z, r, [1, 0.008, 0.001], 3.7, 0, 3, 1);
  };
  const frame = (h) => (h % 30 > 19 ? cream : orange);
  // Square lattice with splayed legs, two observation decks and a beacon.
  const heights = [0.3, 10, 20, 29, 37, 44, 51, 58, 65, 72, 79, 86, 93, 100, 107, 114, 121];
  function rad(h) {
    return 1.42 + 17 * (1 - h / 143) ** 3;
  }
  for (const s of [-1, 1])
    for (const t of [-1, 1]) {
      const px = x + s * rad(1), pz = z + t * rad(1);
      g.box(px, 0.8, pz, 4.4, 1.4, 4.4, zinc);
      g.box(px, 1.54, pz, 3.1, 0.17, 3.1, orange, 2);
      lights.pool(px, pz, orange, 17, 0.58);
    }
  // Elevator shaft and service stairs behind the trusses.
  g.box(x, 48, z, 2.26, 96, 2.26, iron, 10);
  for (let y = 4; y < 96; y += 7)
    g.box(x, y, z, 2.37, 0.24, 2.37, scale(orange, 0.58), 2);
  let last = heights[0];
  for (let i = 1; i < heights.length; i++) {
    const h = heights[i],
      a = rad(last),
      b = rad(h),
      color = frame(h - 1);
    for (let s of [-1, 1])
      for (let t of [-1, 1]) {
        const p = [x + a * s, last, z + a * t],
          q = [x + b * s, h, z + b * t];
        g.beam(p, q, 0.38 + a * 0.083, color, 13);
        g.beam(q, [x - b * t, h, z + b * s], 0.19 + b * 0.026, color, 13);
        g.beam(p, [x - b * s, h, z + b * t], 0.169 + a * 0.013, color, 13);
        g.beam(p, [x + b * s, h, z - b * t], 0.165 + a * 0.013, color, 13);
        if (h === 72 || h === 107) lamp(q[0], h + 0.29, q[2], 3.5);
      }
    last = h;
  }
  for (const [y, w] of [
    [52, 16],
    [96, 9],
  ]) {
    g.box(x, y, z, w, 5, w, black);
    g.box(x, y - 0.14, z, w + 0.2, 2.81, w + 0.2, enamel, 1, 0, 573, 2, 1.32, 2.81);
    for (const d of [-2.5, 2.5]) {
      g.box(x, y + d, z, w + 0.72, 0.64, w + 0.72, iron);
      for (const s of [-1, 1]) {
        const r = (w * 0.5 + 0.36) * s;
        g.box(x, y + d, z + r, w + 0.81, 0.32, 0.12, cream, 2);
        g.box(x + r, y + d, z, 0.12, 0.32, w + 0.81, cream, 2);
      }
    }
    g.box(x, y + 2.93, z, w - 1.8, 0.26, w - 1.8, zinc);
    g.box(x, y + 3.14, z, w - 3.1, 0.21, w - 3.1, iron, 10);
    g.box(x, y - 1.69, z, w + 0.36, 0.14, w + 0.36, orange, 2);
    g.halo(x, y, z, 22, orange, 0.28);
  }
  g.box(x, 120.98, z, 3.94, 0.64, 3.94, iron);
  for (let i = 0; i < 7; i++) {
    const width = 1.51 - i * 0.144;
    g.box(x, 122 + i * 3.25, z, width, 3.29, width, i % 2 ? cream : orange, 13);
  }
  lamp(x, 143.39, z, 7);
}

function intersection(g, lights, r, i, j) {
  const x = i * STEP,
    z = j * STEP;
  const near = Math.abs(i) + Math.abs(j) <= 1;
  for (let k = 0; k < 4; k++) {
    const a = k * PI * 0.5,
      { pos, part } = face(g, x, z, a),
      code = phase(i, j, k % 2);
    // Horizontal signal heads above the near side of a zebra crossing.
    const u = -9.77,
      v = 6.23,
      w = 10.22;
    part(u, v * 0.5, w, 0.256, v, 0.256, iron, 15);
    part(u, 0.72, w, 0.391, 1.39, 0.391, black, 15);
    part(u, 0.25, w, 0.515, 0.21, 0.515, iron, 15);
    part(u, 1.42, w, 0.412, 0.072, 0.412, zinc, 15);
    g.beam(pos(u, v - 0.18, w), pos(-3.83, v - 0.18, w), 0.161, iron, 15);
    g.beam(pos(u, v - 1.39, w), pos(-7.34, v - 0.18, w), 0.088, iron, 15);
    if (near) {
      // Cast mounting bands, a maintenance hatch and a pedestrian push button.
      for (const y of [0.385, 0.483, 1.31, 1.5, 2.98, 3.28, 4.85, 6.016, 6.219]) {
        const size = y < 1.4 ? 0.42 : 0.293;
        part(u, y, w, size, 0.056, size, y < 1.4 ? iron : zinc, 15);
      }
      part(u, 0.875, w + 0.19, 0.187, 0.543, 0.048, iron);
      part(u, 0.875, w + 0.216, 0.15, 0.462, 0.022, black, 10);
      part(u + 0.194, 1.131, w + 0.016, 0.176, 0.303, 0.188, yellowPaint);
      part(u + 0.212, 1.165, w + 0.116, 0.107, 0.124, 0.035, black);
      part(u + 0.212, 1.166, w + 0.138, 0.061, 0.064, 0.022, hot, 2);
      for (const t of [-1, 1]) {
        part(u + 0.073 * t, 1.51, w + 0.121, 0.039, 0.039, 0.053, iron);
        part(-4.33 + 0.803 * t, v - 0.15, w + 0.17, 0.095, 0.374, 0.3, zinc);
      }
    }
    part(-4.33, v - 0.53, w + 0.144, 2.31, 0.91, 0.32, black);
    part(-4.33, v - 0.53, w + 0.259, 2.22, 0.825, 0.271, enamel);
    for (const end of [-1, 1]) {
      part(-4.33 + 1.087 * end, v - 0.53, w + 0.398, 0.034, 0.813, 0.04, zinc);
      part(-4.33, v - 0.53 + 0.4 * end, w + 0.398, 2.17, 0.033, 0.04, zinc);
    }
    part(-4.33, v - 0.53, w - 0.057, 2.17, 0.781, 0.135, iron, 10);
    for (let side of [-1, 1]) part(-4.33 + 0.82 * side, v - 0.313, w - 0.125, 0.143, 1, 0.132, zinc);
    const [tx, , tz] = pos(-4.33, 0, w);
    lights.pool(tx, tz, [0.55, 0.39, 0.24], 7, 0.14);
    for (let n = 0; n < 3; n++) {
      const sx = -5.011 + n * 0.681;
      part(sx, v - 0.53, w + 0.45, 0.594, 0.61, 0.166, black, 5, code, n);
      part(sx, v - 0.203, w + 0.59, 0.64, 0.059, 0.47, iron);
      for (const edge of [-1, 1]) part(sx + edge * 0.298, v - 0.282, w + 0.59, 0.035, 0.142, 0.44, black);
      g.halo(...pos(sx, v - 0.53, w + 0.565), 2.68, ivory, 1.7, a, 2, code + n * 100);
    }
    part(-7.69, v - 0.72, w + 0.151, 2.49, 0.82, 0.128, ivory, 3, 32 + Math.floor(r() * 8), 0, 0.482);
    part(-7.69, v - 0.72, w + 0.037, 2.45, 0.766, 0.109, iron);
    for (let end of [-1, 1]) part(-7.69 + 0.874 * end, v - 0.617, w - 0.087, 0.068, 0.943, 0.117, zinc);
    part(-9.37, 3.12, w - 0.09, 0.522, 1.18, 0.314, black, 11, code);
    for (let y of [3.12, 3.72]) part(-9.37, y, w + 0.113, 0.56, 0.038, 0.244, iron);
    part(-9.552, 3.18, w - 0.09, 0.43, 0.13, 0.24, iron);
    if (r() < 0.6) part(u, 4.07, w, 0.272, 0.151, 0.272, yellowPaint, 15);
    // Foundry bollards at curb cuts.
    for (let off of [-10.1, -11.42, -12.74]) {
      part(-9.59, 0.63, off, 0.144, 0.96, 0.144, black, 15);
      part(-9.59, 1.03, off, 0.156, 0.077, 0.156, ivory, 15);
      if (near) {
        part(-9.59, 0.261, off, 0.211, 0.129, 0.211, iron, 15);
        part(-9.59, 0.916, off, 0.151, 0.037, 0.151, yellowPaint, 15);
        part(-9.59, 1.096, off, 0.168, 0.058, 0.168, iron, 15);
      }
    }
  }
}
const yellowPaint = [0.96, 0.43, 0.04];

function lamp(g, lights, { part, pos }, u, r) {
  const cool = r() < 0.207;
  const tint = cool ? [0.396, 0.722, 1] : [1, 0.496, 0.174];
  part(u, 3.74, 0.04, 0.165, 7.4, 0.165, iron, 15);
  part(u, 0.913, 0.04, 0.307, 1.54, 0.307, black, 15);
  part(u, 5.27, 0.04, 0.206, 0.43, 0.206, zinc, 15);
  g.beam(pos(u, 6.53, 0.04), pos(u, 7.64, 1.24), 0.149, iron);
  part(u, 7.64, 1.81, 0.156, 0.156, 1.24, iron);
  part(u, 7.57, 2.65, 0.49, 0.19, 1.44, black);
  part(u, 7.431, 2.69, 0.442, 0.099, 1.3, scale(tint, 6), 2);
  const p = pos(u, 7.27, 2.69);
  g.halo(...p, 4.9, tint, 1.44);
  g.halo(...p, 9, tint, 0.112);
  lights.pool(p[0], p[2], tint, 13.5, 0.714);
}

function sidewalk(g, lights, r, cx, cz, side, detailed, utility) {
  let ang = side * PI * 0.5,
    dx = Math.sin(ang),
    dz = Math.cos(ang);
  const f = face(g, cx + dx * (WIDTH * 0.5 - 0.7), cz + dz * (WIDTH * 0.5 - 0.7), ang);
  const { pos, part } = f;
  for (let u of [-13, 13]) {
    if (cz === HALF && Math.abs(cx) === HALF) {
      if (u < 0) u = -16.6;
      if (cx < 0 && side === 1 && u > 0) u = 6.6;
      if (cx > 0 && side === 3 && u < 0) u = -18.1;
    }
    lamp(g, lights, f, u, r);
  }
  part(0, 0.16, 0.65, WIDTH, 0.176, 0.199, zinc);
  if (!detailed) return;
  part(0, 0.207, -1.5, WIDTH - 4, 0.034, 0.314, [0.73, 0.43, 0.081], 16);
  // Guardrails, service cabinets, parking signs, vending machines.
  const u = r() * 14 - 7;
  part(u, 0.32, -0.68, 0.894, 0.229, 0.682, cement);
  part(u, 0.95, -0.68, 0.78, 1.06, 0.54, iron);
  part(u, 1.51, -0.68, 0.858, 0.071, 0.633, zinc);
  part(u, 0.956, -0.401, 0.702, 0.968, 0.033, enamel);
  part(u + 0.278, 0.997, -0.373, 0.046, 0.184, 0.047, zinc);
  part(u - 0.141, 1.298, -0.382, 0.21, 0.082, 0.024, ivory);
  for (const s of [-1, 1]) part(u + 0.392 * s, 0.738, -0.68, 0.024, 0.39, 0.31, zinc, 10);
  for (let sign of [-1, 1]) {
    part(sign * 16, 0.922, 0.099, 10, 0.092, 0.111, iron);
    part(sign * 16, 0.55, 0.099, 10, 0.083, 0.105, iron);
    for (let j = -2; j <= 2; j++) part(sign * 16 + j * 2.47, 0.581, 0.099, 0.092, 0.82, 0.106, iron);
  }
  if (r() < 0.62) {
    part(4, 1.8, -0.28, 0.099, 3.34, 0.11, zinc);
    part(4, 3.12, -0.28, 0.762, 0.92, 0.19, ivory, 3, 56, 1, 0.99, 0, PI / 2);
    part(-6, 1.24, -2.48, 1.31, 2.17, 0.862, [0.66, 0.042, 0.038]);
    part(-6, 1.688, -2.028, 1.23, 0.972, 0.076, ivory, 6, r() * 13);
    part(-6, 0.65, -2.025, 0.84, 0.286, 0.074, iron);
    part(-5.613, 1.015, -2, 0.346, 0.186, 0.069, ivory, 2);
  }
  if ((side === 1 && cx < 0 && cx > -140) || (side === 2 && r() < 0.7 && Math.abs(cx) > 40)) {
    // Keep every conductor above the café blade on the main avenue.
    const avenue = side === 1 && cx === -HALF;
    const lift = avenue ? 5.47 : side === 1 ? 4.48 : 0;
    const lowerArm = avenue ? 10.14 : 8.72;
    const shift = side === 1 ? -1.4 : 0;
    for (const j of [-1, 1]) {
      const u = j * 18 + shift;
      part(u, 5.802 + lift / 2, -0.771, 0.245, 11.44 + lift, 0.248, cement);
      part(u, 10.72 + lift, -0.771, 0.117, 0.162, 2.56, iron);
      part(u, lowerArm + lift, -0.771, 0.12, 0.16, 1.69, iron);
      for (let n = -1; n <= 1; n++) part(u, 10.91 + lift, -0.771 + n, 0.16, 0.33, 0.162, zinc);
      part(u, 7.62 + lift, -0.3, 0.51, 1.26, 0.51, zinc);
    }
    utility.set([cx, cz, side].join(), {
      cx, cz, side, lowerArm,
      pos: (u, y, w) => pos(u + shift, y + lift, w),
    });
  }
}

// The next span can cross a district boundary or a block with no poles.
// Resolve both endpoints from the actual pole layout before drawing it.
function cables(utility, add) {
  for (const { cx, cz, side, pos, lowerArm } of utility.values()) {
    const next = side === 1 ? [cx, cz - STEP, side] : [cx - STEP, cz, side];
    for (const j of [-1, 1]) {
      if (j > 0 && !utility.has(next.join())) continue;
      const g = new Group();
      for (let n = -1; n <= 2; n++) {
        let prev;
        for (let k = 0; k <= 7; k++) {
          const t = k / 7;
          const p = pos(j * 18 + 36 * t, (n === 2 ? lowerArm + 0.09 : 11.01) - (1 - t) * t * (n + 5.9),
            -0.771 + (n === 2 ? 0.51 : n));
          if (prev) g.beam(prev, p, n === 2 ? 0.078 : 0.048, black, 14);
          prev = p;
        }
      }
      const [x, , z] = pos(j * 18 + 18, 0, -0.771);
      add(g, x, z, 19, 12);
    }
  }
}

function trees(g, cx, cz, a, seed) {
  const r = random(seed + cx * 31 + cz * 522 + a * 1472);
  const ang = a * PI * 0.5;
  const { pos, part } = face(
    g,
    cx + Math.sin(ang) * (WIDTH * 0.5 - 0.97),
    cz + Math.cos(ang) * (WIDTH * 0.5 - 0.97),
    ang,
  );
  const bark = [0.113, 0.091, 0.074];
  const leaf = (p, w, h, shade) => {
    g.leaves.push(...p, r() * 0.94 - 0.47, w, h, 1, 0, ...shade, Math.floor(r() * 16), r() * 90, 0, 0, 0);
  };
  for (let side of [-1, 1]) {
    let u = side * (7 + r() * 14);
    // Group the trees between the first intersection's shop windows.
    if (Math.abs(cx) === HALF && Math.abs(cz) === HALF && side > 0) {
      if (cx < 0 && cz > 0 && a === 1) u = 4.3;
      if (cx < 0 && cz < 0 && a === 0) u = 10.7;
      if (cx > 0 && cz < 0 && a === 3) u = 6.2;
    }
    if (cx === HALF && cz === -HALF && side < 0 && a === 0) u = -9;
    const near = Math.abs(cx) < 37 || Math.abs(cz) < 37;
    if (r() < (near ? 0.17 : 0.52)) continue;
    const tall = 2.42 + 1.46 * r(),
      spread = 0.81 + 0.27 * r();
    const tone = pick(r, [
      [0.129, 0.258, 0.138],
      [0.133, 0.215, 0.097],
      [0.194, 0.331, 0.147],
      [0.396, 0.263, 0.094],
    ]);
    part(u, 0.256, -0.12, 2.69, 0.24, 1.27, cement);
    part(u, 0.384, -0.12, 2.47, 0.04, 1.08, black);
    const start = pos(u, 0.34, -0.11),
      joint = pos(u + 0.091, tall * 0.73, -0.12);
    g.beam(start, joint, 0.172, bark);
    for (let j = 0; j < 5; j++) {
      const angle = j * 2.4 + r() * 0.68;
      const dist = j === 4 ? 0.09 : (0.74 + r() * 0.49) * spread;
      const h = tall + 1.034 - (j === 4 ? -0.67 : r() * 0.93);
      const tip = pos(u + Math.sin(angle) * dist, h, -0.14 + Math.cos(angle) * dist);
      g.beam(joint, tip, 0.083, bark);
      const w = (2 + r() * 0.92) * spread;
      leaf(tip, w, w * 0.928, tone);
    }
    for (let j = 0; j < 4; j++) leaf(pos(u + j * 0.61 - 0.94, 0.61, -0.137), 1.215, 0.844, scale(tone, 0.7));
  }
}

export function city(seed, lights = new StreetLight()) {
  const chunks = [], utility = new Map();
  function add(g, x, z, r, top) {
    chunks.push({ g: g.finish(), x, z, r, top });
  }
  for (let i = -BLOCKS; i < BLOCKS; i++)
    for (let j = -BLOCKS; j < BLOCKS; j++) {
      const x = i * STEP + HALF,
        z = j * STEP + HALF,
        r = random(seed * 5491 + i * 17239 + j * 574927);
      const distance = Math.hypot(x, z);
      const level = distance < 258 || (Math.abs(x) < 120 && Math.abs(z) < 328) ? 2 : distance < 430 ? 1 : 0;
      const g = new Group();
      block(g, lights, r, x, z, level);
      add(g, x, z, 40, 171);
      if (level > 0) {
        const street = new Group();
        for (let a = 0; a < 4; a++) sidewalk(street, lights, r, x, z, a, level === 2, utility);
        for (let a = 0; a < 4; a++) trees(street, x, z, a, seed);
        add(street, x, z, 52, 12);
      }
      if (Math.hypot(x - HALF, z - HALF) < 350) {
        const junction = new Group();
        intersection(junction, lights, r, i, j);
        add(junction, i * STEP, j * STEP, 16, 7);
      }
    }
  cables(utility, add);
  // Distant high-rise districts. Packed by strip to keep the draw count low.
  const r = random(seed + 41);
  for (let i = -13; i <= 13; i++) {
    const g = new Group();
    for (let j = -13; j <= 13; j++) {
      if (Math.max(Math.abs(i), Math.abs(j)) < 7) continue;
      for (let n = 0; n < 5; n++) {
        const x = (i + r() - 0.5) * 76,
          z = (j + r() - 0.5) * 76;
        const h = 16 + r() ** 2 * 124 + 29 * Math.cos(i * 0.7) ** 2 + 74 * (r() < 0.047);
        g.box(x, h * 0.5, z, 17 + r() * 21, h, 17 + r() * 19, pick(r, walls), 1, 0, r() * 18, 2, 2.3, 3.56);
        if (r() < 0.4) {
          g.box(x, h + 5, z, 11, 12, 11, iron);
          if (h > 115) {
            g.box(x, h + 16, z, 5, 10, 5, iron);
            g.box(x, h + 28, z, 0.93, 16, 0.93, iron);
            g.box(x, h + 36, z, 1.64, 1.64, 1.64, hot, 2);
          }
        }
      }
    }
    add(g, i * 76, 0, 1070, 230);
  }
  return { chunks, lights: lights.c.canvas };
}
