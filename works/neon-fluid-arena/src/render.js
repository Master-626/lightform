import { tones, TAU, clamp, randomSource, line, flare, halo, ring, disk, spark } from './scene.js';

const cyan = tones[0].hot,
  pink = tones[1].hot,
  amber = '#ffce40',
  danger = '#ff215e';
const colors = [cyan, pink, amber, '#a884ff'];
const rand = randomSource(882);
const stars = Array.from({ length: 162 }, () => [rand(), rand(), rand()]);
const font = '"Circuit", sans-serif';
const pad = (n) => String(n).padStart(6, '0');
function text(c, str, x, y, size, color = '#fff', align = 'center', lean = true, spacing = 0) {
  c.save();
  c.translate(x, y);
  if (lean) c.transform(1, 0, -0.145, 1, 0, 0);
  c.font = size + 'px ' + font;
  c.textAlign = align;
  c.textBaseline = 'middle';
  if (spacing) c.letterSpacing = spacing + 'px';
  c.fillStyle = color;
  c.shadowColor = '#020319';
  c.shadowBlur = 4;
  if (size >= 21) {
    c.lineJoin = 'round';
    c.strokeStyle = '#030418c9';
    c.lineWidth = 3.8;
    c.strokeText(str, 0, 0);
  }
  c.fillText(str, 0, 0);
  c.restore();
}
function path(c, pts, fill, stroke, lw = 1) {
  c.beginPath();
  for (let [x, y] of pts) c.lineTo(x, y);
  c.closePath();
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.lineWidth = lw;
    c.strokeStyle = stroke;
    c.stroke();
  }
}
function hex(c, r, fill, stroke, lw) {
  const pts = [];
  for (let i = 0; i < 6; i++) pts.push([r * Math.cos((i * TAU) / 6), r * Math.sin((i * TAU) / 6)]);
  path(c, pts, fill, stroke, lw);
}
function tip(c, txt, x, y, alpha) {
  if (alpha <= 0) return;
  c.save();
  c.globalAlpha = alpha;
  c.font = 'bold 15px Arial,sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const width = c.measureText(txt).width + 42;
  c.translate(x, y);
  c.beginPath();
  c.roundRect(-width / 2, -18, width, 36, 18);
  c.fillStyle = '#060724e3';
  c.strokeStyle = '#c0c0ff54';
  c.lineWidth = 1;
  c.fill();
  c.stroke();
  c.fillStyle = '#eef1ff';
  c.fillText(txt, 0, 0);
  c.restore();
}
function effects(c, g) {
  c.save();
  c.lineCap = 'round';
  for (const a of g.effects) {
    const u = a.life / a.max,
      hot = colors[a.id];
    c.globalAlpha = clamp(u * 2, 0, 1);
    if (a.type === 'chip') {
      c.globalCompositeOperation = 'lighter';
      line(c, a.x, a.y, a.x - a.vx * 0.043, a.y - a.vy * 0.043, hot, a.r * u);
      if (a.r > 3) disk(c, a.x, a.y, a.r * 0.72 * u, 'white');
    } else if (a.type === 'pop') {
      c.globalCompositeOperation = 'source-over';
      const y = clamp(a.y, g.top + 14, g.h - 25);
      halo(c, a.x, y, 37, '#090420', 0.76);
      text(c, a.text, a.x, y, 22 + 5 * u, hot);
    } else {
      const r = 8 + a.r * (1 - u * u);
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = u * 0.78;
      if (g.mode === 'duel') {
        ring(c, a.x, a.y, r, hot + '47', 7 * u + 2);
        ring(c, a.x, a.y, r + 4, hot + '80', 0.9);
      }
      ring(c, a.x, a.y, r, hot, 2.5 * u + 0.56);
      ring(c, a.x, a.y, r * 0.96, hot + '59', 8.6 * u);
      for (let i = 0; i < 6; i++) {
        const angle = (i * TAU) / 6 + u * 0.68;
        ring(c, a.x, a.y, r * 0.87, hot, 1.3 * u, angle, angle + 0.65);
      }
    }
  }
  c.restore();
}
function starfield(c, w, h, t) {
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let [x, y, z] of stars) {
    c.globalAlpha = 0.22 + 0.42 * (0.5 + 0.5 * Math.sin(z * 42 + t * 2.4));
    disk(c, w * x, (y * h + t * z * 8) % h, z ** 4 * 1.2 + 0.58, z < 0.45 ? '#ffaddd' : '#8dc6ff');
  }
  c.restore();
}
function grid(c, g) {
  const { w, h } = g;
  c.save();
  c.globalAlpha = 0.32;
  for (let x = (w / 2) % 54; x < w; x += 54) {
    line(c, x, 0, x, h, '#6c83e123', 0.9);
    for (let y = (h / 2) % 54; y < h; y += 54) {
      line(c, x - 2.4, y, x + 2.4, y, '#a0c9ff80', 0.96);
      line(c, x, y - 2.4, x, y + 2.4, '#a0c9ff80', 0.96);
    }
  }
  for (let y = (h / 2) % 54; y < h; y += 54) line(c, 0, y, w, y, '#6c83e123', 0.9);
  c.restore();
}
function trail(c, g, p, pal, boost) {
  const trail = p.trail;
  if (trail.length < 2) return;
  c.save();
  c.lineCap = 'round';
  c.globalCompositeOperation = 'lighter';
  for (let layer = 0; layer < 5; layer++) {
    const color = [pal.mid, pal.lit, pal.pale, pal.hot, pal.lit][layer];
    const weight = [34, 13, 3, 1.45, 1.9][layer] * (boost ? 1.36 : 1);
    const alpha = [0.14, 0.48, 0.94, 0.8, 0.75][layer];
    let xx = trail[0].x,
      yy = trail[0].y;
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i],
        b = trail[i - 1],
        u = clamp(1 - (g.time - a.time) / 0.52, 0.01, 1);
      let angle = Math.atan2(a.y - b.y, a.x - b.x);
      const dist = layer < 3 ? 0 : (layer === 3 ? 1 : -1) * (8 + 6 * Math.cos(u * 8 + g.time * 14));
      const x = a.x + Math.sin(angle) * dist,
        y = a.y - Math.cos(angle) * dist;
      c.globalAlpha = alpha * u;
      line(c, xx, yy, x, y, color, weight * u);
      if (!layer && i % 2 === 0) {
        c.globalAlpha = 0.75 * u;
        disk(c, x + 20 * Math.sin(a.time * 111), y + 16 * Math.cos(a.time * 73), 1.55 * u, pal.pale);
      }
      xx = x;
      yy = y;
    }
  }
  c.restore();
}
function drawPilot(c, g, p, duel) {
  const { x, y, r, id } = p,
    t = g.clock,
    pal = tones[id];
  const fever = !duel && g.fever > 0;
  const color = fever ? amber : pal.hot;
  c.save();
  if (fever) {
    halo(c, x, y, 94, amber, 0.68);
    ring(c, x, y, r + 15, amber, 2);
  }
  if (p.blink) c.globalAlpha = 0.57 + 0.42 * Math.cos(t * 31);
  trail(c, g, p, pal, fever || p.dash);
  // Aim the exhaust along velocity while keeping the pilot's face upright.
  const angle = Math.atan2(Math.sin(p.angle) * (id ? -1 : 1), Math.abs(Math.cos(p.angle)));
  c.save();
  // Lift the visor from the wake without obscuring a nearby collision.
  halo(c, x, y, 3.25 * r, '#03051b', 0.94);
  disk(c, x, y, r + 5, '#03051ed4');
  if (!duel && Math.cos(p.angle) < 0) {
    c.translate(2 * x, 0);
    c.scale(-1, 1);
  }
  spark(
    c,
    x,
    y,
    r * (p.dash ? 1.09 : 1),
    id,
    duel ? (g.wide ? 0 : id ? -0.06 : 0.06) : clamp(angle, -0.6, 0.6),
    t,
    p.blink ? 'out' : fever ? 'happy' : 'fight'
  );
  c.restore();
  const radius = r + (duel ? 11 : 9);
  const fraction = clamp(1 - p.cd / (duel ? 0.68 : fever ? 0.18 : 0.43), 0, 1);
  ring(c, x, y, radius, '#050720df', 7.4);
  ring(c, x, y, radius, pal.mid + '76', 2.8);
  ring(c, x, y, radius, color, 3.1, -Math.PI / 2, -Math.PI / 2 + TAU * fraction);
  if (p.blink) ring(c, x, y, r + 16, '#fff', 1.8);
  if (duel) {
    const dy = y < 79 ? 61 : -61;
    c.translate(x, y);
    // Only advertise a pulse when the core is in range and the pilot is ready.
    const dx = g.core.x - x,
      aimY = g.core.y - y;
    if (!p.cd && !g.afterGoal && Math.hypot(dx, aimY) <= g.reach) {
      c.save();
      c.rotate(Math.atan2(aimY, dx));
      path(
        c,
        [
          [37, -8],
          [47, 0],
          [37, 8],
          [40, 0],
        ],
        pal.pale,
        '#070626',
        2
      );
      c.restore();
    }
    c.translate(0, dy);
    path(
      c,
      [
        [-20, -12],
        [23, -12],
        [18, 9],
        [14, 12],
        [-23, 12],
        [-19, -10],
      ],
      '#070827eb',
      color,
      1.4
    );
    text(c, 'P' + (id + 1), 0, 0, 16, '#fff');
  }
  c.restore();
}
function aim(c, orb, time) {
  // Use the same target as the Space key. Taps choose their own destination.
  c.save();
  c.translate(orb.x, orb.y);
  const r = 28 + Math.sin(time * 6) * 1.9;
  for (let i = 0; i < 4; i++) {
    c.rotate(Math.PI / 2);
    path(
      c,
      [
        [r, -5],
        [r + 5, -5],
        [r + 5, 5],
        [r, 5],
        [r, 1],
        [r - 4, 0],
        [r, -1],
      ],
      '#d4ffff',
      '#061539',
      1.45
    );
  }
  c.restore();
}
function orb(c, a, t) {
  c.save();
  c.translate(a.x, a.y);
  const age = t * 2.4 + a.a,
    r = 15 + Math.cos(age) * 1.15;
  c.globalCompositeOperation = 'lighter';
  halo(c, 0, 0, 45, '#ff770f', 0.6);
  halo(c, 0, 0, 24, '#ffaf27', 0.9);
  ring(c, 0, 0, r + 3, amber + '88', 1);
  for (let i = 0; i < 3; i++) {
    const f = age + (i * TAU) / 3;
    ring(c, 0, 0, r + 4, amber, 1.9, f, f + 1.26);
  }
  c.globalCompositeOperation = 'source-over';
  const g = c.createRadialGradient(-4, -6, 1, 0, 0, 16);
  g.addColorStop(0, '#fffeda');
  g.addColorStop(0.36, '#fff348');
  g.addColorStop(0.74, '#ff9800');
  g.addColorStop(1, '#d34500');
  disk(c, 0, 0, r + 1, '#361742');
  disk(c, 0, 0, r - 1, g);
  ring(c, 0, 0, r - 1, '#fff7a7', 1.6);
  path(
    c,
    [
      [0, -10],
      [6, 0],
      [0, 10],
      [-6, 0],
    ],
    '#fffde4'
  );
  path(
    c,
    [
      [0, -10],
      [6, 0],
      [0, 2],
    ],
    '#fff7a1'
  );
  path(
    c,
    [
      [0, 10],
      [-6, 0],
      [0, 2],
    ],
    '#ffc43b'
  );
  flare(c, Math.cos(age) * (r + 2), Math.sin(age) * (r + 2), 7 + 2 * Math.cos(t * 5), amber);
  c.restore();
}
function well(c, a, t) {
  const { x, y, r, angle } = a,
    left = a.life - a.age;
  c.save();
  c.translate(x, y);
  if (a.age < 0.86 || left < 1.2) {
    const warn = a.age < 0.86;
    const radius = warn ? 44 + 20 * (1 - a.age) : r + 14;
    c.setLineDash([6, 6]);
    ring(c, 0, 0, radius, '#ff557aad', 1.8);
    c.setLineDash([]);
    if (warn) text(c, '!', 0, -radius - 14, 17, '#ff659a');
  }
  if (r < 1) {
    c.restore();
    return;
  }
  c.scale(r / 40, r / 40);
  c.rotate(angle + t * 1.8);
  c.globalCompositeOperation = 'lighter';
  halo(c, 0, 0, 114, '#d10049', 0.58);
  halo(c, 0, 0, 62, '#ff0048', 0.91);
  for (let i = 0; i < 56; i++) {
    const f = (i * 0.034 + t * 0.24) % 1,
      ang = i * 1.57 + f * f * 7;
    const radius = 38 + 40 * (1 - f);
    c.globalAlpha = f * 0.88;
    ring(
      c,
      0,
      0,
      radius,
      i % 3 ? '#ff2680' : '#ff6541',
      i % 4 === 0 ? 2.5 : 1,
      ang,
      ang + 0.027 + (i % 9) * 0.09
    );
  }
  c.globalAlpha = 1;
  for (let i = 0; i < 5; i++) {
    const aa = i * 1.2566;
    c.rotate(1.2566);
    c.beginPath();
    c.moveTo(34, 3);
    c.bezierCurveTo(53, 7 + Math.sin(aa + t * 4) * 6, 26, 53, -29, 48);
    c.bezierCurveTo(22, 46, 33, 14, 34, 3);
    c.fillStyle = '#ff2445d9';
    c.fill();
    path(
      c,
      [
        [55, -4],
        [64, 0],
        [55, 4],
      ],
      '#ff4f69'
    );
  }
  c.globalCompositeOperation = 'source-over';
  const rim = c.createRadialGradient(0, 0, 12, 0, 0, 43);
  rim.addColorStop(0, '#020119');
  rim.addColorStop(0.44, '#090018');
  rim.addColorStop(0.63, '#530027');
  rim.addColorStop(0.8, '#ff0642');
  rim.addColorStop(0.94, '#ffac6f');
  rim.addColorStop(1, '#fb1541');
  disk(c, 0, 0, 42, rim);
  ring(c, 0, 0, 37, '#ffecae', 2.8);
  disk(c, 0, 0, 29, '#030218');
  ring(c, 0, 0, 28, '#9c0047', 1.4);
  c.rotate(-angle - t * 1.8);
  c.save();
  c.rotate(-0.36 + Math.sin(t) * 0.13);
  c.scale(1, 0.24);
  for (let i = 0; i < 3; i++) ring(c, 0, 0, 64 + i * 3, i === 1 ? '#ffbcc0' : '#ff1662', 2.8, 0, Math.PI);
  c.restore();
  c.rotate(t * 0.92);
  for (let i = 0; i < 3; i++) {
    c.rotate(TAU / 3);
    ring(c, 0, 0, 24, '#ef0154', 1.4, 0, 0.84);
  }
  c.restore();
}
function plasma(c, g) {
  const b = g.beam;
  c.save();
  c.lineCap = 'round';
  for (let [start, end] of [
    [0, b.gap - 85],
    [b.gap + 85, g.w],
  ]) {
    if (b.age <= 1) {
      c.setLineDash([9, 7]);
      line(c, start, b.y, end, b.y, danger, 3);
      c.setLineDash([]);
      for (let x = start + 8; x < end; x += 24)
        path(
          c,
          [
            [x - 6, b.y + 10],
            [x + 6, b.y + 10],
            [x, b.y + 17],
          ],
          '#ff607b'
        );
    } else {
      c.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) {
        c.beginPath();
        for (let x = start; x < end; x += 4)
          c.lineTo(x, g.beamY(x) + (i === 2 ? 5 * Math.sin(x / 12 + g.time * 7) : 0));
        c.lineWidth = [33, 11, 2, 3][i];
        c.strokeStyle = ['#ff155329', '#ff095489', '#ff73c3', '#ffebdf'][i];
        c.stroke();
      }
      const x = start === 0 ? end : start;
      flare(c, x, g.beamY(x), 23, danger);
    }
  }
  c.restore();
}
function heart(c, x, y, on) {
  c.save();
  c.translate(x, y);
  if (on) halo(c, 0, 0, 21, danger, 0.31);
  path(
    c,
    [
      [0, -6],
      [4, -10],
      [10, -10],
      [14, -6],
      [14, 0],
      [0, 13],
      [-14, 0],
      [-14, -6],
      [-10, -10],
      [-4, -10],
    ],
    on ? '#ff2869' : '#30264c',
    on ? '#ff83ac' : '#63577a',
    1.25
  );
  if (on)
    path(
      c,
      [
        [-11, -5],
        [-8, -8],
        [-5, -8],
        [-11, -2],
      ],
      '#ffe0e3'
    );
  c.restore();
}
function soloHud(c, g) {
  const { w, combo, rage, fever, safeTop } = g;
  c.save();
  const grad = c.createLinearGradient(0, 0, 0, g.top + 35);
  grad.addColorStop(0, '#03051dfa');
  grad.addColorStop(0.72, '#050824ed');
  grad.addColorStop(1, '#06092600');
  c.fillStyle = grad;
  c.fillRect(0, 0, w, g.top + 35);
  c.translate(0, safeTop);
  text(c, 'SCORE', 24, 23, 13, '#aab4eb', 'left', false, 2.1);
  text(c, pad(g.score), 24, 48, 31, '#ffffff', 'left', true, 0.55);
  for (let i = 0; i < 3; i++) heart(c, w * 0.53 + (i - 1) * 37, 40, g.lives > i);
  const x = 24,
    y = 86;
  const end = w - 155;
  path(
    c,
    [
      [x, y + 2],
      [x + 7, y - 9],
      [x + 14, y - 9],
      [x + 9, y - 2],
      [x + 15, y - 2],
      [x + 4, y + 10],
      [x + 6, y + 2],
    ],
    fever ? amber : pink
  );
  text(c, 'RAGE', x + 21, y, 16, fever ? amber : pink, 'left');
  const fill = c.createLinearGradient(90, 0, end, 0);
  fill.addColorStop(0, '#ff337e');
  fill.addColorStop(0.65, '#ff625d');
  fill.addColorStop(1, '#ffee66');
  const n = Math.floor((end - 104) / 14);
  for (let i = 0; i < n; i++) {
    const a = 104 + ((end - 104) * i) / n,
      b = 104 + ((end - 104) * (i + 1)) / n - 2;
    path(
      c,
      [
        [a + 4, y - 6],
        [b + 4, y - 6],
        [b, y + 6],
        [a, y + 6],
      ],
      i < n * rage * 0.01 ? fill : '#34315b'
    );
  }
  const mult = fever ? 2 : 1;
  text(c, 'X' + Math.max(1, combo) * mult, w - 94, y, 22, fever ? amber : cyan, 'right');
  text(c, 'COMBO', w - 23, y, 15, '#d2deff', 'right');
  if (g.comboTime > 0) line(c, w - 137, y + 14, w - 137 + (g.comboTime / 2.7) * 114, y + 14, cyan, 2);
  c.restore();
  if (g.time < 4.3 && g.dashCount < 2)
    tip(
      c,
      g.keyboardActive ? 'WASD or arrows    /    Space to dash' : 'Drag to steer    /    Tap to dash',
      g.w * 0.5,
      g.h - 43,
      clamp((4.3 - g.time) * 1.7, 0, 1)
    );
  else if (fever) tip(c, 'RAGE   •   2× score + invincible', g.w * 0.5, g.h - 43, Math.min(1, g.fever * 2));
  else
    text(
      c,
      'WAVE ' + String(g.wave).padStart(2, '0'),
      g.w / 2,
      g.h - 23,
      14,
      '#d2d5fc',
      'center',
      false,
      1.85
    );
}
function court(c, g) {
  const { wide, w, h, clock: t, points } = g;
  c.save();
  c.translate(w / 2, h / 2);
  if (!wide) c.rotate(-Math.PI / 2);
  const zone = g.long / 2;
  c.setLineDash([7, 8]);
  line(c, 0, -270, 0, 270, '#dadbff63', 1.75);
  c.setLineDash([]);
  ring(c, 0, 0, 104, '#978bff42', 2.1);
  ring(c, 0, 0, 97, '#978bff46', 0.8);
  for (let i = 0; i < 64; i++) {
    let a = (i * TAU) / 64;
    ring(c, 0, 0, 100, i % 8 ? '#a5bfff66' : '#fff', i % 8 ? 2 : 4, a, a + 0.015);
  }
  for (let i = 0; i <= 1; i++) {
    const { hot, lit, mid } = tones[i];
    c.save();
    if (i) c.rotate(Math.PI);
    c.translate(-zone, 0);
    const grad = c.createLinearGradient(0, 0, zone, 0);
    grad.addColorStop(0, mid + '38');
    grad.addColorStop(0.4, mid + '14');
    grad.addColorStop(1, mid + '00');
    c.fillStyle = grad;
    c.fillRect(0, -270, zone, 540);
    for (let sign of [-1, 1]) {
      c.save();
      c.scale(1, sign);
      path(
        c,
        [
          [0, 152],
          [21, 164],
          [21, 236],
          [38, 253],
          [zone - 20, 253],
          [zone, 270],
          [0, 270],
        ],
        mid + '2a'
      );
      line(c, 23, 172, 23, 235, lit, 2);
      line(c, 23, 235, 40, 252, lit, 2);
      line(c, 40, 252, zone - 22, 252, lit + '8c', 2);
      for (let j = 0; j < 5; j++) line(c, 54 + j * 13, 258, 60 + j * 13, 265, lit + 'ad', 4);
      flare(c, 10, 152, 14, hot);
      c.restore();
    }
    c.save();
    c.scale(0.6, 1);
    ring(c, 0, 0, 174, lit + '6b', 2, -Math.PI / 2, Math.PI / 2);
    c.setLineDash([7, 10]);
    ring(c, 0, 0, 162, lit + '7c', 2, -Math.PI / 2, Math.PI / 2);
    c.restore();
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.scale(0.5, 1.55);
    halo(c, 0, 0, 150, lit, 0.5);
    c.restore();
    line(c, 10, -151, 10, 151, lit + '7a', 18);
    line(c, 10, -151, 10, 151, lit, 9);
    line(c, 10, -151, 10, 151, '#fff', 3);
    for (let j = 0; j < 3; j++) {
      let x = 32 + j * 14;
      c.globalAlpha = 0.42 + 0.31 * Math.sin(t * 4 + j);
      path(
        c,
        [
          [x, -23],
          [x - 11, 0],
          [x, 23],
          [x + 7, 23],
          [x - 4, 0],
          [x + 7, -23],
        ],
        hot
      );
    }
    c.restore();
  }
  c.restore();
  // Keep the scoreboard right side up for a shared recording.
  if (!wide) {
    c.save();
    c.translate(56, 65 + g.safeTop);
    path(
      c,
      [
        [-40, -44],
        [40, -44],
        [40, 36],
        [32, 44],
        [-40, 44],
      ],
      '#050723e9',
      '#bcacff65'
    );
    for (let i = 0; i < 2; i++) {
      const y = i ? -20 : 20;
      text(c, 'P' + (i + 1), -15, y, 16, colors[i]);
      text(c, points[i], 16, y, 23);
    }
    line(c, -30, 0, 30, 0, '#b8b1f057', 1);
    c.restore();
    return;
  }
  const base = w / 2;
  const y = wide ? 44 : 43 + g.safeTop;
  c.save();
  c.translate(base, y);
  if (g.core.y < 111 && Math.abs(g.core.x - w / 2) < 145) c.globalAlpha = 0.29;
  path(
    c,
    [
      [-119, -28],
      [119, -28],
      [119, 18],
      [108, 29],
      [-108, 29],
      [-119, 18],
    ],
    '#090923d9',
    '#9790ff4f'
  );
  // The three lights on each side track the win condition at a glance.
  for (let i = 0; i < 2; i++) {
    const sign = i ? 1 : -1;
    line(c, sign * 119, -27, sign * 37, -27, colors[i], 2.3);
    for (let j = 0; j < 3; j++) {
      const x = sign * (96 - j * 18);
      if (j < points[i]) halo(c, x, 20, 15, colors[i], 0.55);
      line(c, x - 7, 20, x + 7, 20, j < points[i] ? colors[i] : colors[i] + '54', 3.4);
    }
  }
  text(c, 'P1', -92, 0, 18, cyan);
  text(c, points[0], -52, 0, 31);
  text(c, 'VS', 0, 0, 14, '#b3acdc');
  text(c, points[1], 52, 0, 31);
  text(c, 'P2', 92, 0, 18, pink);
  c.restore();
}
function drawCore(c, g) {
  const b = g.core,
    t = g.clock;
  c.save();
  const pal = b.last < 0 ? { mid: '#7437ff', lit: '#ffb22b', pale: '#ffffff', hot: amber } : tones[b.last];
  trail(c, g, b, pal, false);
  c.translate(b.x, b.y);
  c.globalCompositeOperation = 'lighter';
  halo(c, 0, 0, 92, pal.lit, 0.83);
  halo(c, 0, 0, 45, amber, 0.9);
  for (let i = 0; i < 3; i++) {
    const a = t * 1.7 + (i * TAU) / 3;
    ring(c, 0, 0, 30, pal.hot, 2.2, a, a + 1.13);
  }
  c.globalCompositeOperation = 'source-over';
  c.rotate(t * 0.8);
  // Bevels keep the gold core distinct when a bright pulse passes under it.
  hex(c, 26, '#341031', '#ffcc48', 1.7);
  const facets = ['#ffba21', '#fff789', '#fa7610', '#ffe05e', '#fffde5', '#ff9b0f'];
  for (const color of facets) {
    path(
      c,
      [
        [0, 0],
        [22, 0],
        [11, 19.05],
      ],
      color,
      color,
      0.6
    );
    c.rotate(TAU / 6);
  }
  hex(c, 15, '#ffca17', '#fffbe2', 1.8);
  hex(c, 10, 'white');
  flare(c, -12, -11, 14, amber);
  c.restore();
}
function duelHud(c, g) {
  const remain = clamp(5.7 - g.time, 0, 1);
  const line1 = g.keyboardActive
    ? 'WASD + Space      /      Arrows + Enter'
    : 'Drag your half   /   Tap to pulse';
  const hintY = g.h - (g.wide ? 51 : 81);
  const overlaps = (p) => Math.abs(p.x - g.w / 2) < 190 && Math.abs(p.y - hintY) < 64;
  if (remain > 0 && !overlaps(g.core) && !g.pilots.some(overlaps)) tip(c, line1, g.w / 2, hintY, remain);
  if (g.wide) text(c, 'FIRST TO 3', g.w / 2, 90, 12, '#d3cefa', 'center', false, 2);
  else if (remain > 0) text(c, 'FIRST TO 3', g.w / 2, 126, 13, '#d3cefa', 'center', false, 2);
}
export function render(c, g) {
  const { w, h, mode, clock: t, shake } = g;
  c.save();
  c.scale(g.scale, g.scale);
  c.save();
  c.translate(shake * Math.cos(t * 227), shake * Math.sin(t * 158));
  if (mode !== 'zen') {
    grid(c, g);
    starfield(c, w, h, t);
  }
  if (mode === 'solo') {
    if (g.beam) plasma(c, g);
    if (g.keyboardActive && !g.pilots[0].cd) aim(c, g.nearestOrb(), t);
    for (let a of g.orbs) orb(c, a, t);
    for (let a of g.wells) well(c, a, t);
  } else if (mode === 'duel') court(c, g);
  // Burst sprites can't erase a pilot or the core on a scoring frame.
  effects(c, g);
  if (mode === 'solo') drawPilot(c, g, g.pilots[0], false);
  if (mode === 'duel') {
    for (let p of g.pilots) drawPilot(c, g, p, true);
    drawCore(c, g);
  }
  c.restore();
  if (g.flash > 0.01) {
    c.fillStyle = 'rgba(255,219,236,' + g.flash + ')';
    c.fillRect(0, 0, w, h);
  }
  if (mode === 'solo') soloHud(c, g);
  if (mode === 'duel') duelHud(c, g);
  if (g.banner) {
    const a = g.banner;
    c.globalAlpha = clamp(a.time * 4, 0, 1);
    text(c, a.text, w / 2, h * 0.47, 43, colors[a.id]);
  }
  if (mode === 'zen' && !document.body.classList.contains('clean')) {
    tip(c, 'Drag to paint   /   Tap to ripple', w / 2, h - 105, clamp(3.8 - g.zenIdle, 0, 1));
  }
  c.restore();
}
