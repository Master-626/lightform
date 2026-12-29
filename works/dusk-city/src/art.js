import { random, TAU, clamp } from './geometry.js';

function paint(size) {
  const surface = document.createElement('canvas');
  surface.width = surface.height = size;
  return surface.getContext('2d', { willReadFrequently: true });
}
export function noise(seed) {
  const rng = random(seed - 37),
    ctx = paint(256);
  const map = ctx.createImageData(256, 256);
  for (let i = 0; i < map.data.length; i += 4) {
    for (let k = 0; k < 3; k++) map.data[i + k] = rng() * 256;
    map.data[i + 3] = 255;
  }
  ctx.putImageData(map, 0, 0);
  return ctx.canvas;
}

// 64 small, monochrome room interiors. Near windows get light fixtures,
// louvers, office furniture, dividers, curtains and plants.
export function rooms(seed) {
  const c = paint(1024),
    r = random(seed + 35);
  const gray = (v) => 'rgb(' + [v, v, v].join(',') + ')';
  function rect(v, ...coords) {
    c.fillStyle = gray(v);
    c.fillRect(...coords);
  }
  for (let i = 0; i < 64; i++) {
    c.save();
    c.translate((i % 8) * 128, Math.floor(i / 8) * 128);
    c.beginPath();
    c.rect(0, 0, 128, 128);
    c.clip();
    let high = 15 + r() * 24,
      low = 97 + r() * 24;
    let gradient = c.createLinearGradient(0, 0, 0, 128);
    gradient.addColorStop(0, gray(102));
    gradient.addColorStop(0.08, gray(181));
    gradient.addColorStop(high / 128, gray(219));
    gradient.addColorStop((high + 3) / 128, gray(142));
    gradient.addColorStop(0.85, gray(95));
    gradient.addColorStop(1, gray(31));
    c.fillStyle = gradient;
    c.fillRect(0, 0, 128, 128);
    rect(137, 0, high, 128, 1.4);
    const offset = r() * 99;
    if (r() < 0.75) {
      c.shadowColor = 'white';
      c.shadowBlur = 15;
      rect(255, offset - 22, high * 0.53, 64, 6);
      c.shadowBlur = 0;
    }
    if (r() < 0.43) {
      rect(86, offset, high + 8, 40, 43);
      rect(55, offset + 3, high + 11, 34, 37);
      rect(92, offset + 7, high + 15, 19, 15);
    }
    for (let j = 0; j < 3; j++) {
      const x = r() * 139 - 17;
      rect(25 + r() * 60, x, low - 19, 38, 4);
      rect(42, x + 5, low - 17, 4, 30);
      rect(23, x + 10, low - 32, 19, 12);
      rect(49, x + 15, low - 22, 5, 6);
    }
    if (r() < 0.6) {
      let cx = r() * 130;
      rect(35, cx, high, 9, 132);
      rect(86, cx + 7, high, 2, 132);
    }
    if (r() < 0.48) {
      const x = r() < 0.5 ? -15 : 94;
      for (let j = 0; j < 7; j++) rect(55 + r() * 104, x + j * 6, 0, 6, 128);
    }
    if (r() < 0.55) {
      const end = r() * 116;
      for (let y = 0; y < end; y += 5) {
        rect(75, 0, y, 128, 1.5);
        rect(165, 0, y + 1.4, 128, 2.2);
      }
    }
    if (i >= 56) {
      rect(69, 0, 6, 128, 118);
      for (let y = 10; y < 128; y += 22) {
        for (let x = 1; x < 128; x += 7) {
          const h = r() * 16 + 1;
          rect(81 + r() * 140, x, y - h + 18, 5, h);
        }
        rect(28, 0, y + 18, 128, 3);
        rect(211, 0, y + 17, 128, 1);
      }
      rect(15, 64, 0, 3, 128);
      rect(255, 0, 3, 128, 4);
    }
    c.restore();
  }
  return c.canvas;
}

const red = [1, 0.055, 0.038],
  cyan = [0.014, 0.69, 1],
  rose = [1, 0.05, 0.27],
  yellow = [1, 0.45, 0.065],
  ice = [0.38, 0.78, 1],
  mint = [0.01, 1, 0.59],
  violet = [0.42, 0.12, 1],
  white = [1, 0.84, 0.65];
