import {
  c,
  poly,
  line,
  oval,
  round,
  rect,
  path,
  shape,
  grad,
  vg,
  group,
  text,
  body,
  letters,
  sparkle,
  sin,
  PI,
  min,
  max,
  clamp,
  seed,
} from './draw.js';
const ink = '#0c0b2a',
  cyan = '#61f9ff',
  yellow = '#ffe453',
  pink = '#ff3869',
  white = '#fff';
const pad = (n) => String(n).padStart(2, '0');
let state, T, W, H, u, add, phone;
const tr = (en, zh) => (state.zh ? zh : en);
const gemRng = seed(1603);
const gems = Array.from({ length: 36 }, () => [gemRng(), gemRng(), gemRng(), gemRng()]);
function gem(x, y, size, ang, warm = false) {
  group(x, y, size, ang, () => {
    const color = warm ? '#ff488d' : '#43f6ff';
    poly(
      [-0.73, -0.44, 0.98, -0.86, 0.1, 0.88, -0.56, 0.28],
      grad(-0.6, -0.45, 0.75, 0.54, '#fff', color, '#3736b8'),
      white,
      0.043,
    );
    poly([-0.73, -0.44, 0.17, -0.17, 0.1, 0.88, -0.56, 0.28], warm ? '#f3318d' : '#346be7');
    poly([0.98, -0.86, 0.17, -0.17, 0.1, 0.88], warm ? '#ffadb9' : '#69f9ff');
    line([-0.65, -0.41, 0.17, -0.17, 0.98, -0.86], '#fff', 0.046);
  });
}
function heart(x, y, s) {
  group(x, y, s, 0, () => {
    shape(
      'M0 -9 C-10 -22 -26 -11 -17 3 L0 19 L17 3 C26 -11 10 -22 0 -9Z',
      vg(-16, 35, '#ff8598', '#ff215c', '#c61054'),
      ink,
      2.4,
    );
    line([-21, 0, -9, 0, -5, -6, 0, 9, 5, -4, 8, 0, 20, 0], white, 2.5);
  });
}
function icon(name, x, y, k, col = white) {
  group(x, y, k / 32, 0, () => {
    if (name === 'cup') {
      shape(
        'M-11 -13H11L9 -3Q8 4 2 6V9H6L8 13H-8L-6 9H-2V6Q-8 4 -9 -3Z',
        vg(-13, 26, '#fffb91', '#ffca28', '#ff8c17', '#ffdd34'),
      );
      for (let d of [-1, 1]) {
        line([d * 10, -10, d * 15, -10, d * 14, -4, d * 8, 0], '#ffc328', 2.6);
      }
      line([-7, -10, -6, -4], '#fffab8', 2.4);
      line([-10, 14, 10, 14], '#ffe16a', 2.6);
    } else if (name === 'sound' || name === 'mute') {
      poly([-14, -6, -8, -6, 1, -13, 1, 13, -8, 6, -14, 6], col);
      if (name === 'mute') {
        line([6, -5, 15, 5], col, 3.5);
        line([15, -5, 6, 5], col, 3.5);
      } else shape('M6 -6 Q12 0 6 6 M10 -11 Q20 0 10 11', null, col, 3.2);
    } else if (name === 'pause') {
      for (let d of [-1, 1]) round(6 * d - 3.5, -12, 7, 24, 1.7, col);
    } else if (name === 'home') {
      poly([-15, -2, 0, -15, 15, -2, 12, -2, 12, 12, 4, 12, 4, 2, -4, 2, -4, 12, -12, 12, -12, -2], col);
    } else if (name === 'close') {
      line([-10, -10, 10, 10], col, 4.2);
      line([-10, 10, 10, -10], col, 4.2);
    } else if (name === 'run') {
      oval(6, -11, 4.1, 4.1, col);
      line([-13, 0, -6, -7, 3, -6, 6, 1, 14, -2], col, 3.8);
      line([2, -5, -3, 3, 5, 7, 3, 15], col, 4.5);
      line([-3, 3, -8, 10, -16, 10], col, 4);
      line([-4, 1, 0, -4], col, 5.4);
    } else if (name === 'race') {
      for (let i = 1; i >= 0; i--) {
        const x = i ? 6 : -5;
        oval(x, i ? -7.5 : -9.5, i ? 5.4 : 6, i ? 5.4 : 6, col, ink, 1.5);
        shape(
          i ? 'M-1 11V7Q-1 -1 6 -1Q15 -1 15 8V11Z' : 'M-16 13V8Q-16 -2 -5 -2Q6 -2 6 8V13Z',
          col,
          ink,
          2.2,
        );
      }
    } else if (name === 'go') {
      poly([-10, -13, 13, 0, -10, 13], col);
    } else if (name === 'retry') {
      shape('M-6 -11A12 12 0 1 1 -12 4', null, col, 4);
      poly([-5, -16, -5, -5, -15, -8], col);
    } else if (name === 'skull') {
      shape('M-12 3Q-18 -13 0 -14Q18 -13 12 3L8 7V12H-8V7Z', col);
      for (let d of [-1, 1]) {
        oval(5.5 * d, 0, 3.6, 3.8, ink);
        line([3 * d, 12, 3 * d, 9], ink, 2);
      }
      poly([0, 3, -2, 6, 2, 6], ink);
    } else if (name === 'bolt') poly([1, -14, -12, 3, -2, 3, -5, 15, 12, -4, 3, -4, 9, -14], col);
    else if (name === 'flag') {
      line([-10, 13, -10, -13], col, 3);
      poly([-9, -12, 13, -12, 8, -5, 13, 2, -9, 2], col);
    } else text(name, 0, 0, name === '?' ? 21 : 16, col, 28, 0);
  });
}
function titleLine(s, y, height, width, tint, t) {
  const [p, gw] = letters(s, 0.73);
  c.save();
  c.translate(0, y);
  c.transform(width / gw, 0, -height * 0.019, height / 10, 0, 0);
  c.translate(-gw * 0.5, -5);
  const deep = tint ? '#0d5eac' : '#5a6cba',
    light = tint ? '#80fdff' : '#ffffff';
  for (const d of [1.45, 0.9, 0]) {
    c.save();
    c.translate(0.065 * d, d);
    shape(p, ink, ink, 1.84);
    c.restore();
  }
  for (let d = 1.16; d > 0.02; d -= 0.24) {
    c.save();
    c.translate(0.05 * d, d);
    shape(p, deep, '#19193f', 0.24);
    c.restore();
  }
  shape(
    p,
    tint
      ? vg(0, 10, '#dfffff', '#7ffbff', '#37e9ff', '#03beff', '#0b9eff')
      : vg(0, 10, '#fff', '#fff', '#f8fdff', '#deedff', '#aed6ff'),
    light,
    0.17,
  );
  c.clip(p, 'evenodd');
  poly([-2, 10, gw + 2, 4, gw + 2, 10], tint ? '#3067f132' : '#89baf929');
  for (let x = 0; x < gw; x += 12) {
    poly([x + 1, -1, x + 3, -1, x - 1, 11, x - 3, 11], '#ffffff1f');
  }
  const dx = ((t * 0.22) % 1) * gw * 2 - gw * 0.5;
  poly([dx, 0, dx + 3.3, 0, dx - 1, 10, dx - 6, 10], '#ffffff59');
  for (const [x, flip] of tint
    ? [
        [2, 0],
        [23, 1],
        [47, 0],
      ]
    : [
        [6, 1],
        [18, 0],
        [39, 1],
      ]) {
    c.save();
    c.translate(x, flip ? 10 : 0);
    c.scale(1, flip ? -1 : 1);
    poly(
      [-0.95, -0.3, 0.48, 1.6, 0.17, 2.18, 3.85, 4.87, 1.01, 2.08, 1.2, 1.5, 0.15, -0.2],
      tint ? '#0a81c9' : '#7da4d5',
    );
    poly([0.63, 1.8, -1.6, 3.2, 0.2, 1.7], tint ? '#086aa9' : '#7a8ec1');
    line([1.2, 1.55, 1, 2.1, 3.85, 4.87], white, 0.17);
    c.restore();
  }
  c.restore();
}
function logo(x, y, k) {
  group(x, y, k, -0.058, () => {
    for (let j = 0; j < 32; j++) {
      const [a, b, s, d] = gems[j],
        side = j % 2 ? 1 : -1;
      const px = (178 + a * 61) * side,
        py = -92 + b * 177 + sin(T * 1.3 + j) * 5;
      gem(px, py, 3 + s * s * 17, d * 5 + T * 0.38, j % 5 === 1);
    }
    for (let d of [-1, 1]) {
      for (let j = 0; j < 3; j++) {
        const px = d * (155 + j * 4),
          py = -44 + 66 * j;
        poly(
          [px, py - 14, px + d * (74 - j * 12), py - 26, px + d * 18, py, px, py + 13],
          j % 2 ? cyan : pink,
        );
      }
    }
    poly(
      [
        -179, -91, -109, -91, -98, -118, 125, -118, 144, -90, 200, -90, 178, 0, 205, 0, 187, 97, -204, 97,
        -190, 0, -181, 0,
      ],
      ink,
    );
    titleLine('GLASS', -46, 80, 353, false, T);
    titleLine('BRIDGE', 37, 80, 383, true, T);
    // Heartbeat strip and the rough racing pennant.
    poly([-142, -88, -111, -127, 139, -126, 116, -88], ink);
    for (const d of [-1, 1]) {
      line(
        [d * 118, -111, d * 134, -111, d * 139, -119, d * 146, -101, d * 152, -111, d * 178, -111],
        ink,
        7,
      );
      line(
        [d * 118, -111, d * 134, -111, d * 139, -119, d * 146, -101, d * 152, -111, d * 178, -111],
        pink,
        3.1,
      );
    }
    heart(-91, -110, 0.91 + 0.048 * sin(T * 5));
    text('HEARTBEAT', 20, -109, 18, white, 181, 0.17, 2.35);
    c.save();
    c.translate(0, 103);
    c.rotate(0.014);
    poly([-155, -15, 154, -23, 132, 20, -147, 24, -130, 18, -166, 19], ink);
    poly(
      [
        -167, -12, -121, -18, 99, -18, 170, -24, 141, -15, 155, -14, 130, 11, 148, 12, 112, 16, -153, 18,
        -124, 10, -171, 14, -151, 7, -164, 6, -143, -7,
      ],
      grad(0, -16, 0, 17, '#ff5370', '#fc2052', '#e40d51'),
    );
    for (let d of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        let x = d * (115 + i * 10);
        poly([x - 5, 10, x + 4, -9, x + 9, -9, x, 10], d === 1 ? '#ff9b95' : '#ffc1ba');
      }
    }
    text('RAGE DASH', 0, 0, 25, white, 201, 0.21, 1.56);
    c.restore();
    sparkle(-127, -86, 13 + 5 * sin(T * 3.1));
    sparkle(162, -2, 13 + 8 * sin(T * 3.5));
    sparkle(-183, 66, 9 + 6 * sin(T * 2.7));
  });
}
function bevel(w, h, sl = 0, cut = 8) {
  const a = w / 2,
    b = h / 2;
  return [-a + cut + sl, -b, a + sl, -b, a - sl, b - cut, a - cut - sl, b, -a - sl, b, -a + sl, -b + cut];
}
function action(key, x, y, width, label, symbol, primary = true, height = 70, iconColor = cyan) {
  const k = height / 70;
  const { hover, down } = add(key, label, x, y, width, height + 6);
  c.save();
  c.translate(x, y + (down ? 4 : hover ? -2 : 0));
  c.scale(k, k);
  const w = width / k,
    a = w / 2;
  const edge = primary ? '#ffdb24' : iconColor;
  if (!down) {
    c.save();
    c.translate(0, 7);
    poly(bevel(w, 69, 7, 12), primary ? '#cb5516' : '#1d2876', ink, 7);
    c.restore();
  }
  poly(bevel(w, 70, 7, 12), edge, ink, 7);
  poly(bevel(w, 70, 7, 12), primary ? '#ff961c' : edge);
  const plate = bevel(w - 5, 64, 7, 11);
  poly(
    plate,
    primary
      ? vg(-32, 64, '#fff781', '#ffea3b', '#ffd324', '#ffb81a')
      : vg(-33, 66, hover ? '#355c8d' : '#264070', '#181b4a', '#181843'),
  );
  c.save();
  path(plate);
  c.clip();
  poly([-a, -32, a, -32, a, -11, -a, 11], primary ? '#fffbb532' : '#b6edff0d');
  for (let i = 0; i < 4; i++) {
    const dx = i * 12;
    poly(
      [-a + dx - 25, 34, -a + dx + 13, -34, -a + dx + 21, -34, -a + dx - 17, 34],
      primary ? '#ff972d46' : '#1ef2ff17',
    );
  }
  const frac = (T * 0.36 + 0.25) % 1;
  if (primary && frac < 0.46) {
    const x = w * (frac * 2.8 - 0.65);
    poly([x - 65, 35, x - 20, -35, x + 18, -35, x - 27, 35], '#ffffff35');
  }
  if (hover) rect(-a, -35, w, 70, '#ffffff1c');
  c.restore();
  line([-a + 19, -31, a + 1, -31], primary ? '#fffeb6' : '#c0feff', 2);
  const color = primary ? ink : white;
  for (const i of [0, 1]) {
    let x = a - 43 + i * 13;
    poly(
      [x - 3, -12, x + 4, -12, x + 13, 0, x, 12, x - 7, 12, x + 6, 0],
      primary ? (i ? ink : '#aa651b') : i ? cyan : '#2995c2',
    );
  }
  icon(symbol, -a + 43, 0, 35, primary ? ink : iconColor);
  text(label, 4, 0, state.zh ? 26 : 22, color, w - 132, 0.16, 1);
  if (primary) sparkle(a * 0.64, -31, 6 + 3 * sin(T * 5), '#ffffec');
  c.restore();
}
function small(key, label, x, y, sym, k = 46) {
  const { hover, down } = add(key, label, x, y, k + 6, k + 5);
  group(x, y + (down ? 3 : 0), k / 46, 0, () => {
    poly(bevel(46, 46, 2, 8), hover ? '#234174' : '#100f31e8', ink, 3);
    poly(bevel(46, 46, 2, 8), null, hover ? white : '#b8d0ffb3', 1.6);
    icon(sym, 0, 0, sym === '中' || sym === 'EN' ? 29 : 26);
  });
}
function stat(x, y, w, label, value, sym, color) {
  group(x, y, 1, 0, () => {
    poly(bevel(w, 45, 3, 8), '#100e31e6', ink, 3);
    poly(bevel(w, 45, 3, 8), null, '#c5cdff8f', 1.5);
    icon(sym, -w / 2 + 25, -1, 28, color);
    text(label, -w / 2 + 70, 0, 13, color, 49, 0.08, 1);
    text(value, w / 2 - 27, -1, 20, white, w - 108);
  });
}
function buttonsTop() {
  const margin = phone ? 45 : 47;
  small('sound', tr('Sound', '声音'), W - margin, margin, state.mute ? 'mute' : 'sound');
  small('help', tr('How to play', '玩法'), W - margin - 59, margin, '?');
  small('lang', tr('中文', 'English'), W - margin - 118, margin, state.zh ? 'EN' : '中');
}
function title() {
  const x = phone ? W / 2 : max(242, W * 0.264);
  const y = phone ? H * 0.194 : H * 0.354;
  const k = phone ? min(1.01, (H * 0.22) / 249) : min(1.01, (H * 0.421) / 249);
  logo(x, y + 1.8 * sin(T * 1.72), k);
  const width = phone ? 414 : 374,
    delta = phone ? 94 : 88;
  const top = phone ? H - min(166, H * 0.18) : H * 0.683;
  action('solo', x, top, width, tr('SOLO CHALLENGE', '单人挑战'), 'run', true, phone ? 77 : 69);
  action('battle', x, top + delta, width, tr('2P FRIEND BATTLE', '双人对战'), 'race', false, phone ? 75 : 68);
  stat(98, phone ? 45 : 47, 148, tr('BEST', '最佳'), state.best, 'cup', yellow);
  buttonsTop();
}

