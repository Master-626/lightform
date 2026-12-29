// All GPU stages draw the same oversized triangle.
const vertex = `#version 300 es
out vec2 uv;
void main() {
  uv=vec2((gl_VertexID<<1)&2, gl_VertexID&2);
  gl_Position=vec4(uv*2.-1.,0.,1.);
}`;

async function resource(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Could not load ' + url);
  return res;
}
async function binary(url) {
  const res = await resource('assets/' + url);
  const bytes = new Uint8Array(await res.arrayBuffer());
  // Some servers already decode .gz via Content-Encoding.
  if (bytes[0] !== 31 || bytes[1] !== 139 || !url.endsWith('.gz')) return bytes;
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
const sources = ['trace', 'resolve', 'bloom', 'glare', 'film'];
const halton = (i, b) => {
  let n = i,
    a = 1 / b,
    v = 0;
  while (n > 0) {
    v += a * (n % b);
    n = Math.floor(n / b);
    a /= b;
  }
  return v - 0.5;
};
export async function renderer(canvas, reportError = console.error) {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    depth: false,
    stencil: false,
    antialias: false,
    powerPreference: 'high-performance',
  });
  if (!gl || !gl.getExtension('EXT_color_buffer_float')) {
    throw new Error('This scene requires WebGL 2 with floating point color buffers.');
  }
  const volumeSize = Math.min(288, gl.getParameter(gl.MAX_3D_TEXTURE_SIZE));
  const maxSide = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), ...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
  const [field, detail, blue, ...glsl] = await Promise.all([
    binary('weather.bin.gz'),
    binary('erosion.bin.gz'),
    binary('blue.bin'),
    ...sources.map((name) => resource('shaders/' + name + '.glsl').then((r) => r.text())),
  ]);
  if (field.length !== 288 * 288 * 72 || detail.length !== 128 ** 3 || blue.length !== 128 ** 2) {
    throw new Error('Cloud data is incomplete. Check the files in assets.');
  }
  const shader = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
    return sh;
  };
  const vs = shader(gl.VERTEX_SHADER, vertex);
  const [trace, resolve, bloom, glare, film] = glsl.map((text) => {
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, shader(gl.FRAGMENT_SHADER, text));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const loc = {};
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const { name, type } = gl.getActiveUniform(p, i);
      loc[name] = [gl.getUniformLocation(p, name), type];
    }
    return { p, loc };
  });
  const t2 = gl.TEXTURE_2D,
    t3 = gl.TEXTURE_3D;
  function texture(w, h, d, format, type, data) {
    const target = d ? t3 : t2;
    const tex = gl.createTexture();
    gl.bindTexture(target, tex);
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    for (const edge of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) {
      gl.texParameteri(target, edge, d ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    }
    const channel = format === gl.R8 ? gl.RED : gl.RGBA;
    if (d) {
      gl.texParameteri(target, gl.TEXTURE_WRAP_R, d === 72 ? gl.CLAMP_TO_EDGE : gl.REPEAT);
      gl.texImage3D(t3, 0, format, w, h, d, 0, channel, type, data);
    } else gl.texImage2D(t2, 0, format, w, h, 0, channel, type, data);
    return { tex, target, w, h };
  }
  const blueTex = texture(128, 128, 0, gl.R8, gl.UNSIGNED_BYTE, blue);
  const detailTex = texture(128, 128, 128, gl.R8, gl.UNSIGNED_BYTE, detail);
  // Only water uses coarser levels. Cloud erosion explicitly samples level 0.
  gl.generateMipmap(t3);
  gl.texParameteri(t3, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  let weatherTex;
  function buffer(w, h) {
    const x = texture(w, h, 0, gl.RGBA16F, gl.HALF_FLOAT, null);
    x.fbo = gl.createFramebuffer();
    if (!x.fbo) {
      gl.deleteTexture(x.tex);
      return null;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, x.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, t2, x.tex, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      release(x);
      return null;
    }
    return x;
  }
  function release(obj) {
    gl.deleteFramebuffer(obj.fbo);
    gl.deleteTexture(obj.tex);
  }
  const display = { fbo: null, w: 0, h: 0 };
  function pass({ p, loc }, dest, values) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, dest.fbo);
    gl.viewport(0, 0, dest.w, dest.h);
    gl.useProgram(p);
    let n = 0;
    for (const key in loc) {
      const [addr, type] = loc[key],
        v = values[key];
      switch (type) {
        case gl.FLOAT:
          gl.uniform1f(addr, v);
          break;
        case gl.FLOAT_VEC2:
          gl.uniform2fv(addr, v);
          break;
        case gl.FLOAT_VEC3:
          gl.uniform3fv(addr, v);
          break;
        case gl.FLOAT_MAT3:
          gl.uniformMatrix3fv(addr, false, v);
          break;
        case gl.INT:
          gl.uniform1i(addr, v);
          break;
        default:
          gl.activeTexture(gl.TEXTURE0 + n);
          gl.bindTexture(v.target, v.tex);
          gl.uniform1i(addr, n++);
      }
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  // now is the raw trace. prev and work form a ping-pong pair for history.
  let now,
    prev,
    work,
    light,
    glows = [],
    pixel,
    old,
    sky,
    iteration = 0;
  const invalidate = () => {
    old = null;
    iteration = 0;
  };
  let pixelLimit = Infinity;
  const divisors = [1, 1, 1, 3, 4, 8, 16, 32];
  function resize(w, h, scale) {
    const fit = Math.min(1, maxSide / Math.max(w, h));
    w = Math.max(1, Math.round(w * fit));
    h = Math.max(1, Math.round(h * fit));
    if (display.w !== w || display.h !== h) {
      display.w = canvas.width = w;
      display.h = canvas.height = h;
    }
    // Remember the reduced budget after an allocation failure so we don't
    // retry the failed size every frame.
    for (let attempt = 0; attempt < 5 && !gl.isContextLost(); ++attempt) {
      const ratio = Math.min(scale, Math.sqrt(pixelLimit / (w * h)));
      const width = Math.max(1, Math.round(w * ratio));
      const height = Math.max(1, Math.round(h * ratio));
      if (now?.w === width && now.h === height) return true;
      if (now) {
        [now, prev, work, light, ...glows].forEach(release);
        now = null;
      }
      const targets = [];
      for (const div of divisors) {
        const next = buffer(Math.max(1, Math.round(width / div)), Math.max(1, Math.round(height / div)));
        if (!next) break;
        targets.push(next);
      }
      if (targets.length === divisors.length) {
        [now, prev, work, light, ...glows] = targets;
        pixel = [1 / width, 1 / height];
        invalidate();
        return true;
      }
      targets.forEach(release);
      pixelLimit = (width * height) / 2;
    }
    return false;
  }
  const worker = new Worker('light.js');
  worker.onerror = () =>
    reportError('The lighting worker failed. Check that the site is served over HTTP.');
  let active = false,
    queued,
    rev = 0;
  // Allow one lighting sweep in flight and keep just the newest pending
  // slider state. The worker owns the original scalar field after transfer.
  function illuminate(time, cover, apply) {
    const elev = (18.8 - time) * 0.136;
    const sun = [
      (-0.18 * Math.cos(elev)) / Math.hypot(0.18, 1),
      Math.sin(elev),
      Math.cos(elev) / Math.hypot(0.18, 1),
    ];
    const job = {
      sun,
      volumeSize,
      offset: (cover - 0.55) * 0.84 - 0.47 * Math.max(0, 1 - cover / 0.38) ** 2,
      id: ++rev,
    };
    if (field.byteLength) job.field = field;
    const run = () => {
      active = true;
      worker.onmessage = ({ data }) => {
        if (data.id === rev) {
          if (!weatherTex) {
            weatherTex = texture(volumeSize, volumeSize, 72, gl.RGBA8, gl.UNSIGNED_BYTE, data.data);
          } else {
            gl.bindTexture(t3, weatherTex.tex);
            gl.texImage3D(t3, 0, gl.RGBA8, volumeSize, volumeSize, 72, 0, gl.RGBA, gl.UNSIGNED_BYTE, data.data);
          }
          sky = { sun: data.sun, offset: data.offset };
          invalidate();
        }
        active = false;
        apply(data.id === rev);
        if (queued) {
          const next = queued;
          queued = null;
          next();
        }
      };
      worker.postMessage(job, job.field ? [field.buffer] : []);
    };
    if (active) queued = run;
    else run();
  }

  function render(camera, clock, seed, step, quality, freeze = false) {
    const { eye, basis, fov } = camera;
    const aspect = display.w / display.h;
    // Every turn/translation produces a new pose, even when pointermove and
    // pointerup both arrive between draws. Fixed-UV accumulation must never
    // inherit the reprojected frame or samples from another view.
    if (
      freeze && old &&
      (!old.freeze || old.camera !== camera || old.aspect !== aspect || old.clock !== clock)
    ) {
      invalidate();
    }
    const j = (iteration % 16) + 1;
    const common = {
      uBasis: basis,
      uPixel: pixel,
      uFov: fov,
      uAspect: aspect,
      uSequence: (iteration * 0.61803398875) % 1,
    };
    pass(trace, now, {
      ...common,
      uEye: eye,
      uBlue: blueTex,
      uDetail: detailTex,
      uWeather: weatherTex,
      uClock: clock,
      uStep: step,
      uQuality: quality,
      uSeed: seed,
      uSun: sky.sun,
      uShift: sky.offset,
      uJitter: j === 1 ? [0, 0] : [halton(j, 2) * 0.78, halton(j, 3) * 0.78],
    });
    // On a still camera, accumulate independent samples directly. Ultra
    // preserves their full bandwidth. Moving views use depth reprojection.
    const history = old ? (freeze ? iteration / (iteration + 1) : 0.8) : 0;
    pass(resolve, work, {
      ...common,
      uPrev: prev,
      uNow: now,
      uPrevious: old?.camera.basis || basis,
      uPreviousFov: old?.camera.fov ?? fov,
      uStep: step,
      uDelta: eye.map((x, i) => x - (old?.camera.eye[i] ?? x)),
      uFreeze: freeze ? (step < 0.75 ? 2 : 1) : 0,
      uHistory: history,
    });
    [work, prev] = [prev, work];
    let src = prev;
    for (const target of glows) {
      pass(bloom, target, {
        uInput: src,
        uExtract: src === prev ? 1 : 0,
        uRadius: [0.86 / target.w, 0.86 / target.h],
      });
      src = target;
    }
    const axis = [0, 3, 6].map((k) => sky.sun.reduce((sum, x, i) => sum + x * basis[i + k], 0));
    const disc =
      axis[2] < 0.01
        ? [0, 0, 0]
        : [0.5 + axis[0] / (2 * fov * aspect * axis[2]), 0.5 + axis[1] / (2 * fov * axis[2]), axis[2]];
    pass(glare, light, {
      uBlue: blueTex,
      uElevation: sky.sun[1],
      uImage: prev,
      uAspect: aspect,
      uDisc: disc,
    });
    pass(film, display, {
      ...common,
      uImage: prev,
      uLight: light,
      uGlow1: glows[0],
      uGlow2: glows[1],
      uGlow3: glows[2],
      uGlow4: glows[3],
      uElevation: sky.sun[1],
      uExposure: 1.0,
    });
    old = { camera, aspect, clock, freeze };
    ++iteration;
  }
  return { resize, illuminate, render, invalidate, gl };
}
