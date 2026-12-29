const source = file => fetch('shaders/' + file + '.glsl').then(response => {
  if (!response.ok) throw Error('Cannot load ' + file)
  return response.text()
})
const vertex = `#version 300 es
out vec2 uv;
void main() {
  uv = vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
  gl_Position = vec4(uv*2.-1.,0.,1.);
}`
const fragment = `#version 300 es
// storage
precision highp float;
precision highp int;
precision highp sampler2D;
in vec2 uv;
out vec4 frag;
#ifdef PACKED
vec4 encode(vec3 c){ return vec4(sqrt(c/24.),1.); }
vec3 decode(vec4 c){ return c.rgb*c.rgb*24.; }
#else
vec4 encode(vec3 c){ return vec4(c,1.); }
vec3 decode(vec4 c){ return c.rgb; }
#endif
`

// A single triangle with explicit render targets. No external runtime.
export async function createRenderer(canvas) {
  const gl = canvas.getContext('webgl2', {
    alpha:false, antialias:false, stencil:false, depth:false, preserveDrawingBuffer:true
  })
  if (!gl) throw Error('This view needs WebGL 2. Enable graphics acceleration in your browser.')
  const hdr = gl.getExtension('EXT_color_buffer_float')
  const maxSize = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE))
  function compile(type, src) {
    const sh = gl.createShader(type)
    gl.shaderSource(sh,src)
    gl.compileShader(sh)
    if (!gl.getShaderParameter(sh,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh))
    return sh
  }
  const vert = compile(gl.VERTEX_SHADER,vertex)
  function program(src) {
    const obj = gl.createProgram()
    const fs = compile(gl.FRAGMENT_SHADER,fragment.replace('// storage',hdr?'':'#define PACKED') + src)
    gl.attachShader(obj,vert)
    gl.attachShader(obj,fs)
    gl.linkProgram(obj)
    gl.deleteShader(fs)
    if (!gl.getProgramParameter(obj, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(obj))
    const uniforms = {}
    for (let i=0; i<gl.getProgramParameter(obj,gl.ACTIVE_UNIFORMS); ++i) {
      const {name,type} = gl.getActiveUniform(obj,i)
      uniforms[name] = {type, loc:gl.getUniformLocation(obj,name)}
    }
    return {obj, uniforms}
  }

  function texture(w,h,pattern,wrap = false,depth=0) {
    const tex = gl.createTexture()
    const target = depth ? gl.TEXTURE_3D : gl.TEXTURE_2D
    gl.bindTexture(target, tex)
    for (const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T,gl.TEXTURE_WRAP_R]) {
      gl.texParameteri(target,axis,wrap?gl.REPEAT:gl.CLAMP_TO_EDGE)
    }
    gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
    if (depth) gl.texImage3D(target,0,gl.R8,w,h,depth,0,gl.RED,gl.UNSIGNED_BYTE,pattern)
    else {
      const float = hdr && !wrap
      gl.texImage2D(target,0,float ? gl.RGBA16F : gl.RGBA8,w,h,0,gl.RGBA,float ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,pattern)
    }
    return {w,h,tex,target}
  }
  function buffer(w,h,wrap = false){
    const img = texture(w,h,null,wrap)
    const fbo = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER,fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,img.tex,0)
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw Error('Render buffer unavailable')
    return {...img,fbo}
  }
  function draw(pass,dst,params){
    gl.useProgram(pass.obj)
    gl.bindFramebuffer(gl.FRAMEBUFFER,dst?.fbo ?? null)
    gl.viewport(0,0,dst?.w ?? canvas.width,dst?.h ?? canvas.height)
    let unit = 0
    for (const [name,{type,loc}] of Object.entries(pass.uniforms)) {
      const value = params[name]
      if (type === gl.SAMPLER_2D || type === gl.SAMPLER_3D){
        gl.activeTexture(gl.TEXTURE0+unit)
        gl.bindTexture(value.target,value.tex)
        gl.uniform1i(loc,unit++)
      } else if (type === gl.BOOL) gl.uniform1i(loc, value?1:0)
      else if (type === gl.FLOAT_VEC2) gl.uniform2fv(loc,value)
      else gl.uniform1f(loc,value)
    }
    gl.drawArrays(gl.TRIANGLES,0,3)
  }

  const [field,disk,sky,lens,down,up,develop] = await Promise.all(
    ['field','disk','sky','lens','down','up','develop'].map(source))
  const trace = program('float mist(vec3 p);\n'+disk+sky+lens)
  const reduce = program(down)
  const expand = program(up)
  const finish = program(develop)
  let seed = 16427
  function noise(n) {
    const values = new Uint8Array(n)
    for(let i=0;i<n;i++){
      seed ^= seed<<13
      seed ^= seed>>>17
      seed ^= seed<<5
      values[i] = seed&255
    }
    return values
  }
  const randomField = texture(512,512,noise(4*512**2),true)
  const spaceNoise = texture(96,96,noise(96**3),true,96)
  const matter = buffer(1024,1024,true)
  draw(program(field),matter,{randomField})
  gl.bindTexture(gl.TEXTURE_2D,matter.tex)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
  let scene = [], blur = [], spread = []
  const pitchOf = x => [1/x.w,1/x.h]
  let fence, history = 0
  function resize(width,height,scale) {
    const ratio = Math.min(devicePixelRatio,2,maxSize/Math.max(width,height))
    const outW=Math.round(width*ratio), outH=Math.round(height*ratio)
    const w = Math.max(2,Math.round(outW*scale))
    const h = Math.max(2,Math.round(outH*scale))
    if(canvas.width===outW && canvas.height===outH && scene[0]?.w===w && scene[0].h===h) return
    if(canvas.width!==outW) canvas.width = outW
    if(canvas.height!==outH) canvas.height = outH
    for(const img of [...scene,...blur,...spread]){
      gl.deleteFramebuffer(img.fbo)
      gl.deleteTexture(img.tex)
    }
    history = 0
    scene = [buffer(w,h),buffer(w,h)]
    const levels = Math.max(3,Math.round(Math.log2(h/8)))
    const level = (_,i) => buffer(Math.max(1,w>>(i+1)),Math.max(1,h>>(i+1)))
    blur = Array.from({length:levels},level)
    spread = Array.from({length:levels-1},level)
  }
  // Keep input responsive when the GPU falls behind. Never queue a string
  // of obsolete camera positions while a previous image is still drawing.
  function ready(){
    if (!fence) return true
    if (gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED) return false
    gl.deleteSync(fence)
    fence = null
    return true
  }
  function render(options,sample = 0,jitter = [0,0],persistence = 0){
    const dst = scene[history%2]
    const resolution = [dst.w,dst.h]
    draw(trace,dst,{...options,randomField,spaceNoise,matter,resolution,jitter,
                    previous:scene[1-history%2],weight:history ? (sample ? sample/(sample+1) : persistence) : 0})
    let current = dst
    for(const image of blur){
      draw(reduce,image,{source:current,pixel:pitchOf(current),prefilter:current===dst})
      current = image
    }
    for(let i=spread.length-1;i>=0;--i){
      draw(expand,spread[i],{source:current,detail:blur[i],pixel:pitchOf(current)})
      current = spread[i]
    }
    draw(finish,null,{source:dst,bloom:current,streak:blur[2],pixel:pitchOf(dst),
          time:options.time,glow:options.glow,aaAmount:sample>1 ? .14 : .50,
          sharpen:Math.min(.29,.031+.50*(1.-dst.w/canvas.width))})
    history++
    fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
    gl.flush()
  }
  return {render,resize,ready}
}