// Strings are fictional businesses. Palette values also light the street.
const blades = [
  ['カラオケ', rose],
  ['夜市場', red],
  ['レコード', cyan],
  ['ホテル', ice],
  ['喫茶店', yellow],
  ['喫茶', cyan],
  ['らーめん', red],
  ['ゲーム', violet],
  ['楽園', rose],
  ['薬局', mint],
  ['居酒屋', red],
  ['シネマ', yellow],
  ['ラジオ', ice],
  ['音楽館', rose],
  ['珈琲', yellow],
  ['パレス', red],
];
const shops = [
  ['MIDNIGHT', rose],
  ['喫茶  モカ', yellow],
  ['居酒屋   うみ', red],
  ['レコード   33', cyan],
  ['24  MART', mint],
  ['地下鉄   METRO', ice],
  ['モーテル  7', rose],
  ['カメラ   電器', red],
  ['LATE   NITE', yellow],
  ['寿  司', white],
  ['ARCADE', violet],
  ['RADIO  808', ice],
  ['ラーメン', red],
  ['CINEMA', yellow],
  ['ステレオ', cyan],
  ['自家焙煎', white],
];
const street = ['中央通り', '港町一丁目', '夕凪通り', '電気街東', '北口駅前', '高架下', '西大通り', '夜市入口'];
const directions = [
  'Chuo Ave.',
  'Minato 1',
  'Yunagi St.',
  'Arcade East',
  'North Exit',
  'Viaduct',
  'Nishi Blvd.',
  'Night Market',
];
const crowns = ['ORBIT', 'ネオン', 'SOUND', 'VECTOR', '放送', 'EAST', 'AXIS', 'NOVA',
  'LOOP', 'STUDIO', '電波', 'MOTEL', 'FUTURE', 'CENTRAL', 'WEST'];
