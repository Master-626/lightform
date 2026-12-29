import * as shader from './shaders.js';
import * as scene from './alley.js';
import * as geo from './mesh.js';
import { page } from './art.js';

function noise() {
  // R contains aggregate, G a finer band, B a seamless turbulent height field.
  const N = 512,
    pixels = new Uint8Array(N * N * 4);
  let seed = 12071;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const field = Float32Array.from({ length: N * N }, rnd);
  const curve = (t) => t * t * (3 - 2 * t);
  function sample(x, y, step) {
    const i = x & -step,
      j = y & -step,
      u = (i + step) % N,
      v = (j + step) % N;
    const a = curve((x - i) / step),
      b = curve((y - j) / step);
    return (
      (field[i + j * N] * (1 - a) + field[u + j * N] * a) * (1 - b) +
      (field[i + v * N] * (1 - a) + field[u + v * N] * a) * b
    );
  }
  for (let i = 0; i < N * N; i++) {
    const x = i % N,
      y = i >> 9;
    let low = 0,
      high = 0;
    for (let j = 0; j <= 6; j++) low += (sample(x, y, 64 >> j) - 0.5) * Math.pow(0.69, j);
    for (let j = 0; j <= 3; j++) high += (sample(x, y, 8 >> j) - 0.5) * Math.pow(0.77, j);
    pixels[4 * i] = field[i] * 255;
    pixels[4 * i + 1] = Math.max(0, Math.min(255, 128 + high * 119));
    pixels[4 * i + 2] = Math.max(0, Math.min(255, 128 + low * 125));
    pixels[4 * i + 3] = 255;
  }
  return pixels;
}
export function renderer(canvas) {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    preserveDrawingBuffer: false,
  });
  if (!gl) return null;
  const hdr = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
  const scale = hdr ? 1 : 0.183;
  function compile(type, code) {
    const obj = gl.createShader(type);
    gl.shaderSource(obj, code);
    gl.compileShader(obj);
    if (!gl.getShaderParameter(obj, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(obj));
    return obj;
  }
  function program(vert, frag) {
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, vert));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, frag));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog));
    const params = {};
    for (let i = 0; i < gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); i++) {
      const u = gl.getActiveUniform(prog, i);
      params[u.name.replace('[0]', '')] = [gl.getUniformLocation(prog, u.name), u.type];
    }
    return { prog, params };
  }
  const sky = program(shader.full, shader.sky),
    mesh = program(shader.mesh, shader.surface),
    base = program(shader.ground, shader.empty),
    road = program(shader.ground, shader.road),
    rain = program(shader.rainVert, shader.rain),
    air = program(shader.airVert, shader.air),
    down = program(shader.full, shader.down),
    up = program(shader.full, shader.reconstruct),
    finish = program(shader.full, shader.finish);
  const data = { rangeScale: scale };
  function bind({ prog, params }, extra = {}) {
    gl.useProgram(prog);
    let slot = 0;
    for (const key in params) {
      const [loc, type] = params[key],
        v = extra[key] ?? data[key];
      if (type === gl.FLOAT) gl.uniform1f(loc, v);
      else if (type === gl.FLOAT_VEC3) gl.uniform3fv(loc, v);
      else if (type === gl.FLOAT_VEC2) gl.uniform2fv(loc, v);
      else if (type === gl.FLOAT_VEC4) gl.uniform4fv(loc, v);
      else {
        gl.activeTexture(gl.TEXTURE0 + slot);
        gl.bindTexture(gl.TEXTURE_2D, v);
        gl.uniform1i(loc, slot++);
      }
    }
  }
  scene.build();
  const vao = gl.createVertexArray(),
    count = geo.indices.length;
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(geo.vertices), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(geo.indices), gl.STATIC_DRAW);
  geo.vertices.length = geo.indices.length = 0;
  let offset = 0;
  [3, 3, 3, 1, 2].forEach((size, i) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, size, gl.FLOAT, false, 48, offset);
    offset += size * 4;
  });
  gl.bindVertexArray(null);
  const T = gl.TEXTURE_2D;
  function tex(repeat = false, mips = false, depth = false) {
    const handle = gl.createTexture();
    gl.bindTexture(T, handle);
    for (let wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(T, wrap, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(
      T,
      gl.TEXTURE_MIN_FILTER,
      depth ? gl.NEAREST : mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR,
    );
    gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, depth ? gl.NEAREST : gl.LINEAR);
    return handle;
  }
  function upload(data, repeat = false) {
    const t = tex(repeat, true);
    if (repeat) gl.texImage2D(T, 0, gl.RGBA, 512, 512, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    else gl.texImage2D(T, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.generateMipmap(T);
    return t;
  }
  Object.assign(data, {
    atlas: upload(page),
    noiseTex: upload(noise(), true),
    contact: upload(scene.contact),
  });
  const textures = [],
    buffers = [],
    attachments = [];
  const format = hdr ? gl.RGBA16F : gl.RGBA8;
  const samples = gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES);
  const depthSamples = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, gl.SAMPLES);
  // Resolve only when the camera changes. The weather buffer stays single-sampled.
  let multisample;
  function antialias(w, h) {
    const fb = gl.createFramebuffer();
    buffers.push(fb);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    function add(attachment, format) {
      const r = gl.createRenderbuffer();
      attachments.push(r);
      gl.bindRenderbuffer(gl.RENDERBUFFER, r);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, format, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, attachment, gl.RENDERBUFFER, r);
    }
    add(gl.COLOR_ATTACHMENT0, format);
    add(gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24);
    return gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE ? { fb, w, h } : null;
  }
  let W,
    H,
    ref,
    still,
    live,
    weather,
    levels = [],
    rebuild = [],
    dirty,
    lastQuality;
  function target(w, h, depth = false, color = null, mips = false) {
    const fb = gl.createFramebuffer();
    buffers.push(fb);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    if (!color) {
      color = tex(false, mips);
      textures.push(color);
      gl.texImage2D(
        T,
        0,
        hdr ? gl.RGBA16F : gl.RGBA8,
        w,
        h,
        0,
        gl.RGBA,
        hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,
        null,
      );
    }
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, T, color, 0);
    if (depth) {
      if (depth === true) {
        depth = tex(false, false, true);
        textures.push(depth);
        gl.texImage2D(T, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
      }
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, T, depth, 0);
    }
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw Error('Render target incomplete');
    return { fb, color, depth, w, h, pixel: [1 / w, 1 / h] };
  }
  function resize(w, h, quality) {
    if (W === w && H === h && quality === lastQuality) return;
    lastQuality = quality;
    W = canvas.width = w;
    H = canvas.height = h;
    for (let t of textures) gl.deleteTexture(t);
    for (let b of buffers) gl.deleteFramebuffer(b);
    for (let b of attachments) gl.deleteRenderbuffer(b);
    textures.length = buffers.length = attachments.length = 0;
    multisample =
      quality !== 'eco' && samples.includes(4) && depthSamples.includes(4) ? antialias(w, h) : null;
    dirty = true;
    still = target(w, h, true);
    live = target(w, h, still.depth);
    weather = target(w, h, null, live.color);
    const ratio = quality === 'high' ? 0.83 : quality === 'eco' ? 0.5 : 0.64;
    ref = target(Math.ceil(w * ratio), Math.ceil(h * ratio), true, null, true);
    for (let i = 0; i < 5; i++) {
      w = Math.ceil(w / 2);
      h = Math.ceil(h / 2);
      levels[i] = target(w, h);
      if (i < 4) rebuild[i] = target(w, h);
    }
    data.res = [W, H];
    data.zTex = still.depth;
    data.reflection = ref.color;
  }
  function use(dest) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, dest?.fb || null);
    gl.viewport(0, 0, dest?.w || W, dest?.h || H);
  }
  function screen(prog, params) {
    bind(prog, params);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function plane(prog) {
    bind(prog);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  function architecture(target, mirror) {
    use(target);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    screen(sky);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    if (mirror > 0 && !multisample) plane(base);
    bind(mesh, { mirror, lens: mirror < 0 ? data.lens.map((x) => x * 0.756) : data.lens });
    gl.bindVertexArray(vao);
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
    gl.bindVertexArray(null);
  }
  function atmosphere() {
    use(weather);
    gl.disable(gl.DEPTH_TEST);
    for (const { p, c } of scene.volumes) {
      if (Math.abs(p[2] - data.eye[2]) > 23) continue;
      const src = p.slice(0, 3);
      const sz = p[1] * p[3] + 0.3;
      bind(air, {
        source: src,
        center: [p[0], p[1] * 0.5, p[2]],
        vapor: 0,
        tint: c,
        size: [sz, p[1] * 0.69],
        angle: p[3],
      });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    for (const v of scene.vents) {
      const steam = v[0] > 0 ? [0.226, 0.581, 0.75] : [0.77, 0.257, 0.328];
      const proximity = Math.hypot(...geo.sub(data.eye, geo.add(v, [0, 1, 0])));
      const fade = Math.max(0, Math.min(1, (proximity - 0.78) / 1.3));
      if (!fade) continue;
      bind(air, {
        source: v,
        center: geo.add(v, [0, 1.22, 0]),
        vapor: fade * (data.mode === 3 ? 1.29 : 0.92),
        tint: steam,
        size: [1.72, 1.48],
        angle: 0,
      });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.disable(gl.BLEND);
  }
  function draw(camera, time, changed = false) {
    Object.assign(data, camera, { time });
    if (changed || dirty) {
      const score = ({ p, c }) =>
        Math.max(...c) / (3 + Math.abs(p[2] - camera.eye[2] - 6 * camera.ahead[2]));
      const nearest = scene.lights
        .slice()
        .sort((a, b) => score(b) - score(a))
        .slice(0, 26);
      data.positions = nearest.flatMap((l) => l.p);
      data.colors = nearest.flatMap((l) => l.c);
      // The mirror has a wider frustum, leaving room for roughness taps near the border.
      architecture(ref, -1);
      gl.bindTexture(T, ref.color);
      gl.generateMipmap(T);
      architecture(multisample || still, 1);
      if (multisample) {
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, still.fb);
        gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
        use(still);
        plane(base);
      }
      dirty = false;
    }
    // Reuse opaque color and depth. Water and rain only test against that depth.
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, still.fb);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, live.fb);
    gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    use(live);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.depthFunc(gl.LEQUAL);
    plane(road);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    bind(rain);
    const streaks = data.mode === 3 ? 7300 : 14800;
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, lastQuality === 'eco' ? streaks * 0.7 : streaks);
    atmosphere();
    let input = live;
    for (const level of levels) {
      use(level);
      screen(down, { src: input.color, pixel: input.pixel, first: input === live ? 1 : 0 });
      input = level;
    }
    for (let i = 3; i >= 0; i--) {
      use(rebuild[i]);
      screen(up, { src: levels[i].color, glow: input.color, pixel: input.pixel });
      input = rebuild[i];
    }
    use(null);
    screen(finish, { src: live.color, glow: input.color, pixel: live.pixel, flare: levels[1].color });
  }
  return { draw, resize };
}
