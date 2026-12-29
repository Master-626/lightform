// Full-screen WebGL2 ray caster. All scene radiance stays linear until finish.frag.
const vertex = `#version 300 es
out vec2 uv;
void main(){
    uv=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
    gl_Position=vec4(uv*2.-1.,0.,1.);
}`;

const mapFiles = [
  ['terrain','terrain.jpg'], ['weather','cloud.jpg',true],
  ['lights','lights.png',true], ['detailMap','detail.jpg'],
  ['spaceMap','space.jpg'], ['moonMap','moon.jpg']
];

// Use a reversible shoulder and more codes for the low end on RGBA8
// framebuffers. Keep all lighting and bloom arithmetic in linear light.
const floatIO = `
vec3 unpackLight(vec3 rgb){return rgb;}
vec3 packLight(vec3 rgb){return rgb;}`;
const byteIO = `
vec3 unpackLight(vec3 rgb){
  vec3 c=rgb*rgb;
  return c/max(1.-c,vec3(.004));
}
vec3 packLight(vec3 rgb){return sqrt(rgb/(1.+rgb));}`;

// Tabulate column lengths, in planet radii, over solar zenith and sqrt(altitude).
// The horizon is clamped during integration. The finite disk visibility is
// applied separately in the fragment shader to avoid hard shadow stairs.
function columns(width,height) {
  const data=new Float32Array(width*height*4);
  for(let y=0;y<height;y++){
    const radius=1+.032*((y+.5)/height)**2;
    const horizon=-Math.sqrt(1-1/(radius*radius));
    for(let x=0;x<width;x++){
      const k=4*(y*width+x);
      const proj=radius*Math.max(horizon,(x+.5)*1.3/width-.3);
      const end=Math.sqrt(proj*proj+1.032**2-radius*radius)-proj;
      const steps=64;
      let a=0,b=0,c=0;
      for(let j=0;j<steps;j++){
        const t=end*((j+.5)/steps)**2;
        const h=Math.sqrt(radius*radius+(2*proj+t)*t)-1;
        const ds=end*(2*j+1)/(steps*steps);
        a+=ds*Math.exp(-300*h);
        b+=ds*Math.exp(-1250*h);
        c+=ds*Math.max(0,1-Math.abs(h-.009)/.006);
      }
      data[k]=a; data[k+1]=b; data[k+2]=c;
    }
  }
  return data;
}

async function source(name,signal){
  const r=await fetch('shaders/'+name+'.frag',{signal});
  if(!r.ok)throw Error('Shader unavailable: '+name);
  return r.text();
}

