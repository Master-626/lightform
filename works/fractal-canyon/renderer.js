// Full-screen WebGL2 passes. The scene carries linear radiance in RGB and
// distance in A. Render targets can also use a square root encoding on devices
// that do not support floating point attachments.
const vertex = `#version 300 es
out vec2 uv;
void main(){
  uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(uv * 2.0 - 1.0, 0., 1.);
}`;

const shared = `
precision highp float;
precision highp int;
precision highp sampler2D;
#ifndef PARTICLE_VERTEX
in vec2 uv;
out vec4 frag;
#endif
uniform vec2 resolution;
uniform float clock;
uniform int preset;
uniform sampler2D noiseTex;

float sat(float v) { return clamp(v, 0., 1.); }
float sq(float v) { return v*v; }
vec4 storeLight(vec3 light, float depth) {
#ifdef BYTE_TARGET
    return vec4(sqrt(clamp(light/12., 0., 1.)), sqrt(depth / 160.));
#else
    return vec4(clamp(light, 0., 64.), depth);
#endif
}
#ifndef PARTICLE_VERTEX
vec4 getLight(sampler2D tex, vec2 u) {
    vec4 s = texture(tex,u);
#ifdef BYTE_TARGET
    s = s*s*vec4(12.,12.,12.,160.);
#endif
    return s;
}
#endif
`;

// Four independent tileable value fields. The same seed makes captures repeatable.
function noisePixels() {
  const pixels = new Uint8Array(256 * 256 * 4);
  let h = 5312357;
  for (let i = 0; i < pixels.length; ++i) {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    pixels[i] = h >>> 24;
  }
  return pixels;
}

class GraphicsError extends Error {
  constructor(kind, detail) {
    super(detail);
    this.kind = kind;
  }
}

