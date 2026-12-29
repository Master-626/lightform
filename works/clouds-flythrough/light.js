// Sweep sunlight forward through the wrapping weather field. The worker leaves
// the last completed volume on screen while the next lighting state is built.
// Memory order is X, Z, Y. R stores cloud shape, G the solar path,
// B overhead light and A a measure of light scattered by nearby cloud.
const N = 288,
  H = 72,
  slab = N * N,
  cells = slab * H;
const density = new Float32Array(cells);
const column = new Float32Array(N * H);
const scratch = new Float32Array(N * H);
const direct = new Float32Array(cells);
const table = new Float32Array(256);
let weather;
const sat = (x) => Math.max(0, Math.min(1, x));

// Some WebGL 2 implementations only guarantee a 256-wide volume. Preserve
// the full light sweep and resample each horizontal plane before upload.
function fitVolume(data, size) {
  if (size === N) return data;
  const out = new Uint8Array(size * size * H * 4);
  let dst = 0;
  for (let y = 0; y < H; ++y) {
    for (let z = 0; z < size; ++z) {
      const v = (z + 0.5) * N / size - 0.5;
      const row = y * slab + Math.floor(v) * N;
      const fz = v - Math.floor(v);
      for (let x = 0; x < size; ++x) {
        const u = (x + 0.5) * N / size - 0.5;
        let i = 4 * (row + Math.floor(u));
        const fx = u - Math.floor(u);
        for (let c = 0; c < 4; ++c, ++i) {
          const j = i + 4 * N;
          const a = data[i] + fx * (data[i + 4] - data[i]);
          const b = data[j] + fx * (data[j + 4] - data[j]);
          out[dst++] = a + fz * (b - a) + 0.5;
        }
      }
    }
  }
  return out;
}

function relight({ sun, offset, id, field, volumeSize = N }) {
  if (field) weather = field;
  const data = new Uint8Array(cells * 4);
  // Probability of extinction after unresolved erosion, averaged over a cell.
  for (let i = 0; i < 256; ++i) {
    const p = sat(((i / 255 - 0.5) * 1.28 + offset + 0.072) / 0.365);
    table[i] = p * p * (3 - 2 * p);
  }
  // Keep positive coverage bias away from the slab boundaries. Applying
  // this before lighting keeps illumination and primary rays in agreement.
  for (let y = 0; y < H; ++y) {
    const h = (y + 0.5) / 12;
    const taper = sat(Math.min((h - 0.8) / 0.42, (5.93 - h) / 0.81));
    const bias = Math.round(Math.max(0, offset) * (1 - taper * taper * (3 - 2 * taper)) * 255 / 1.28);
    for (let i = y * slab; i < (y + 1) * slab; ++i) {
      const shape = Math.max(0, weather[i] - bias);
      density[i] = table[shape];
      data[i * 4] = shape;
    }
  }

  // Work on planes perpendicular to z. Translate each plane by the fractional
  // part of the solar slope, so a sun ray hits integer texels on the next
  // plane. This avoids repeatedly blurring the silhouettes that make shafts.
  const sx = sun[0] / sun[2],
    sy = sun[1] / sun[2];
  const spacing = 24 / (N * sun[2]);
  column.fill(0);
  let from = column,
    to = scratch;
  // Warm up beyond the wrap until the ray leaves the volume, or until
  // less than 1% of the incoming path remains. At sunset a shorter sweep
  // can end below the cloud base and draw a seam across the sea.
  const warmup = Math.min(420, Math.ceil(H / Math.max(Math.abs(sy), 0.01)));
  for (let z = N + warmup - 1; z >= 0; --z) {
    const ix = Math.floor(z * sx),
      iy = Math.floor(z * sy);
    const wx = z * sx - ix,
      wy = z * sy - iy;
    const dx = Math.floor((z + 1) * sx) - ix,
      dy = Math.floor((z + 1) * sy) - iy;
    const start = (z % N) * N;
    for (let y = 0; y < H; ++y) {
      const row = Math.min(H - 1, Math.max(0, y + dy)) * N;
      const lo = y * slab + start,
        hi = Math.min(y + 1, H - 1) * slab + start;
      for (let x = 0; x < N; ++x) {
        const q = (x + 1) % N;
        const near = density[lo + x] + wx * (density[lo + q] - density[lo + x]);
        const far = density[hi + x] + wx * (density[hi + q] - density[hi + x]);
        to[y * N + x] = from[row + ((N + x + dx) % N)] * 0.989 + (near + (far - near) * wy) * spacing;
      }
    }
    if (z < N)
      for (let y = 0; y < H; ++y) {
        const row = y * N,
          low = Math.max(row - N, 0);
        for (let x = 0; x < N; ++x) {
          const i = y * slab + start + x,
            q = (x + N - 1) % N;
          const near = to[row + x] + wx * (to[row + q] - to[row + x]);
          const far = to[low + x] + wx * (to[low + q] - to[low + x]);
          const path = Math.max(0, near + (far - near) * wy - 0.5 * spacing * density[i]);
          const open = 1 / (1 + 2.5 * path);
          data[i * 4 + 1] = open * 255 + 0.5;
          direct[i] = density[i] * open * open;
        }
      }
    [from, to] = [to, from];
  }
  // Diffuse skylight from an expanding upward footprint. A second channel
  // estimates warm bounce using the illuminated mass around each voxel.
  const sky = new Float32Array(slab).fill(1);
  const between = new Float32Array(slab);
  from = sky;
  to = between;
  for (let y = H - 1; y >= 0; --y) {
    const up = Math.min(y + 3, H - 1) * slab,
      dn = Math.max(y - 3, 0) * slab;
    for (let z = 0; z < N; ++z) {
      const pz = ((z + 1) % N) * N,
        mz = ((z + N - 1) % N) * N;
      const p3 = y * slab + ((z + 3) % N) * N,
        m3 = y * slab + ((z + N - 3) % N) * N;
      for (let x = 0; x < N; ++x) {
        const j = z * N + x,
          i = y * slab + j;
        const s =
          (from[mz + x] + from[pz + x] + from[z * N + ((x + 1) % N)] + from[z * N + ((x + N - 1) % N)]) *
          0.25;
        const visibility = 0.47 * from[j] + 0.5 * s + 0.03;
        to[j] = visibility * (1 - density[i] * 0.53);
        data[4 * i + 2] = visibility * 255 + 0.5;
        const q = y * slab + z * N;
        const bounce =
          direct[dn + j] +
          direct[up + j] +
          direct[p3 + x] +
          direct[m3 + x] +
          direct[q + ((x + 3) % N)] +
          direct[q + ((x + N - 3) % N)];
        data[4 * i + 3] = Math.min(255, bounce * 100);
      }
    }
    [from, to] = [to, from];
  }
  const packed = fitVolume(data, volumeSize);
  postMessage({ sun, offset, id, data: packed }, [packed.buffer]);
}
onmessage = (e) => relight(e.data);
