import { R, critical, maxImpact, steps, rayAtlas, randomField } from './optics.js';

const vertex = `#version 300 es
out vec2 uv;
void main() {
  uv = vec2(gl_VertexID == 1 ? 2.0 : 0.0, gl_VertexID == 2 ? 2.0 : 0.0);
  gl_Position = vec4(2.0*uv-1.0,0.0,1.0);
}`;

const prelude = `
precision highp float;
precision highp int;
precision highp sampler2D;
in vec2 uv;
out vec4 fragColor;
const float PI = 3.141592653589793;
const float observer = ${R.toFixed(1)};
const float critical = ${critical};
const float bMax = ${maxImpact};
const float stepsPerPi = ${steps.toFixed(1)};
#ifdef LOW_RANGE
vec4 encode(vec3 v) { return vec4(sqrt(max(v,vec3(0.)))/4.,1.); }
vec3 decode(vec4 v) { return v.rgb*v.rgb*16.; }
#else
vec4 encode(vec3 v) { return vec4(v,1.); }
vec3 decode(vec4 v) { return v.rgb; }
#endif
`;

export class RendererError extends Error {}

async function shaderSource(name) {
  const path = 'shaders/'+name+'.frag';
  try {
    const response = await fetch(path, {cache:'no-cache'});
    if (!response.ok) throw new RendererError(`Could not load ${path} (HTTP ${response.status}).`);
    return await response.text();
  } catch (error) {
    if (error instanceof RendererError) throw error;
    throw new RendererError(`Could not reach ${path}. Check the connection to the site.`, {cause:error});
  }
}

function program(gl, source, name) {
  const p = gl.createProgram();
  if (!p) throw new RendererError('Could not create a graphics program.');
  function attach(type, text) {
    const shader = gl.createShader(type);
    if (!shader) throw new Error('Shader allocation failed');
    try {
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(shader));
      }
      gl.attachShader(p,shader);
    } finally {
      gl.deleteShader(shader);
    }
  }
  try {
    attach(gl.VERTEX_SHADER,vertex);
    attach(gl.FRAGMENT_SHADER,source);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const locations = {};
    for(let i = 0; i < gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS); i++) {
      const key = gl.getActiveUniform(p,i).name;
      locations[key] = gl.getUniformLocation(p,key);
    }
    return { p, ...locations };
  } catch (error) {
    gl.deleteProgram(p);
    throw new RendererError(`The graphics driver could not compile the ${name} shader.`, {cause:error});
  }
}

