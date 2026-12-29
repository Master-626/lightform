// Small construction kit. A batch bakes nested coordinate systems, vertex paint,
// and material parameters into one indexed mesh. Sizes use the same world units.
import * as T from '../vendor/three.module.min.js';
export { T };
export const PI = Math.PI,
  TAU = PI * 2,
  { cos, sin, abs, sqrt, max, min } = Math;
export const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const clamp = (x, l = 0, h = 1) => min(h, max(l, x));
export const mix = (x, y, t) => x + (y - x) * t;
export const C = (a, mul = 1) => new T.Color(a).multiplyScalar(mul);
export const tone = (a, b, t) => C(a).lerp(C(b), t);
let seed;
export function reseed(n) {
  seed = n >>> 0;
}
export function rand(a = 0, b = 1) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return mix(a, b, seed / 4294967296);
}
export const pick = (arr) => arr[Math.floor(rand(0, arr.length))];
const quat = (rx, ry, rz) => new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ'));
const unit = V(1, 1, 1),
  up = V(0, 1, 0);
const matrix = (p, q, s = unit) => new T.Matrix4().compose(p, q, s);
const objects = new Map();
function cached(key, create) {
  if (!objects.has(key)) objects.set(key, create());
  return objects.get(key);
}

// Three vertices at each corner instead of a tessellated cube. Share
// them between the six faces, twelve bevels and eight corner facets.
function cutBox() {
  let pts = [],
    idx = [],
    ids = [],
    norm = [];
  for (let k = 0; k < 8; k++)
    for (let a = 0; a < 3; a++) {
      ids.push(3 * k + a);
      for (let j = 0; j < 3; j++) {
        const s = k & (1 << j) ? 1 : -1;
        pts.push(s * (a === j ? 0.5 : 0.25));
        norm.push(s * (a === j ? 1 : 0.18));
      }
    }
  function face(list) {
    let pos = (i) => V(...pts.slice(i * 3, i * 3 + 3));
    let center = list.reduce((v, i) => v.add(pos(i)), V()).divideScalar(list.length);
    let u = pos(list[0]).sub(center).normalize();
    let v = center.clone().normalize().cross(u);
    let angle = (i) => Math.atan2(pos(i).sub(center).dot(v), pos(i).sub(center).dot(u));
    list.sort((a, b) => angle(a) - angle(b));
    for (let j = 1; j < list.length - 1; j++) idx.push(list[0], list[j], list[j + 1]);
  }
  for (let k = 0; k < 8; k++) face([k * 3, k * 3 + 1, k * 3 + 2]);
  for (let a = 0; a < 3; a++)
    for (let dir of [-1, 1]) {
      face(ids.filter((i) => pts[3 * i + a] * dir === 0.5));
      for (let sign of [-1, 1]) {
        let b = (a + 1) % 3;
        face(
          ids.filter((i) => pts[3 * i + a] * dir > 0 && pts[3 * i + b] * sign > 0 && (i % 3 === a || i % 3 === b))
        );
      }
    }
  let geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  geo.setAttribute('normal', new T.Float32BufferAttribute(norm, 3));
  geo.setIndex(idx);
  return geo;
}

