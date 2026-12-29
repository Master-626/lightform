// Subdivide the simulated control cage with a separable cubic uniform spline.
// Extend the outermost control intervals linearly so the hem stays at the edge.
function basis(n, sub, wrap) {
  const table = new Float32Array((n * sub + 1) * 8);
  for (let i = 0; i <= n * sub; i++) {
    const j = Math.floor(i / sub),
      t = i / sub - j,
      q = 1 - t;
    const weights = [
      (q * q * q) / 6,
      (4 - 6 * t * t + 3 * t * t * t) / 6,
      (4 - 6 * q * q + 3 * q * q * q) / 6,
      (t * t * t) / 6
    ];
    for (let k = 0; k < 4; k++) {
      let x = j + k - 1;
      if (wrap) x = (n + x) % n;
      else if (x < 0) {
        weights[1] += 2 * weights[0];
        weights[2] -= weights[0];
        weights[0] = 0;
        x = 0;
      } else if (x >= n) {
        if (x === n + 1) {
          table[8 * i + k - 1 + 4] += 2 * weights[k];
          table[8 * i + k - 2 + 4] -= weights[k];
          weights[k] = 0;
        }
        x = n;
      }
      table[8 * i + k] = x;
      table[8 * i + k + 4] = weights[k];
    }
  }
  return table;
}

function triangles(nx, ny) {
  const indices = new Uint32Array(nx * ny * 6);
  for (let y = 0, k = 0; y < ny; y++)
    for (let x = 0; x < nx; x++) {
      const a = x + y * (nx + 1),
        b = a + nx + 1;
      indices[k++] = a;
      indices[k++] = a + 1;
      indices[k++] = b;
      indices[k++] = b;
      indices[k++] = a + 1;
      indices[k++] = b + 1;
    }
  return indices;
}

export class Surface {
  constructor(cloth, sub) {
    this.nx = cloth.nx * sub;
    this.ny = cloth.ny * sub;
    this.bx = basis(cloth.nx, sub, cloth.closed);
    this.by = basis(cloth.ny, sub, cloth.closed);
    this.half = new Float32Array(3 * (this.nx + 1) * cloth.rows);
    this.vertices = new Float32Array(11 * (this.nx + 1) * (this.ny + 1));
    this.indices = triangles(this.nx, this.ny);
    for (let y = 0, i = 0; y <= this.ny; y++)
      for (let x = 0; x <= this.nx; x++, i += 11) {
        this.vertices[i + 9] = x / this.nx;
        this.vertices[i + 10] = y / this.ny;
      }
  }

  update(cloth) {
    const { nx, ny, bx, by, half, vertices: v } = this;
    const { pos: p, closed } = cloth,
      stride = (nx + 1) * 3;
    for (let y = 0; y < cloth.rows; y++) {
      const j = y * cloth.cols * 3;
      for (let x = 0; x <= nx; x++) {
        const t = x * 8,
          i = y * stride + x * 3;
        const a = j + 3 * bx[t],
          b = j + 3 * bx[t + 1],
          c = j + 3 * bx[t + 2],
          d = j + 3 * bx[t + 3];
        for (let f = 0; f < 3; f++)
          half[i + f] =
            p[a + f] * bx[t + 4] + p[b + f] * bx[t + 5] + p[c + f] * bx[t + 6] + p[d + f] * bx[t + 7];
      }
    }
    for (let y = 0, i = 0; y <= ny; y++) {
      const t = y * 8;
      const a = stride * by[t],
        b = stride * by[t + 1],
        c = stride * by[t + 2],
        d = stride * by[t + 3];
      for (let x = 0; x <= nx; x++, i += 11) {
        for (let f = 0; f < 3; f++) {
          const o = x * 3 + f;
          v[i + f] =
            half[a + o] * by[t + 4] +
            half[b + o] * by[t + 5] +
            half[c + o] * by[t + 6] +
            half[d + o] * by[t + 7];
        }
      }
    }
    const row = 11 * (nx + 1);
    for (let y = 0, i = 0; y <= ny; y++)
      for (let x = 0; x <= nx; x++, i += 11) {
        const a = i + (x ? -11 : closed ? 11 * (nx - 1) : 0);
        const b = i + (x < nx ? 11 : closed ? -11 * (nx - 1) : 0);
        const c = i + (y ? -row : closed ? row * (ny - 1) : 0);
        const d = i + (y < ny ? row : closed ? -row * (ny - 1) : 0);
        const tx = v[b] - v[a],
          ty = v[b + 1] - v[a + 1],
          tz = v[b + 2] - v[a + 2];
        const sx = v[d] - v[c],
          sy = v[d + 1] - v[c + 1],
          sz = v[d + 2] - v[c + 2];
        v[i + 3] = ty * sz - tz * sy;
        v[i + 4] = tz * sx - tx * sz;
        v[i + 5] = tx * sy - ty * sx;
        v[i + 6] = tx;
        v[i + 7] = ty;
        v[i + 8] = tz;
      }
  }
}