export const signColor = (i) => (i < 16 ? blades[i][1] : i < 32 ? shops[i - 16][1] : ice);
const typeface = '"Hiragino Sans","Yu Gothic","Noto Sans CJK JP","Microsoft YaHei",sans-serif';
// If both test characters rasterize to the same missing-glyph box,
// switch to Latin lettering without a font download.
let japanese;
export function hasJapanese() {
  if (japanese !== undefined) return japanese;
  const c = paint(48);
  c.font = '32px ' + typeface;
  function glyph(char) {
    c.clearRect(0, 0, 48, 48);
    c.fillText(char, 5, 33);
    return c.getImageData(0, 0, 48, 48).data;
  }
  const differs = (a, b) => a.some((v, i) => v !== b[i]);
  japanese = differs(glyph('雨'), glyph('街')) && differs(glyph('ホ'), glyph('ル'));
  return japanese;
}
const bladesLatin = [
  'KTV',
  'NITE',
  'LP',
  'HOTEL',
  'CAFE',
  'CAFE',
  'RAMEN',
  'GAME',
  'EDEN',
  'MED',
  'BAR',
  'FILM',
  'FM',
  'MUSIC',
  'CAFE',
  'CLUB',
];
const shopsLatin = [
  'MIDNIGHT',
  'MOCHA',
  'SAKE',
  'VINYL   33',
  '24 MART',
  'METRO',
  'MOTEL 7',
  'CAMERA',
  'LATE NITE',
  'SUSHI',
  'ARCADE',
  'RADIO 808',
  'RAMEN',
  'CINEMA',
  'STEREO',
  'ROAST',
];
export function signs(seed) {
  const c = paint(2048),
    rng = random(seed + 12);
  const jp = typeface,
    local = hasJapanese();
  function box(x, y, w, h, col) {
    c.fillStyle = col;
    c.fillRect(x, y, w, h);
  }
  function disk(x, y, r, col) {
    c.fillStyle = col;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
  }
  function label(str, x, y, h, w, color, outline = false, face = jp) {
    c.save();
    c.translate(x, y);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '900 ' + h + 'px ' + face;
    c.scale(Math.min(w / c.measureText(str).width, 1.55), 1);
    c.strokeStyle = c.fillStyle = color;
    if (outline) {
      c.lineWidth = h * 0.036;
      c.strokeText(str, 0, 0);
    } else c.fillText(str, 0, 0);
    c.restore();
  }
  for (let i = 0; i < 64; i++) {
    c.save();
    c.translate((i % 8) * 256, Math.floor(i / 8) * 256);
    c.beginPath();
    c.rect(0, 0, 256, 256);
    c.clip();
    box(0, 0, 256, 256, '#111421');
    const border = (col, x = 7, y = 6, width = 3) => {
      c.strokeStyle = col;
      c.lineWidth = width;
      c.strokeRect(x, y, 256 - x * 2, 256 - y * 2);
    };
    if (i === 5) {
      // Blue enamel with a bent-tube coffee cup and two curls of steam.
      box(0, 0, 256, 256, '#091523');
      c.shadowColor = '#35d5ff';
      c.shadowBlur = 12;
      border('#c8f6ff', 10, 5, 3);
      c.save();
      c.scale(1, .48);
      c.lineCap = c.lineJoin = 'round';
      c.strokeStyle = 'white';
      c.lineWidth = 9;
      const tubing = new Path2D('M51 124 H177 C177 222 57 232 51 124 Z M179 137 C225 119 226 179 171 176 M46 221 H202 M94 93 C65 66 124 65 99 35 M136 93 C107 66 166 65 141 35');
      c.stroke(tubing);
      c.restore();
      label(local ? '喫茶' : 'CAFE', 128, 162, 52, 196, '#fbffff');
      box(42, 199, 172, 1.5, '#b1e4ff');
      label('O P E N', 128, 221, 21, 165, '#eaffff', false, 'Arial,sans-serif');
    } else if (i < 16) {
      const text = local ? blades[i][0] : bladesLatin[i],
        tint = blades[i][1],
        neon = i % 4 !== 1 && i !== 6;
      const ink = neon ? 'white' : '#151320';
      const wash = 'rgb(' + tint.map((n) => Math.sqrt(n) * 170).join(',') + ')';
      box(0, 0, 256, 256, neon ? '#100d1a' : wash);
      if (neon) {
        c.shadowColor = wash;
        c.shadowBlur = 13;
        border('#c5c5c5', 12, 5, 2.5);
      } else border('white', 10, 5, 2);
      c.save();
      c.scale(3.4, 1);
      let size = 207 / text.length;
      for (let j = 0; j < text.length; j++)
        label(
          text[j],
          37.7,
          29 + (j + 0.5) * size,
          Math.min(size * 0.85, 55),
          58,
          i === 6 || i === 10 ? 'white' : ink,
          i === 7 || i === 8 || i === 0,
        );
      c.restore();
      for (let y of [16, 240]) for (let j = -1; j < 2; j++) box(116 + j * 37, y - 1, 24, 2, ink);
    } else if (i < 32) {
      const text = local ? shops[i - 16][0] : shopsLatin[i - 16],
        panel = i % 4 === 0 || i === 23;
      if (panel) box(0, 0, 256, 256, '#dadada');
      const ink = panel ? '#151425' : '#f5f5f5';
      if (i % 3 === 0) border(ink, 4, 18, 3);
      else {
        box(0, 15, 256, 7, ink);
        box(0, 224, 256, 8, ink);
      }
      label(text, 128, 122, 146, 222, ink, i === 26 || i === 24, 'Arial,' + jp);
    } else if (i < 40) {
      box(0, 0, 256, 256, '#0a3a99');
      border('white', 3, 9, 2.6);
      label(local ? street[i - 32] : 'ROUTE  0' + (i - 31), 128, 87, 116, 217, 'white');
      label(directions[i - 32], 128, 187, 60, 215, 'white', false, 'Arial,sans-serif');
    } else if (i < 48) {
      let bg = c.createLinearGradient(20, 0, 50, 240);
      bg.addColorStop(0, i % 2 ? '#041868' : '#981561');
      bg.addColorStop(1, i % 2 ? '#43ddfc' : '#f85133');
      c.fillStyle = bg;
      c.fillRect(0, 0, 256, 256);
      if (i === 46 || i === 44) {
        // A record sleeve with concentric grooves and an off-centre label.
        box(0, 0, 256, 256, i === 46 ? '#fe8b55' : '#00d6c7');
        disk(169, 72, 130, '#151333');
        for (let j = 0; j < 13; j++) {
          c.strokeStyle = '#7778af';
          c.lineWidth = j % 4 ? 1 : 2;
          c.beginPath();
          c.arc(169, 72, 51 + j * 5.6, 0, TAU);
          c.stroke();
        }
        disk(169, 72, 41, '#e71b46');
        disk(169, 72, 6, 'white');
        label('33', 52, 79, 87, 86, '#faf1dc');
        label(local ? 'レコード' : 'VINYL', 129, 225, 36, 216, '#201638');
      } else if (i === 45 || i === 47) {
        // A pair of prints of the same mountain at different times.
        disk(173, 74, 42, i === 45 ? '#f1794c' : '#ffedbd');
        for (let j = 0; j < 3; j++) {
          c.fillStyle = ['#51488a', '#29386a', '#121f4c'][j];
          c.beginPath();
          c.moveTo(0, 256);
          for (let x = 0; x <= 256; x++) {
            const y = 78 + j * 33 + Math.abs(x - 86 - j * 19) * 0.55 + Math.sin(x / 11 + j) * 3;
            c.lineTo(x, y);
          }
          c.lineTo(256, 256);
          c.fill();
        }
        label(local ? '夜行列車' : 'NIGHT RAIL', 128, 191, 37, 187, '#fff7dc');
        label('E X P R E S S', 128, 228, 16, 206, '#ffb567');
      } else if (i % 4 === 0 || i % 4 === 1) {
        disk(128, 119, 79, i % 2 ? '#ff6145' : '#ffe493');
        for (let j = 0; j < 8; j++) box(28, 118 + j * 11, 200, j * 0.86, i % 2 ? '#229ada' : '#eb4758');
        for (let j = 0; j < 40; j++) {
          let x = rng() * 256;
          box(x, 190 - rng() * 46, 6 + rng() * 18, 90, '#220f36');
        }
        label(local ? (i % 2 ? '波   音' : '夕   凪') : 'WAVE', 128, 108, 62, 206, 'white');
        label('8 0 . 8    F M', 128, 216, 19, 207, 'white');
      } else {
        // A geometric lucky cat on a soda poster.
        const ears = new Path2D('M65 110 L64 28 L124 73 L190 28 L185 110Z');
        c.fillStyle = '#fff5df';
        c.fill(ears);
        disk(124, 107, 63, '#fff5df');
        for (let s of [-1, 1]) {
          disk(124 + 30 * s, 105, 8, '#210e2f');
          disk(124 + 38 * s, 119, 7, '#ff6777');
        }
        label('ω', 124, 120, 27, 35, '#200d28');
        disk(124, 115, 5, '#240c22');
        label(local ? 'ソ  ー  ダ' : 'SODA', 128, 201, 40, 207, 'white');
        border('#fdede3', 9, 10, 2);
      }
    } else if (i !== 56) {
      const name = crowns[i > 56 ? i - 49 : i - 48];
      label(
        local ? name : { 49: 'NEON', 52: 'TV', 59: 'WAVE' }[i] || name,
        128,
        127,
        195,
        235,
        'white',
        i % 3 === 0,
        'Arial,' + jp,
      );
    } else {
      box(0, 0, 256, 256, '#13478b');
      border('white');
      label('P', 128, 115, 170, 180, 'white');
      label('24 H', 128, 217, 25, 130, 'white');
    }
    c.restore();
  }
  return c.canvas;
}

