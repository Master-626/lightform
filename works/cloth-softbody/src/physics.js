// Coordinates are in studio space, Y up. Every surface is a material grid.
// The tube is periodic in both directions, with no duplicate simulation nodes.
export const dt = 1 / 120;
const { sin, cos, sqrt, PI } = Math;
const tau = PI * 2;
export const studies = [
  {
    id: 'drift',
    name: ['Silk', 'Drift'],
    nx: 90,
    ny: 44,
    width: 9.25,
    height: 4.52,
    wind: 42,
    color: 0,
    start: 0.62
  },
  {
    id: 'drape',
    name: ['Golden', 'Veil'],
    nx: 66,
    ny: 66,
    width: 7.2,
    height: 7.2,
    wind: 32,
    color: 1,
    start: 1.68
  },
  {
    id: 'orbit',
    name: ['Soft', 'Orbit'],
    nx: 96,
    ny: 36,
    width: 11.62,
    height: 4.52,
    wind: 35,
    color: 3,
    start: 0.55
  }
];

const clamp = (x, l, h) => Math.min(h, Math.max(l, x));
function torusPoint(out, i, a, b, t, w) {
  const y = sin(a),
    x = cos(a),
    c = cos(b),
    s = sin(b);
  const R = 1.865 + 0.09 * sin(3 * a + 0.3) + 0.07 * sin(2 * a + 1.5 * t) * w;
  const ribs = Math.pow(0.5 + 0.5 * cos(10 * a + 1.4 * sin(3 * a) + 1.7 * s), 3);
  const f = 0.79 * (1 + 0.12 * sin(a * 2 + 1.35) + 0.08 * cos(a * 3 + 0.4 - t * w) - 0.216 * ribs);
  const X = (R + f * c) * x,
    Y = (R + f * c) * y;
  const z = f * s + 0.22 * cos(a * 2 + 0.65) + 0.13 * w * sin(t * 1.7 - a);
  const tilt = 0.63 + 0.18 * w * sin(0.75 * t),
    turn = 0.59 + 0.29 * w * sin(t * 0.58);
  const h = Y * cos(tilt) - z * sin(tilt);
  out[i] = X * cos(turn) - h * sin(turn);
  out[i + 1] = X * sin(turn) + h * cos(turn) + 0.05 + 0.12 * w * sin(1.6 * t);
  out[i + 2] = Y * sin(tilt) + z * cos(tilt);
}

// Desired streamline positions for a weak, moving air field. The contact,
// inertia and length solves operate on the independent particle positions.
function airflow(out, i, u, v, t, w) {
  const a = u * tau,
    b = v * tau,
    d = (v - 0.5) * 3.62;
  const phi = a * 1.2 - t * 0.83 + 0.69 * sin(b * 0.72 + t * 0.42);
  const turn =
    0.56 +
    0.75 * sin(a * 1.05 - 0.77 - t * 0.47) +
    0.36 * sin(1.94 * a + t * 0.41) +
    0.33 * sin(b * 0.71 + u * 3.1 + t * 0.53);
  const pleat =
    0.45 * sin(b * 1.82 + 2.32 * u + 1.29 * sin(phi * 0.9) - t * 0.96) +
    0.224 * sin(3.56 * b - 2.93 * u + 1.54 * sin(phi - 0.5) + t * 0.67) +
    0.136 * sin(b * 5.67 + phi * 0.72 + 0.76 * sin(1.98 * phi));
  const lift =
    0.52 * sin(phi * 1.16 - 0.85) + 0.18 * cos(phi * 1.72 + 0.6) + 0.2 * w * sin(2.8 * a - 1.9 * t + v * 3.3);
  out[i] =
    (u - 0.5) * 7.2 + d * (0.06 + 0.26 * cos(a - 0.46 - t * 0.6)) + 0.17 * sin(1.9 * a + b * 0.66 - t * 0.67);
  out[i + 1] = -0.59 * cos(u * PI) + lift * 0.92 + d * sin(turn) + pleat * cos(turn) + 0.15;
  out[i + 2] =
    0.53 * cos(phi + 0.57) - d * cos(turn) + pleat * sin(turn) + 0.28 * sin(a * 1.83 + t * 0.72 + v);
}

