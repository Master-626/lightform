import {
  c,
  grad,
  vg,
  rad,
  glow,
  rect,
  line,
  poly,
  path,
  oval,
  sparkle,
  text,
  clamp,
  seed,
  PI,
  sin,
  cos,
  max,
  min,
  abs,
  pow,
  floor,
  wrap,
} from './draw.js';
import { runner } from './runner.js';
const ink = '#0e0d30',
  aqua = '#5fffff';
const wide = new Image(),
  tall = new Image();
wide.src = 'assets/horizon.webp';
tall.src = 'assets/skyline.webp';
const rand = seed(60432);
const ash = Array.from({ length: 95 }, () => [rand(), rand(), rand(), rand()]);
const pieces = Array.from({ length: 92 }, () => [rand(), rand(), rand(), rand(), rand(), rand(), rand()]);
const cracks = [];
for (let j = 0; j < 13; j++) {
  const a = ((j + rand() * 0.56) * PI * 2) / 13,
    dx = cos(a),
    dz = sin(a);
  const r = 1 / max(abs(dx), abs(dz)),
    ray = [[0, 0]];
  for (let i = 1; i <= 5; i++) {
    let d = (i - (i < 5 ? rand() * 0.49 : 0)) * 0.195 * r;
    let s = i === 5 ? 0 : rand() * 0.15 - 0.075;
    ray.push([clamp(d * dx + s * dz, -1, 1), clamp(d * dz - s * dx, -1, 1)]);
  }
  cracks.push(ray);
}
// Rasterize the skyline once per layout. The two racers can share one layer.
const backdrop = document.createElement('canvas');
let backgroundKey = '';
function sky(v) {
  const { w, h, cx, hy, t, phone, menu, dual, unit } = v;
  const portrait = w < h * 1.18,
    src = portrait ? tall : wide;
  if (!src.naturalWidth) {
    rect(0, 0, w, h, vg(0, h, '#1c134d', '#ff3775', '#ffb451', '#802366', '#130d31'));
    glow(cx, hy, unit * 150, unit * 140, '#ffffa7');
    return;
  }
  const dpr = c.getTransform().a;
  const key = [w, h, dpr, menu, dual].join();
  const inset = Math.ceil(6 * unit + 2);
  if (key !== backgroundKey) {
    backgroundKey = key;
    const sw = src.width,
      sh = src.height,
      sy = portrait ? 0.33 : 0.29;
    const dh = h * 1.03;
    const centerY =
      h * (menu ? (phone ? 0.357 : 0.257) : dual ? (phone ? 0.239 : 0.226) : phone ? 0.218 : 0.249);
    const centerX = w * (menu && !phone ? 0.69 : 0.5);
    const strip = sw * (portrait ? 0.114 : 0.09),
      half = min(w * 0.19, (strip * dh) / sh);
    const sx = [0, sw * 0.498 - strip, sw * 0.498 + strip, sw];
    const dx = [-inset, centerX - half, centerX + half, w + inset];
    const dy = [-inset, centerY - 0.088 * dh, centerY + 0.114 * dh, h + inset];
    const ys = [0, sh * (sy - 0.088), sh * (sy + 0.114), sh];
    backdrop.width = Math.ceil((w + 2 * inset) * dpr);
    backdrop.height = Math.ceil((h + 2 * inset) * dpr);
    const g = backdrop.getContext('2d', { alpha: false, willReadFrequently: true });
    g.scale(dpr, dpr);
    g.translate(inset, inset);
    // Resize only the areas beyond the sun to keep it round in both orientations.
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 3; i++) {
        g.drawImage(
          src,
          sx[j],
          ys[i],
          sx[j + 1] - sx[j],
          ys[i + 1] - ys[i],
          dx[j],
          dy[i],
          dx[j + 1] - dx[j] + 0.68,
          dy[i + 1] - dy[i] + 0.68,
        );
      }
    const wash = (w1, h1, col) => {
      g.fillStyle = col;
      g.fillRect(-inset, -inset, w1 + 2 * inset, h1 + 2 * inset);
    };
    wash(
      w,
      h,
      vg(
        0,
        h,
        [0, '#0f062957'],
        [0.28, '#2b0a3800'],
        [0.52, '#2e0d5900'],
        [0.8, '#0c12674a'],
        [1, '#0a0b32cc'],
      ),
    );
    if (menu && !phone) wash(centerX, h, grad(0, 0, centerX, 0, '#13093088', '#210c403a', '#240c3800'));
    if (!menu) wash(w, h * 0.198, vg(0, h * 0.198, '#0c092f87', '#14002d00'));
  }
  const dx = Math.round(dpr * (2.1 * unit * sin(t * 0.64) - inset));
  const dy = Math.round(dpr * (unit * sin(t * 0.48) - inset));
  c.save();
  c.scale(1 / dpr, 1 / dpr);
  c.drawImage(backdrop, dx, dy);
  c.restore();
  if (dual && v.r.id) rect(0, 0, w, h, '#d3007312');
  if (v.r.stage > 1) rect(0, 0, w, h, ['#ffce4a0a', '#392ae623', '#ff1f7321', '#0aa6a91e'][v.r.stage % 4]);
}
function wind(v, front) {
  const { t, w, h, unit, cx, hy, r } = v;
  const quick = r.air || 0;
  for (let i = front ? 61 : 0; i < (front ? 95 : 61); i++) {
    const [a, b, s, k] = ash[i];
    const x = wrap((a + t * (0.007 + k * 0.03)) * w, w),
      y = wrap((b - t * (0.014 + s * 0.044)) * h, h);
    const f = 0.5 + 0.46 * sin(t * 3 + a * 83);
    if (front && quick > 0.1 && abs(cx - x) > w * 0.28) {
      line(
        [x, y, x + (x - cx) * s * 0.22 * quick, y + (y - hy) * s * 0.28 * quick],
        '#fffbec70',
        unit * (0.6 + 1.5 * f),
      );
    } else if (!front || abs(x - cx) > 0.17 * w) {
      const sz = unit * (0.45 + s * 1.3);
      c.globalAlpha *= f;
      if (i % 8 === 1) sparkle(x, y, sz * 2.7, '#fffadc');
      else {
        if (k > 0.65) glow(x, y, sz * 5, sz * 5, '#ff9b4590');
        oval(x, y, sz * 1.6, sz * 0.65, i % 3 ? '#fffac0' : '#ffb644', null, 0, -0.5);
      }
      c.globalAlpha = 1;
    }
  }
}
// Row depth determines both projected scale and distance to the horizon.
// The runner and the camera travel together for the full jump.
function camera(w, h, t, r, menu, phone, dual) {
  const narrow = w < h * 0.95,
    unit = min(w / 540, h / 600);
  const impact = r.fail >= 0 ? max(0, 1 - r.fail / 0.48) : r.since < 0.18 ? 0.19 * (1 - r.since / 0.18) : 0;
  const sway = (sin(t * 1.4) * 1.7 + sin(t * 0.78) * 2.3) * unit;
  const cx = w * (menu && !phone ? 0.69 : 0.5) + sway + unit * impact * sin(t * 103) * 12;
  const hy =
    h * (menu ? (phone ? 0.395 : 0.306) : dual ? (phone ? 0.279 : 0.263) : phone ? 0.257 : 0.292) +
    sin(t * 1.1) * unit +
    unit * impact * sin(t * 128) * 8;
  const foot =
    h * (menu ? (phone ? 0.735 : 0.875) : dual ? 0.74 : narrow ? 0.777 : 0.79) +
    r.air * 0.029 * h +
    impact * unit * sin(t * 94) * 14;
  const size = menu
    ? phone
      ? min(w * 0.245, h * 0.165)
      : min(w * 0.135, h * 0.245)
    : min(w * 0.222, h * (dual ? 0.21 : 0.231));
  const focus = menu ? 0 : r.x * 0.18 * size;
  const step = menu ? (phone ? 0.43 : 0.5) : narrow ? 0.55 : 0.62;
  const zoom = (z) => 1 / max(0.16, 1 + z * step);
  const X = (x, z) => cx + (x * size - focus) * zoom(z);
  const Y = (z, up = 0) => hy + (foot - hy - up * size) * zoom(z);
  const p = (x, z, u = 0) => [X(x, z), Y(z, u)];
  return { w, h, t, r, menu, phone, dual, unit, cx, hy, foot, size, step, zoom, X, Y, p, impact, narrow };
}
function suspension(v) {
  const { p, X, Y, zoom, size, r, menu, t, w } = v;
  const end = r.count + 1 - r.pos;
  const tower = menu ? 4.45 : 5.5;
  for (const d of [-1, 1]) {
    const x = 2.38 * d;
    const height = (z) => 0.35 + 2.75 * pow(1 - abs(wrap(z - tower + 5, 10) - 5) / 5, 2);
    const cable = (z1, z2, lv, col, thickness) => {
      const step = (z2 - z1) / 48;
      for (let i = 0; i < 48; i++) {
        const a = z1 + i * step,
          b = a + step;
        const k = size * zoom(a - r.pos);
        line(
          [...p(x, a - r.pos, height(a) + lv), ...p(x, b - r.pos, height(b) + lv)],
          col,
          max(0.65, k * thickness),
        );
      }
    };
    const z0 = max(0, r.pos - 1.5);
    cable(z0, r.count + 1, 0, '#1a173f', 0.063);
    cable(z0, r.count + 1, 0.033, '#ff9e91', 0.013);
    for (let i = r.count + 1; i >= z0; i -= 0.5) {
      const z = i - r.pos,
        k = size * zoom(z);
      line([...p(x, z, 0.02), ...p(x, z, height(i))], '#201f50c7', max(0.55, k * 0.012));
      if (i % 1 === 0) oval(...p(x, z, height(i)), k * 0.038, k * 0.038, '#ffd9b7');
    }
    for (let i = tower + 10; i >= -1; i -= 10) {
      let z = i - r.pos;
      if (z > end || z < -0.8) continue;
      const k = size * zoom(z),
        a = 2.4 * d,
        xx = X(a, z),
        yy = Y(z),
        hh = k * 3.36;
      if (abs(xx - w / 2) > w * 0.5 + k) continue;
      const bw = k * 0.3;
      poly(
        [
          xx - bw * 0.54,
          yy + hh * 0.46,
          xx - bw * 0.48,
          yy - hh + k * 0.1,
          xx,
          yy - hh,
          xx + bw * 0.48,
          yy - hh + k * 0.1,
          xx + bw * 0.5,
          yy + hh * 0.46,
        ],
        grad(xx - bw * 0.5, 0, xx + bw * 0.5, 0, '#120e30', '#363468', '#20163e', '#141135'),
        '#231643',
        k * 0.04,
      );
      rect(xx - d * bw * 0.42, yy - hh + k * 0.22, d * k * 0.041, hh - k * 0.5, '#ff90a0');
      rect(xx - bw * 0.32, yy - hh + k * 0.33, bw * 0.64, hh * 0.075, '#ff466d');
      for (let j = 1; j < 6; j++) rect(xx - bw * 0.54, yy - (j * hh) / 6, bw * 1.08, k * 0.054, '#16112e');
      glow(xx, yy - hh, k * 0.46, k * 0.46, '#ff1639e6');
      sparkle(xx, yy - hh, k * 0.12, '#fff7c8', 0.72 + 0.26 * sin(t * 5));
      line([...p(2.1 * d, z, -0.4), ...p(a, z, -1.14)], '#211d45', k * 0.14);
    }
    const f = 2.23 * d;
    // Jewel lights sit on the outside of each structural beam.
    const start = max(-0.9, -r.pos);
    poly([...p(f, start, -0.19), ...p(f, end, -0.19), ...p(f, end, 0.02), ...p(f, start, 0.02)], '#101027');
    poly(
      [
        ...p(f, start, 0.02),
        ...p(f, end, 0.02),
        ...p(f + d * 0.16, end, 0.02),
        ...p(f + d * 0.16, start, 0.02),
      ],
      '#343566',
    );
    for (let i = r.count; i >= 0; i--) {
      const z = i - r.pos;
      if (z < -1.3) break;
      const a = max(z - 0.45, start),
        b = z + 0.45,
        k = size * zoom(a);
      if (b < a) continue;
      line([...p(f + d * 0.03, a, 0.026), ...p(f + d * 0.03, b, 0.026)], '#120d32', k * 0.075);
      line([...p(f + d * 0.03, a, 0.032), ...p(f + d * 0.03, b, 0.032)], '#ff5d99', k * 0.029);
      line([...p(f + d * 0.03, a, 0.04), ...p(f + d * 0.03, b, 0.04)], '#ffe5ee', k * 0.009);
      const xx = X(f + d * 0.05, a),
        yy = Y(a);
      rect(xx - k * 0.09, yy - k * 0.09, k * 0.18, k * 0.17, '#161333');
      rect(xx - k * 0.08, yy - k * 0.08, k * 0.16, k * 0.05, '#ff669c');
      glow(xx, yy - 0.07 * k, 0.22 * k, 0.21 * k, '#ff276f92');
    }
  }
}
function fracture(v, x, z, full, alpha) {
  const { p, size, zoom } = v,
    k = size * zoom(z);
  c.save();
  c.globalAlpha *= alpha;
  const scale = full ? 1 : 0.47;
  for (let j = 0; j < cracks.length; j++) {
    if (!full && j % 2) continue;
    const ray = cracks[j],
      points = [];
    for (let i = 0; i < 6; i++) {
      const [a, b] = ray[i];
      points.push(...p(x + 0.946 * a * scale, z + b * 0.439 * scale, 0.015));
      if (i === 2 || i === 4) {
        const q = cracks[(j + 1) % 13][i];
        if (full)
          line([...points.slice(-2), ...p(x + 0.95 * q[0], z + q[1] * 0.439, 0.015)], '#ebfdff', k * 0.009);
        else if (i === 2)
          line(
            [...points.slice(-2), ...p(x + 0.73 * a * scale, z + (b + 0.27) * 0.439 * scale, 0.015)],
            '#fff',
            k * 0.009,
          );
      }
    }
    line(points, full ? '#5a255c' : '#182864', k * (full ? 0.043 : 0.024));
    line(points, '#fffffe', k * (full ? 0.021 : 0.011));
  }
  glow(...p(x, z, 0.015), k * 0.32 * scale, k * 0.2 * scale, '#fffaffcd');
  c.restore();
}
function chevron(v, x, z, k, color, stroke) {
  const { p } = v;
  poly(
    [
      ...p(x - k, z - 0.057),
      ...p(x, z + 0.145),
      ...p(x + k, z - 0.057),
      ...p(x + k, z - 0.175),
      ...p(x, z + 0.014),
      ...p(x - k, z - 0.175),
    ],
    color,
    stroke,
    0.8,
  );
}
function glass(v, i, side) {
  const { p, X, Y, zoom, size, t, r, menu } = v;
  const z = i - r.pos,
    rel = i - r.row;
  const x = side * 1.058,
    l = x - 0.97,
    b = x + 0.97,
    n = z - 0.438,
    f = z + 0.438;
  const y = Y(n),
    u = Y(f),
    k = size * zoom(n),
    mid = X(x, z),
    width = k * 1.94;
  const trap = r.route[i] !== side,
    hit = r.fail >= 0 && i === r.broken && side === r.to;
  if (hit && r.fail >= 0.148) return;
  const glassColor = i % 2 ? '#8beafa' : '#aff1ff';
  const corners = [...p(l, n), ...p(l, f), ...p(b, f), ...p(b, n)];
  const depth = 0.088;
  // Refraction edge and front bevel have visible thickness in perspective.
  const edge = side > 0 ? l : b;
  poly(
    [...p(edge, f), ...p(edge, f, -depth), ...p(edge, n, -depth), ...p(edge, n)],
    '#1261a3d6',
    '#73eaff',
    k * 0.012,
  );
  poly(
    [...p(l, n), ...p(b, n), ...p(b, n, -depth), ...p(l, n, -depth)],
    vg(y, k * depth, '#2e85cb', '#195397', '#1c2768', '#398aca'),
    '#182454',
    k * 0.018,
  );
  line([...p(l, n, -depth * 0.95), ...p(b, n, -depth * 0.95)], '#5feaff', k * 0.012);
  line([...p(l + 0.06, n, -depth * 0.38), ...p(l + 0.46, n, -depth * 0.38)], '#9eeeff', k * 0.012);
  const next = !menu && rel === 1,
    soon = !menu && rel > 1 && rel <= 3;
  const duration = max(0.13, 0.86 * pow(0.74, r.stage - 1));
  const preview = r.row === 0 ? 1 : clamp(1 - r.since / duration);
  const tell = !trap && (next || soon) && r.fail < 0;
  const energy = tell ? (next ? 0.23 + 0.77 * preview : preview * 0.65) : 0;
  const skyLight = grad(
    mid - width * 0.42,
    y,
    mid + width * 0.46,
    u,
    '#1a6deaac',
    '#4fccffae',
    '#ffd0f6b3',
    '#71b7f6b8',
    '#4036b7ca',
  );
  poly(corners, skyLight, '#121f5f', k * 0.031);
  c.save();
  path(corners);
  c.clip();
  rect(mid - width, u, width * 2, y - u, vg(u, y - u, '#fff1ff85', '#9379f30c', '#423dab35', '#0c49cc90'));
  if (energy > 0) rect(mid - width, u, width * 2, y - u, 'rgba(0,255,215,' + energy * 0.54 + ')');
  if (hit) rect(mid - width, u, width * 2, y - u, '#ff326ea8');
  // Slanted specular bands, highlights of the sunset toward the center.
  const d = sin(t * 0.7 + i * 0.63) * 0.27 + side * 0.19;
  poly(
    [...p(x + d - 0.88, n), ...p(x + d + 0.03, f), ...p(x + d + 0.48, f), ...p(x + d - 0.43, n)],
    '#f8fcff46',
  );
  poly(
    [...p(x + d - 0.31, n), ...p(x + d + 0.6, f), ...p(x + d + 0.7, f), ...p(x + d - 0.21, n)],
    '#ffffff64',
  );
  poly(
    [...p(x - side * 0.94, f), ...p(x - side * 0.25, f), ...p(x - side * 0.76, n), ...p(x - side * 0.94, n)],
    '#ffe0a65f',
  );
  line(
    [
      ...p(l + 0.06, n + 0.031),
      ...p(l + 0.06, f - 0.036),
      ...p(b - 0.06, f - 0.036),
      ...p(b - 0.06, n + 0.03),
      ...p(l + 0.06, n + 0.031),
    ],
    '#caf8ff88',
    k * 0.012,
  );
  if (!hit && trap && rel >= 1 && rel <= 5)
    fracture(v, x + side * 0.18, z, false, menu ? 0.62 : next ? 0.85 : 0.54);
  if (!hit && rel === 0 && r.late && r.fail < 0 && !r.travel && !trap) {
    fracture(v, x, z, true, clamp(1 - (r.limit - r.since) / 0.88));
  }
  if (hit) fracture(v, x, z, true, 1);
  if (tell && energy > 0.08) {
    c.globalAlpha *= min(1, preview * 1.5);
    glow(mid, Y(z), k * 0.95, (y - u) * 0.68, '#57fffdbc');
    const bump = sin(t * 7) * 0.024;
    chevron(v, x, z + 0.1 + bump, 0.4, '#f7ffff', '#1592ae');
    chevron(v, x, z - 0.112 + bump, 0.4, '#ecffff', '#1592ae');
  }
  c.restore();
  const rim = hit ? '#ff416c' : energy > 0.1 ? '#70ffed' : '#76edff';
  poly(corners, null, rim, max(0.86, k * (energy > 0.1 ? 0.048 : 0.027)));
  poly(corners, null, '#efffff', max(0.5, k * 0.009));
  line([...p(l + 0.02, n), ...p(b - 0.02, n)], '#dbffff', max(0.75, k * 0.018));
  if (k > 22) {
    const blink = pow(max(0, sin(t * 2.9 + i * 4.2 + side * 23)), 6);
    const xx = mid + sin(i * 17 + side * 10) * k * 0.38;
    if (!trap && rel > 0) sparkle(xx, Y(z + 0.21), k * (0.07 + 0.11 * blink), '#fff', 0.98);
    sparkle(X(side > 0 ? b : l, n), y, k * (0.042 + 0.09 * blink), glassColor);
  }
}
function platform(v, z, goal) {
  const { p, X, Y, size, zoom, menu, r } = v;
  const far = z + (goal ? 1.32 : 0.52),
    near = max(-1.32, z - (goal ? 0.49 : 1.33));
  const k = size * zoom(z),
    u = Y(far),
    y = Y(near);
  const corners = [...p(-2.46, near), ...p(-2.46, far), ...p(2.46, far), ...p(2.46, near)];
  poly(corners, vg(u, y - u, '#9095df', '#474789', '#242355', '#15163f'), '#101037', k * 0.05);
  c.save();
  path(corners);
  c.clip();
  poly(
    [...p(-1.45, near), ...p(-1.45, far), ...p(1.45, far), ...p(1.45, near)],
    vg(u, y - u, '#767dc1', '#373671', '#151339'),
    '#2b275a',
    k * 0.027,
  );
  line([...p(-2.46, far), ...p(2.46, far)], aqua, k * 0.09);
  for (let d of [-1, 1]) {
    for (let x of [1.42, 1.53, 2.13, 2.38]) {
      line(
        [...p(x * d, near), ...p(x * d, far)],
        x === 2.13 ? '#83faff' : x === 1.53 ? '#8998db' : '#171644',
        k * 0.036,
      );
    }
    for (let j = 0; j < 18; j++) {
      const q = far - 0.06 - j * 0.11;
      poly(
        [...p(1.65 * d, q - 0.067), ...p(2 * d, q), ...p(2 * d, q - 0.055), ...p(1.65 * d, q - 0.122)],
        j % 3 ? '#272251' : '#ffce54',
      );
    }
    for (let j = 0; j < 6; j++) {
      const q = far - 0.15 - j * 0.32;
      line([...p(2.26 * d, q), ...p(2.26 * d, q - 0.2)], '#fd4da1', k * 0.054);
    }
  }
  if (!goal) {
    chevron(v, 0, z + 0.25, 1.14, '#d5eeffad');
    chevron(v, 0, z + 0.016, 1.14, '#afffff73');
    chevron(v, 0, z - 0.217, 1.14, '#afffff46');
  } else {
    for (let j = -8; j < 8; j++)
      for (let m = 0; m < 2; m++) {
        let x = j * 0.27,
          a = z - 0.47 + 0.19 * m;
        poly(
          [...p(x, a), ...p(x + 0.27, a), ...p(x + 0.27, a + 0.19), ...p(x, a + 0.19)],
          (m + j) % 2 ? 'white' : ink,
        );
      }
  }
  c.restore();
  if (goal) {
    const a = z + 0.27,
      b = menu ? 1.57 : 1.75;
    const xx = X(0, a),
      yy = Y(a, b);
    for (let d of [-1, 1]) {
      line([...p(d * 2.27, a), ...p(d * 2.27, a, b)], ink, k * 0.24);
      line([...p(d * 2.27, a), ...p(d * 2.27, a, b)], '#ffcf46', k * 0.083);
      glow(...p(d * 2.27, a, b), k * 0.56, k * 0.56, '#ff9146ed');
    }
    rect(xx - 2.45 * k, yy - 0.36 * k, 4.9 * k, 0.54 * k, ink);
    rect(xx - 2.45 * k, yy - 0.38 * k, 4.9 * k, 0.08 * k, '#ffe783');
    const banner = r.finished
      ? v.dual
        ? 'FINISH!'
        : 'STAGE CLEAR!'
      : v.dual
        ? 'FINISH'
        : 'STAGE ' + String(r.stage).padStart(2, '0');
    text(banner, xx, yy - 0.08 * k, k * 0.31, r.finished ? '#ffdf35' : '#ffffa8', 4.28 * k);
  }
}
function shatter(v, front) {
  const { r, p, size, zoom } = v,
    t = r.fail - 0.148;
  if (t < 0 || t > 1.6) return;
  const lane = r.to * 1.058;
  for (let j = 0; j < pieces.length; j++) {
    const [a, b, d, e, f, g, h] = pieces[j];
    if (e < 0.45 !== front) continue;
    const angle = a * 2 * PI;
    const x = lane + cos(angle) * (d * 0.7 + (1 + f * 3.8) * t);
    const z = max(-1.16, (e - 0.5) * (0.76 + t * 2.7));
    const up = sin(angle) * d * 0.04 + (b * 5.8 - 1.55) * t - 6.8 * t * t;
    const [sx, sy] = p(x, z, up);
    const k = size * zoom(z),
      len = 0.025 + g * g * 0.28,
      spin = h * 11 + 10 * t * f;
    const dy = cos(spin) * len,
      dx = sin(spin) * len,
      depth = 0.57 * sin(spin * 2.1);
    const q = [
      ...p(x + dx, z + 0.44 * dy, up + dy),
      ...p(x - 0.9 * dx, z - 0.55 * dy, up - 0.9 * dy),
      ...p(x + dy * depth, z + len * depth, up - dx * depth),
    ];
    const col = ['#47e8ffcf', '#dad6ffe0', '#739af8cd', '#f68ec6b8', '#258ff6dd'][j % 5];
    poly(q, col, '#d7ffff', k * 0.012);
    poly([sx, sy, ...q.slice(2)], '#fff7');
    if (j % 4 === 0) sparkle(sx, sy, k * (0.04 + 0.068 * abs(sin(spin))));
    if (j % 2 && t < 0.5) {
      const [lx, ly] = p(
        lane + cos(angle) * (t * 5 + 0.56),
        z * 0.4,
        sin(angle) * (t * 4 + 0.28) - 4 * t * t,
      );
      line(
        [lx, ly, lx + k * 0.12 * cos(angle), ly - k * 0.14 * sin(angle)],
        j % 3 === 0 ? '#fcfcff' : '#49fafa',
        k * 0.012,
      );
    }
  }
}
function spray(v) {
  const { r, p, size } = v,
    age = r.since;
  if (!r.row || age > 0.52 || r.fail >= 0) return;
  const x = r.to * 1.058,
    z = r.row - r.pos;
  const [xx, yy] = p(x, z),
    k = size * v.zoom(z);
  c.save();
  c.globalAlpha = clamp(1 - age * 2.15);
  glow(xx, yy, k * 1.04, k * 0.54, r.id ? '#ff55e2' : '#53ffff');
  oval(xx, yy, k * (0.15 + age * 2.2), k * (0.05 + age * 0.74), null, '#dcffff', k * 0.03);
  for (let i = 0; i < 32; i++) {
    const [a, b, d, e, f] = pieces[i],
      spin = PI * 2 * e;
    const up = (1 + f * 3) * age - 6 * age * age;
    const [sx, sy] = p(x + (age * 4 + 0.2) * a * cos(spin), z + age * sin(spin) * 0.9, up);
    if (i % 3 === 0) sparkle(sx, sy, b * k * 0.125);
    else
      line(
        [sx, sy, sx + k * 0.054 * cos(spin), sy + k * 0.054 * sin(spin)],
        i % 4 === 1 ? '#ffe178' : '#93fffb',
        k * 0.028,
      );
  }
  c.restore();
}
function actor(v) {
  const { r, t, X, foot, size, menu, narrow, h } = v;
  const x = X(r.x, 0),
    fall = max(0, r.fail - 0.148),
    jump = r.air;
  const hh = menu
    ? min(size * 1.45, h * (narrow ? 0.194 : 0.332))
    : min(size * (v.dual ? 1.24 : 1.14), h * (narrow ? 0.15 : 0.228));
  const y = foot - size * 0.64 * jump + hh * (fall * fall * 5.2 - 0.68 * fall);
  const lean = r.lean,
    angle = (r.to * 0.5 + 0.21 * sin(r.broken)) * fall * 13;
  const drift = -fall * r.to * hh * 0.5;
  if (fall > 1) return;
  if (!fall) {
    const shade = hh * (1 - jump * 0.35);
    glow(x, foot + hh * 0.005, shade * 0.64, hh * 0.11, '#0a082ad5');
    oval(x, foot, shade * 0.3, hh * 0.049, '#0a0d355a');
    c.save();
    c.translate(x, foot + 1);
    c.scale(1, -0.48);
    c.globalAlpha = 0.19 * (1 - jump * 0.74);
    runner(0, y - foot, hh, r.id, t, jump, lean, 0, 0, menu);
    c.restore();
  }
  if (jump > 0.1) {
    for (const d of [-1, 1]) {
      const cx = x + hh * d * 0.13;
      poly(
        [
          cx - hh * 0.06,
          y - hh * 0.1,
          cx + hh * 0.06,
          y - hh * 0.1,
          cx - lean * 0.27 * hh,
          y + jump * hh * 0.57,
        ],
        vg(y - hh * 0.1, hh * 0.6, r.id ? '#ffc3fd' : '#a7feff', '#52cfff00'),
      );
    }
  }
  runner(x + drift, y, hh, r.id, t, jump, lean, clamp(fall * 9), angle, menu);
}
export function scene(w, h, t, r, menu, phone, dual) {
  const v = camera(w, h, t, r, menu, phone, dual);
  c.save();
  c.beginPath();
  c.rect(0, 0, w, h);
  c.clip();
  sky(v);
  wind(v, false);
  c.translate(v.cx, v.hy);
  c.rotate(0.0036 * sin(t * 1.5) + 0.009 * v.impact * cos(t * 117));
  c.translate(-v.cx, -v.hy);
  suspension(v);
  platform(v, r.count + 1 - r.pos, true);
  for (let i = r.count; i >= 1; i--) {
    if (i - r.pos < -1.23) break;
    glass(v, i, -1);
    glass(v, i, 1);
  }
  if (r.pos < 1.46) platform(v, -r.pos, false);
  glow(v.cx, v.hy + h * 0.045, h * 0.19, h * 0.12, '#ffab733a');
  shatter(v, false);
  spray(v);
  actor(v);
  shatter(v, true);
  wind(v, true);
  if (r.finished) {
    const age = r.since;
    for (const [a, b, d, e, f] of pieces) {
      const px = w * ((e < 0.5 ? 0.03 : 0.97) + (e < 0.5 ? 1 : -1) * a * age);
      const py = h * (0.69 - b - age * (0.52 + f) + 1.32 * age * age);
      const k = (3 + d * 6) * v.unit,
        phi = d + age * (e + 0.7) * 10;
      line(
        [px, py, px + k * cos(phi), py + k * sin(phi)],
        ['#5cffff', '#ff5488', '#ffe452', '#fff'][floor(f * 4)],
        k * 0.48,
      );
    }
  }
  if (r.combo >= 3 && r.fail < 0) {
    const phase = wrap(t * min(2.1, 1.25 + r.combo * 0.052), 1);
    const beat = pow(max(0, cos(phase * PI * 2)), 9) + 0.54 * pow(max(0, cos((phase - 0.24) * PI * 2)), 12);
    c.globalAlpha = 0.16 + 0.45 * beat;
    c.save();
    c.translate(w / 2, h / 2);
    c.scale(w, h);
    rect(
      -0.56,
      -0.56,
      1.12,
      1.12,
      rad(0, 0, 0.69, [0.44, '#ff004400'], [0.78, '#ff174559'], [1, '#ff005bba']),
    );
    c.restore();
    c.globalAlpha = 1;
  }
  c.restore();
  if (r.fail >= 0) {
    const hit = clamp(1 - r.fail * 3);
    rect(0, 0, w, h, 'rgba(255,33,87,' + 0.21 * hit + ')');
    if (r.fail > 0.13 && r.fail < 0.25) rect(0, 0, w, h, 'rgba(255,252,250,' + (0.25 - r.fail) * 2 + ')');
  }
  const overlay = menu && phone ? 0.69 : menu ? 0.84 : 0.74;
  rect(
    0,
    overlay * h,
    w,
    h * (1 - overlay),
    vg(h * overlay, h * (1 - overlay), '#090b3100', menu ? '#0d0a34b5' : '#07042eb5'),
  );
}
