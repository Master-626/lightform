import { Surface, sphereMesh, frame, cameraFrame } from './surface.js';
import { studies } from './physics.js';
import {
  shadowVertex,
  shadowFragment,
  floorVertex,
  floorFragment,
  surfaceVertex,
  surfaceFragment,
  mirrorVertex,
  mirrorFragment
} from './material.js';
import { screenVertex, bloomFragment, composeFragment, finishFragment } from './finish.js';

export const dyes = [
  {
    id: 'iris',
    name: 'Iris',
    deep: [0.003, 0.056, 0.184],
    bright: [0.106, 0.034, 0.35],
    glint: [0.12, 0.89, 1.47],
    edge: [1.08, 0.47, 1.15],
    trim: [0.82, 0.72, 0.99],
    tint: [0.35, 0.57, 0.96]
  },
  {
    id: 'honey',
    name: 'Honey',
    deep: [0.19, 0.051, 0.013],
    bright: [0.647, 0.254, 0.048],
    glint: [1.32, 0.83, 0.4],
    edge: [1.14, 0.85, 0.64],
    trim: [1, 0.83, 0.42],
    tint: [0.32, 0.53, 0.64]
  },
  {
    id: 'rose',
    name: 'Rose',
    deep: [0.21, 0.008, 0.038],
    bright: [0.54, 0.047, 0.067],
    glint: [1.24, 0.36, 0.31],
    edge: [1.4, 0.62, 0.72],
    trim: [1, 0.71, 0.48],
    tint: [0.69, 0.35, 0.53]
  },
  {
    id: 'jade',
    name: 'Jade',
    deep: [0.004, 0.057, 0.078],
    bright: [0.009, 0.262, 0.228],
    glint: [0.27, 0.87, 0.88],
    edge: [0.68, 1.12, 0.75],
    trim: [0.89, 0.86, 0.55],
    tint: [0.39, 0.81, 0.81]
  },
  {
    id: 'pearl',
    name: 'Pearl',
    deep: [0.193, 0.184, 0.226],
    bright: [0.651, 0.586, 0.54],
    glint: [1.01, 1.18, 1.44],
    edge: [1.28, 1.2, 1.05],
    trim: [1, 0.86, 0.57],
    tint: [0.75, 0.74, 0.89]
  }
];

function program(gl, vs, fs, hdr) {
  const p = gl.createProgram();
  for (const [type, src] of [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs]
  ]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, hdr ? src : src.replace('#version 300 es', '#version 300 es\n#define LOW_RANGE'));
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
    gl.deleteShader(s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
  const uniforms = {};
  for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
    const u = gl.getActiveUniform(p, i);
    uniforms[u.name] = gl.getUniformLocation(p, u.name);
  }
  return { p, uniforms };
}

function geometry(gl, mesh, changing) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, mesh.vertices, changing ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
  const indices = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
  for (let i = 0; i < 4; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, i === 3 ? 2 : 3, gl.FLOAT, false, 44, i * 12);
  }
  gl.bindVertexArray(null);
  return {
    update() {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, mesh.vertices);
    },
    draw() {
      gl.bindVertexArray(vao);
      gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_INT, 0);
      gl.bindVertexArray(null);
    },
    dispose() {
      gl.deleteBuffer(buffer);
      gl.deleteBuffer(indices);
      gl.deleteVertexArray(vao);
    }
  };
}

function target(gl, w, h, kind, hdr) {
  const fbo = gl.createFramebuffer(),
    textures = [];
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  function texture(format, slot, filter) {
    const tex = gl.createTexture();
    textures.push(tex);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    const mipped = (kind === 'mirror' || kind === 'floor') && format === gl.RGBA8;
    gl.texStorage2D(gl.TEXTURE_2D, mipped ? (kind === 'floor' ? 8 : 4) : 1, format, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mipped ? gl.LINEAR_MIPMAP_LINEAR : filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, slot, gl.TEXTURE_2D, tex, 0);
  }
  const format = hdr ? gl.RGBA16F : gl.RGBA8;
  if (kind === 'scene') {
    texture(format, gl.COLOR_ATTACHMENT0, gl.NEAREST);
    texture(gl.RGBA8, gl.COLOR_ATTACHMENT1, gl.NEAREST);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  }
  if (kind === 'mirror' || kind === 'floor') texture(gl.RGBA8, gl.COLOR_ATTACHMENT0, gl.LINEAR);
  if (kind === 'shadow' || kind === 'scene' || kind === 'mirror' || kind === 'floor') {
    texture(gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT, gl.NEAREST);
    if (kind === 'shadow') {
      gl.drawBuffers([gl.NONE]);
      gl.readBuffer(gl.NONE);
    }
  } else texture(format, gl.COLOR_ATTACHMENT0, gl.LINEAR);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
    throw Error('Render target unavailable');
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return {
    w,
    h,
    fbo,
    textures,
    dispose() {
      gl.deleteFramebuffer(fbo);
      for (const tex of textures) gl.deleteTexture(tex);
    }
  };
}