export class Fabric {
  constructor(preset = 0, wind = studies[preset].wind, state) {
    const config = studies[preset];
    this.preset = preset;
    this.closed = preset === 2;
    this.wind = wind;
    this.bend = 1;
    this.pressure = 1;
    this.air = 1;
    this.time = 0;
    this.ticks = 0;
    this.flow = 0;
    this.nx = config.nx;
    this.ny = config.ny;
    const cols = (this.cols = this.nx + !this.closed);
    const rows = (this.rows = this.ny + !this.closed);
    const n = (this.count = cols * rows);
    this.pos = new Float32Array(n * 3);
    this.prev = new Float32Array(n * 3);
    this.guide = new Float32Array(n * 3);
    this.mass = new Float32Array(n).fill(1); // inverse masses
    this.sphere = preset === 1 ? [0.18, 0.43, 0.45, 1.32] : preset === 2 ? [0, 0.1, 0.05, 0.83] : null;
    this.floor = preset === 1 ? -2.32 : -3;
    this.grab = null;
    this.contact = new Contacts(n, [0.087, 0.097, 0.162][preset], this.closed ? cols : 0);
    if (this.closed) this.volumeGradient = new Float32Array(n * 3);
    const links = [],
      faces = [],
      p = this.pos;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const u = x / this.nx,
          v = y / this.ny,
          i = 3 * (x + y * cols);
        if (preset === 0) airflow(p, i, u, v, 0, wind * 0.01);
        if (preset === 1) {
          const X = (u - 0.51) * config.width,
            Z = (0.5 - v) * config.height;
          p[i] = X * 0.946 - Z * 0.324;
          p[i + 1] =
            1.95 +
            0.055 * sin(u * 13 + v * 3) * cos(v * 19 + 1.3) +
            0.036 * sin(u * 26 - v * 9) +
            0.095 * (u - v);
          p[i + 2] = X * 0.324 + Z * 0.946 - 1.17;
        }
        if (preset === 2) torusPoint(p, i, u * tau, v * tau, 0, 1);
      }
    }
    this.prev.set(p);
    this.guide.set(p);
    if (preset === 1) {
      // A single concealed tack near the crown holds the swatch during a pull.
      const x = Math.round(cols * 0.602),
        y = Math.round(rows * 0.296);
      this.tack = (y * cols + x) * 3;
    }
    const node = (x, y) => (x % cols) + (y % rows) * cols;
    const link = (x, y, dx, dy, stiff) => {
      if (!this.closed && (x + dx >= cols || y + dy >= rows)) return;
      const i = node(x, y) * 3,
        j = node(x + dx, y + dy) * 3;
      const len = this.closed
        ? Math.hypot(p[i] - p[j], p[i + 1] - p[j + 1], p[i + 2] - p[j + 2]) * (1.005 + 0.018 * Math.abs(dy))
        : Math.hypot((dx * config.width) / this.nx, (dy * config.height) / this.ny);
      links.push(i, j, len, stiff);
    };
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        link(x, y, 1, 0, 0.98);
        link(x, y, 0, 1, 0.98);
        if (x < this.nx && y < this.ny) {
          link(x, y, 1, 1, 0.42);
          link(x, y + 1, 1, -1, 0.42);
          if (this.closed) {
            const a = node(x, y) * 3,
              b = node(x + 1, y) * 3,
              c = node(x, y + 1) * 3,
              d = node(x + 1, y + 1) * 3;
            faces.push(a, b, c, c, b, d);
          }
        }
      }
    this.bendStart = links.length;
    const k = this.closed ? 0.145 : preset === 1 ? 0.37 : 0.23;
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        link(x, y, 2, 0, k);
        link(x, y, 0, 2, k);
        link(x, y, 3, 0, preset === 0 ? 0.079 : 0.13);
        link(x, y, 0, 3, preset === 0 ? 0.079 : 0.13);
      }
    this.links = new Float32Array(links);
    if (this.closed) {
      this.faces = new Uint16Array(faces);
      this.restVolume = this.volume() * 0.993;
    }
    if (state) {
      this.pos.set(state.pos);
      this.prev.set(state.prev);
      this.ticks = state.ticks;
      this.time = this.ticks * dt;
      this.flow = state.flow;
      if (this.preset === 1) this.mass[this.tack / 3] = 0;
      if (this.closed) this.sphere[1] = 0.095 + 0.16 * sin(this.flow * 1.62);
      this.updateField(wind * 0.01);
    } else if (state !== null) this.advance(config.start);
  }

  advance(seconds) {
    const count = Math.round(seconds / dt);
    for (let i = 0; i < count; i++) this.step();
  }

  // Signed volume of the closed triangle soup. The derivative for a vertex
  // accumulates oriented area vectors from all of its incident triangles.
  volume() {
    const g = this.volumeGradient,
      p = this.pos,
      f = this.faces;
    g.fill(0);
    let vol = 0;
    for (let k = 0; k < f.length; k += 3) {
      const i = f[k],
        j = f[k + 1],
        l = f[k + 2];
      const ax = p[j] - p[i],
        ay = p[j + 1] - p[i + 1],
        az = p[j + 2] - p[i + 2];
      const bx = p[l] - p[i],
        by = p[l + 1] - p[i + 1],
        bz = p[l + 2] - p[i + 2];
      const x = (ay * bz - az * by) / 6,
        y = (az * bx - ax * bz) / 6,
        z = (ax * by - ay * bx) / 6;
      vol += p[i] * x + p[i + 1] * y + p[i + 2] * z;
      g[i] += x;
      g[i + 1] += y;
      g[i + 2] += z;
      g[j] += x;
      g[j + 1] += y;
      g[j + 2] += z;
      g[l] += x;
      g[l + 1] += y;
      g[l + 2] += z;
    }
    return vol;
  }

  inflate() {
    const delta = this.restVolume * this.air - this.volume();
    const g = this.volumeGradient,
      p = this.pos;
    let sum = 1e-8;
    for (let i = 0; i < p.length; i++) sum += g[i] * g[i];
    const s = clamp((0.37 * delta) / sum, -1.25, 1.25);
    for (let i = 0; i < p.length; i++) p[i] += g[i] * s;
  }

  updateField(wind) {
    if (this.preset === 1) return;
    for (let y = 0; y < this.rows; y++)
      for (let x = 0; x < this.cols; x++) {
        const u = x / this.nx,
          v = y / this.ny,
          i = 3 * (x + y * this.cols);
        if (this.closed) torusPoint(this.guide, i, u * tau, v * tau, this.flow, wind);
        else airflow(this.guide, i, u, v, this.flow, wind);
      }
  }

  // Damped Verlet. Clamp step displacement when a grip releases near a
  // collider to keep contact resolution in the scale of a mesh interval.
  integrate(w) {
    const p = this.pos,
      q = this.prev,
      s = this.guide,
      t = this.flow;
    const spring = this.closed ? 26 : this.preset === 0 ? 92 : 0;
    const g = this.preset === 1 ? -10.8 : this.closed ? -1.5 : -2.5;
    const damp = 1 - dt * (this.preset === 1 ? 1.35 : this.closed ? 2.24 : 4.8);
    const pulse = cos(t * 0.93) * 0.41 + 0.87;
    // The strong end of the fan adds buffeting. Limit its steady lift so
    // gravity can still draw the free edges down around the collider.
    const gust = Math.max(0, w - 0.32) / 0.68;
    const breeze = w - 0.47 * gust;
    for (let i = 0; i < p.length; i += 3) {
      if (!this.mass[i / 3]) continue;
      const x = p[i],
        y = p[i + 1],
        z = p[i + 2];
      const wave = sin(1.84 * x - 3.2 * t + 1.3 * z) + 0.6 * sin(1.26 * y + 1.2 * t - 1.3 * x);
      let fx = w * (4 * pulse + 3 * wave),
        fy = g + w * wave * 3,
        fz = w * 5 * cos(2.1 * t - x * 1.13 + 1.6 * y);
      if (this.preset === 0) {
        // Gentle updraft near the lower left and return current up high.
        const h = y - 0.14 * z;
        fy += Math.max(0, -h - 1.07) * clamp(-x - 1.75, 0, 1) * 284;
        fy -= Math.max(0, h - 1.83) * clamp(0.36 + 0.26 * x, 0, 1) * 179;
      }
      if (this.preset === 1) {
        const amp = 0.5 + 0.5 * sin(2.6 * t - z + 0.86 * x + sin(y));
        fx = (2.3 + amp * 14 + 3 * wave) * breeze + gust * (2.6 * wave - 1.1);
        fy = g + (pulse * 7.3 + 7.2 * amp) * breeze + gust * 3.6 * wave;
        fz += (1.8 + 6 * wave) * breeze;
        // Flow turns back near the outside of the jet.
        fx -= gust * 8 * Math.max(0, x - 3.8);
        fy -= gust * 13 * Math.max(0, y - 1.72);
        fz -= gust * 8 * Math.max(0, z - 1.65);
      }
      const vx = (x - q[i]) * damp,
        vy = (y - q[i + 1]) * damp,
        vz = (z - q[i + 2]) * damp;
      q[i] = x;
      q[i + 1] = y;
      q[i + 2] = z;
      p[i] = x + clamp(vx, -0.097, 0.097) + dt * dt * (fx + spring * (s[i] - x));
      p[i + 1] = y + clamp(vy, -0.097, 0.097) + dt * dt * (fy + spring * (s[i + 1] - y));
      p[i + 2] = z + clamp(vz, -0.097, 0.097) + dt * dt * (fz + spring * (s[i + 2] - z));
    }
  }

  // A record holds two offsets into the position buffer, the rest length,
  // and the fraction of length error to remove in one Gauss-Seidel sweep.
  lengths(reverse) {
    const a = this.links,
      p = this.pos,
      w = this.mass;
    const stop = reverse ? -4 : a.length,
      inc = reverse ? -4 : 4,
      bend = this.bend;
    for (let k = reverse ? a.length - 4 : 0; k !== stop; k += inc) {
      const i = a[k] | 0,
        j = a[k + 1] | 0,
        r = a[k + 2],
        k0 = a[k + 3];
      const x = p[i] - p[j],
        y = p[i + 1] - p[j + 1],
        z = p[i + 2] - p[j + 2];
      const d2 = x * x + y * y + z * z + 1e-14;
      const b = w[(i / 3) | 0],
        c = w[(j / 3) | 0];
      const h = ((1 - r / sqrt(d2)) * k0 * (k >= this.bendStart ? bend : 1)) / Math.max(1, b + c);
      const s = h * b,
        l = h * c;
      p[i] -= s * x;
      p[i + 1] -= s * y;
      p[i + 2] -= s * z;
      p[j] += l * x;
      p[j + 1] += l * y;
      p[j + 2] += l * z;
    }
  }

  collide(last) {
    const p = this.pos,
      q = this.prev,
      ball = this.sphere,
      floor = this.floor;
    const x0 = ball?.[0],
      y0 = ball?.[1],
      z0 = ball?.[2],
      r = (ball?.[3] || 0) + 0.025;
    for (let i = 0; i < p.length; i += 3) {
      if (p[i + 1] < floor) {
        p[i + 1] = floor;
        if (last) {
          q[i] += (p[i] - q[i]) * 0.39;
          q[i + 2] += (p[i + 2] - q[i + 2]) * 0.39;
          q[i + 1] = floor;
        }
      }
      if (!ball) continue;
      const x = p[i] - x0,
        y = p[i + 1] - y0,
        z = p[i + 2] - z0;
      const d = x * x + y * y + z * z;
      if (d < r * r) {
        const k = r / sqrt(d + 1e-16);
        p[i] = x0 + x * k;
        p[i + 1] = y0 + y * k;
        p[i + 2] = z0 + z * k;
        if (last) {
          const f = this.closed ? 0.045 : 0.3;
          q[i] += (p[i] - q[i]) * f;
          q[i + 1] += (p[i + 1] - q[i + 1]) * f;
          q[i + 2] += (p[i + 2] - q[i + 2]) * f;
        }
      }
    }
  }

  hold(i, target) {
    const p = this.pos,
      area = [],
      radius = this.closed ? 0.68 : 0.32,
      falloff = this.closed ? 10 : 40;
    for (let j = 0; j < p.length; j += 3) {
      const d = (p[i] - p[j]) ** 2 + (p[i + 1] - p[j + 1]) ** 2 + (p[i + 2] - p[j + 2]) ** 2;
      if (d < radius * radius)
        area.push(j, Math.exp(-d * falloff), p[j] - p[i], p[j + 1] - p[i + 1], p[j + 2] - p[i + 2]);
    }
    this.grab = { index: i, area, target, center: p.slice(i, i + 3) };
  }

  pull() {
    if (!this.grab) return;
    const { index, center, area, target } = this.grab,
      p = this.pos;
    // Spread pressure over a palm-sized patch of the inflated shell.
    const limit = this.closed ? 0.017 : 0.038;
    for (let k = 0; k < 3; k++) center[k] += clamp((target[k] - center[k]) * 0.14, -limit, limit);
    if (this.closed) {
      // Cap the spring load when the hand drags into the rigid collider.
      const dx = center[0] - p[index], dy = center[1] - p[index+1], dz = center[2] - p[index+2];
      const scale = 0.124 / Math.hypot(dx, dy, dz);
      if (scale < 1) {
        center[0] = p[index] + dx * scale;
        center[1] = p[index+1] + dy * scale;
        center[2] = p[index+2] + dz * scale;
      }
    }
    for (let k = 0; k < area.length; k += 5) {
      const i = area[k],
        a = area[k + 1] * (this.closed ? 0.135 : 0.63);
      if (!this.mass[i / 3]) continue;
      p[i] += (center[0] + area[k + 2] - p[i]) * a;
      p[i + 1] += (center[1] + area[k + 3] - p[i + 1]) * a;
      p[i + 2] += (center[2] + area[k + 4] - p[i + 2]) * a;
    }
  }

  step() {
    const w = this.wind * 0.01;
    this.ticks++;
    this.time = this.ticks * dt;
    this.flow += dt * (w * 1.68);
    if ((this.ticks & 1) === 1) this.updateField(w);
    if (this.preset === 1 && this.ticks === 22) {
      const i = this.tack,
        s = this.sphere;
      this.mass[i / 3] = 0;
      this.pos.set([s[0], s[1] + s[3] + 0.025, s[2]], i);
      this.prev.set(this.pos.subarray(i, i + 3), i);
    }
    if (this.closed) this.sphere[1] = 0.095 + 0.16 * sin(this.flow * 1.62);
    // Ease changes in air volume over several solves to avoid an impulse
    // large enough to push opposite walls through one another.
    if (this.closed) this.air += (this.pressure - this.air) * 0.052;
    this.integrate(w);
    for (let iter = 0; iter < 3; iter++) {
      if (this.closed) this.pull();
      this.lengths(iter === 1);
      if (this.closed && iter !== 1) this.inflate();
      if (iter === 1 || (this.closed && this.grab && iter === 2)) this.contact.resolve(this.pos, this.mass);
      if (!this.closed) this.pull();
      this.collide(iter === 2);
    }
  }
}

