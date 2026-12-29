import { T, abs, max } from './kit.js';

// Rasterize static triangle surfaces into a small density volume, including
// geometry behind the camera. The shader samples it at two scales along the
// surface normal, so tiles, grass and walls darken the space around them.
export function ambientField(batch) {
  const nx = 240,
    ny = 144,
    nz = 208,
    plane = nx * ny;
  let cells = new Uint8Array(plane * nz);
  let P = batch.pos,
    I = batch.indices;
  for (let f = 0; f < I.length; f += 3) {
    let a = I[f] * 3,
      b = I[f + 1] * 3,
      c = I[f + 2] * 3;
    let x = P[a] * 16 + 120,
      y = P[a + 1] * 16 + 8,
      z = P[a + 2] * 16 + 104;
    let dx = (P[b] - P[a]) * 16,
      dy = (P[b + 1] - P[a + 1]) * 16,
      dz = (P[b + 2] - P[a + 2]) * 16;
    let ex = (P[c] - P[a]) * 16,
      ey = (P[c + 1] - P[a + 1]) * 16,
      ez = (P[c + 2] - P[a + 2]) * 16;
    let n = Math.ceil(max(abs(dx), abs(dy), abs(dz), abs(ex), abs(ey), abs(ez)) * 1.31);
    if (n < 1) continue;
    let step = 1 / n;
    for (let i = 0; i <= n; i++) {
      let u = i * step;
      let a = x + dx * u,
        b = y + dy * u,
        c = z + dz * u;
      for (let j = 0; j <= n - i; j++) {
        let v = j * step;
        let k = (a + ex * v) | 0,
          l = (b + ey * v) | 0,
          m = (c + ez * v) | 0;
        if (l >= 0 && l < ny && m >= 0 && m < nz && k >= 0 && k < nx) cells[k + nx * l + plane * m] = 255;
      }
    }
  }
  // A tent filter keeps soft edges stable as the view or the foliage moves.
  let scratch = new Uint8Array(cells.length);
  function blur(input, output, d) {
    for (let i = 2 * d, end = cells.length - 2 * d; i < end; i++) {
      output[i] = (input[i - 2 * d] + input[i - d] * 4 + input[i] * 6 + input[i + d] * 4 + input[i + 2 * d]) >> 4;
    }
  }
  for (let d of [1, nx, plane]) {
    blur(cells, scratch, d);
    blur(scratch, cells, d);
  }
  let map = new T.Data3DTexture(cells, nx, ny, nz);
  map.format = T.RedFormat;
  map.type = T.UnsignedByteType;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}