export function sphereMesh() {
  const nx = 96,
    ny = 64,
    vertices = new Float32Array((nx + 1) * (ny + 1) * 11);
  for (let j = 0, i = 0; j <= ny; j++)
    for (let k = 0; k <= nx; k++, i += 11) {
      const a = (k / nx) * Math.PI * 2,
        b = (j / ny - 0.5) * Math.PI;
      const c = Math.cos(a),
        s = Math.sin(a);
      const x = s * Math.cos(b),
        y = Math.sin(b),
        z = c * Math.cos(b);
      vertices.set([x, y, z, x, y, z, c, 0, -s, k / nx, j / ny], i);
    }
  return { vertices, indices: triangles(nx, ny) };
}

export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const unit = (a) => {
  const l = Math.hypot(...a) || 1;
  return a.map((x) => x / l);
};
export function frame(yaw, pitch) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    t = Math.sin(pitch),
    h = Math.cos(pitch);
  return [c, 0, -s, -s * t, h, -c * t, s * h, t, c * h];
}

export function cameraFrame(camera, aspect) {
  const { yaw, pitch, distance, target, fov } = camera,
    axis = frame(yaw, pitch);
  const dist = distance * Math.max(1, camera.fit / aspect);
  if (camera.roll) {
    const c = Math.cos(camera.roll),
      s = Math.sin(camera.roll);
    for (let i = 0; i < 3; i++) {
      const a = axis[i],
        b = axis[3 + i];
      axis[i] = c * a - s * b;
      axis[3 + i] = s * a + c * b;
    }
  }
  const eye = target.map((x, i) => x + dist * axis[i + 6]);
  return { axis, dist, eye, shift: camera.shift || [0, 0], scale: [1 / (aspect * fov), 1 / fov] };
}

// Find the visible material point by casting onto the control cage.
export function pick(fabric, ray) {
  const { cols, rows, pos: p } = fabric;
  const { eye, dir } = ray;
  let depth = Infinity,
    index = -1;
  function hit(i, j, k) {
    const ax = p[j] - p[i],
      ay = p[j + 1] - p[i + 1],
      az = p[j + 2] - p[i + 2];
    const bx = p[k] - p[i],
      by = p[k + 1] - p[i + 1],
      bz = p[k + 2] - p[i + 2];
    const X = dir[1] * bz - dir[2] * by,
      Y = dir[2] * bx - dir[0] * bz,
      Z = dir[0] * by - dir[1] * bx;
    const det = X * ax + Y * ay + Z * az;
    if (Math.abs(det) < 1e-9) return;
    const tx = eye[0] - p[i],
      ty = eye[1] - p[i + 1],
      tz = eye[2] - p[i + 2];
    const u = (tx * X + ty * Y + tz * Z) / det;
    if (u < 0 || u > 1) return;
    const a = ty * az - tz * ay,
      b = tz * ax - tx * az,
      c = tx * ay - ty * ax;
    const v = (dir[0] * a + dir[1] * b + dir[2] * c) / det;
    if (v < 0 || u + v > 1) return;
    const d = (bx * a + by * b + bz * c) / det;
    if (d > 0 && d < depth) {
      depth = d;
      index = 1 - u - v > Math.max(u, v) ? i : u > v ? j : k;
    }
  }
  for (let y = 0; y < fabric.ny; y++) {
    const a = y * cols,
      b = ((y + 1) % rows) * cols;
    for (let x = 0; x < fabric.nx; x++) {
      const t = (x + 1) % cols;
      hit(3 * (a + x), 3 * (a + t), 3 * (b + x));
      hit(3 * (b + x), 3 * (a + t), 3 * (b + t));
    }
  }
  if (index < 0) return null;
  const sphere = fabric.sphere;
  if (sphere) {
    const dist = eye.map((v, i) => v - sphere[i]);
    const t = dot(dist, dir),
      r = t * t - dot(dist, dist) + sphere[3] * sphere[3];
    if (r > 0 && -t - Math.sqrt(r) < depth) return null;
  }
  return { index, depth };
}