export function drawUI(w, h, isPhone, s, time, control) {
  state = s;
  phone = isPhone;
  T = time;
  u = phone ? min(w / 540, h / 880) : min(w / 940, h / 540);
  W = w / u;
  H = h / u;
  add = (key, label, x, y, a, b) => control(key, label, (x - a / 2) * u, (y - b / 2) * u, a * u, b * u);
  c.save();
  c.scale(u, u);
  if (state.mode === 'menu') title();
  else playUI();
  if (state.panel) modal();
  c.restore();
}
function track(cx, y, w, h, level, color, segments = 0) {
  c.save();
  c.translate(cx, y);
  poly(bevel(w, h, 1.8, 2), ink, '#6a6ba0', 1);
  const a = -w / 2 + 2,
    b = a + max(0, w - 5) * clamp(level);
  if (level > 0) poly([a + 1.5, -h / 2 + 2, b + 1.5, -h / 2 + 2, b, h / 2 - 2, a, h / 2 - 2], color);
  for (let i = 1; i < segments; i++)
    line([a + ((w - 4) * i) / segments + 1, -h / 2, a + ((w - 4) * i) / segments - 1, h / 2], ink, 1.8);
  c.restore();
}
function combo(x, y, k, r) {
  const heat = r.combo >= 3,
    active = r.combo > 0,
    color = heat ? '#ff527a' : yellow;
  group(x, y, k, 0, () => {
    poly(bevel(152, 53, 4, 9), '#110e33df', ink, 2.5);
    if (heat) poly(bevel(152, 53, 4, 9), null, pink, 1.5);
    heart(-52, -5, 0.66 + sin(T * 10) * 0.05);
    text('X' + r.combo, -15, -6, 21, active ? color : white, 43);
    text(tr('COMBO', '连击'), 36, -5, 11, color, 54, 0.15, 0.95);
    track(-3, 13, 123, 8, active ? 1 - r.since / 1.42 : 0, color, 8);
  });
}
function stepButton(x, y, w, h, d, id, keycap) {
  const side = d === 1 ? 'right' : 'left',
    accent = id ? indigoPink : cyan;
  const { down, hover } = add(
    side + id,
    (id ? 'P2 ' : 'P1 ') + (d > 0 ? tr('Right', '右') : tr('Left', '左')),
    x,
    y,
    w,
    h,
  );
  const dual = state.mode === 'battle',
    small = dual && phone,
    keys = !phone;
  group(x, y + 3 * down, 1, 0, () => {
    const color = down ? accent : hover ? (id ? '#702468' : '#165989') : '#121339ee';
    c.save();
    c.translate(0, 5);
    poly(bevel(w, h, 4, 10), ink, ink, 5);
    c.restore();
    poly(bevel(w, h, 4, 10), color, accent, 2.5);
    poly(bevel(w - 7, h - 7, 4, 9), vg(-h / 2, h, '#a4ccff39', '#2a397120'), null);
    const inkColor = down ? ink : accent;
    if (!small) {
      const mx = -d * (w * 0.25);
      if (keys) {
        round(mx - 16, -16, 32, 32, 6, down ? ink : '#ffffff16', down ? ink : '#cfdfff', 1.6);
        if (keycap) text(keycap, mx, 0, 16, white, 22, 0);
        else body(d === 1 ? '→' : '←', mx, -1, 20, white);
      } else text(d > 0 ? tr('RIGHT', '右') : tr('LEFT', '左'), mx, 0, 17, down ? ink : white, w * 0.39);
    }
    c.translate(small ? 0 : d * w * 0.18, 0);
    c.scale(d, 1);
    const s = min(h * 0.025, w * 0.014, 1.43);
    c.scale(s, s);
    poly([-18, -4, 1, -4, 1, -12, 17, 0, 1, 12, 1, 4, -18, 4], inkColor);
  });
}
const indigoPink = '#ff81d6';
function controls(r, x, w) {
  const dual = state.mode === 'battle';
  const width = dual ? (phone ? w * 0.4 : min(151, w * 0.37)) : phone ? 204 : 154;
  const off = dual
    ? phone
      ? width * 0.56
      : width * 0.57
    : phone
      ? width * 0.56
      : W * 0.5 - width * 0.5 - 38;
  const bottom = H - (phone ? 77 : 64);
  const height = phone ? 78 : 62;
  stepButton(x - off, bottom, width, height, -1, r.id, dual && !r.id ? 'A' : '');
  stepButton(x + off, bottom, width, height, 1, r.id, dual && !r.id ? 'D' : '');
}
function tag(s, x, y, width, color = white) {
  group(x, y, 1, 0, () => {
    poly(bevel(width, 36, 3, 7), '#100d30e8', ink, 2);
    text(s, 1, 0, 15, color, width - 28, 0.13, 1.1);
  });
}
function soloUI(r) {
  const y = phone ? 45 : 47,
    cx = W / 2;
  stat(99, y, 154, tr('DEATHS', '坠落'), state.deaths, 'skull', '#ff7191');
  small('pause', tr('Pause', '暂停'), W - 45, y, 'pause');
  small('sound', tr('Sound', '声音'), W - 104, y, state.mute ? 'mute' : 'sound');
  group(cx, y + 5, 1, 0, () => {
    text(tr('STAGE ', '关卡 ') + pad(r.stage), 0, -17, 14, cyan, 146, 0.16, 1.8, 4);
    text(String(r.score), -14, 16, 39, white, 78, 0.16, 1.2, 6);
    icon('flag', 42, 16, 25, yellow);
    track(
      0,
      phone ? 48 : 46,
      phone ? 152 : 202,
      12,
      (r.row + (r.finished ? 1 : 0)) / (r.count + 1),
      yellow,
      r.count + 1,
    );
  });
  combo(93, y + 61, 0.95, r);
  group(W - 74, y + 57, 1, 0, () => {
    poly(bevel(107, 33, 3, 7), '#100d30e0', ink, 2);
    icon('cup', -35, -1, 21, yellow);
    text(tr('BEST', '最佳'), -4, 0, 11, yellow, 34);
    text(state.best, 30, 0, 15, white, 28);
  });
  const bottom = H - (phone ? 155 : 61);
  if (r.fail < 0 && !r.finished && r.row < r.count) {
    if (!r.row && !r.travel) {
      tag(tr('JUMP TO THE GLOW', '跳向发光的玻璃'), cx, bottom, 232, cyan);
    } else if (r.row && !r.travel) {
      const lv = 1 - r.since / r.limit;
      const col = lv < 0.27 ? '#ff486f' : yellow;
      group(cx, bottom, 1, 0, () => {
        poly(bevel(212, 34, 3, 7), '#100d30df', ink, 2);
        icon('bolt', -85, 0, 19, col);
        track(10, 0, 158, 14, lv, col, 10);
      });
    }
  }
  if (r.fail < 0) controls(r, cx, W);
}
function duelUI() {
  const cx = W / 2;
  line([cx, 0, cx, H], ink, 7);
  line([cx - 1, 0, cx - 1, H], cyan, 1.5);
  line([cx + 1, 0, cx + 1, H], indigoPink, 1.5);
  for (let id = 0; id < 2; id++) {
    const r = state.runners[id],
      a = id ? indigoPink : cyan,
      x = cx * (0.5 + id);
    const dy = phone ? 102 : 48;
    group(x, dy, 1, 0, () => {
      const w = phone ? 204 : min(cx - 128, 280);
      poly(bevel(w, 69, 5, 8), '#0d0b2eee', ink, 3.2);
      poly(bevel(w, 69, 5, 8), null, a, 1.6);
      text('P' + (id + 1), -w / 2 + 36, -6, 26, a, 47);
      text(pad(r.row) + '/' + r.count, 6, -6, 21, white, w * 0.39);
      icon('skull', w / 2 - 40, -7, 18, '#ff829b');
      text(r.misses, w / 2 - 20, -6, 16, white, 19);
      track(0, 19, w - 31, 10, r.row / r.count, a, r.count);
    });
    combo(phone ? x : x - cx * 0.31, phone ? 174 : 117, phone ? 0.9 : 0.82, r);
    if (r.fail >= 0 && state.winner < 0) {
      group(x, H - (phone ? 77 : 64), 1, 0, () => {
        const width = phone ? 203 : 254;
        poly(bevel(width, 61, 4, 9), ink, a, 2);
        text(tr('RESPAWNING', '即将重生'), 0, -8, 18, white, width - 28);
        track(0, 14, width - 40, 10, r.fail / 1.14, a, 8);
      });
    }
    if (r.fail < 0 && state.winner < 0) {
      controls(r, x, cx);
      if (phone && !r.row && !r.travel && r.misses === 0)
        tag(tr('FOLLOW THE GLOW', '追随亮光'), x, H - 154, 210, a);
    }
  }
  group(cx, phone ? 100 : 48, 1, -0.12, () => {
    poly([0, -36, 33, -8, 15, 29, -20, 30, -34, 1], ink, ink, 3);
    text('VS', 0, 0, 24, yellow, 57, 0.23, 0.5, 2.3);
  });
  const yy = phone ? 35 : 50;
  if (phone) tag(tr('FRIEND BATTLE', '双人对战'), cx, 31, 216, yellow);
  small('sound', tr('Sound', '声音'), phone ? 41 : 44, yy, state.mute ? 'mute' : 'sound', phone ? 40 : 44);
  small('pause', tr('Pause', '暂停'), W - (phone ? 41 : 44), yy, 'pause', phone ? 40 : 44);
}
function pop(r, cx, w) {
  const battle = state.mode === 'battle';
  if (r.fail >= 0 && r.fail < 0.76) {
    const t = r.fail;
    const reactions = state.zh ? ['哎哟！', '翻车啦！', '裂开了！'] : ['OOF!', 'NOOO!', 'YIKES!'];
    const msg = r.late ? tr('TOO SLOW!', '太慢了！') : reactions[(state.deaths + r.misses) % 3];
    group(cx, H * 0.49, min(w / 432, 1.14) * (1 + 0.14 * sin(t * 17)), -0.12, () => {
      text(msg, 0, 2, 55, pink, 300, 0.18, 1.1, 12);
      text(msg, 0, -2, 55, white, 300, 0.18);
    });
  } else if (r.fail >= 0 && battle && r.fail < 1.14)
    tag(tr('GET UP!', '快起身！'), cx, H * 0.55, 150, yellow);
  if (!r.finished && r.combo >= 2 && r.since < 0.63 && r.fail < 0) {
    const t = r.since / 0.63;
    const pos = battle
      ? phone
        ? cx
        : cx - r.route[r.row] * w * 0.29
      : cx - r.route[r.row] * min(w * 0.26, H * 0.23);
    const yy = battle ? (phone ? 0.36 : 0.43) * H : H * 0.44;
    group(
      pos,
      yy - t * 23,
      (0.83 + 0.2 * sin(min(1, t * 2) * PI)) * (battle && phone ? 0.72 : 1),
      -0.098,
      () => {
        c.globalAlpha = clamp((1 - t) * 4);
        const msg =
          r.combo === 2
            ? tr('NICE!', '漂亮！')
            : r.combo % 5 === 0
              ? tr('ON FIRE!', '火力全开！')
              : tr('PERFECT!', '完美！');
        text(msg, 0, 3, 26, '#ef3159', 170, 0.16, 1.1, 8);
        text(msg, 0, 0, 26, yellow, 170);
        sparkle(88, 6, 10, white);
      },
    );
  }
}
function playUI() {
  const duel = state.mode === 'battle',
    r = state.runners[0];
  if (duel) duelUI();
  else soloUI(r);
  const sw = duel ? W / 2 : W;
  state.runners.forEach((o) => pop(o, (o.id + 0.5) * sw, sw));
  if (state.winner >= 0) summary(true);
  if (!duel && r.fail >= 0.71) summary(false);
}
function pane(x, y, w, h) {
  group(x, y, 1, 0, () => {
    poly(bevel(w, h, 0, 20), '#111031f4', ink, 9);
    poly(bevel(w, h, 0, 20), null, '#736da9', 2.4);
    line([-w / 2, -h / 2 + 22, -w / 2 + 21, -h / 2, -w / 2 + 82, -h / 2], cyan, 3);
    line([w / 2, h / 2 - 22, w / 2 - 21, h / 2, w / 2 - 82, h / 2], pink, 3);
  });
}
function summary(duel) {
  const r = state.runners[duel ? state.winner : 0],
    winColor = r.id ? indigoPink : cyan;
  const cx = W / 2,
    cy = H * 0.51;
  rect(0, 0, W, H, '#0a052a8a');
  pane(cx, cy, 456, 390);
  group(cx, cy - 120, 1, -0.045, () => {
    const mark = duel ? winColor : pink;
    poly([-205, -33, 208, -34, 193, 27, -212, 30], mark, ink, 5);
    text(
      state.tie
        ? tr('DEAD HEAT!', '平局！')
        : duel
          ? tr('P' + (r.id + 1) + ' WINS!', '玩家 ' + (r.id + 1) + ' 获胜')
          : tr('WIPED OUT!', '坠落！'),
      0,
      0,
      39,
      duel ? ink : white,
      352,
    );
  });
  if (duel) {
    for (let i = 0; i < 2; i++) {
      const x = cx + (i ? 97 : -97),
        o = state.runners[i];
      text('P' + (i + 1), x, cy - 53, 17, i ? indigoPink : cyan);
      text(o.row + '/' + o.count, x, cy - 15, 32, white, 154);
      icon('skull', x - 14, cy + 23, 22, '#ff799e');
      text(o.misses, x + 13, cy + 23, 17, white);
    }
  } else {
    for (let i = 0; i < 3; i++) {
      const x = cx + (i - 1) * 135;
      text(
        [tr('SCORE', '得分'), tr('BEST', '最佳'), tr('DEATHS', '坠落')][i],
        x,
        cy - 49,
        15,
        [cyan, yellow, '#ff7a94'][i],
        113,
      );
      text([r.score, state.best, state.deaths][i], x, cy - 7, 38, white, 97);
    }
    body(
      r.late
        ? tr('Jump before the timer runs out.', '倒计时结束前起跳。')
        : tr('Same route. Remember that panel!', '路线不变，记住这一格！'),
      cx,
      cy + 35,
      17,
      '#d2d3ff',
      405,
    );
  }
  action(
    'retry',
    cx,
    cy + 99,
    350,
    duel ? tr('REMATCH', '再战一局') : tr('RETRY', '再来一次'),
    'retry',
    true,
    62,
  );
  add('home', tr('Main menu', '主菜单'), cx, cy + 162, 242, 44);
  text(tr('MAIN MENU', '主菜单'), cx, cy + 161, 16, '#d2dfff', 196);
}
function modal() {
  const help = state.panel === 'help',
    cx = W / 2,
    cy = H / 2;
  rect(0, 0, W, H, '#070322b8');
  pane(cx, cy, 464, help ? 425 : 346);
  if (help) {
    text(tr('HOW TO PLAY', '玩法说明'), cx, cy - 156, 30, white, 318);
    const tips = [
      [
        tr('TAP LEFT OR RIGHT', '左右跳跃'),
        tr('Tap either half or press A / D or ← / →.', '轻点屏幕左右两侧，或按 A / D 或 ← / →。'),
      ],
      [
        tr('FOLLOW THE GLOW', '追随亮光'),
        tr('Memorize the arrows. Avoid cracked glass.', '记住亮起的箭头，避开裂纹玻璃。'),
      ],
      [
        tr('BEAT THE CLOCK', '与时间赛跑'),
        tr('Each solo step starts a new countdown.', '单人每次落地后，倒计时就会重启。'),
      ],
      [
        tr('2P FRIEND BATTLE', '双人对战'),
        tr('P1 uses A / D. P2 uses ← / →. Race to 12!', 'P1 用 A / D，P2 用 ← / →。先到 12 格获胜！'),
      ],
    ];
    tips.forEach(([a, b], i) => {
      text(a, cx, cy - 99 + i * 60, 16, i % 2 ? yellow : cyan, 380);
      body(b, cx, cy - 73 + i * 60, 17, white, 408);
    });
    action('close', cx, cy + 156, 310, tr('GOT IT', '知道了'), 'go', true, 57);
  } else {
    text(tr('PAUSED', '已暂停'), cx, cy - 111, 36, white, 363);
    action('close', cx, cy - 30, 332, tr('RESUME', '继续游戏'), 'go', true, 63);
    action('home', cx, cy + 53, 332, tr('MAIN MENU', '主菜单'), 'home', false, 62);
    add('help', tr('How to play', '玩法说明'), cx, cy + 128, 233, 48);
    text(tr('HOW TO PLAY', '玩法说明'), cx, cy + 126, 16, cyan, 184);
  }
}
