// Small WebGL 2 helpers. All colour targets except the drawing buffer are linear.
export function graphics(canvas) {
  const gl = canvas.getContext('webgl2', {
    alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance'
  });
  if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) {
    throw Error('This ocean needs WebGL 2 with half-float render targets. Please enable graphics acceleration.');
  }
  gl.disable(gl.DITHER);
  // A quality change can replace the entire renderer on the same context.
  // Keep a registry so resize and replacement release even shared attachments.
  const resources = new Map();
  function create(kind) {
    const resource = gl['create' + kind]();
    resources.set(resource, kind);
    return resource;
  }
  function release(resource) {
    const kind = resources.get(resource);
    if (kind) gl['delete' + kind](resource);
    resources.delete(resource);
  }
  function dispose() {
    gl.useProgram(null);
    for (const resource of resources.keys()) release(resource);
  }
  const screen = `#version 300 es
    precision highp float;
    out vec2 uv;
    void main(){
      uv = vec2(ivec2((gl_VertexID << 1) & 2, gl_VertexID & 2));
      gl_Position = vec4(uv * 2.0 - 1.0, 0., 1.);
    }`;

  function compile(kind, text) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const message = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw Error(message);
    }
    return shader;
  }

  function program(fs, vs = screen) {
    const id = create('Program');
    for (const [kind, text] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const shader = compile(kind, text);
      gl.attachShader(id, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(id);
    if (!gl.getProgramParameter(id, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(id));
    const bindings = [];
    let channel = 0;
    gl.useProgram(id);
    for (let i = 0; i < gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS); i++) {
      const {name, type} = gl.getActiveUniform(id, i);
      const loc = gl.getUniformLocation(id, name);
      const key = name.replace('[0]', '');
      if (type === gl.SAMPLER_2D || type === gl.SAMPLER_3D) {
        const unit = channel++;
        gl.uniform1i(loc, unit);
        bindings.push(obj => {
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(type === gl.SAMPLER_3D ? gl.TEXTURE_3D : gl.TEXTURE_2D, obj[key]);
        });
      } else {
        const setter = ({ [gl.FLOAT]: 'uniform1f', [gl.INT]: 'uniform1i', [gl.FLOAT_VEC2]: 'uniform2fv',
          [gl.FLOAT_VEC3]: 'uniform3fv', [gl.FLOAT_VEC4]: 'uniform4fv', [gl.FLOAT_MAT3]: 'uniformMatrix3fv' })[type];
        if (!setter) throw Error('Unknown uniform ' + name);
        if (type === gl.FLOAT_MAT3) bindings.push(obj => gl[setter](loc, false, obj[key]));
        else bindings.push(obj => gl[setter](loc, obj[key]));
      }
    }
    return (target, uniforms, geometry = null) => {
      gl.useProgram(id);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target?.id || null);
      gl.viewport(0, 0, target?.w || canvas.width, target?.h || canvas.height);
      for (const set of bindings) set(uniforms);
      if (geometry) geometry();
      else gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
  }

  function texture(w, h, {format = gl.RGBA16F, data = null, tile = false, wrapX = tile, mips = false, nearest = false} = {}) {
    const t = create('Texture');
    gl.bindTexture(gl.TEXTURE_2D, t);
    const sampling = nearest ? gl.NEAREST : gl.LINEAR;
    const levels = mips ? 1 + Math.floor(Math.log2(Math.max(w, h))) : 1;
    gl.texStorage2D(gl.TEXTURE_2D, levels, format, w, h);
    if (data) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, format === gl.RGBA32F ? gl.FLOAT : gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : sampling);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, sampling);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapX ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, tile ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    if (data && mips) mipmap(t);
    return t;
  }

  function mipmap(tex) {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  function target(w, h, {colors = [texture(w, h)], depth = false} = {}) {
    const id = create('Framebuffer');
    gl.bindFramebuffer(gl.FRAMEBUFFER, id);
    gl.drawBuffers(colors.map((tex, index) => {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + index, gl.TEXTURE_2D, tex, 0);
      return gl.COLOR_ATTACHMENT0 + index;
    }));
    const z = depth ? create('Renderbuffer') : null;
    if (z) {
      gl.bindRenderbuffer(gl.RENDERBUFFER, z);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, z);
    }
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw Error('Incompatible framebuffer');
    return { w, h, id, colors, tex: colors[0], dispose() {
      colors.forEach(release);
      if (z) release(z);
      release(id);
    }};
  }
  return {gl, texture, program, target, mipmap, create, release, dispose};
}

export async function sources(list) {
  const result = {};
  await Promise.all(list.split(/\s+/).map(async name => {
    const response = await fetch('./shaders/' + name + '.glsl');
    if (!response.ok) throw Error('Could not load ' + name);
    result[name] = await response.text();
  }));
  return name => '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\n' +
    result[name].replace(/#include <(\w+)>/g, (_, key) => result[key]);
}