// Eight-end satin. The weft passes over the warp once every eight ends,
// staggered by three yarns each row. Filter slopes, density and tension
// together so distant highlights never resolve into a grid of bright dots.
function yarn(gl) {
  const N = 512,
    pixels = new Uint8Array(N * N * 4);
  let seed = 813755;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  }
  // A little variation between adjacent yarns breaks up the uniform rows.
  const warp = Float32Array.from({ length: 64 }, () => random() - 0.5);
  const weft = Float32Array.from({ length: 64 }, () => random() - 0.5);
  for (let y = 0, k = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const u = warp[x >> 3], v = weft[y >> 3];
      const s = x / 8,
        t = y / 8;
      const a = 2 * Math.PI * s + 0.78 * u + 0.2 * Math.sin(t * Math.PI / 4),
        b = 2 * Math.PI * t + 0.78 * v + 0.2 * Math.sin(s * Math.PI / 4);
      const over = (((x >> 3) - 3 * (y >> 3)) & 7) === 0;
      const f = over ? 0.5 - 0.5 * Math.cos(b) : 0;
      const noise = () => 41 * (random() - 0.5);
      pixels[k++] = 128 + Math.sin(a) * (74 - 43 * f) + noise();
      pixels[k++] = 128 + Math.sin(b) * (37 + 66 * f) + noise();
      pixels[k++] = 128 - 45 * ((1 - f) * Math.cos(a) + f * Math.cos(b)) + noise();
      pixels[k++] = 128 + 102 * u + 47 * v + noise();
    }
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const af = gl.getExtension('EXT_texture_filter_anisotropic');
  if (af)
    gl.texParameterf(
      gl.TEXTURE_2D,
      af.TEXTURE_MAX_ANISOTROPY_EXT,
      Math.min(4, gl.getParameter(af.MAX_TEXTURE_MAX_ANISOTROPY_EXT))
    );
  return tex;
}

// Project a weighted sample of the particles onto the studio floor. The
// center follows a pull, and the footprint spreads as the sheet unfurls.
function shadowFootprint(fabric, projection, roll = 0) {
  const { axis, eye, scale } = projection;
  const { pos, floor, preset } = fabric;
  let x = 0, xx = 0, sum = 0;
  for (let i = 0; i < pos.length; i += 15) {
    const dx = pos[i] - eye[0], dy = floor - eye[1], dz = pos[i + 2] - eye[2];
    const depth = Math.max(1, -dx * axis[6] - dy * axis[7] - dz * axis[8]);
    const u = 0.5 * scale[1] * (dx * axis[0] + dz * axis[2]) / depth;
    const weight = 1 / (1.2 + pos[i + 1] - floor);
    x += u * weight;
    xx += u * u * weight;
    sum += weight;
  }
  x /= sum;
  const zoom = scale[1] * [3.16, 3.31, 3.55][preset] / projection.dist;
  const spread = Math.sqrt(Math.max(0, xx / sum - x * x));
  // The rolled portrait study stands almost upright. Keep its pool of light
  // below the hanging corner instead of crossing the middle of the silk.
  const y = -[0.32 + .465 * roll, 0.367, 0.373][preset] * zoom;
  x *= 1 - Math.min(1, roll);
  return [x, y, Math.max(0.12 * zoom, 1.25 * spread), (preset === 0 ? 0.053 : 0.032) * zoom];
}

