// Small WebGL2 helpers. All shared uniforms are set on program activation.
export const canvas = document.querySelector('canvas')
export const gl = canvas.getContext('webgl2', {
  alpha:false, antialias:false, depth:false, preserveDrawingBuffer:false,
  powerPreference:'high-performance'
})
export const hdr = !!gl?.getExtension('EXT_color_buffer_float')
const head = `#version 300 es
precision highp float;
precision highp int;
`
export const screen = `
out vec2 uv;
void main() {
  uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(uv*2.-1.,0.,1.);
}`
export const shared = `
uniform mat3 basis;
uniform vec3 eye;
uniform vec2 resolution;
uniform float time, layer, focus, aspect;
uniform sampler2D texNoise, water, lightMap;
const float PI=3.14159265;
const float TAU=6.28318531;
vec4 project(vec3 p) {
  vec3 v=(p-eye)*basis;
  return vec4(v.xy*vec2(focus/aspect,focus),1.0014*v.z-.14,v.z);
}
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
float bell(float x){return exp(-x*x);}
float day(){return exp(-layer*3.1);}
float vent(){return bell((layer-2.)*3.8);}
vec3 trans(float d){
  return exp(-d*mix(vec3(.146,.073,.058),vec3(.103,.084,.077),min(layer,1.)));
}
#ifdef FRAG
vec3 mist(vec3 c,float d){
  vec3 medium=texture(water,gl_FragCoord.xy/resolution).rgb;
  float f=max(0.,d-3.);
  return c*trans(f)+medium*(1.-exp(-.067*f));
}
#endif
`
export const state = { texNoise:0, water:1, lightMap:2, src:3, glow:4 }
export function program(vert,frag) {
  const id = gl.createProgram()
  for (const [kind,code] of [[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]]) {
    const shader=gl.createShader(kind)
    gl.shaderSource(shader,head+(kind===gl.FRAGMENT_SHADER?"#define FRAG\n":"")+code)
    gl.compileShader(shader)
    gl.attachShader(id,shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(id)
  if (!gl.getProgramParameter(id,gl.LINK_STATUS)) {
    throw Error(gl.getProgramInfoLog(id)+gl.getAttachedShaders(id).map(s=>gl.getShaderInfoLog(s)).join('\n'))
  }
  const setters={}
  for(let i=0;i<gl.getProgramParameter(id,gl.ACTIVE_UNIFORMS);i++){
    const {name,type}=gl.getActiveUniform(id,i)
    const location=gl.getUniformLocation(id,name)
    const fn=({
      [gl.FLOAT]:'uniform1f',[gl.SAMPLER_2D]:'uniform1i',[gl.INT]:'uniform1i',
      [gl.FLOAT_VEC2]:'uniform2fv',[gl.FLOAT_VEC3]:'uniform3fv',[gl.FLOAT_VEC4]:'uniform4fv'
    })[type]
    setters[name]=type===gl.FLOAT_MAT3?x=>gl.uniformMatrix3fv(location,false,x):x=>gl[fn](location,x)
  }
  function set(values) {
    for(const key in values) if(setters[key]) setters[key](values[key])
  }
  function use(values){
    gl.useProgram(id)
    set(state)
    if(values) set(values)
    return use
  }
  use.set=set
  return use
}
export function mesh(sizes, vertices, indices, dynamic=false) {
  const vao=gl.createVertexArray()
  gl.bindVertexArray(vao)
  const buf=gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER,buf)
  const stride=sizes.reduce((x,y)=>x+y,0)
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),dynamic?gl.DYNAMIC_DRAW:gl.STATIC_DRAW)
  let offset=0
  sizes.forEach((n,i)=>{
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i,n,gl.FLOAT,false,stride*4,offset)
    offset+=n*4
  })
  if(indices) {
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(indices),gl.STATIC_DRAW)
  }
  gl.bindVertexArray(null)
  return {
    update(data,count=data.length) {
      gl.bindBuffer(gl.ARRAY_BUFFER,buf)
      gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,count)
    },
    draw(mode=gl.TRIANGLES, count=indices?indices.length:vertices.length/stride, start=0) {
      gl.bindVertexArray(vao)
      if(indices) gl.drawElements(mode,count,gl.UNSIGNED_INT,start*4)
      else gl.drawArrays(mode,start,count)
    }
  }
}
export function quadGrid(nx,ny,point) {
  const v=[],idx=[]
  for(let y=0;y<=ny;y++) for(let x=0;x<=nx;x++) {
    v.push(...point(x/nx,y/ny))
    const a=y*(nx+1)+x, b=a+nx+1
    if(x<nx && y<ny) idx.push(a,b,a+1,a+1,b,b+1)
  }
  return mesh([v.length/((nx+1)*(ny+1))],v,idx)
}
export function bind(unit, texture) {
  gl.activeTexture(gl.TEXTURE0+unit)
  gl.bindTexture(gl.TEXTURE_2D,texture)
}
export function target(w,h,depth=false,wrap=false,float=hdr) {
  w=Math.max(1,w|0)
  h=Math.max(1,h|0)
  const texture=gl.createTexture()
  bind(6,texture)
  gl.texImage2D(gl.TEXTURE_2D,0,float?gl.RGBA16F:gl.RGBA8,w,h,0,gl.RGBA,float?gl.HALF_FLOAT:gl.UNSIGNED_BYTE,null)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
  for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,k,wrap?gl.REPEAT:gl.CLAMP_TO_EDGE)
  const fbo=gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER,fbo)
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0)
  if(depth){
    depth=gl.createRenderbuffer()
    gl.bindRenderbuffer(gl.RENDERBUFFER,depth)
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h)
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth)
  }
  return {w,h,texture,
    use(){
      gl.bindFramebuffer(gl.FRAMEBUFFER,fbo)
      gl.viewport(0,0,w,h)
    },
    destroy(){
      gl.deleteFramebuffer(fbo)
      if(depth) gl.deleteRenderbuffer(depth)
      gl.deleteTexture(texture)
    }
  }
}
export function pass(dest, shader, input, values) {
  if(dest) dest.use()
  else {
    gl.bindFramebuffer(gl.FRAMEBUFFER,null)
    gl.viewport(0,0,canvas.width,canvas.height)
  }
  if(input) bind(3,input.texture)
  gl.bindVertexArray(null)
  shader(values)
  gl.drawArrays(gl.TRIANGLES,0,3)
}
export function blend(additive=false) {
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE,additive?gl.ONE:gl.ONE_MINUS_SRC_ALPHA)
}
export const TAU = Math.PI*2
export function random(seed){
  return ()=> ((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296
}
