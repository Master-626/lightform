import * as T from '../vendor/three.module.min.js';
import { U, rng, seed, common, clamp } from './graphics.js';
import { roadX, roadY, slope } from './canyon.js';
import { Batch, deckLight, patch, solidMat } from './mesh.js';

function barrier() {
  const b = new Batch(),
    root = new T.Group();
  const w = 2.08;
  const ring = (a, h, z, k) => [
    [-a + k, -h, z],
    [a - k, -h, z],
    [a, -h + k, z],
    [a, h - k, z],
    [a - k, h, z],
    [-a + k, h, z],
    [-a, h - k, z],
    [-a, -h + k, z],
  ];
  const slab = (a, h, z, r, col, t = 0) => b.solid(ring(a, h, z, r), ring(a, h, z + 0.07, r), col, t);
  b.solid(ring(w - 0.19, 1.01, -0.62, 0.23), ring(w, 1.16, 0.17, 0.32), 0x292337);
  slab(w, 1.16, 0.17, 0.32, 0xff2913, 1.67);
  slab(w - 0.11, 1.045, 0.251, 0.27, 0x811722);
  slab(w - 0.24, 0.939, 0.33, 0.21, 0x351835);
  for (let i = -4; i <= 4; i++) b.box(0, i * 0.19, 0.413, 3.51, 0.044, 0.027, 0xff2412, 0.73);
  for (let k of [-1, 1]) {
    b.box(k * 1.921, 0.0, 0.043, 0.36, 1.6, 1.21, 0x432437);
    b.box(k * 1.933, 0.0, 0.667, 0.292, 1.46, 0.06, 0xf34221);
    b.box(k * 1.933, 0.0, 0.699, 0.164, 1.16, 0.06, 0xff3520, 2.12);
    b.box(k * 1.498, 1.09, 0.12, 0.36, 0.248, 0.92, 0x252138);
    b.box(k * 1.493, 1.21, 0.23, 0.26, 0.14, 0.51, 0xff2507, 2.1);
    b.box(k * 1.493, -1.079, 0.0, 0.607, 0.45, 1.61, 0x161632);
    for (let j = 0; j < 2; j++) {
      const x = (0.808 + j * 0.421) * k;
      b.quad(
        [x, 0.42, 0.48],
        [x + 0.195 * k, 0.42, 0.48],
        [x + 0.425 * k, -0.42, 0.48],
        [x + 0.236 * k, -0.42, 0.48],
        0xff5a24,
        1.2,
      );
    }
    const a = 0.694 * k;
    b.quad(
      [-a, -0.49, 0.501],
      [-0.52 * k, -0.68, 0.501],
      [a, 0.49, 0.501],
      [0.52 * k, 0.68, 0.501],
      0xff3117,
      2.56,
    );
    b.quad(
      [-a * 0.93, -0.508, 0.508],
      [-0.52 * k, -0.628, 0.508],
      [a * 0.93, 0.508, 0.508],
      [0.52 * k, 0.628, 0.508],
      0xff8e62,
      1.81,
    );
  }
  root.add(b.mesh());
  const light = deckLight(8.2, 12, 0xff2110, 0.78, 2.55);
  light.position.set(0, -1.33, 0.43);
  const halo = patch(7.6, 6.52, 0xff180a, 0.33, true, 2.2);
  halo.rotation.x = 0;
  halo.position.z = 0.78;
  root.add(light, halo);
  return root;
}
function crystal() {
  const b = new Batch(),
    g = new T.Group(),
    c = new T.Group();
  const cuts = 5;
  const t = [0, 1.08, 0],
    base = [0, -1.08, 0];
  const edge = (i) => [
    Math.cos((i * 2 * Math.PI) / cuts) * 0.692,
    0.075,
    Math.sin((i * 2 * Math.PI) / cuts) * 0.692,
  ];
  for (let i = 0; i < cuts; i++) {
    const a = edge(i),
      d = edge(i + 1);
    b.tri(a, d, t, [0x46fdfb, 0x00c9fd, 0x9efffa, 0x26e8ff, 0x1ee2ff][i], 1.14);
    b.tri(a, d, base, [0x00e1ff, 0x038cff, 0x0fa1de, 0x33f7ff, 0x008dda][i], 1.13);
    b.pole(a, t, 0.031, 4, 0x9cffff, 1.79);
    b.pole(a, base, 0.031, 4, 0x61fcff, 1.52);
  }
  c.add(b.mesh());
  const light = deckLight(3.82, 8.6, 0x00d9ff, 0.47, 2.8);
  light.position.y = -1.52;
  const halo = patch(4.65, 4.65, 0x00d6ff, 0.43, true, 2.94);
  halo.rotation.x = 0;
  const glint = patch(3.5, 0.151, 0x62ffff, 0.95, true, 3);
  glint.rotation.x = 0;
  glint.position.z = 0.68;
  c.add(halo, glint);
  g.add(c, light);
  return g;
}

