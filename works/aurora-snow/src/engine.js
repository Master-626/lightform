import { common, screenVertex } from './passes.js';

export function renderer(canvas, steps) {
  const gl = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    preserveDrawingBuffer: true,
  });
  if (!gl) throw new Error('This scene needs WebGL2. Enable hardware acceleration or try another browser.');
  const half = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
  const format = half ? '' : '#define PACK_LIGHT\n';
  const shared = {};
  function compile(type, code) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, '#version 300 es\n#define STEPS ' + steps + '\n' + format + common + code);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    return shader;
  }
  function program(fragment, vertex = screenVertex) {
    const handle = gl.createProgram();
    const vert = compile(gl.VERTEX_SHADER, vertex);
    gl.attachShader(handle, vert);
    const prefix = vertex === screenVertex ? 'in vec2 uv;\n' : '';
    const frag = compile(gl.FRAGMENT_SHADER, prefix + 'out vec4 frag;\n' + fragment);
    gl.attachShader(handle, frag);
    gl.linkProgram(handle);
    gl.deleteShader(vert);
    gl.deleteShader(frag);
    if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(handle));
    const uniforms = [];
    for (let i = 0; i < gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS); i++) {
      const { name, type } = gl.getActiveUniform(handle, i);
      uniforms.push({ name, type, location: gl.getUniformLocation(handle, name) });
    }
    return (params = {}, mesh = null) => {
      gl.useProgram(handle);
      let unit = 0;
      for (const { name, type, location: l } of uniforms) {
        const v = params[name] ?? shared[name];
        if (v === undefined) throw new Error('Missing shader input ' + name);
        switch (type) {
          case gl.FLOAT:
            gl.uniform1f(l, v);
            break;
          case gl.INT:
            gl.uniform1i(l, v);
            break;
          case gl.FLOAT_VEC2:
            gl.uniform2fv(l, v);
            break;
          case gl.FLOAT_VEC3:
            gl.uniform3fv(l, v);
            break;
          case gl.FLOAT_MAT3:
            gl.uniformMatrix3fv(l, false, v);
            break;
          case gl.SAMPLER_2D:
            gl.activeTexture(gl.TEXTURE0 + unit);
            gl.bindTexture(gl.TEXTURE_2D, v.texture ?? v);
            gl.uniform1i(l, unit++);
            break;
        }
      }
      gl.bindVertexArray(mesh?.vao ?? null);
      if (mesh?.indexed) gl.drawElements(mesh.mode, mesh.count, gl.UNSIGNED_INT, 0);
      else gl.drawArrays(mesh?.mode ?? gl.TRIANGLES, 0, mesh?.count ?? 3);
    };
  }
  function mesh(data, sizes, mode = gl.TRIANGLES, indices = null) {
    const array = data instanceof Float32Array ? data : new Float32Array(data);
    const vao = gl.createVertexArray(),
      vbo = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, array, gl.STATIC_DRAW);
    const stride = sizes.reduce((a, b) => a + b, 0);
    let offset = 0;
    sizes.forEach((n, i) => {
      gl.vertexAttribPointer(i, n, gl.FLOAT, false, stride * 4, offset * 4);
      gl.enableVertexAttribArray(i);
      offset += n;
    });
    if (indices) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(indices), gl.STATIC_DRAW);
    }
    gl.bindVertexArray(null);
    return { vao, mode, indexed: !!indices, count: indices?.length ?? array.length / stride };
  }
  function texture(source, repeat = false, mip = false) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    for (const dir of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
      gl.texParameteri(gl.TEXTURE_2D, dir, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    if (source instanceof Uint8Array)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, source);
    else if (source) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    if (mip) gl.generateMipmap(gl.TEXTURE_2D);
    return tex;
  }
  function target(depth = false) {
    const fb = gl.createFramebuffer(),
      tex = texture();
    const rb = depth ? gl.createRenderbuffer() : null;
    let w, h;
    return {
      texture: tex,
      resize(width, height) {
        if (w === width && h === height) return;
        // A failed reallocation may also invalidate the previous storage.
        w = h = undefined;
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          half ? gl.RGBA16F : gl.RGBA8,
          width,
          height,
          0,
          gl.RGBA,
          half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,
          null
        );
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        if (rb) {
          gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
          gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, width, height);
          gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
        }
        const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
        if (gl.getError() !== gl.NO_ERROR || status !== gl.FRAMEBUFFER_COMPLETE)
          throw new Error('Insufficient graphics memory for this view.');
        w = width;
        h = height;
      },
      use() {
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.viewport(0, 0, w, h);
        if (rb) gl.clear(gl.DEPTH_BUFFER_BIT);
      },
    };
  }
  return { gl, program, mesh, texture, target, shared };
}
