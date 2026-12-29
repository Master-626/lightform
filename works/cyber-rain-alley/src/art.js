// All sign faces share one canvas. Strokes live on a ten-unit grid.
// Their components are invented marks, with no font or language dependency.
export const page = document.createElement('canvas');
page.width = page.height = 2048;
const pen = page.getContext('2d');
let x = 0,
  y = 0,
  row = 0;
function tile(w, h, draw) {
  if (x + w > page.width) {
    x = 0;
    y += row;
    row = 0;
  }
  if (y + h > page.height) throw Error('Sign atlas overflow');
  const uv = [(x + 2) / 2048, (y + 2) / 2048, (w - 4) / 2048, (h - 4) / 2048];
  pen.save();
  pen.translate(x, y);
  pen.beginPath();
  pen.rect(0, 0, w, h);
  pen.clip();
  pen.fillStyle = '#030305';
  pen.fillRect(0, 0, w, h);
  draw(w, h);
  pen.restore();
  x += w;
  row = Math.max(h, row);
  return uv;
}
function stroke(d, width = 2, color = 'white') {
  pen.strokeStyle = color;
  pen.lineWidth = width;
  pen.stroke(new Path2D(d));
}
function lineRect(x, y, w, h, t, c = 'white') {
  pen.strokeStyle = c;
  pen.lineWidth = t;
  pen.strokeRect(x, y, w, h);
}
function rect(x, y, w, h, color) {
  pen.fillStyle = color;
  pen.fillRect(x, y, w, h);
}
function ring(x, y, r, t, c = 'white') {
  pen.strokeStyle = c;
  pen.lineWidth = t;
  pen.beginPath();
  pen.arc(x, y, r, 0, 2 * Math.PI);
  pen.stroke();
}
const marks = [
  'M1 2H9M5 1V9H3.5M1 4H9L8 6M1 8L3.5 5.5M6.5 5.5L9 8',
  'M2 1H8V5H2ZM2 3H8M1 7H9M5 5V9.3M3 7L1 9M7 7L9 9',
  'M1 2H4M2.5 1V7L1 9M1 5H4V9M5 1V4H9V1M7 1V9M5 6V9H9V6',
  'M1 3H9M4 1L2 5M6 1L8 5M1 6H9V9H7M5 4V9M2 7.5L1 9',
  'M1 1L2.6 2M1 4L2.6 5M1 9L2.6 7M4.5 1V8L3.8 9M4.5 2H9V8.8H8M5 4H9M5 6H9',
  'M1 2H9M3 1V3M7 1V3M1 5H9M5 3V9M1 7H9V9M1 7V9',
  'M1 1H9V3M5 1V8H3M2 4H8V6H2ZM1 9L2.5 7M7.5 7L9 9',
  'M1 3L5 1L9 3M3 3.8H7M1 5.8H9M3 6L1 9H8L7 7.5',
  'M2 1H8V8.8H2ZM2 3.5H8M2 6H8M5 3.5V9',
  'M1 2H9V4M1 2V4M5 1V5M2 4H8M1 6H9M5 6V9H3M1 9L3 7M7 7L9 9',
];
function mark(index, x, y, s, t = 0.64, c = 'white') {
  pen.save();
  pen.translate(x, y);
  pen.scale(s / 10, s / 10);
  pen.lineJoin = 'bevel';
  pen.lineCap = 'square';
  stroke(marks[index % marks.length], t, c);
  pen.restore();
}
let seed = 1337;
function rand() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}
function micro(x, y, w, h, c = 'white') {
  for (let i = 0; i < w; i += h * 0.73) {
    rect(x + i, y, h * 0.46, h * 0.16, c);
    rect(x + i + h * rand() * 0.38, y, h * 0.12, h, c);
    rect(x + i, y + h * (0.35 + rand() * 0.48), h * 0.44, h * 0.18, c);
  }
}
export const koi = tile(768, 768, () => {
  const ice = '#32eaff',
    sun = '#ff1837',
    gold = '#ff6650';
  pen.translate(384, 384);
  pen.scale(1.5, 1.5);
  pen.translate(-256, -256);
  pen.lineJoin = 'round';
  pen.lineCap = 'round';
  pen.shadowBlur = 12;
  pen.shadowColor = ice;
  ring(256, 256, 243, 4, ice);
  ring(256, 256, 236, 1, ice);
  stroke('M46 216A214 214 0 0 1 212 46 M296 465A214 214 0 0 0 464 206', 3, ice);
  pen.shadowColor = sun;
  ring(346, 131, 53, 5, sun);
  for (let j = -5; j <= 5; j++) {
    const z = Math.sqrt(47 * 47 - j * j * 64);
    rect(346 - z, 129 + j * 8, 2 * z, 4, sun);
  }
  pen.shadowColor = ice;
  // Swept fins and a forked tail
  stroke(
    'M156 145Q208 77 254 106Q202 105 195 147 M198 169Q218 107 292 162Q341 195 381 190L315 242 M299 326C221 320 190 374 130 340C167 403 223 385 261 367 M261 367Q216 417 237 455Q268 415 306 387Q347 363 342 330',
    4,
    ice,
  );
  stroke(
    'M238 177Q271 158 311 192M255 187Q277 173 321 207 M196 363L257 355M248 428Q259 389 302 371 M273 400L324 357',
    2.4,
    ice,
  );
  pen.fillStyle = '#08090e';
  const body =
    'M100 187C67 174 79 147 132 141C236 130 357 196 371 266Q384 322 329 359L298 345C376 243 165 298 100 187Z';
  pen.fill(new Path2D(body));
  stroke(body, 5, ice);
  stroke(
    'M92 182Q140 191 164 234 M172 144Q219 204 152 227M177 180Q161 183 153 199M98 175C47 152 70 120 118 123M95 184C35 192 50 277 84 251Q100 238 84 231',
    3.4,
    ice,
  );
  stroke('M95 162Q106 150 139 151 M196 160Q309 164 352 250', 3, 'white');
  ring(129, 169, 10, 4, gold);
  ring(130, 169, 4, 2, 'white');
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 3; j++) {
      pen.save();
      pen.translate(199 + i * 22 + j * 5, 181 + 20 * j + 2.5 * i * i);
      pen.rotate(i * 0.14);
      stroke('M0 -10Q22 1 0 10', 2.6, i === 2 || i === 3 ? gold : ice);
      pen.restore();
    }
  pen.fill(new Path2D('M192 212Q158 249 113 273Q160 302 212 245Z'));
  stroke(
    'M192 212Q158 249 113 273Q160 302 212 245M191 218L143 267M195 226L158 269M199 234L173 268',
    4,
    ice,
  );
  pen.shadowColor = sun;
  stroke(
    'M58 309Q90 284 131 307T208 305T282 302 M86 329Q110 318 134 328T198 330T276 320M105 361L121 363',
    5,
    sun,
  );
  for (const [x, y, r] of [
    [80, 279, 7],
    [224, 275, 5],
    [247, 288, 4],
    [416, 209, 8],
    [400, 232, 4],
    [162, 93, 5],
  ])
    ring(x, y, r, 3, gold);
});
export const blades = [];
for (let i = 0; i < 6; i++)
  blades.push(
    tile(208, 768, (w, h) => {
      const rev = i === 3 || i === 5;
      if (rev) rect(4, 4, w - 8, h - 8, '#dfdfdf');
      const c = rev ? '#000' : 'white';
      pen.shadowBlur = rev ? 0 : 9;
      pen.shadowColor = c;
      if (i !== 1) lineRect(10, 12, w - 20, h - 24, 4, c);
      if (i === 0) {
        lineRect(19, 22, w - 38, h - 44, 1.5, c);
        ring(104, 86, 40, 4, c);
        mark(7, 75, 56, 58, 0.6, c);
      } else {
        micro(38, 48, 134, 14, c);
        rect(32, 84, 145, 3, c);
      }
      for (let j = 0; j < 3; j++)
        mark(
          [0, 1, 2, 5, 3, 4, 9, 6, 7, 8, 3, 1, 7, 4, 2, 6, 3, 5][i * 3 + j],
          25,
          (i ? 117 : 148) + j * 178,
          158,
          rev ? 1.12 : 0.62,
          c,
        );
      rect(36, 691, 136, 3, c);
      micro(42, 710, 126, 14, c);
    }),
  );