export class Course {
  constructor(scene, run) {
    this.group = new T.Group();
    scene.add(this.group);
    const wall = barrier(),
      gem = crystal();
    this.rows = run.waves.map((row) => {
      const blocks = row.blocks.map(() => wall.clone());
      const gems = row.gems.map(() => gem.clone());
      this.group.add(...blocks, ...gems);
      return { row, blocks, gems };
    });
  }
  update(run) {
    this.group.visible = run.mode !== 'title' && run.mode !== 'over';
    if (!this.group.visible) return;
    for (let k = 0; k < this.rows.length; k++) {
      const { row, blocks, gems } = this.rows[k];
      for (let j = 0; j < blocks.length; j++) {
        const m = blocks[j],
          obj = row.blocks[j];
        const d = row.s - run.s;
        m.visible = obj.active && d > -14 && d < 232;
        if (m.visible) {
          m.position.set(roadX(row.s) + obj.x, roadY(row.s) + 1.395, -row.s);
          m.rotation.x = slope(row.s);
          m.scale.y = clamp((232 - d) / 54, 0.01, 1);
        }
      }
      for (let j = 0; j < gems.length; j++) {
        const m = gems[j],
          obj = row.gems[j];
        const d = obj.s - run.s;
        m.visible = obj.active && d > -12 && d < 185;
        if (m.visible) {
          m.position.set(roadX(obj.s) + obj.x, roadY(obj.s) + 1.605, -obj.s);
          m.rotation.x = slope(obj.s);
          m.children[0].position.y = Math.sin(run.time * 3 + j) * 0.139;
          m.children[0].children[0].rotation.y = run.time * 2.9 + 0.6 * j;
          m.scale.x = m.scale.z = clamp((185 - d) / 42);
        }
      }
    }
  }
}

const floatVert =
  common +
  `
  attribute float tail;
  varying vec3 color;
  void main(){
    vec3 q=position;
    float d=mod(q.z-uDist-uTime*1.57,107.);
    q.x+=cameraPosition.x+sin(uTime+q.z*.8)*.4;
    q.y+=2.*sin(uTime*1.6+q.x*.73);
    q.z=cameraPosition.z-d+tail*(.086+uSpeed*.018+uBoost*2.9);
    vec4 p=projectionMatrix*viewMatrix*vec4(q,1.);
    gl_Position=p;
    gl_PointSize=clamp((.86+abs(position.x)*.055)*uRes.y/(d*34.+14.),1.,5.);
    float f=(1.-smoothstep(31.,99.,d))*smoothstep(.8,7.,d);
    color=mix(mix(vec3(1.,.44,.12),vec3(.41,.55,1.),uNight),vec3(.14,.82,1.),uBoost)*f;
    #ifdef STREAK
      color*=(.017+.00075*uSpeed+.31*uBoost)*(.08+.92*tail);
    #else
      color*=.51;
    #endif
  }`;
function dust(scene) {
  const r = rng(seed + 11);
  const points = [],
    lines = [],
    ends = [];
  for (let i = 0; i < 390; i++) {
    const v = [(r() - 0.5) * 75, r() * 26 - 3, r() * 107];
    points.push(...v);
    lines.push(...v, ...v);
    ends.push(0, 1);
  }
  const attr = (v, n = 3) => new T.Float32BufferAttribute(v, n);
  for (let i = 0; i < 2; i++) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', attr(i ? lines : points));
    g.setAttribute('tail', attr(i ? ends : new Float32Array(points.length / 3).fill(1), 1));
    const shader = new T.ShaderMaterial({
      vertexShader: floatVert,
      defines: i ? { STREAK: 1 } : {},
      fragmentShader: `varying vec3 color;
      void main(){
        #ifdef STREAK
          gl_FragColor=vec4(color,1.);
        #else
          float r=length(gl_PointCoord-.5);
          gl_FragColor=vec4(color,1.-smoothstep(.08,.5,r));
        #endif
      }`,
      uniforms: U,
      depthWrite: false,
      transparent: true,
      blending: T.AdditiveBlending,
    });
    const obj = i ? new T.LineSegments(g, shader) : new T.Points(g, shader);
    obj.frustumCulled = false;
    scene.add(obj);
  }
}

// A boost shears pieces off the barrier's hot rim. The pieces tumble
// independently but share one draw and the same lighting as the barrier.
function fragmentMesh(count) {
  const b = new Batch();
  const face = (z) => [[-0.6, -0.19, z], [0.67, -0.12, z], [0.36, 0.16, z], [-0.23, 0.31, z]];
  const front = face(0.085), back = face(-0.085);
  b.fan(front, 0xff5617, 1.86);
  b.fan(back, 0xc43120, 1.26);
  b.join(front, back, 0x292138);
  b.quad([-0.6, -0.19, 0.09], [0.67, -0.12, 0.09], [-0.03, -0.02, 0.09], [-0.43, 0.02, 0.09], 0xffb344, 2.25);
  const mesh = new T.InstancedMesh(b.geom(), solidMat, count);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.frustumCulled = false;
  return mesh;
}

