import { visibility, filterGroups } from './visibility.js';
import * as S from './shaders.js';
import { Shape, vehicle, norm, cross, clamp } from './geometry.js';
import { noise, rooms, signs, leaves } from './art.js';
import { city } from './city.js';
import { Traffic } from './traffic.js';

// Offsets in output pixels, centred so a still lines up with the live view.
const samplePatterns = {
  1: [[0, 0]],
  2: [[-0.25, 0.25], [0.25, -0.25]],
  4: [[-0.375, -0.125], [0.125, -0.375], [0.375, 0.125], [-0.125, 0.375]],
};

function program(gl, vertex, fragment, name) {
  const result = gl.createProgram();
  for (const [type, src] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    gl.attachShader(result, sh);
    gl.deleteShader(sh);
  }
  gl.linkProgram(result);
  return { result, name, uniforms: {} };
}
function check(gl, p) {
  const { result, name } = p;
  if (!gl.getProgramParameter(result, gl.LINK_STATUS)) {
    const errors = gl
      .getAttachedShaders(result)
      .map((sh) => gl.getShaderInfoLog(sh))
      .join('\n');
    throw Error(name + ' shader\n' + gl.getProgramInfoLog(result) + errors);
  }
  const count = gl.getProgramParameter(result, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const uniform = gl.getActiveUniform(result, i);
    p.uniforms[uniform.name] = gl.getUniformLocation(result, uniform.name);
  }
}
function texture(gl, map, repeat = false) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, map ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  if (map) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, map);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
  return t;
}
function buffer(gl, w, h, depth = false) {
  const tex = texture(gl),
    fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  let depthTexture;
  if (depth) {
    depthTexture = texture(gl);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depthTexture, 0);
  }
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
    throw Error('Incomplete render target');
  return {
    tex,
    fb,
    depthTexture,
    w,
    h,
    dispose() {
      gl.deleteTexture(tex);
      gl.deleteFramebuffer(fb);
      if (depthTexture) gl.deleteTexture(depthTexture);
    },
  };
}

// One fixed orthographic depth atlas covers the central districts. Its
// projection only changes when the sun moves, so camera motion is free.
function shadowMap(gl) {
  const tex = texture(gl);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, 2048, 2048, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('Shadow map unavailable');
  return { tex, fb, w: 2048, h: 2048 };
}

class Mesh {
  constructor(gl, shape) {
    this.gl = gl;
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    if (shape) {
      this.count = shape.vertices.length / 7;
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(shape.vertices), gl.STATIC_DRAW);
      for (let i = 0; i < 3; i++) {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, i === 2 ? 1 : 3, gl.FLOAT, false, 28, i * 12);
      }
    }
    this.instances = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instances);
    for (let j = 3; j < 7; j++) {
      gl.enableVertexAttribArray(j);
      gl.vertexAttribPointer(j, 4, gl.FLOAT, false, 64, (j - 3) * 16);
      gl.vertexAttribDivisor(j, 1);
    }
    gl.bindVertexArray(null);
    this.staging = new Float32Array(1024);
  }
  write(...arrays) {
    let size = 0;
    for (const a of arrays) size += a.length;
    if (size > this.staging.length) this.staging = new Float32Array(Math.ceil(size * 1.3));
    let offset = 0;
    for (const a of arrays) {
      this.staging.set(a, offset);
      offset += a.length;
    }
    this.number = size / 16;
    if (!size) return;
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instances);
    gl.bufferData(gl.ARRAY_BUFFER, this.staging, gl.STREAM_DRAW, 0, size);
  }
  draw() {
    if (!this.number) return;
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    if (this.count) gl.drawArraysInstanced(gl.TRIANGLES, 0, this.count, this.number);
    else gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.number);
    gl.bindVertexArray(null);
  }
}

export class View {
  constructor(eye, target, fov, aspect) {
    this.eye = eye;
    const front = (this.front = norm(target.map((x, i) => x - eye[i])));
    const right = (this.right = norm(cross(front, [0, 1, 0]))),
      up = (this.up = cross(right, front));
    this.basis = [...right, ...up, ...front];
    this.vertical = Math.tan((fov * Math.PI) / 360);
    this.horizontal = this.vertical * aspect;
  }
  visible(x, y, z, r, maxDist = 1400) {
    const dx = x - this.eye[0],
      dz = z - this.eye[2],
      dy = y - this.eye[1];
    const d = dx * this.front[0] + dy * this.front[1] + dz * this.front[2];
    if (d < -r || d > maxDist + r) return false;
    const w = Math.abs(dx * this.right[0] + dz * this.right[2]);
    return w <= Math.max(0, d) * this.horizontal + (1 + this.horizontal) * r;
  }
}