// Glass (power > 1) uses local pane coordinates in place of wind and snow.
// Other surfaces store accent power, flexibility, roughness and snow exposure.
export class Batch {
  constructor(lights = []) {
    this.lights = lights;
    this.mat = new T.Matrix4();
    this.pos = [];
    this.nor = [];
    this.color = [];
    this.attr = [];
    this.indices = [];
    this.exposure = 1;
  }
  snow(amount, fn) {
    const prev = this.exposure;
    this.exposure = amount;
    fn(this);
    this.exposure = prev;
  }
  local(x, y, z, ry, fn, rx = 0, rz = 0, scale = 1) {
    const old = this.mat;
    this.mat = old.clone().multiply(matrix(V(x, y, z), quat(rx, ry, rz), V(scale, scale, scale)));
    fn(this);
    this.mat = old;
  }
  point(x, y, z) {
    return V(x, y, z).applyMatrix4(this.mat);
  }
  light(x, y, z, power, range) {
    this.lights.push([this.point(x, y, z), power, range]);
  }
  add(geometry, p, scale, q, color, params = {}, modifier = null) {
    const m = this.mat.clone().multiply(matrix(p, q, scale)),
      n = new T.Matrix3().getNormalMatrix(m);
    const v = V(),
      norm = V(),
      normal = geometry.attributes.normal,
      xyz = geometry.attributes.position;
    const c = C(color),
      base = this.pos.length / 3,
      { e = 0, w = 0, r = 0.74, fade = 0, snow = this.exposure } = params;
    for (let i = 0; i < xyz.count; i++) {
      v.fromBufferAttribute(xyz, i);
      norm.fromBufferAttribute(normal, i);
      if (modifier) modifier(v, norm);
      let f = max(0.08, 1 + v.y * fade);
      if (e > 1) this.attr.push(e, v.x, r, v.y);
      else this.attr.push(e, typeof w === 'function' ? w(v) : w, r, snow);
      v.applyMatrix4(m);
      norm.applyMatrix3(n).normalize();
      this.pos.push(v.x, v.y, v.z);
      this.nor.push(norm.x, norm.y, norm.z);
      this.color.push(c.r * f, c.g * f, c.b * f);
    }
    const index = geometry.index?.array;
    if (index) for (let i = 0; i < index.length; i++) this.indices.push(base + index[i]);
    else for (let i = 0; i < xyz.count; i++) this.indices.push(base + i);
  }
  raw(pts, ind, c, params = {}, normals = null) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
    g.setIndex(ind);
    if (!normals) g.computeVertexNormals();
    else g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
    this.add(g, V(), unit, quat(0, 0, 0), c, params);
  }
  tri(a, b, c, col, props) {
    this.raw([...a, ...b, ...c], [0, 1, 2], col, props);
  }
  quad(a, b, c, d, col, props) {
    this.raw([...a, ...b, ...c, ...d], [0, 1, 2, 0, 2, 3], col, props);
  }
  box(x, y, z, sx, sy, sz, col, b = 0, rx = 0, ry = 0, rz = 0, props = {}) {
    const q = typeof rx === 'object' ? rx : quat(rx, ry, rz);
    const rounded = b >= 0.009;
    const geo = cached('cube' + rounded, () => (rounded ? cutBox() : new T.BoxGeometry()));
    const bevel = min(b, sx * 0.445, sy * 0.445, sz * 0.445);
    this.add(
      geo,
      V(x, y, z),
      V(sx, sy, sz),
      q,
      col,
      props,
      rounded
        ? (v, n) => {
            if (abs(v.x) < 0.5) v.x = Math.sign(v.x) * (0.5 - bevel / sx);
            if (abs(v.y) < 0.5) v.y = Math.sign(v.y) * (0.5 - bevel / sy);
            if (abs(v.z) < 0.5) v.z = Math.sign(v.z) * (0.5 - bevel / sz);
            n.x *= sx;
            n.y *= sy;
            n.z *= sz;
          }
        : null
    );
  }
  cyl(x, y, z, rt, rb, h, col, n = 16, props = {}, q = quat(0, 0, 0)) {
    let ratio = Math.round((rt / rb) * 1000) / 1000;
    const geo = cached('cyl' + n + '_' + ratio, () => new T.CylinderGeometry(ratio, 1, 1, n));
    this.add(geo, V(x, y, z), V(rb, h, rb), q, col, props);
  }
  beam(a, b, r, col, n = 7, r2 = r, props = {}) {
    const dir = V(...b).sub(V(...a)),
      len = dir.length();
    if (len < 1e-6) return;
    const p = V(...a).lerp(V(...b), 0.5);
    const q = new T.Quaternion().setFromUnitVectors(up, dir.normalize());
    if (typeof r === 'object') this.box(p.x, p.y, p.z, r[0], len, r[1], col, r[2], q, 0, 0, props);
    else this.cyl(p.x, p.y, p.z, r2, r, len, col, n, props, q);
  }
  line(pts, width, col, n = 6, props = {}) {
    for (let i = 1; i < pts.length; i++) this.beam(pts[i - 1], pts[i], width, col, n, width, props);
  }
  ball(x, y, z, rx, ry, rz, c, n = 1, props = {}, ax = 0, ay = 0, az = 0) {
    if (n === 1 && max(rx, ry, rz) < 0.096) n = 0;
    const geo = cached('ball' + n, () =>
      n > 3 ? new T.SphereGeometry(1, n, Math.ceil(n * 0.62)) : new T.IcosahedronGeometry(1, n)
    );
    this.add(geo, V(x, y, z), V(rx, ry, rz), quat(ax, ay, az), c, props);
  }
  ring(x, y, z, r, t, c, rx = PI / 2, ry = 0, n = 24, props = {}, arc = TAU, rz = 0) {
    let f = Math.round((t / r) * 1000) / 1000;
    const geo = cached('ring' + [f, n, arc], () => new T.TorusGeometry(1, f, 6, n, arc));
    this.add(geo, V(x, y, z), V(r, r, r), quat(rx, ry, rz), c, props);
  }
  // Surfaces of revolution, specified from bottom to top in [height, radius] pairs.
  lathe(x, y, z, profile, col, n = 24, props = {}) {
    const geo = new T.LatheGeometry(
      profile.map(([h, r]) => new T.Vector2(r, h)),
      n
    );
    this.add(geo, V(x, y, z), unit, quat(0, 0, 0), col, props);
  }
  build(material) {
    let geo = new T.BufferGeometry();
    for (const [name, arr] of [
      ['position', this.pos],
      ['normal', this.nor],
      ['paint', this.color],
    ])
      geo.setAttribute(name, new T.Float32BufferAttribute(arr, 3));
    geo.setAttribute('surface', new T.Float32BufferAttribute(this.attr, 4));
    geo.setIndex(this.indices);
    return new T.Mesh(geo, material);
  }
}

export const brass = 0xf5af4a,
  navy = 0x21354c,
  dark = 0x372534,
  cream = 0xffe8b7,
  red = 0xde3825,
  wood = 0x905134;
export const warm = 0xffae4b;