const maxSparks = 520;
export class Particles {
  constructor(scene) {
    dust(scene);
    this.chips = Array.from({ length: 32 }, () => ({}));
    this.fragments = fragmentMesh(this.chips.length);
    this.piece = new T.Object3D();
    scene.add(this.fragments);
    this.pool = Array.from({ length: maxSparks }, () => ({ ttl: 0 }));
    this.geom = new T.BufferGeometry();
    this.pos = new T.BufferAttribute(new Float32Array(maxSparks * 6), 3).setUsage(T.DynamicDrawUsage);
    this.rgb = new T.BufferAttribute(new Float32Array(maxSparks * 6), 3).setUsage(T.DynamicDrawUsage);
    this.geom.setAttribute('position', this.pos);
    this.geom.setAttribute('color', this.rgb);
    this.geom.setDrawRange(0, 0);
    const mat = new T.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
    });
    const lines = new T.LineSegments(this.geom, mat);
    lines.frustumCulled = false;
    scene.add(lines);
    this.clear();
  }
  clear() {
    this.next = 0;
    this.random = rng(seed + 494);
    this.scatter = rng(seed + 781);
    this.fragments.visible = false;
    for (const p of this.pool) p.ttl = 0;
    this.geom.setDrawRange(0, 0);
  }
  shatter(x, s, speed) {
    const r = this.scatter;
    this.fragments.position.set(roadX(s) + x, roadY(s) + 1.4, -s);
    this.fragments.visible = true;
    this.age = 0;
    for (const chip of this.chips) {
      chip.x = (r() - 0.5) * 4;
      chip.y = (r() - 0.5) * 2;
      chip.vx = Math.sign(chip.x) * (11 + 22 * r());
      chip.vy = (r() - 0.21) * 24;
      chip.vz = -speed * (0.23 + 0.51 * r());
      chip.spin = (r() - 0.5) * 52;
      chip.size = 0.21 + r() ** 2 * 0.57;
    }
  }
  tumble(dt) {
    this.age += dt;
    const t = this.age;
    if (t >= 0.48) {
      this.fragments.visible = false;
      return;
    }
    const piece = this.piece;
    for (let i = 0; i < this.chips.length; i++) {
      const c = this.chips[i];
      piece.position.set(c.x + c.vx * t, c.y + c.vy * t - 9.81 * t * t, c.vz * t);
      piece.rotation.set(c.spin * t, c.spin * 0.64 * t, c.x + t * c.vx);
      piece.scale.setScalar(c.size * clamp((0.48 - t) * 5));
      piece.updateMatrix();
      this.fragments.setMatrixAt(i, piece.matrix);
    }
    this.fragments.instanceMatrix.needsUpdate = true;
  }
  burst(x, s, fire, big = false) {
    const r = this.random,
      n = big ? 216 : 48;
    for (let i = 0; i < n; i++) {
      const p = this.pool[this.next];
      this.next = (this.next + 1) % maxSparks;
      p.x = roadX(s) + x + (r() - 0.5) * (big ? 3 : 0.59);
      p.y = roadY(s) + 1.6 + (r() - 0.5) * 1.28;
      p.z = -s;
      const v = big ? 34 : 18;
      p.vx = (r() - 0.5) * v;
      p.vy = (r() - 0.22) * v * 0.62;
      p.vz = r() * v - 17;
      p.ttl = p.life = (0.22 + r() * 0.52) * (big ? 1.33 : 0.85);
      p.r = fire ? 2.8 : r() * 0.7;
      p.g = fire ? 0.234 + r() * 1.18 : 1.45;
      p.b = fire ? 0.042 : 2.8;
    }
  }
  update(dt) {
    if (this.fragments.visible) this.tumble(dt);
    let i = 0;
    for (const p of this.pool) {
      if (p.ttl <= 0) continue;
      p.ttl -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= 19 * dt;
      const f = Math.max(0, p.ttl / p.life);
      this.pos.setXYZ(i, p.x, p.y, p.z);
      this.rgb.setXYZ(i++, p.r * f, p.g * f, p.b * f);
      this.pos.setXYZ(i, p.x - p.vx * 0.048 * f, p.y - p.vy * 0.048 * f, p.z - p.vz * 0.048 * f);
      this.rgb.setXYZ(i++, 0, 0, 0);
    }
    if (i) this.pos.needsUpdate = this.rgb.needsUpdate = true;
    this.geom.setDrawRange(0, i);
  }
}