export const wide = [];
for (let i = 0; i < 6; i++)
  wide.push(
    tile(512, 128, (w, h) => {
      const c = i % 2 ? 'white' : '#010305';
      if (!(i % 2)) rect(4, 4, w - 8, h - 8, '#efefef');
      if (i !== 1) lineRect(9, 9, w - 18, h - 18, 2, c);
      pen.shadowBlur = i % 2 ? 7 : 0;
      pen.shadowColor = c;
      ring(63, 64, 37, 4, c);
      mark(i + 3, 38, 39, 50, 0.63, c);
      for (let j = 0; j < 4; j++) mark(i * 3 + j + 2, 122 + j * 93, 24, 77, 0.67 + (i % 2) * 0.15, c);
    }),
  );
export const banner = tile(256, 256, () => {
  ring(128, 126, 89, 7);
  ring(128, 126, 78, 2);
  mark(3, 68, 66, 120, 0.88);
});
export const fan = tile(256, 256, () => {
  rect(0, 0, 256, 256, '#bebebe');
  pen.beginPath();
  pen.arc(128, 128, 122, 0, Math.PI * 2);
  pen.fillStyle = '#090909';
  pen.fill();
  pen.translate(128, 128);
  for (let i = 0; i < 5; i++) {
    pen.rotate(1.257);
    pen.fillStyle = '#393939';
    pen.fill(new Path2D('M0 0Q-70 29 -55 93Q-10 124 34 96L15 0Z'));
  }
  ring(0, 0, 21, 12, '#858585');
  for (let i = 28; i < 123; i += 9) ring(0, 0, i, 2, '#989898');
  for (let i = 0; i < 6; i++) {
    pen.rotate(0.524);
    rect(-121, -1, 242, 2, '#969696');
  }
});
export const posters = [];
for (let i = 0; i < 4; i++)
  posters.push(
    tile(128, 192, (w, h) => {
      const c = ['#e62f36', '#14424d', '#d79036', '#0b0c16'][i];
      rect(0, 0, w, h, '#bcb4a8');
      rect(5, 6, 118, 133, c);
      mark(5 + i, 16, 11, 96, 0.9, '#ffefdf');
      micro(10, 112, 105, 10);
      mark(3 + i, 10, 145, 38, 1.4, '#161212');
      for (let j = 0; j < 5; j++) rect(51, 150 + j * 6, 40 + rand() * 29, 3, '#322420');
      for (let j = 0; j < 480; j++) rect(rand() * w, rand() * h, rand() * 4, 0.9, '#34292955');
    }),
  );
