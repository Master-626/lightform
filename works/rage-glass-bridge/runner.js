// Layered suit, helmet, shoes and hinged limbs. Local origin sits at the feet.
import {
  c,
  grad,
  vg,
  rad,
  oval,
  round,
  shape,
  line,
  poly,
  glow,
  group,
  text,
  sin,
  cos,
  abs,
  clamp,
} from './draw.js';
const ink = '#120e30',
  ice = '#fcffff',
  warm = '#ffde8e';
const suits = [
  { neon: '#40ffff', mid: '#04c0ef', deep: '#0955be', flag: '#ff243f', dark: '#900740', rim: '#ff8942' },
  { neon: '#ff95ea', mid: '#ff3297', deep: '#b40879', flag: '#04e7ff', dark: '#1a389b', rim: '#a0ffff' },
];
function mirror(side, fn) {
  c.save();
  c.scale(side, 1);
  fn();
  c.restore();
}
function boot(x, y, spin, lift, p) {
  group(x, y, 1 + lift * 0.14, spin, () => {
    shape(
      'M-12 -14 Q-11 -22 -6 -22L6 -22Q13 -22 13 -16L15 -8Q17 4 10 5H-8Q-15 4 -13 -6Z',
      vg(-21, 25, '#201d47', '#474278', ink),
      ink,
      2,
    );
    shape(
      'M-12 -9 L-10 -19L-4 -13H5L13 -18L15 -7L8 -2H-10Z',
      grad(-11, -20, 14, -8, '#6461a4', '#ecefff', '#fff7df'),
      ink,
      1.5,
    );
    shape('M-13 -9L-7 -12H8L14 -9V-3H-12Z', p.mid);
    line([-11, -7, -6, -9, 7, -9, 13, -6], p.neon, 2.5);
    c.scale(1, 1 + lift * 1.45);
    shape('M-13 -4Q0 -7 15 -4L15 1L11 5H-9L-13 2Z', '#171531', ink, 2);
    line([-10, 1, -6, 3, 9, 3, 12, 1], p.mid, 1.4);
    line([-8, -2, 9, -2], '#58568a', 1.6);
  });
}
function leg(side, step, air, fail, t, p) {
  mirror(side, () => {
    const lift = clamp(step * 0.84 + air * 0.33 + fail * (0.3 + 0.3 * sin(18 * t)));
    const kx = 19 + air * 5 + step * 3 + fail * 15;
    const ky = -28 - 12 * lift;
    const bx = 22 - abs(step) * 8 + air * 6 + fail * (23 + 12 * cos(14 * t + side));
    const by = -5 - lift * 26 - fail * (10 + 19 * sin(17 * t + side));
    const chain = [11, -51, kx, ky, bx, by - 9];
    line(chain, ink, 25);
    line(chain, grad(10, 0, 28, 0, '#191731', '#353269', '#5f5c99'), 20);
    line([21, -49, kx + 8, ky, bx + 8, by - 12], p.mid, 3);
    line([23, -48, kx + 10, ky], warm, 1.5);
    oval(kx, ky, 11, 6, '#161332');
    boot(bx, by, step * -0.25 + 0.1 + air * 0.2 + fail * 0.7, lift, p);
  });
}
function arm(side, step, air, fail, t, p) {
  mirror(side, () => {
    const swing = step * 0.94;
    const out = air * 12 + fail * (13 + 7 * sin(26 * t + side));
    const ex = 34 + out + 7 * swing,
      ey = -73 - 9 * abs(step) - air * 8 - fail * 12;
    const hx = 39 + out + 5 * swing + air * 7 + fail * 14,
      hy = -56 + step * 6 - air * 15 - fail * (54 + 18 * cos(t * 22 + side));
    line([25, -91, ex, ey, hx, hy], ink, 24);
    line([25, -91, ex, ey, hx, hy], '#393662', 19);
    line([ex + 7, ey - 4, hx + 7, hy], p.mid, 4);
    group(hx, hy, 1 + 0.12 * swing, 0.25 + 0.2 * step + fail * 2, () => {
      round(-11, -9, 22, 22, 8, vg(-10, 22, '#565184', '#1b1737', '#272858'), ink, 2);
      round(-9, -10, 19, 6, 2, p.neon);
      round(-7, -6, 16, 8, 3, '#646699');
      line([-5, 3, -5, 6, 4, 6, 4, 3], '#0c1030', 2);
      shape('M9 -5 Q17 -2 11 7L8 8L6 2Z', '#e8eaff', ink, 1.5);
    });
    line([25, -91, ex, ey], ink, 29);
    line([25, -91, ex, ey], grad(31, -99, 21, -69, '#fffce8', '#eaf6ff', '#9294d7', '#5c5798'), 25);
    line([34, -96, ex + 11, ey - 3], warm, 2);
    line([ex - 8, ey + 7, ex + 10, ey + 1], '#322e5d', 6);
    line([ex - 8, ey + 4, ex + 9, ey - 1], p.neon, 2.5);
  });
}
function jacket(id, p) {
  shape(
    'M-29 -92Q-21 -109 0 -107Q22 -109 29 -92L25 -72L29 -51L20 -42L-21 -42L-28 -51L-25 -72Z',
    grad(-27, -77, 27, -69, '#6767a6', '#f2ffff', '#abaef7', '#fcfeff', '#8081cc'),
    ink,
    3,
  );
  round(-25, -55, 50, 13, 5, '#1e193e', ink, 2);
  line([-21, -48, -13, -47, 13, -47, 21, -48], p.mid, 3);
  for (const s of [-1, 1])
    mirror(s, () => {
      shape('M18 -96L24 -97L23 -79L18 -70L15 -78Z', '#221b4e');
      line([20, -60, 26, -64], ink, 4);
      line([20, -56, 26, -60], p.mid, 2);
      line([22, -46, 27, -51, 25, -67], warm, 1.7);
    });
  shape(
    'M-20 -88Q0 -102 20 -88V-63L14 -55H-14L-20 -63Z',
    vg(-95, 40, '#10112c', '#39335e', '#110f2b'),
    ink,
    2,
  );
  line([-17, -68, -17, -63, -12, -58, 12, -58, 17, -63, 17, -68], p.deep, 2);
  text(id ? '02' : '01', 0, -73, 16, p.neon, 29, 0.09);
  line([-5, -61, 5, -61], p.mid, 1.6);
}
function scarf(t, drift, p) {
  const tail = (len, y, thick, phase, col, shadow, trim) => {
    let up = [],
      low = [];
    for (let i = 0; i <= 26; i++) {
      const f = i / 26,
        x = -9 - f * len;
      const b = y * f + (7 * sin(f * 7 - t * 8 + phase) + 2 * sin(f * 12 - t * 9)) * f + drift * 10 * f;
      up.push(x, b - (1 - f) * thick);
      low.unshift(i === 26 ? x + 15 : x, b + thick * (0.8 - 0.45 * f));
    }
    poly([...up, ...low], col, shadow, 2.5);
    line(up, trim, 1.8);
    line(low.slice(0, 34), shadow, 2);
  };
  c.save();
  c.translate(0, -97);
  tail(90, -3, 10, 2, p.dark, ink, p.flag);
  tail(118, -21, 13, 0, grad(0, 0, -105, -8, p.dark, p.flag, p.flag, p.rim), p.dark, '#ffeb9a');
  shape('M-29 -11Q0 -2 29 -13L33 -1Q12 12 -17 9L-33 4Z', vg(-9, 19, p.dark, p.flag, p.dark), ink, 1.8);
  line([-30, 0, -12, 5, 6, 5, 22, 1], p.flag, 3);
  c.restore();
}
function helmet(p, tilt, fall) {
  group(tilt * 4, -130, 1, tilt * 0.13 + fall * 0.33, () => {
    for (const s of [-1, 1])
      mirror(s, () => {
        shape(
          'M12 -27L34 -48Q39 -52 40 -45L40 -6Z',
          grad(29, -48, 30, -13, '#fff9de', '#ced8fc', '#4d4f9c'),
          ink,
          3,
        );
        poly([19, -26, 36, -43, 36, -15], '#211e43');
        poly([24, -26, 34, -37, 33, -21], p.mid);
        line([31, -26, 34, -33], p.neon, 2);
        line([18, -31, 35, -47, 38, -46], warm, 2.4);
      });
    shape(
      'M-42 -2C-41 -26 -24 -36 0 -36S41 -25 42 -2L38 17Q33 31 14 33H-14Q-33 31 -38 17Z',
      rad(-9, -26, 62, '#fffff3', '#edf3ff', '#b8c1ef', '#797ac4', '#454589'),
      ink,
      3,
    );
    shape('M-39 7Q-18 23 18 16Q35 12 39 3L35 21L24 29Q0 35 -26 28Z', '#564f99');
    shape('M-41 -4Q-38 -31 -10 -34Q-33 -31 -35 -5L-32 13L-41 5Z', '#fff1cd');
    shape('M41 -2Q40 -28 11 -34Q32 -31 35 -7L32 15L40 5Z', '#ffcd91');
    shape('M-33 -21Q-7 -43 28 -25Q8 -30 -1 -28L-13 -22Z', '#ffffffba');
    line([-36, -18, -28, -27, -16, -32, -4, -34, 7, -34, 21, -31, 32, -24], '#fffad8', 2.5);
    for (const s of [-1, 1])
      mirror(s, () => {
        shape('M29 -23L25 -10L31 0L29 13L19 22L15 31', null, '#787ab2', 1.4);
        shape('M12 -34L18 -31L22 -20L16 -22Z', '#54538c');
        shape(
          'M29 -10L39 -16Q47 -17 47 -7V10Q46 22 38 23L32 22L27 9Z',
          vg(-12, 36, '#211935', '#4e548a', '#191332'),
          ink,
          2,
        );
        round(36, -10, 9, 27, 4, vg(-10, 27, ice, p.neon, p.mid, p.deep), ink, 1.5);
        line([44, -10, 44, 6], warm, 2);
        line([29, 2, 31, 12, 25, 20], p.neon, 2);
      });
    shape(
      'M-30 -5L-19 -10H19L30 -5L27 13L16 24H-16L-27 13Z',
      vg(-9, 33, '#666995', '#252041', '#060922'),
      ink,
      2.4,
    );
    shape('M-25 -2L-17 -6H17L25 -2V9L17 17H-17L-25 9Z', vg(-6, 23, '#19132f', '#090e28'), p.deep, 1);
    glow(0, 5, 32, 13, p.mid + '87');
    if (fall > 0.1) {
      for (const s of [-11, 11]) {
        line([s - 4, 0, s + 4, 9], '#ff4779', 3);
        line([s - 4, 9, s + 4, 0], '#ff4779', 3);
      }
    } else {
      line([-21, 4, -10, 4, -6, 0, -2, 10, 3, -2, 7, 4, 21, 4], p.neon, 3);
      line([-20, 4, -10, 4, -6, 0, -2, 10, 3, -2, 7, 4, 20, 4], ice, 1);
    }
    line([-9, 21, 9, 21], '#656399', 1.6);
    line([-4, 24, 4, 24], p.mid, 1.5);
  });
}
export function runner(x, y, h, id, time, air, lean, fail = 0, rotation = 0, idle = false) {
  const p = suits[id];
  group(x, y, h / 180, 0, () => {
    c.translate(0, -84);
    c.rotate(rotation + lean * 0.18);
    c.translate(0, 84);
    const stride = idle ? 0.5 : air * sin(time * 17 + 1.8) + 0.09 * sin(time * 4);
    const breath = idle ? 2.4 * sin(time * 4) : 1.8 * sin(time * 6);
    for (const side of [-1, 1]) leg(side, side * stride, air, fail, time, p);
    c.translate(lean * 4, breath + air * 2);
    for (const side of [-1, 1]) arm(side, side * stride, air, fail, time, p);
    group(0, -73, 1, -stride * 0.07, () => {
      c.translate(0, 73);
      jacket(id, p);
    });
    scarf(time, lean + fail, p);
    helmet(p, lean + stride * 0.38, fail);
  });
}
