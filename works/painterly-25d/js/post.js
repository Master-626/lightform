// A camera-space paper grain with three scales of relief. No external textures.
import {random} from './paint.js'

const vertex=`#version 300 es
out vec2 uv;
void main(){
  vec2 p=vec2(gl_VertexID==1 ? 2.0:0.0,gl_VertexID==2 ? 2.0:0.0);
  gl_Position=vec4(2.*p-1.,0.,1.);
  uv=vec2(p.x,1.-p.y);
}`
const fragment=`#version 300 es
precision highp float;
uniform sampler2D paint,paper;
in vec2 uv;
out vec4 outputColor;
vec3 ink(vec2 p){return textureLod(paint,p,0.).rgb;}
float lum(vec3 x){return dot(x,vec3(.24,.66,.10));}
vec3 glow(vec2 p,float level){
  vec3 a=textureLod(paint,p,level).rgb;
  return a*a*smoothstep(.42,.91,lum(a));
}
vec3 film(vec3 c){
  // Shoulder for bright paint, normalized to paper white.
  vec3 base=c*(1.05+.85*c)/(1.+.96*c);
  return mix(base,1.-.19*exp(-4.8*(c-.80)),smoothstep(.68,1.,c));
}
void main(){
  vec2 sz=vec2(textureSize(paint,0));
  vec2 stepUV=vec2(sz.y/720.)/sz;
  vec2 v=uv*sz/256.;
  vec3 grain=texture(paper,v).rgb-.5;
  vec3 pulp=texture(paper,v*vec2(.35,.445)).rgb-.5;
  vec3 mark=texture(paper,v*vec2(.085,.15)).rgb-.5;
  vec2 offset=grain.xy*.19+pulp.xy*.67+mark.xy*1.36;
  vec2 u=uv+stepUV*offset;
  vec3 center=ink(u);
  vec2 d=stepUV*1.12;
  vec3 near=(ink(u+vec2(d.x,0.))+ink(u-vec2(d.x,0.))+ink(u+vec2(0,d.y))+ink(u-vec2(0,d.y)))*.25;
  float edge=clamp(lum(near-center),0.,.52);
  vec3 color=mix(center,near,.09);
  color*=1.-.67*edge;
  // Blend the bloom in approximately linear light, then encode for display.
  vec3 light=glow(u,3.)*.108+glow(u,4.6)*.102+glow(u,6.)*.08;
  // Keep the cool spill of the moon and the gold spill of fire distinct.
  vec3 tint=mix(vec3(1.,.76,.47),vec3(.64,.9,1.),smoothstep(-.012,.028,light.b-light.r));
  color=film(color*color+light*tint*(1.-smoothstep(.44,1.,lum(color))*.68));
  color=sqrt(max(color,vec3(.0)));
  float l=lum(color);
  color*=.94+.115*smoothstep(.16,.78,l);
  color=mix(vec3(lum(color)),color,1.13);
  vec2 delta=uv*2.-1.;
  float vignette=smoothstep(.33,1.92,dot(delta,delta));
  color*=1.-vignette*vec3(.43,.37,.31);
  color+=vec3(.009,.014,.029)*(1.-lum(color));
  // Roll the brightest paper tones off before adding the fine grain.
  vec3 high=max(color-.9,vec3(0.));
  color+=high/(1.+3.*high)-high;
  float paintDepth=.44+.56*smoothstep(.0,.28,lum(color));
  color+=paintDepth*(grain.z*.031+pulp.z*.024+mark.z*.021);
  outputColor=vec4(color,1.);
}`

// Nothing from a lost context may be reused, including uniforms or texture state.
function compile(gl){
  const prog=gl.createProgram()
  for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const sh=gl.createShader(type)
    gl.shaderSource(sh,source)
    gl.compileShader(sh)
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh))
    gl.attachShader(prog,sh)
    gl.deleteShader(sh)
  }
  gl.linkProgram(prog)
  if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog))
  gl.useProgram(prog)
  const T=gl.TEXTURE_2D
  gl.activeTexture(gl.TEXTURE1)
  gl.bindTexture(T,gl.createTexture())
  const rand=random(5610134)
  gl.texImage2D(T,0,gl.RGBA,256,256,0,gl.RGBA,gl.UNSIGNED_BYTE,Uint8Array.from({length:256*256*4},()=>rand(0,256)))
  gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  gl.uniform1i(gl.getUniformLocation(prog,'paper'),1)
  gl.activeTexture(gl.TEXTURE0)
  gl.bindTexture(T,gl.createTexture())
  gl.uniform1i(gl.getUniformLocation(prog,'paint'),0)
  gl.texParameteri(T,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
  gl.texParameteri(T,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
  gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(T,gl.TEXTURE_MAX_LEVEL,6)
  let w=0,h=0
  return src=>{
    const resized=w!==src.width||h!==src.height
    if(resized){
      w=src.width;h=src.height
      gl.viewport(0,0,w,h)
      gl.texImage2D(T,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null)
    }
    gl.texSubImage2D(T,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,src)
    gl.generateMipmap(T)
    gl.drawArrays(gl.TRIANGLES,0,3)
    if(resized&&!gl.isContextLost()&&gl.getError()!==gl.NO_ERROR)throw Error('Paint texture unavailable')
  }
}

export function finishPass(screen,src,{fixed,redraw}){
  if(src===screen)return {draw(){},suspended:false}
  let gl,paint,recovering=false,timer
  function fallback(){
    // A canvas that has already created a GL context cannot become a 2D canvas.
    if(gl){
      screen.removeEventListener('webglcontextlost',lost)
      screen.removeEventListener('webglcontextrestored',restored)
      const fresh=screen.cloneNode(false)
      screen.replaceWith(fresh)
      screen=fresh
      gl=null
    }
    const ctx=screen.getContext('2d',{alpha:false})
    paint=image=>ctx.drawImage(image,0,0)
  }
  function draw(){
    if(recovering||gl?.isContextLost())return
    try{paint(src)}
    catch{fallback();paint(src)}
  }
  function lost(event){
    event.preventDefault()
    recovering=true
    // Show the last complete 2D frame in place during recovery, even on resize.
    src.className='standin'
    src.setAttribute('aria-hidden','true')
    screen.after(src)
    timer=setTimeout(()=>recover(false),2400)
  }
  function restored(){recover(true)}
  function recover(rebuild){
    if(!recovering)return
    clearTimeout(timer)
    if(rebuild){
      try{paint=compile(gl)}catch{fallback()}
    }else fallback()
    recovering=false
    redraw()
    src.remove()
  }
  try{
    gl=screen.getContext('webgl2',{alpha:false,antialias:false,depth:false,preserveDrawingBuffer:fixed})
    if(gl){
      paint=compile(gl)
      screen.addEventListener('webglcontextlost',lost)
      screen.addEventListener('webglcontextrestored',restored)
    }else fallback()
  }catch{fallback()}
  return {draw,get suspended(){return recovering||!!gl?.isContextLost()}}
}
