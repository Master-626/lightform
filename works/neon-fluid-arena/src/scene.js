export const TAU = Math.PI * 2;
export const clamp = (x, l, h) => Math.max(l, Math.min(h, x));
export const tones = [
  {
    hot: '#65ffff',
    pale: '#dfffff',
    lit: '#00ecff',
    mid: '#0274ff',
    haze: '#2222e9',
    low: '#0e0759',
    ink: [0.008, 0.82, 1],
  },
  {
    hot: '#ff61bc',
    pale: '#fff0fc',
    lit: '#ff1687',
    mid: '#df00a2',
    haze: '#820df9',
    low: '#3b0357',
    ink: [1, 0.009, 0.3],
  },
];
export function randomSource(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
export function disk(c, x, y, r, fill) {
  c.beginPath();
  c.arc(x, y, Math.max(0, r), 0, TAU);
  c.fillStyle = fill;
  c.fill();
}
export function halo(c, x, y, r, col, alpha = 1) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, col);
  g.addColorStop(0.3, col + '70');
  g.addColorStop(1, col + '00');
  const a = c.globalAlpha;
  c.globalAlpha *= alpha;
  c.fillStyle = g;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
  c.globalAlpha = a;
}
export function line(c, x, y, xx, yy, color, width) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(xx, yy);
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}
export function ring(c, x, y, r, col, width, a = 0, b = TAU) {
  c.beginPath();
  c.arc(x, y, r, a, b);
  c.lineWidth = width;
  c.strokeStyle = col;
  c.stroke();
}
export function flare(c, x, y, r, color) {
  c.save();
  c.translate(x, y);
  halo(c, 0, 0, r * 1.5, color, 0.5);
  c.beginPath();
  c.moveTo(0, -r);
  for (let i = 0; i < 4; i++) {
    c.quadraticCurveTo(r * 0.03, -r * 0.035, r * (i % 2 ? 0.99 : 0.66), 0);
    c.rotate(Math.PI / 2);
  }
  c.closePath();
  c.fillStyle = '#fcfeff';
  c.fill();
  c.restore();
}
export function paths(w, h) {
  const s = Math.min(w, h);
  // The widths and bends are independent of display density.
  const curves =
    w >= h
      ? [
          [
            [0.215, 0.59, 0.018],
            [0.135, 0.46, 0.062],
            [0.131, 0.313, 0.089],
            [0.196, 0.165, 0.108],
            [0.31, 0.06, 0.104],
            [0.46, -0.044, 0.074],
            [0.76, -0.1, 0.1],
          ],
          [
            [0.785, 0.41, 0.018],
            [0.865, 0.54, 0.062],
            [0.869, 0.687, 0.089],
            [0.804, 0.835, 0.108],
            [0.69, 0.94, 0.104],
            [0.54, 1.044, 0.074],
            [0.24, 1.1, 0.1],
          ],
        ]
      : [
          [
            [0.189, 0.509, 0.018],
            [0.058, 0.409, 0.055],
            [0.022, 0.308, 0.078],
            [0.073, 0.203, 0.096],
            [0.227, 0.115, 0.089],
            [0.435, 0.059, 0.061],
            [0.8, -0.046, 0.125],
          ],
          [
            [0.811, 0.154, 0.018],
            [0.945, 0.244, 0.055],
            [0.985, 0.339, 0.085],
            [0.946, 0.443, 0.095],
            [0.808, 0.54, 0.087],
            [0.43, 0.619, 0.078],
            [0.145, 0.77, 0.12],
          ],
        ];
  return curves.map((points) => points.map(([x, y, r]) => [x * w, y * h, r * s]));
}
export function spline(p, t) {
  let i = Math.min(p.length - 2, Math.floor(t)),
    f = t - i;
  const a = p[Math.max(0, i - 1)],
    b = p[i],
    c = p[i + 1],
    d = p[Math.min(p.length - 1, i + 2)];
  return b.map(
    (n, k) =>
      n +
      0.5 * f * (c[k] - a[k] + f * (2 * a[k] - 5 * n + 4 * c[k] - d[k] + f * (3 * (n - c[k]) + d[k] - a[k])))
  );
}
// Draw a continuous thread bundle in a curved coordinate system. The web of
// fine ridges becomes a texture under the live flow, keeping its large bends.
export function weave(w, h, ratio) {
  const pic = document.createElement('canvas');
  pic.width = Math.round(w * ratio);
  pic.height = Math.round(h * ratio);
  const c = pic.getContext('2d', { alpha: false, willReadFrequently: true });
  const R = randomSource(857),
    s = Math.min(w, h),
    k = s / 540,
    land = w >= h;
  c.scale(ratio, ratio);
  c.fillStyle = '#00000b';
  c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = 'lighter';
  halo(c, w * 0.08, h * 0.57, s * 0.8, '#100774', 0.43);
  halo(c, w * 0.92, h * 0.32, s * 0.72, '#45064d', 0.45);
  halo(c, w * 0.47, h * 1.02, s * 0.59, '#300762', 0.42);
  const trails = paths(w, h);
  const other = land
    ? [
        [
          [0.37, 0.85, 0.014],
          [0.24, 0.874, 0.066],
          [0.117, 0.829, 0.094],
          [0.034, 0.733, 0.128],
          [-0.061, 0.569, 0.138],
          [-0.13, 0.1, 0.15],
        ],
        [
          [0.63, 0.15, 0.014],
          [0.76, 0.126, 0.066],
          [0.883, 0.171, 0.094],
          [0.966, 0.267, 0.128],
          [1.061, 0.431, 0.138],
          [1.13, 0.9, 0.15],
        ],
      ]
    : [
        [
          [0.49, 0.97, 0.02],
          [0.21, 0.93, 0.048],
          [0.036, 0.85, 0.089],
          [-0.038, 0.747, 0.078],
          [-0.08, 0.54, 0.06],
          [-0.1, 0.33, 0.08],
        ],
        [
          [0.4, 0.07, 0.016],
          [0.705, 0.068, 0.05],
          [0.977, 0.147, 0.077],
          [1.09, 0.334, 0.086],
          [1.08, 0.49, 0.082],
          [1.065, 0.68, 0.12],
        ],
      ];
  const strand = (p, pal, bright) => {
    const { hot, pale, lit, mid, haze } = pal;
    const N = 210,
      ed = p.length - 1,
      pool = [];
    for (let j = 0; j <= N; j++) {
      const u = j / N,
        [x, y, r] = spline(p, u * ed);
      const [xx, yy] = spline(p, u * ed + 0.008);
      const a = Math.atan2(yy - y, xx - x);
      pool.push({ x, y, r, nx: Math.sin(a), ny: -Math.cos(a), u });
      if (j % 6 === 0) {
        halo(c, x, y, r * 3.5, haze, 0.046 * bright);
        halo(c, x, y, r * 1.56, mid, 0.061 * bright);
      }
    }
    const point = (j, side, amp, phase) => {
      const { x, y, r, nx, ny, u } = pool[j],
        a = u * 21 + side * 0.9;
      const wobble =
        Math.sin(3 * a + Math.sin(a * 1.9 - phase * 0.6) * 2 + side) +
        0.33 * Math.sin(8 * a + phase + side * 3) +
        0.12 * Math.sin(31 * a + phase);
      const dist =
        side +
        amp *
          (0.33 * Math.sin(a * 1.31 + phase + 2.8 * Math.sin(0.56 * a)) +
            Math.sin(a * 0.58 + phase) * 0.41 +
            wobble * 0.076);
      const off = r * dist;
      return [x + off * nx, y + off * ny];
    };
    c.lineJoin = 'round';
    c.lineCap = 'round';
    const thread = (side, amp, phase, from, to, weight, color, alpha) => {
      c.beginPath();
      for (let j = from; j <= to; j++) {
        let [x, y] = point(j, side, amp, phase);
        c.lineTo(x, y);
      }
      if (bright < 0.5 && from < 36) {
        const grad = c.createLinearGradient(p[0][0], p[0][1], p[1][0], p[1][1]);
        grad.addColorStop(0, color + '00');
        grad.addColorStop(1, color);
        c.strokeStyle = grad;
      } else c.strokeStyle = color;
      c.lineWidth = weight * k;
      c.globalAlpha = Math.min(1, alpha * bright);
      c.stroke();
    };
    // Secondary wisps split off, fold back and cross the brighter central jet.
    for (let m = 0; m < 23; m++) {
      const side = (R() - 0.5) * 3.8,
        phase = R() * TAU,
        amp = 0.45 + R() * 1.85;
      const color = Math.abs(side) < 0.85 ? mid : haze;
      for (let i = 0; i < 9; i++) {
        let a = Math.floor(R() * 88),
          b = 119 + Math.floor(R() * 91);
        thread(
          side + (R() - 0.5) * 0.28,
          amp,
          phase + R() * 0.19,
          a,
          b,
          0.5 + R() ** 3 * 7,
          color,
          0.014 + R() * 0.079
        );
      }
    }
    for (let m = 0; m < 14; m++) {
      const side = (R() - 0.5) * 2.8,
        phase = R() * TAU,
        amp = 0.38 + R() * 0.95;
      const color = m % 3 === 0 ? haze : Math.abs(side) < 0.89 ? lit : mid;
      let start = Math.floor(R() * 20),
        end = 103 + Math.floor(R() * 107);
      thread(side, amp, phase, start, end, 18, color, 0.018);
      thread(side, amp, phase, start, end, 7, color, 0.04);
      for (let i = 0; i < 12; i++) {
        const a = start + Math.floor(R() * 35),
          b = end - Math.floor(R() * 62);
        thread(
          side + (R() - 0.5) * 0.19,
          amp + R() * 0.12,
          phase + R() * 0.09,
          a,
          b,
          0.4 + R() ** 3 * 4,
          color,
          0.018 + R() * 0.089
        );
      }
    }
    // Broad luminous folds between the fine strands.
    for (let i = 0; i < 38; i++) {
      const side = (R() - 0.5) * 2.36,
        phase = R() * TAU,
        amp = 0.26 + R() * 0.95;
      const end = 61 + Math.floor(R() * 133),
        start = Math.floor(R() * 53);
      c.beginPath();
      const half = 0.11 + R() ** 2 * 0.45;
      for (let j = start; j < end; j++) c.lineTo(...point(j, side, amp, phase));
      for (let j = end - 1; j >= start; j--) {
        const w = half * Math.sin((Math.PI * (j - start)) / (end - start));
        c.lineTo(...point(j, side + w, amp, phase + 0.74 * w));
      }
      c.fillStyle = i % 4 === 0 ? lit : i % 2 ? mid : haze;
      c.globalAlpha = bright * (0.025 + R() * 0.125);
      c.fill();
    }
    for (let i = 0; i < 14; i++) {
      const side = (R() - 0.5) * 2.26,
        phase = R() * TAU,
        amp = i % 2 ? 0.61 : 0.28;
      const end = Math.floor(66 + R() * 138);
      thread(side, amp, phase, 0, end, 10, lit, 0.033);
      thread(side, amp, phase, 0, end, 3, lit, 0.14);
      thread(side, amp, phase, 0, end, 0.92, hot, 0.58);
      thread(side + 0.065, amp, phase, 11, end - 5, 0.6, hot, 0.36);
      thread(side, amp, phase, 3, Math.floor(end * 0.57), 0.92, pale, 0.57);
    }
    // Tangential shards, beads, pinpricks.
    for (let i = 0; i < 1700; i++) {
      let j = Math.floor(2 + R() * 205);
      let side = (R() - 0.5) * (R() * 7 + 1.1);
      let [x, y] = point(j, side, 1.6, 3.1);
      const { nx, ny } = pool[j];
      const l = (0.55 + R() ** 5 * 8) * k;
      c.globalAlpha = bright * (0.1 + R() * 0.75);
      line(c, x, y, x + ny * l, y - nx * l, i % 5 ? (i % 3 ? mid : lit) : hot, k * (0.4 + R() ** 4 * 1.8));
      if (i % 54 === 0) halo(c, x, y, l * 1.6, lit, 0.36);
    }
    c.globalAlpha = 1;
  };
  other.forEach((p, i) =>
    strand(
      p.map(([x, y, r]) => [x * w, y * h, r * s]),
      tones[i],
      0.38
    )
  );
  trails.forEach((p, i) => strand(p, tones[i], 1));
  for (let i = 0; i < 1200; i++) {
    const x = R() * w,
      y = R() * h,
      r = k * (0.2 + R() ** 5 * 1.3);
    c.globalAlpha = 0.15 + R() * 0.72;
    disk(c, x, y, r, i % 4 === 0 ? '#e2ebff' : i % 2 ? '#655aff' : '#309fff');
  }
  c.globalAlpha = 1;
  return pic;
}
// Rival plasma pilots. Limb, iris and expression are drawn in local units.
export function spark(c, x, y, r, id, angle, t, face = 'fight') {
  const { hot, pale, lit, mid, haze, low } = tones[id];
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(id ? -r : r, r);
  c.globalCompositeOperation = 'lighter';
  halo(c, 0, 0, 2.8, mid, 0.8);
  halo(c, -0.65, 0, 1.9, lit, 0.47);
  const fire = (depth, width, fill, off) => {
    c.save();
    c.rotate(id ? -0.53 : 0.53);
    c.beginPath();
    c.moveTo(0.55, -0.72);
    for (let i = 0; i < 27; i++) {
      const f = i / 26,
        a = f * 2.3 + 1.9;
      const length =
        (1 + Math.cos(f * TAU * 4 + off + t * 7)) * (0.45 + 0.38 * Math.sin(f * 18 + off + t * 5));
      const radius = 0.96 + 0.06 * Math.sin(f * 23 + t * 6);
      c.lineTo(
        Math.cos(a) * radius - depth * (length + 0.22) * Math.sin(f * Math.PI),
        -Math.sin(a) * radius * width + Math.sin(t * 7 + off + f * 10) * 0.1
      );
    }
    const trail = c.createLinearGradient(0, 0, -2.95, 0);
    trail.addColorStop(0, fill);
    trail.addColorStop(0.48, fill + 'ad');
    trail.addColorStop(1, fill + '00');
    c.lineTo(0.65, 0.65);
    c.closePath();
    c.fillStyle = trail;
    c.fill();
    c.restore();
  };
  fire(1.75, 1.12, mid, 1);
  fire(1.2, 1, lit, 0);
  c.globalCompositeOperation = 'source-over';
  const core = c.createRadialGradient(0.25, -0.19, 0.01, 0.06, 0.02, 1.08);
  core.addColorStop(0, '#050522');
  core.addColorStop(0.47, low);
  core.addColorStop(0.68, mid);
  core.addColorStop(0.8, lit);
  core.addColorStop(0.9, pale);
  core.addColorStop(1, lit);
  disk(c, 0, 0, 1.01, core);
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 6; i++) {
    const a = t * (i % 2 ? 2 : -3) + i * 1.85;
    ring(
      c,
      0,
      0,
      1.03 + i * 0.035,
      i % 2 ? lit : hot,
      i % 2 ? 0.04 : 0.022,
      a,
      a + 0.8 + Math.sin(a * 2) * 0.5
    );
  }
  c.globalCompositeOperation = 'source-over';
  // Angled visor
  c.beginPath();
  c.moveTo(-0.78, -0.24);
  c.quadraticCurveTo(-0.21, -0.68, 0.76, -0.37);
  c.quadraticCurveTo(0.99, -0.14, 0.81, 0.24);
  c.quadraticCurveTo(0.25, 0.75, -0.53, 0.36);
  c.quadraticCurveTo(-0.75, 0.21, -0.78, -0.24);
  const glass = c.createLinearGradient(-0.1, -0.46, 0.04, 0.41);
  glass.addColorStop(0, '#454479');
  glass.addColorStop(0.36, '#161334');
  glass.addColorStop(0.41, '#050416');
  glass.addColorStop(1, '#161337');
  c.fillStyle = glass;
  c.fill();
  c.strokeStyle = '#05051b';
  c.lineWidth = 0.044;
  c.stroke();
  ring(c, 0, 0, 0.84, '#ffffffb0', 0.049, 3.85, 4.48);
  disk(c, -0.67, -0.42, 0.055, '#fff');
  c.translate(0.16, 0);
  c.lineWidth = 0.08;
  c.lineCap = 'round';
  c.shadowColor = lit;
  c.shadowBlur = r * 0.18;
  for (let i of [-1, 1]) {
    c.save();
    c.scale(i, 1);
    c.translate(0.306, 0.012);
    if (face === 'out') {
      line(c, -0.11, -0.12, 0.11, 0.12, 'white', 0.086);
      line(c, 0.11, -0.12, -0.11, 0.12, 'white', 0.086);
    } else if (face === 'happy') {
      ring(c, 0, 0.045, 0.12, '#fff', 0.085, Math.PI, TAU);
    } else {
      c.beginPath();
      c.moveTo(-0.216, 0.055);
      c.lineTo(0.195, -0.18);
      c.quadraticCurveTo(0.19, 0.2, 0.01, 0.21);
      c.quadraticCurveTo(-0.18, 0.22, -0.216, 0.055);
      c.fillStyle = '#fff';
      c.fill();
    }
    c.restore();
  }
  c.restore();
}
export function titleArt(c, w, h, t, trails) {
  const s = Math.min(w, h),
    land = w >= h,
    r = s * (land ? 0.072 : 0.059);
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 2; i++) {
    const p = trails[i],
      pal = tones[i];
    for (let j = 0; j < 154; j++) {
      const f = (j * 0.618 + t * (0.094 + 0.014 * (j % 7))) % 1;
      const [x, y, width] = spline(p, (1 - f) * 5.92);
      const [xx, yy] = spline(p, (1 - f) * 5.92 + 0.055);
      const dy = Math.cos(j * 2.49 + t * 0.5) * width * 1.72;
      const dx = Math.sin(j * 5.8 + t * 0.7) * width * 1.22;
      c.globalAlpha = Math.min(1, Math.sin(f * Math.PI) * 1.8);
      if (j % 17 === 0) flare(c, x + dx, y + dy, s * (0.006 + (j % 8) * 0.0016), pal.lit);
      else line(c, x + dx, y + dy, xx + dx, yy + dy, j % 3 ? pal.lit : pal.pale, s * 0.0019);
    }
  }
  c.restore();
  trails.forEach((p, i) => {
    const x = p[0][0] + Math.sin(t * 2.2 + i) * s * 0.008,
      y = p[0][1] + Math.cos(t * 2.7 + i) * s * 0.011;
    spark(
      c,
      x,
      y,
      r * (1 + 0.028 * Math.cos(t * 3.5)),
      i,
      (land ? 0.36 : 0.49) + 0.07 * Math.sin(t * 1.8),
      t
    );
  });
}
