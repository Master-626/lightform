// Small WebGL2 helpers. All samplers passed to draw() are named in order of texture unit.
export const canvas = document.querySelector('canvas')
export const gl = canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'})
export const floating = gl && gl.getExtension('EXT_color_buffer_float')
export const hdr = floating ? gl.RGBA16F : gl?.RGBA8

export function program(vert, frag, label='') {
  const p=gl.createProgram()
  for(const [type,src] of [[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]]){
    const s=gl.createShader(type)
    gl.shaderSource(s,'#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\n'+src)
    gl.compileShader(s)
    gl.attachShader(p,s)
    gl.deleteShader(s)
  }
  gl.linkProgram(p)
  const locations = new Map()
  function loc(name) {
    if(!locations.has(name)) locations.set(name,gl.getUniformLocation(p,name))
    return locations.get(name)
  }
  let first=true
  return function use(uniforms={},textures={}) {
    if(first){
      if(!gl.getProgramParameter(p,gl.LINK_STATUS)){
        const report=gl.getAttachedShaders(p).map(s=>gl.getShaderInfoLog(s)).join('\n')
        throw Error(label+' '+report+' '+gl.getProgramInfoLog(p))
      }
      first=false
    }
    gl.useProgram(p)
    for(const name of Object.keys(uniforms)){
      const l=loc(name)
      if(l==null) continue
      const v=uniforms[name]
      if(typeof v==='number') gl.uniform1f(l,v)
      else if(v.length===2) gl.uniform2fv(l,v)
      else if(v.length===3) gl.uniform3fv(l,v)
      else if(v.length===4) gl.uniform4fv(l,v)
      else gl.uniform4fv(l,v)
    }
    let i=0
    for(const [name,tex] of Object.entries(textures)){
      if(loc(name)==null) continue
      gl.activeTexture(gl.TEXTURE0+i)
      gl.bindTexture(gl.TEXTURE_2D,tex)
      gl.uniform1i(loc(name),i++)
    }
  }
}

export function texture(w,h,internal=gl.RGBA8,pixels=null,smooth=true,repeat=false){
  const t=gl.createTexture(), target=gl.TEXTURE_2D
  const depth=internal===gl.DEPTH_COMPONENT24,integer=internal===gl.RGBA32UI
  gl.bindTexture(target,t)
  const wrap=repeat?gl.REPEAT:gl.CLAMP_TO_EDGE
  gl.texParameteri(target,gl.TEXTURE_WRAP_S,wrap)
  gl.texParameteri(target,gl.TEXTURE_WRAP_T,wrap)
  gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,smooth?gl.LINEAR:gl.NEAREST)
  gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,repeat?gl.LINEAR_MIPMAP_LINEAR:smooth?gl.LINEAR:gl.NEAREST)
  gl.texImage2D(target,0,internal,w,h,0,depth?gl.DEPTH_COMPONENT:integer?gl.RGBA_INTEGER:gl.RGBA,
    depth||integer?gl.UNSIGNED_INT:internal===gl.RGBA8?gl.UNSIGNED_BYTE:gl.FLOAT,pixels)
  if(repeat) gl.generateMipmap(target)
  return t
}
export function target(w,h,withDepth=false,formats=[hdr],linear=true){
  const fb=gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER,fb)
  const attach=(slot,t)=>gl.framebufferTexture2D(gl.FRAMEBUFFER,slot,gl.TEXTURE_2D,t,0)
  const colors=formats.map((format,i)=>{
    const t=texture(w,h,format,null,linear)
    attach(gl.COLOR_ATTACHMENT0+i,t)
    return t
  })
  const depth=withDepth?texture(w,h,gl.DEPTH_COMPONENT24,null,false):null
  if(depth) attach(gl.DEPTH_ATTACHMENT,depth)
  gl.drawBuffers(colors.length?colors.map((_,i)=>gl.COLOR_ATTACHMENT0+i):[gl.NONE])
  if(!colors.length) gl.readBuffer(gl.NONE)
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw Error('Unsupported render target')
  return {w,h,fb,colors,tex:colors[0],depth,dispose(){
    gl.deleteFramebuffer(fb)
    colors.forEach(t=>gl.deleteTexture(t))
    if(depth) gl.deleteTexture(depth)
  }}
}
export function bind(t){
  gl.bindFramebuffer(gl.FRAMEBUFFER,t?.fb||null)
  gl.viewport(0,0,t?.w||canvas.width,t?.h||canvas.height)
}
export function mesh(data,dims,index){
  const vao=gl.createVertexArray()
  gl.bindVertexArray(vao)
  const stride=dims.reduce((a,b)=>a+b)*4
  let offset=0
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW)
  dims.forEach((size,i)=>{
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i,size,gl.FLOAT,false,stride,offset)
    offset+=size*4
  })
  if(index){
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(index),gl.STATIC_DRAW)
  }
  gl.bindVertexArray(null)
  return vao
}
export const fullVertex=`
out vec2 uv;
void main(){
  uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(uv*2.-1.,0,1);
}`
export function screen(){
  gl.bindVertexArray(null)
  gl.drawArrays(gl.TRIANGLES,0,3)
}
export const cameraGLSL=`
uniform vec3 eye,forward,right,up,light;
uniform vec2 lens;
uniform float time, gold;
const float sea=10.;
vec4 project(vec3 p){
  vec3 v=p-eye;
  float d=dot(v,forward);
  return vec4(vec2(dot(v,right),dot(v,up))/lens,d*1.002002-.16016,d);
}
float depthAt(float z){return .08/(1.-z*.999);}
vec3 viewRay(vec2 uv){
  vec2 v=(uv*2.-1.)*lens;
  return forward+right*v.x+up*v.y;
}
vec4 sunView(vec3 p) {
  vec3 r=normalize(vec3(-light.z,0.,light.x));
  vec3 v=p-vec3(0,2,-4);
  return vec4(dot(v,r)/19.,dot(v,cross(r,light))/19.,-dot(v,light)/32.,1.);
}
`
export const PI=Math.PI, TAU=PI*2
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
export const unit=a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l)}
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
export const add=(a,b,s=1)=>[a[0]+b[0]*s,a[1]+b[1]*s,a[2]+b[2]*s]
export const clamp=(x,lo=0,hi=1)=>Math.max(lo,Math.min(hi,x))
export function rng(seed){
  return ()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296}
}