// Hash each particle into a cubic lattice. Insert after probing, so each
// pair receives one symmetric correction. No per-step maps or allocations.
class Contacts {
  constructor(n, r, wrap) {
    this.wrap = wrap;
    this.rows = wrap ? n / wrap : 0;
    this.r = r;
    this.start = new Int32Array(32768);
    this.tail = new Int32Array(n);
    this.offsets = [];
    for (let z = 0; z <= 1; z++)
      for (let y = 0; y <= 1; y++)
        for (let x = 0; x <= 1; x++) this.offsets.push(x * 997 + y * 103 + z * 5953);
  }
  resolve(p, w) {
    const { start, tail, offsets, r } = this,
      inv = 0.5 / r;
    start.fill(-1);
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i],
        y = p[i + 1],
        z = p[i + 2];
      const ax = x * inv,
        ay = y * inv,
        az = z * inv;
      const h = Math.floor(ax - 0.5) * 997 + Math.floor(ay - 0.5) * 103 + Math.floor(az - 0.5) * 5953;
      const slot = (Math.floor(ax) * 997 + Math.floor(ay) * 103 + Math.floor(az) * 5953) & 32767;
      for (let k = 0; k < 8; k++) {
        for (let j = start[(h + offsets[k]) & 32767]; j !== -1; j = tail[(j / 3) | 0]) {
          const a = x - p[j],
            b = y - p[j + 1],
            c = z - p[j + 2],
            d = a * a + b * b + c * c;
          if (d >= r * r || d < 1e-12) continue;
          // Structural links already constrain nearby nodes on the tube.
          // Measure both distances across the periodic seam too.
          let thickness = r;
          if (this.wrap) {
            const u = i / 3, v = j / 3;
            const dx = Math.abs(u % this.wrap - v % this.wrap);
            const dy = Math.floor(u / this.wrap) - Math.floor(v / this.wrap);
            if ((dx <= 2 || dx >= this.wrap - 2) && (dy <= 2 || dy >= this.rows - 2)) {
              if ((dx <= 1 || dx >= this.wrap - 1) && (dy <= 1 || dy >= this.rows - 1)) continue;
              thickness = 0.128;
              if (d >= thickness * thickness) continue;
            }
          }
          const s = 0.47 * (thickness / sqrt(d) - 1);
          if (w[i / 3]) {
            p[i] += s * a;
            p[i + 1] += s * b;
            p[i + 2] += s * c;
          }
          if (w[j / 3]) {
            p[j] -= s * a;
            p[j + 1] -= s * b;
            p[j + 2] -= s * c;
          }
        }
      }
      tail[(i / 3) | 0] = start[slot];
      start[slot] = i;
    }
  }
}

// Optional, locally generated settled poses. Each record has two float64s
// (tick and air phase) then the current and previous float32 positions.
export function decodePoses(bytes) {
  let offset = 0;
  return studies.map((s, i) => {
    const size = 3 * (s.nx + (i !== 2)) * (s.ny + (i !== 2));
    const [ticks, flow] = new Float64Array(bytes, offset, 2);
    const pos = new Float32Array(bytes, offset + 16, size);
    const prev = new Float32Array(bytes, offset + 16 + size * 4, size);
    offset += 16 + 8 * size;
    if (ticks !== Math.round(s.start / dt)) throw Error('Opening poses need refreshing');
    return { pos, prev, ticks, flow };
  });
}