export const drinks = tile(320, 384, () => {
  rect(0, 0, 320, 384, '#4a5e77');
  for (let j = 0; j < 4; j++) {
    let y = j * 96;
    rect(2, y + 5, 316, 68, '#a1dae0');
    rect(2, y + 3, 316, 6, 'white');
    rect(4, y + 73, 312, 20, '#0d1018');
    for (let i = 0; i < 9; i++) {
      let x = 10 + 34 * i,
        h = 33 + rand() * 18;
      const c = ['#f65240', '#029bca', '#edeadc', '#fd9d13', '#252553', '#6fb33c'][Math.floor(rand() * 6)];
      rect(x, y + 72 - h, 24, h, c);
      rect(x + 4, y + 68 - h, 16, 4, c);
      rect(x + 6, y + 64 - h, 12, 4, '#343858');
      rect(x + 1, y + 72 - h, 3, h, '#ffffff98');
      rect(x + 18, y + 72 - h, 6, h, '#0000005e');
      rect(x + 3, y + 58 - h * 0.36, 16, 7, '#d8dbfa');
      rect(x + 2, y + 81, 20, 5, i % 3 ? '#46cdff' : '#ff413e');
    }
  }
});
export const lantern = tile(256, 128, () => {
  rect(0, 0, 256, 128, '#ffffff');
  for (let i = 0; i < 3; i++) mark(i ? 1 : 0, 5 + 85 * i, 22, 77, 1.16, '#230706');
  for (let i = 0; i < 128; i += 5) rect(0, i, 256, 1.25, '#310304b8');
  rect(0, 8, 256, 4, '#8c0303');
  rect(0, 111, 256, 4, '#8c0303');
});