export class Renderer {
  constructor(canvas, seed, traffic) {
    const gl = (this.gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    }));
    if (!gl || !gl.getExtension('EXT_color_buffer_float'))
      throw Error('This city needs WebGL 2 and floating-point render targets.');
    this.canvas = canvas;
    const p = (this.programs = {});
    for (let name of [
      'shadow',
      'surface',
      'leaves',
      'car',
      'halo',
      'pool',
      'skyStreet',
      'air',
      'down',
      'grade',
      'finish',
    ]) {
      const vert = name === 'surface' || name === 'car' ? S.surfaceVertex : S[name + 'Vertex'] || S.quad;
      p[name] = program(gl, vert, S[name], name);
    }
    const world = city(seed);
    this.chunks = world.chunks;
    this.shadow = shadowMap(gl);
    this.sunBlocks = new Mesh(gl, new Shape().box(0, 0, 0, 1, 1, 1));
    const casters = [];
    for (const { g, r } of this.chunks) {
      if (r > 500) continue;
      const s = g.solid;
      for (let i = 0; i < s.length; i += 16) {
        if (s[i + 7] === 4 || Math.max(s[i + 4] * s[i + 5], s[i + 5] * s[i + 6], s[i + 4] * s[i + 6]) < 4) continue;
        for (let j = i; j < i + 16; j++) casters.push(s[j]);
      }
    }
    this.sunBlocks.write(casters);
    this.traffic = traffic ?? new Traffic(seed);
    this.maps = {
      uBotany: texture(gl, leaves(seed)),
      uNoise: texture(gl, noise(seed), true),
      uRooms: texture(gl, rooms(seed)),
      uSigns: texture(gl, signs(seed)),
      uIrradiance: texture(gl, world.lights),
    };
    this.boxes = new Mesh(gl, new Shape().box(0, 0, 0, 1, 1, 1));
    this.posts = new Mesh(gl, new Shape().cylinder());
    this.foliage = new Mesh(gl);
    this.halos = new Mesh(gl);
    this.pools = new Mesh(gl);
    this.cars = [0, 1, 2].map((i) => new Mesh(gl, vehicle(i)));
    this.targets = [];
    for (const item of Object.values(p)) check(gl, item);
  }
  resize(w, h) {
    const gl = this.gl;
    this.canvas.width = w;
    this.canvas.height = h;
    this.targets.forEach((t) => t.dispose());
    this.targets = [];
    const add = (s, depth = false) => {
      const t = buffer(gl, Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s)), depth);
      this.targets.push(t);
      return t;
    };
    this.wet = add(0.52, true);
    this.scene = add(1, true);
    this.air = add(1);
    this.graded = add(1);
    this.mips = Array.from({ length: 5 }, (_, i) => add(2 ** (-i - 1)));
    this.screen = { w, h, fb: null };
  }
  bind(target) {
    this.target = target;
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, target.fb);
    this.gl.viewport(0, 0, target.w, target.h);
  }
  use(name, params = {}) {
    const gl = this.gl,
      p = this.programs[name];
    gl.useProgram(p.result);
    let unit = 0;
    for (const [n, u] of Object.entries(p.uniforms)) {
      const value = params[n] ?? this.shared[n];
      if (typeof value === 'number') gl.uniform1f(u, value);
      else if (value instanceof WebGLTexture) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, value);
        gl.uniform1i(u, unit++);
      } else if (value?.length === 2) gl.uniform2fv(u, value);
      else if (value?.length === 3) gl.uniform3fv(u, value);
      else if (value?.length === 9) gl.uniformMatrix3fv(u, false, value);
      else throw Error('Undefined uniform ' + n);
    }
  }
  fullscreen(name, params) {
    this.use(name, params);
    this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);
  }
  renderGeometry(view, reflection) {
    const gl = this.gl;
    this.bind(reflection ? this.wet : this.scene);
    const sign = reflection ? -1 : 1;
    const eye = view.eye.slice();
    eye[1] *= sign;
    Object.assign(this.shared, {
      uEye: eye,
      uBasis: view.basis.map((v, i) => (i % 3 === 1 ? v * sign : v)),
      uMirror: +reflection,
      uWet: reflection ? this.maps.uNoise : this.wet.tex,
    });
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE);
    gl.frontFace(reflection ? gl.CW : gl.CCW);
    this.use('surface');
    this.boxes.draw();
    this.posts.draw();
    this.use('car');
    for (const m of this.cars) m.draw();
    gl.disable(gl.CULL_FACE);
    this.use('leaves');
    this.foliage.draw();
    gl.depthMask(false);
    this.fullscreen('skyStreet');
    gl.enable(gl.BLEND);
    gl.colorMask(true, true, true, false);
    if (!reflection) {
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      this.use('pool');
      this.pools.draw();
    }
    gl.blendFunc(gl.ONE, gl.ONE);
    this.use('halo');
    this.halos.draw();
    gl.colorMask(true, true, true, true);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
  }
  render(view, time, hour, samples = 1) {
    const { w, h } = this.screen;
    const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
    const night = smooth((hour - 0.61) / 0.34),
      day = smooth((0.58 - hour) / 0.53);
    const sun = norm([0.064 + day * 0.39, 0.122 + day * 1.04 + night * 0.17, -1]);
    this.shared = {
      ...this.maps,
      uTime: time,
      uPixel: [1 / w, 1 / h],
      uScale: [view.horizontal, view.vertical],
      uSun: sun,
      uDay: day,
      uNight: night,
      uLights: smooth((hour - 0.25) / 0.35),
    };

    const sunX = norm(cross([0, 1, 0], sun));
    this.shared.uToSun = [...sunX, ...cross(sun, sunX), ...sun];
    this.shared.uShade = this.shadow.tex;
    if (this.shadowTime !== hour) {
      const gl = this.gl;
      this.bind(this.shadow);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      this.use('shadow');
      this.sunBlocks.draw();
      gl.disable(gl.DEPTH_TEST);
      this.shadowTime = hour;
    }
    const chunks = this.chunks.filter(({ x, z, r, top }) =>
      view.visible(x, top * 0.5, z, r + top * 0.5 * Math.abs(view.front[1])),
    );
    const dist = (c) => Math.hypot(c.x - view.eye[0], c.z - view.eye[2]);
    chunks.sort((a, b) => dist(a) - dist(b));
    const test = visibility(view, chunks);
    this.traffic.frame(time, view, test);
    const { solids, glows, posts } = filterGroups(chunks, test, view.eye, h / (2 * view.vertical));
    this.boxes.write(solids);
    this.posts.write(posts);
    this.foliage.write(...chunks.filter((c) => dist(c) < 285).map((c) => c.g.leaves));
    this.halos.write(glows, this.traffic.glows);
    this.pools.write(this.traffic.pools);
    this.cars.forEach((c, i) => c.write(this.traffic.vehicles[i]));
    // During still captures reuse the visibility lists, shadow map and
    // instance data. Accumulate only samples from this exact simulation tick.
    const offsets = samplePatterns[samples] ?? samplePatterns[1];
    offsets.forEach(([x, y], index) => {
      this.shared.uJitter = [2 * x / w, 2 * y / h];
      this.sample(view, index);
    });
    this.bind(this.screen);
    this.fullscreen('finish', { uSource: this.graded.tex });
  }
  sample(view, index) {
    this.renderGeometry(view, true);
    this.renderGeometry(view, false);
    this.bind(this.air);
    this.fullscreen('air', { uScene: this.scene.tex, uDepth: this.scene.depthTexture });
    let last = this.air,
      levels = {};
    this.mips.forEach((m, i) => {
      this.bind(m);
      this.fullscreen('down', { uSource: last.tex, uPixel: [1 / last.w, 1 / last.h], uFirst: +!i });
      levels['uB' + (i + 1)] = m.tex;
      last = m;
    });
    this.bind(this.graded);
    const gl = this.gl;
    if (index) {
      gl.enable(gl.BLEND);
      gl.blendColor(0, 0, 0, 1 / (index + 1));
      gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA);
    }
    this.fullscreen('grade', { ...levels, uSource: this.air.tex });
    if (index) gl.disable(gl.BLEND);
  }
}