export class StreetLight {
  constructor() {
    this.c = paint(2048);
    this.c.fillStyle = '#000';
    this.c.fillRect(0, 0, 2048, 2048);
    this.c.translate(1024, 1024);
    this.c.scale(2, 2);
    this.c.globalCompositeOperation = 'lighter';
  }
  pool(x, z, col, r, s, ratio = 1, angle = 0) {
    const c = this.c;
    let color = col.map((x) => Math.round(clamp(x * s) * 255)).join(',');
    c.save();
    c.translate(x, z);
    c.rotate(-angle);
    c.scale(r, r * ratio);
    let g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (let [v, t] of [
      [0, 1],
      [0.26, 0.62],
      [0.57, 0.17],
      [1, 0],
    ])
      g.addColorStop(v, 'rgba(' + color + ',' + t + ')');
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
}

// Each cell is an irregular spray of individual leaves. Red stores self
// shadow, green is the specular variation, alpha cuts out the leaf edges.
export function leaves(seed) {
  const c = paint(1024),
    r = random(seed + 98936);
  for (let k = 0; k < 16; k++) {
    c.save();
    c.translate((k % 4) * 256 + 128, Math.floor(k / 4) * 256 + 128);
    const shade = (v) => 'rgb(' + [v * 255, r() * 255, 0].join(',') + ')';
    for (let j = 0; j < 70; j++) {
      const angle = r() * TAU,
        d = Math.sqrt(r()) * 91;
      const x = Math.cos(angle) * d,
        y = Math.sin(angle) * d,
        s = 9 + r() * 21;
      const v = 0.26 + r() * 0.51 - y * 0.0017;
      c.fillStyle = shade(v * 0.56);
      c.beginPath();
      c.arc(x, y, s * 0.47, 0, TAU);
      c.fill();
      for (let n = 0; n < 41; n++) {
        const a = r() * TAU,
          dist = r() * s;
        c.fillStyle = shade(v * (0.58 + r() * 0.59));
        c.beginPath();
        c.ellipse(x + Math.cos(a) * dist, y + Math.sin(a) * dist, 2.3 + r() * 4.4, 1.29 + r() * 2.3, a, 0, TAU);
        c.fill();
      }
    }
    c.restore();
  }
  return c.canvas;
}