export async function makeRenderer(canvas) {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  if (!gl) throw new GraphicsError('webgl', 'WebGL2 is unavailable.');
  const hdr = gl.getExtension('EXT_color_buffer_float');
  const format = hdr ? gl.RGBA16F : gl.RGBA8;
  const maxSize = Math.min(
    gl.getParameter(gl.MAX_TEXTURE_SIZE),
    gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),
    ...gl.getParameter(gl.MAX_VIEWPORT_DIMS),
  );

  function shader(type, source) {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    return s;
  }
  const vs = shader(gl.VERTEX_SHADER, vertex);

  function program(name, source, vertexShader = vs) {
    const fs = shader(
      gl.FRAGMENT_SHADER,
      '#version 300 es\n' + (hdr ? '' : '#define BYTE_TARGET\n') + shared + '#line 1\n' + source,
    );
    const prog = gl.createProgram();
    gl.attachShader(prog, vertexShader);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new GraphicsError(
        'shader',
        [name, gl.getShaderInfoLog(vertexShader), gl.getShaderInfoLog(fs), gl.getProgramInfoLog(prog)]
          .filter(Boolean)
          .join('\n'),
      );
    }
    gl.deleteShader(fs);
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); i++) {
      const { name } = gl.getActiveUniform(prog, i);
      u[name] = gl.getUniformLocation(prog, name);
    }
    return { prog, u };
  }

  async function read(name) {
    try {
      const res = await fetch('./shaders/' + name + '.glsl');
      if (!res.ok) throw Error(String(res.status));
      return await res.text();
    } catch (error) {
      throw new GraphicsError('asset', name + '.glsl — ' + error.message);
    }
  }
  const names = ['canyon', 'sunlight', 'haze', 'resolve', 'bloom', 'lens', 'motes'];
  const [world, points, ...sources] = await Promise.all(['world', 'motes.vert', ...names].map(read));
  const expand = source => source.replace('#include world', world);
  const particleVS = shader(
    gl.VERTEX_SHADER,
    '#version 300 es\n#define PARTICLE_VERTEX\n' + shared + '#line 1\n' + expand(points),
  );
  const [landscape, sunlight, haze, resolve, bloom, lens, motes] = names.map((name, i) =>
    program(name, expand(sources[i]), name === 'motes' ? particleVS : vs),
  );
  const composite = !hdr && program(
    'particles',
    `uniform sampler2D base;
     uniform sampler2D particles;
     void main(){
       vec4 scene=getLight(base,uv);
       frag=storeLight(scene.rgb+texture(particles,uv).rgb*3.,scene.a);
     }`,
  );
  gl.deleteShader(particleVS);
  gl.deleteShader(vs);
  gl.disable(gl.DITHER);
  gl.bindVertexArray(gl.createVertexArray());

  const unavailable = () => new GraphicsError('allocation', 'Unable to allocate render targets.');
  function texture(w, h, noise = false) {
    const tex = gl.createTexture();
    if (!tex) throw unavailable();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      noise ? gl.RGBA8 : format,
      w,
      h,
      0,
      gl.RGBA,
      noise || !hdr ? gl.UNSIGNED_BYTE : gl.HALF_FLOAT,
      noise ? noisePixels() : null,
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    const wrap = noise ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    if (gl.getError() !== gl.NO_ERROR) {
      gl.deleteTexture(tex);
      throw unavailable();
    }
    return tex;
  }
  const noise = texture(256, 256, true);
  function target(w, h) {
    const tex = texture(w, h);
    const fb = gl.createFramebuffer();
    if (fb) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    }
    if (!fb || gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      gl.deleteFramebuffer(fb);
      gl.deleteTexture(tex);
      throw unavailable();
    }
    return { tex, fb, w, h };
  }
  const lightMap = target(Math.min(maxSize, 352), Math.min(maxSize, 360));
  let levels = [],
    scene,
    volume,
    history;
  let last = null,
    sampleIndex = 0,
    lightCell = null;
  let offset = [0, 0];
  const sequence = [
    [0, -0.1667],
    [-0.25, 0.1667],
    [0.25, -0.3889],
    [-0.375, -0.0556],
    [0.125, 0.2778],
    [-0.125, -0.2778],
    [0.375, 0.0556],
    [-0.4375, 0.3889],
  ];
  function releaseTargets() {
    for (const { tex, fb } of [...levels, scene, volume, history].filter(Boolean)) {
      gl.deleteTexture(tex);
      gl.deleteFramebuffer(fb);
    }
    levels = [];
    scene = history = volume = null;
    last = null;
  }
  function resize(w, h) {
    if (levels.length === 7 && scene.w === w && scene.h === h) return;
    releaseTargets();
    try {
      scene = target(w, h);
      history = target(w, h);
      volume = target(Math.ceil(w / 3), Math.ceil(h / 3));
      for (let i = 0; i <= 6; i++) {
        levels.push(target(Math.max(1, w >> i), Math.max(1, h >> i)));
      }
      // Keep the previous canvas visible until the entire chain is valid.
      canvas.width = w;
      canvas.height = h;
      if (gl.drawingBufferWidth !== w || gl.drawingBufferHeight !== h) throw unavailable();
    } catch (error) {
      releaseTargets();
      throw error;
    }
  }

  function use(pass, target) {
    gl.useProgram(pass.prog);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target?.fb || null);
    const { w, h } = target || levels[0];
    gl.viewport(0, 0, w, h);
    if (pass.u.resolution) gl.uniform2f(pass.u.resolution, w, h);
    return pass.u;
  }
  function sampler(location, tex, slot) {
    gl.activeTexture(gl.TEXTURE0 + slot);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(location, slot);
  }
  const draw = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
  function worldPass(pass, target, { time, preset, look, angles, pan, zoom, station }) {
    const u = use(pass, target);
    if (u.noiseTex) sampler(u.noiseTex, noise, 0);
    if (u.viewport) gl.uniform2f(u.viewport, canvas.width, canvas.height);
    if (u.jitter) gl.uniform2fv(u.jitter, offset);
    if (u.clock) gl.uniform1f(u.clock, time);
    if (u.preset) gl.uniform1i(u.preset, preset);
    if (u.look) gl.uniform2fv(u.look, look);
    if (u.angles) gl.uniform2fv(u.angles, angles);
    if (u.pan) gl.uniform2fv(u.pan, pan);
    if (u.zoom) gl.uniform1f(u.zoom, zoom);
    if (u.station) gl.uniform1f(u.station, station);
    return u;
  }
  function render(s, animate = false) {
    const { time, preset } = s;
    s.station = Math.fround(10 + s.seed + time * 2.55);
    const accumulate = !!(
      animate &&
      last &&
      preset === last.preset &&
      Math.abs(time - last.time) < 0.24
    );
    offset = accumulate ? sequence[sampleIndex++ % sequence.length] : [0, 0];
    [levels[0], history] = [history, levels[0]];
    const land = worldPass(landscape, scene, s);
    if (land.economy) gl.uniform1i(land.economy, s.economy);
    draw();
    // Each sky has a different key light, even at a fixed station.
    const cell = 3 * Math.floor(s.station / 4) + preset;
    if (cell !== lightCell) {
      worldPass(sunlight, lightMap, s);
      draw();
      lightCell = cell;
    }
    let u = worldPass(haze, volume, s);
    sampler(u.sunMap, lightMap.tex, 1);
    sampler(u.scene, scene.tex, 2);
    draw();
    u = worldPass(resolve, levels[0], s);
    sampler(u.scene, scene.tex, 1);
    sampler(u.haze, volume.tex, 2);
    sampler(u.history, history.tex, 3);
    gl.uniform1i(u.accumulate, accumulate);
    if (accumulate) {
      gl.uniform1f(u.priorStation, last.station);
      gl.uniform1f(u.priorZoom, last.zoom);
      gl.uniform2fv(u.priorLook, last.look);
      gl.uniform2fv(u.priorPan, last.pan);
      gl.uniform2fv(u.priorAngles, last.angles);
    } else sampleIndex = 0;
    draw();
    last = { ...s, look: [...s.look], pan: [...s.pan], angles: [...s.angles] };

    // Resolve has finished reading history. On byte targets reuse it as
    // a linear accumulation buffer, then encode the combined light once.
    u = worldPass(motes, hdr ? levels[0] : history, s);
    sampler(u.scene, scene.tex, 1);
    if (!hdr) gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.drawArrays(gl.POINTS, 0, 775);
    gl.disable(gl.BLEND);
    if (!hdr) {
      u = use(composite, scene);
      sampler(u.base, levels[0].tex, 0);
      sampler(u.particles, history.tex, 1);
      draw();
      [scene, levels[0]] = [levels[0], scene];
    }
    for (let i = 1; i < levels.length; ++i) {
      u = use(bloom, levels[i]);
      sampler(u.source, levels[i - 1].tex, 0);
      gl.uniform1i(u.extract, i === 1);
      draw();
    }
    u = use(lens, null);
    levels.forEach(({ tex }, i) => sampler(u['layer' + i], tex, i));
    gl.uniform1f(u.enlargement, (innerWidth * devicePixelRatio) / canvas.width);
    gl.uniform1f(u.clock, time);
    if (u.preset) gl.uniform1i(u.preset, preset);
    draw();
  }
  return { render, resize, gl, maxSize };
}