export async function createRenderer(canvas,signal,quality){
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,powerPreference:'high-performance'});
  if(!gl)throw Error('WebGL 2 is required to render this scene.');
  const textureLimit=gl.getParameter(gl.MAX_TEXTURE_SIZE);
  const limit=Math.min(textureLimit,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
  const [maxW,maxH]=gl.getParameter(gl.MAX_VIEWPORT_DIMS);
  const compact=quality==='low' || (quality!=='high' &&
    (innerWidth<=740 || matchMedia('(pointer: coarse)').matches || textureLimit<6144));
  const hdr=gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float');
  const T=gl.TEXTURE_2D, clamp=gl.CLAMP_TO_EDGE, linear=gl.LINEAR;
  const textures=new Set(),programs=[],buffers=new Set();
  let disposed=false;
  function dispose(){
    if(disposed)return;
    disposed=true;
    if(gl.isContextLost())return;
    for(const fb of buffers)gl.deleteFramebuffer(fb);
    for(const t of textures)gl.deleteTexture(t);
    for(const p of programs)gl.deleteProgram(p);
  }
  function checkContext(){
    if(disposed||signal.aborted||gl.isContextLost())throw Error('Renderer stopped.');
  }
  function shader(type,code){
    const s=gl.createShader(type);
    gl.shaderSource(s,code);
    gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){
      const error=gl.getShaderInfoLog(s);
      gl.deleteShader(s);
      throw Error(error);
    }
    return s;
  }
  function program(code){
    const p=gl.createProgram();
    programs.push(p);
    const fragment=code.replace('#include <radiance>',hdr?floatIO:byteIO);
    for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const s=shader(type,src);
      gl.attachShader(p,s);
      gl.deleteShader(s);
    }
    gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
    const uniforms={};
    for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
      const info=gl.getActiveUniform(p,i);
      uniforms[info.name]={type:info.type,loc:gl.getUniformLocation(p,info.name)};
    }
    return {p,uniforms};
  }
  function texture(wrapX=clamp,wrapY=clamp,mips=false){
    const t=gl.createTexture();
    textures.add(t);
    gl.bindTexture(T,t);
    gl.texParameteri(T,gl.TEXTURE_MIN_FILTER,mips?gl.LINEAR_MIPMAP_LINEAR:linear);
    gl.texParameteri(T,gl.TEXTURE_MAG_FILTER,linear);
    gl.texParameteri(T,gl.TEXTURE_WRAP_S,wrapX);
    gl.texParameteri(T,gl.TEXTURE_WRAP_T,wrapY);
    return t;
  }
  async function loadMap([name,file,mono]){
    const small=compact&&name!=='detailMap'&&name!=='moonMap';
    const response=await fetch('assets/'+(small?'compact/':'')+file,{signal});
    if(!response.ok)throw Error('Map unavailable: '+file);
    let bitmap=await createImageBitmap(await response.blob(),{colorSpaceConversion:'none'});
    try{
      const scale=textureLimit/Math.max(bitmap.width,bitmap.height);
      if(scale<1){
        const thumb=await createImageBitmap(bitmap,{
          resizeWidth:Math.max(1,Math.floor(bitmap.width*scale)),
          resizeHeight:Math.max(1,Math.floor(bitmap.height*scale)),
          resizeQuality:'high',colorSpaceConversion:'none'
        });
        bitmap.close(); bitmap=thumb;
      }
      checkContext();
      const tex=texture(gl.REPEAT,name==='detailMap'?gl.REPEAT:clamp,true);
      gl.texImage2D(T,0,mono?gl.R8:gl.RGBA8,mono?gl.RED:gl.RGBA,gl.UNSIGNED_BYTE,bitmap);
      gl.generateMipmap(T);
      return [name,tex];
    }finally{
      bitmap.close();
    }
  }
  let scene,down,finish;
  const maps={};
  try{
    const sources=await Promise.all(['orbit','down','finish'].map(name=>source(name,signal)));
    checkContext();
    [scene,down,finish]=sources.map(program);
    maps.sunlight=texture();
    gl.texImage2D(T,0,gl.RGBA16F,384,128,0,gl.RGBA,gl.FLOAT,columns(384,128));
    // Pair large and small maps. Limit peak decode memory to two images.
    for(let i=0;i<mapFiles.length/2;i++){
      const pair=[mapFiles[i],mapFiles[mapFiles.length-1-i]];
      Object.assign(maps,Object.fromEntries(await Promise.all(pair.map(loadMap))));
      checkContext();
    }
    if(gl.getError()!==gl.NO_ERROR)throw Error('Texture setup failed.');
  }catch(error){
    dispose();
    throw error;
  }
  function target(w,h){
    const tex=texture();
    gl.texImage2D(T,0,hdr?gl.RGBA16F:gl.RGBA8,w,h,0,gl.RGBA,hdr?gl.HALF_FLOAT:gl.UNSIGNED_BYTE,null);
    const fb=gl.createFramebuffer();
    buffers.add(fb);
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,T,tex,0);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Framebuffer setup failed.');
    return {fb,tex,w,h};
  }
  function pass({p,uniforms},dest,values){
    gl.bindFramebuffer(gl.FRAMEBUFFER,dest?.fb||null);
    gl.viewport(0,0,dest?.w||canvas.width,dest?.h||canvas.height);
    gl.useProgram(p);
    let unit=0;
    for(const [key,value] of Object.entries(values)){
      if(!uniforms[key])continue;
      const {loc,type}=uniforms[key];
      if(type===gl.SAMPLER_2D){
        gl.activeTexture(gl.TEXTURE0+unit);
        gl.bindTexture(T,value);
        gl.uniform1i(loc,unit++);
      }else if(type===gl.INT)gl.uniform1i(loc,value);
      else if(type===gl.FLOAT)gl.uniform1f(loc,value);
      else if(type===gl.FLOAT_VEC2)gl.uniform2fv(loc,value);
      else gl.uniform3fv(loc,value);
    }
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  // Keep the presentation canvas stable. Allocate the smaller interaction
  // pyramid once and release both sets on the next true viewport resize.
  const pyramids=new Map();
  function render(width,height,params,active){
    checkContext();
    const fit=Math.min(1,limit/width,limit/height,maxW/width,maxH/height);
    const fullW=Math.max(1,Math.floor(width*fit)),fullH=Math.max(1,Math.floor(height*fit));
    if(canvas.width!==fullW||canvas.height!==fullH){
      for(const levels of pyramids.values())for(const {fb,tex} of levels){
        gl.deleteFramebuffer(fb); buffers.delete(fb);
        gl.deleteTexture(tex); textures.delete(tex);
      }
      pyramids.clear();
      canvas.width=fullW; canvas.height=fullH;
    }
    const ratio=active&&quality==='auto'?Math.min(1,Math.sqrt(1300000/(fullW*fullH))):1;
    const w=Math.max(1,Math.round(fullW*ratio)),h=Math.max(1,Math.round(fullH*ratio));
    let levels=pyramids.get(ratio);
    if(!levels){
      levels=[target(w,h)];
      pyramids.set(ratio,levels);
    }
    pass(scene,levels[0],{...maps,...params,resolution:[w,h]});
    const post={scene:levels[0].tex,bloom:params.bloom,exposure:params.exposure};
    if(params.bloom>0)for(let i=1;i<=6;i++){
      if(!levels[i])levels[i]=target(Math.max(1,w>>i),Math.max(1,h>>i));
      pass(down,levels[i],{source:levels[i-1].tex,threshold:i===1?1:0});
      post['blur'+(i-1)]=levels[i].tex;
    }
    pass(finish,null,post);
  }
  render.dispose=dispose;
  return render;
}