export async function makeRenderer(canvas, seed, signal) {
  const gl = canvas.getContext('webgl2', {antialias:false, alpha:false, depth:false, stencil:false});
  if (!gl) throw new RendererError('WebGL2 is unavailable. Enable graphics acceleration or use a WebGL2 browser.');
  const names = ['sky','gas','trace','bloom','finish'];
  const sources = await Promise.all(names.map(shaderSource));
  signal?.throwIfAborted();
  if (gl.isContextLost()) throw new RendererError('The graphics context was lost. Waiting for it to return.');
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  const hdr = gl.getExtension('EXT_color_buffer_float');
  const linear = gl.getExtension('OES_texture_float_linear');
  const format = hdr ? gl.RGBA16F : gl.RGBA8;
  const header = '#version 300 es\n' + (linear ? '' : '#define MANUAL_FILTER\n') +
                 (hdr ? '' : '#define LOW_RANGE\n') + prelude;
  const programs = [], textures = new Set();
  function release(t) {
    if (!textures.delete(t)) return;
    if (t.fbo) gl.deleteFramebuffer(t.fbo);
    gl.deleteTexture(t.tex);
  }
  function dispose() {
    gl.useProgram(null);
    for (const shader of programs) gl.deleteProgram(shader.p);
    for (const t of textures) release(t);
  }
  try {
    sources.forEach((source,i) => programs.push(program(gl,header+source,names[i])));
    return { ...pipeline(canvas,gl,programs,seed,format,linear,textures,release), dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}

function pipeline(canvas,gl,[sky,gas,trace,bloom,finish],seed,format,linear,textures,release) {
  const limit = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  const atlas = rayAtlas(Math.min(limit,3073));

  function texture(w,h,fmt,repeat=false,filter=gl.LINEAR,mips=false) {
    const tex = gl.createTexture();
    if (!tex) throw new RendererError('Unable to allocate graphics memory for this view.');
    const t = { tex, w, h };
    textures.add(t);
    gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texStorage2D(gl.TEXTURE_2D, mips?1+Math.floor(Math.log2(Math.max(w,h))):1, fmt,w,h);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,mips?gl.LINEAR_MIPMAP_LINEAR:filter);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);
    return t;
  }

  const rays = texture(atlas.width,atlas.height,gl.R32F,false,linear?gl.LINEAR:gl.NEAREST);
  gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,atlas.width,atlas.height,gl.RED,gl.FLOAT,atlas.data);
  const random = texture(512,512,gl.RGBA8,true);
  gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,512,512,gl.RGBA,gl.UNSIGNED_BYTE,randomField(seed));

  function target(w,h,baked=false) {
    const t = texture(w,h,baked ? gl.RGBA8 : format,baked,gl.LINEAR,baked);
    t.fbo = gl.createFramebuffer();
    if (t.fbo) {
      gl.bindFramebuffer(gl.FRAMEBUFFER,t.fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t.tex,0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) return t;
    }
    release(t);
    throw new RendererError('Could not allocate the graphics buffers for this view.');
  }
  function start(shader,dest) {
    gl.useProgram(shader.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER,dest?.fbo ?? null);
    gl.viewport(0,0,dest?.w ?? canvas.width,dest?.h ?? canvas.height);
  }
  function bind(unit,loc,map) {
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(gl.TEXTURE_2D,map.tex);
    gl.uniform1i(loc,unit);
  }
  const triangle = () => gl.drawArrays(gl.TRIANGLES,0,3);
  function bake(shader,w,h) {
    const out = target(w,h,true);
    start(shader,out);
    bind(0,shader.uRandom,random);
    triangle();
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.bindTexture(gl.TEXTURE_2D,out.tex);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,shader===sky?gl.CLAMP_TO_EDGE:gl.MIRRORED_REPEAT);
    gl.generateMipmap(gl.TEXTURE_2D);
    return out;
  }
  const plasma = bake(gas,2048,1024);
  const night = bake(sky,2048,1024);

  let scene, previous, down = [], up = [];
  function clearTargets() {
    [scene, previous, ...down, ...up].forEach(release);
    scene = previous = null;
    down = [];
    up = [];
  }
  function resize(w,h,history) {
    if (scene?.w === w && scene?.h === h) {
      if (history && !previous) previous = target(w,h);
      return;
    }
    // Never publish a partially built pyramid. Release all allocations
    // made by a failed attempt, including an incomplete history pair.
    const pending = [];
    const layer = () => {
      const t = target(w,h);
      pending.push(t);
      return t;
    };
    try {
      const next = layer(), prev = history ? layer() : null;
      const smaller = [], larger = [];
      while (smaller.length < 7 && w > 8 && h > 8) {
        w = Math.ceil(w/2);
        h = Math.ceil(h/2);
        smaller.push(layer());
        if (smaller.length < 7 && w > 8 && h > 8) larger.push(layer());
      }
      clearTargets();
      scene = next;
      previous = prev;
      down = smaller;
      up = larger;
    } catch (error) {
      pending.forEach(release);
      throw error;
    }
  }
  function blur(src, dst, base = null) {
    start(bloom,dst);
    bind(0,bloom.uSource,src);
    if (base) bind(1,bloom.uCoarse,base);
    gl.uniform2f(bloom.uTexel,1/src.w,1/src.h);
    gl.uniform1i(bloom.uUp,base ? 1 : 0);
    triangle();
  }
  // Scrambled offsets balance opposite subpixel locations in each pair.
  const jitter = [[-3,1],[3,-1],[1,3],[-1,-3],[-.5,1.5],[.5,-1.5],[3.5,2.5],[-3.5,-2.5]];
  function render(state, time, scale = 1, samples = 1, pass) {
    resize(Math.max(8,Math.round(canvas.width*scale)),Math.max(8,Math.round(canvas.height*scale)),samples>1);
    start(trace,scene);
    bind(0,trace.uRays,rays);
    bind(1,trace.uRandom,random);
    bind(2,trace.uGas,plasma);
    bind(3,trace.uSky,night);
    gl.uniform2f(trace.uResolution,scene.w,scene.h);
    // The plasma coordinates close after one cycle. Keep each phase small
    // enough for single precision even after hours of playback.
    gl.uniform1f(trace.uTime,time % (1/0.055));
    gl.uniform1f(trace.uExposure,state.exposure);
    gl.uniform1f(trace.uStars,state.stars);
    gl.uniform1f(trace.uBeaming,state.beaming);
    gl.uniform3fv(trace['uSpectrum[0]'],state.spectrum);
    gl.uniform4f(trace.uCam,state.yaw,state.elevation,state.roll,state.zoom*Math.min(1,scene.w/scene.h*1.15));
    // Auto can present each accumulated sample separately while paused.
    const end = pass === undefined ? samples : pass+1;
    for(let i=pass ?? 0; i<end; ++i) {
      if (i>0) [scene,previous] = [previous,scene];
      start(trace,scene);
      bind(4,trace.uHistory,previous ?? random);
      const [x,y] = samples === 1 ? [0,0] : jitter[i];
      gl.uniform2f(trace.uJitter,x/8,y/8);
      gl.uniform1f(trace.uSample,i+1);
      triangle();
    }
    let src = scene;
    for (let dst of down) {
      blur(src,dst);
      src = dst;
    }
    for (let i=down.length-2; i>=0; i--) {
      blur(src,up[i],down[i]);
      src = up[i];
    }
    start(finish,null);
    bind(0,finish.uSource,scene);
    bind(1,finish.uLight,src);
    bind(2,finish.uRandom,random);
    bind(3,finish.uScatter,up.length>3 ? up[3] : src);
    gl.uniform1f(finish.uBloom,state.bloom);
    gl.uniform2f(finish.uOffset,Math.floor(time*12)%512,Math.floor(time*12)*41%512);
    triangle();
  }
  return { render, gl, limit, clearTargets };
}