export class Renderer {
  constructor(canvas, quality) {
    const gl = (this.gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      depth: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true
    }));
    if (!gl) throw Error('This study requires WebGL 2.');
    const hdr = (this.hdr = !!gl.getExtension('EXT_color_buffer_float'));
    this.quality = quality;
    this.shadow = program(gl, shadowVertex, shadowFragment, hdr);
    this.shade = program(gl, surfaceVertex, surfaceFragment, hdr);
    this.mirror = program(gl, mirrorVertex, mirrorFragment, hdr);
    this.reflected = target(gl, 512, 512, 'mirror', false);
    this.floor = program(gl, floorVertex, floorFragment, hdr);
    this.ground = target(gl, 512, 512, 'floor', false);
    this.bloom = program(gl, screenVertex, bloomFragment, hdr);
    this.compose = program(gl, screenVertex, composeFragment, hdr);
    this.finish = program(gl, screenVertex, finishFragment, hdr);
    this.sphere = geometry(gl, sphereMesh(), false);
    this.weave = yarn(gl);
    const size = quality === 'high' ? 2048 : quality === 'low' ? 768 : 1280;
    this.lightMaps = [target(gl, size, size, 'shadow'), target(gl, size, size, 'shadow')];
    this.lights = [frame(-0.86, 0.79), frame(2.31, 0.4)];
    this.frames = [];
  }

  resize(width, height) {
    const gl = this.gl;
    const hi = this.quality === 'high',
      low = this.quality === 'low';
    const resolution = Math.min(
      hi ? 2 : low ? 0.86 : 1.55,
      devicePixelRatio,
      Math.sqrt((hi ? 8e6 : low ? 9e5 : 2.65e6) / (width * height))
    );
    gl.canvas.width = Math.max(2, Math.round(width * resolution));
    gl.canvas.height = Math.max(2, Math.round(height * resolution));
    // Two samples on each axis through Full HD. A bilinear lookup at the
    // output pixel center then integrates all four already-tonemapped samples.
    const factor = hi ? Math.min(2, Math.sqrt(8294400 / (gl.canvas.width * gl.canvas.height))) : 1;
    const w = Math.round(gl.canvas.width * factor),
      h = Math.round(gl.canvas.height * factor);
    const a = Math.ceil(w / 5),
      b = Math.ceil(h / 5);
    for (const entry of this.frames) entry.dispose();
    this.frames = [
      target(gl, w, h, 'scene', this.hdr),
      target(gl, a, b, 'blur', this.hdr),
      target(gl, a, b, 'blur', this.hdr),
      target(gl, w, h, 'final', this.hdr)
    ];
  }

  rebuild(fabric) {
    const gl = this.gl;
    this.mesh?.dispose();
    this.surface = new Surface(fabric, this.quality === 'high' ? 4 : this.quality === 'low' ? 2 : 3);
    this.mesh = geometry(gl, this.surface, true);
    // The vertex shader samples the original control grid to measure
    // occlusion from distant folds. Both axes wrap on the inflated shell.
    if (this.cage) gl.deleteTexture(this.cage);
    this.cage = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.cage);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGB16F, fabric.cols, fabric.rows);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    const wrap = fabric.closed ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  }

  render(fabric, camera, dye, gloss, economical = false) {
    const gl = this.gl;
    const [scene, small, blurred, final] = this.frames;
    const { w, h } = scene;
    const projection = cameraFrame(camera, w / h);
    const { axis, eye, scale, shift } = projection;
    const fast = this.quality === 'low' || (this.quality === 'auto' && economical);
    this.surface.update(fabric);
    this.mesh.update();
    function use(program, layer) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, layer?.fbo || null);
      gl.viewport(0, 0, layer?.w || gl.canvas.width, layer?.h || gl.canvas.height);
      gl.useProgram(program.p);
      return program.uniforms;
    }
    function read(location, k, texture) {
      gl.activeTexture(gl.TEXTURE0 + k);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(location, k);
    }
    const draw = (u) => {
      gl.uniform4f(u.model, 0, 0, 0, 1);
      if (u.metal) gl.uniform1i(u.metal, 0);
      this.mesh.draw();
      if (fabric.sphere) {
        gl.uniform4fv(u.model, fabric.sphere);
        if (u.metal) gl.uniform1i(u.metal, 1);
        this.sphere.draw();
      }
    };
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    for (let i = 0; i < 2; i++) {
      const u = use(this.shadow, this.lightMaps[i]);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix3fv(u.light, false, this.lights[i]);
      draw(u);
    }
    let mirrorAxes = axis;
    if (fabric.sphere) {
      const [x, y, z] = eye.map((v, i) => v - fabric.sphere[i]);
      mirrorAxes = frame(Math.atan2(x, z), Math.atan2(y, Math.hypot(x, z)));
      const u = use(this.mirror, this.reflected);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix3fv(u.mirrorAxes, false, mirrorAxes);
      gl.uniform3fv(u.eye, eye);
      gl.uniform4fv(u.ball, fabric.sphere);
      gl.uniform1i(u.preset, fabric.preset);
      for (const c of ['deep', 'bright', 'glint', 'trim']) gl.uniform3fv(u[c], dye[c]);
      this.mesh.draw();
      gl.bindTexture(gl.TEXTURE_2D, this.reflected.textures[0]);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    let u = use(this.shade, scene);
    gl.uniformMatrix3fv(u.mirrorAxes, false, mirrorAxes);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform2fv(u.scale, scale);
    gl.uniform2fv(u.shift, shift);
    gl.uniform3fv(u.eye, eye);
    gl.uniformMatrix3fv(u.axis, false, axis);
    gl.uniformMatrix3fv(u.keyLight, false, this.lights[0]);
    gl.uniformMatrix3fv(u.rimLight, false, this.lights[1]);
    gl.uniform1i(u.preset, fabric.preset);
    gl.uniform1f(u.floorY, fabric.floor);
    gl.uniform1f(u.gloss, gloss);
    gl.uniform1i(u.shadowTaps, fast ? 8 : 20);
    gl.uniform4fv(u.obstacle, fabric.sphere || [0, 0, 0, 0]);
    const study = studies[fabric.preset];
    gl.uniform2f(u.dims, study.width, study.height);
    for (const c of ['deep', 'bright', 'glint', 'edge', 'trim']) gl.uniform3fv(u[c], dye[c]);
    read(u.keyMap, 0, this.lightMaps[0].textures[0]);
    read(u.rimMap, 1, this.lightMaps[1].textures[0]);
    read(u.weave, 2, this.weave);
    read(u.mirror, 3, this.reflected.textures[0]);
    read(u.cage, 4, this.cage);
    gl.uniform1i(u.coarse, fast);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, fabric.cols, fabric.rows, gl.RGB, gl.FLOAT, fabric.pos);
    draw(u);

    // Keep the same stage during slow playback. The fast floor reuses the
    // key shadow instead of drawing either projection of the cloth.
    const ground = !!fabric.sphere && eye[1] > fabric.floor + .08;
    if (ground && !fast) {
      u = use(this.floor, this.ground);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniformMatrix3fv(u.axis, false, axis);
      gl.uniform3fv(u.eye, eye);
      gl.uniform2fv(u.scale, scale);
      gl.uniform2fv(u.shift, shift);
      gl.uniform1f(u.floorY, fabric.floor);
      read(u.scene, 0, scene.textures[0]);
      gl.uniform1i(u.reflectLight, 0);
      this.mesh.draw();
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.colorMask(true, true, true, false);
      gl.uniform1i(u.reflectLight, 1);
      this.mesh.draw();
      gl.colorMask(true, true, true, true);
      gl.bindTexture(gl.TEXTURE_2D, this.ground.textures[0]);
      gl.generateMipmap(gl.TEXTURE_2D);
    }

    gl.disable(gl.DEPTH_TEST);
    const quad = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
    u = use(this.bloom, small);
    gl.uniform1i(u.extract, 1);
    gl.uniform2f(u.pixel, 1 / small.w, 0);
    read(u.source, 0, scene.textures[0]);
    quad();
    u = use(this.bloom, blurred);
    gl.uniform1i(u.extract, 0);
    gl.uniform2f(u.pixel, 0, 1 / small.h);
    read(u.source, 0, small.textures[0]);
    quad();
    u = use(this.compose, final);
    gl.uniform1i(u.preset, fabric.preset);
    gl.uniform1f(u.focus, fast ? 0 : projection.dist - [.54, 1.3, .95][fabric.preset]);
    gl.uniform1f(u.clock, fabric.time);
    gl.uniform1i(u.contactTaps, fast ? 9 : 24);
    gl.uniform4fv(u.shadow, shadowFootprint(fabric, projection, camera.roll));
    gl.uniform1i(u.grounded, ground);
    gl.uniform1i(u.simpleFloor, fast);
    gl.uniformMatrix3fv(u.keyLight, false, this.lights[0]);
    gl.uniformMatrix3fv(u.axis, false, axis);
    gl.uniform3fv(u.eye, eye);
    gl.uniform1f(u.floorY, fabric.floor);
    gl.uniform2f(u.pixel, 1 / w, 1 / h);
    gl.uniform2fv(u.scale, scale);
    gl.uniform2fv(u.shift, shift);
    gl.uniform3fv(u.tint, dye.tint);
    read(u.source, 0, scene.textures[0]);
    read(u.normals, 1, scene.textures[1]);
    read(u.blurred, 2, blurred.textures[0]);
    read(u.depthLayer, 3, scene.textures[2]);
    read(u.floorMap, 4, fast ? this.lightMaps[0].textures[0] : this.ground.textures[0]);
    quad();
    u = use(this.finish);
    gl.uniform2f(u.pixel, 1 / gl.canvas.width, 1 / gl.canvas.height);
    read(u.source, 0, final.textures[0]);
    quad();
  }
}
