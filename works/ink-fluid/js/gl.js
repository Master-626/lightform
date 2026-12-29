// Full-screen triangle passes. Coordinates in all intermediate textures run
// from top left to bottom right. Only the presentation pass flips the y axis.
export function device(canvas) {
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:true});
  if(!gl || !gl.getExtension('EXT_color_buffer_float')) throw new Error('This piece needs WebGL 2 with floating-point render targets.');
  const names={rgba:[gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE], r:[gl.R16F,gl.RED,gl.HALF_FLOAT],rg:[gl.RG16F,gl.RG,gl.HALF_FLOAT],ink:[gl.RGBA16F,gl.RGBA,gl.HALF_FLOAT]};
  function texture(w,h,fmt='rgba',source=null,repeat=false,premultiply=false){
    const t=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,t);
    for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);
    for(const p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,gl.LINEAR);
    const [layout,channels,type]=names[fmt];
    if(premultiply)gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
    gl.texImage2D(gl.TEXTURE_2D,0,layout,w,h,0,channels,type,source);
    if(premultiply)gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
    return {t,w,h,free:()=>gl.deleteTexture(t)};
  }
  function target(w,h,...formats) {
    const fb=gl.createFramebuffer(), textures=[];
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    for(const fmt of formats){
      const tex=texture(w,h,fmt);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+textures.length,gl.TEXTURE_2D,tex.t,0);
      textures.push(tex);
    }
    gl.drawBuffers(textures.map((_,i)=>gl.COLOR_ATTACHMENT0+i));
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw new Error('The graphics device could not allocate the paper.');
    function clear(){
      gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
      gl.clearColor(0,0,0,0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    return {w,h,fb,textures,t:textures[0].t,clear,free(){
      textures.forEach(t=>t.free());gl.deleteFramebuffer(fb);
    }};
  }
  function pair(...args) {
    const a=target(...args),b=target(...args);
    return {src:a,dst:b,swap(){[this.src,this.dst]=[this.dst,this.src]},clear(){a.clear();b.clear()},free(){a.free();b.free()}};
  }
  function compile(type,code) {
    const s=gl.createShader(type);
    gl.shaderSource(s,code);
    gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  const vert=compile(gl.VERTEX_SHADER,`#version 300 es
  out vec2 v;
  void main(){
    v=vec2(gl_VertexID==1 ? 2. : 0., gl_VertexID==2 ? 2. : 0.);
    gl_Position=vec4(v*2.-1.,0.,1.);
  }`);
  function pass(fragment,outputs=1){
    const p=gl.createProgram();
    const frag=compile(gl.FRAGMENT_SHADER,`#version 300 es
    precision highp float;
    precision highp sampler2D;
    in vec2 v;
    layout(location=0) out vec4 color;
    ${outputs>1?'layout(location=1) out vec4 stain;':''}
    `+fragment);
    gl.attachShader(p,vert);gl.attachShader(p,frag);
    gl.linkProgram(p);
    gl.deleteShader(frag);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p));
    const locs=new Map();
    return (out,values={})=>{
      gl.bindFramebuffer(gl.FRAMEBUFFER,out?.fb || null);
      gl.viewport(0,0,out?.w||canvas.width,out?.h||canvas.height);
      gl.useProgram(p);
      let channel=0;
      for(const key in values){
        if(!locs.has(key))locs.set(key,gl.getUniformLocation(p,key));
        const u=locs.get(key), x=values[key];
        if(u===null)continue;
        if(x.t) {
          gl.activeTexture(gl.TEXTURE0+channel);
          gl.bindTexture(gl.TEXTURE_2D,x.t);
          gl.uniform1i(u,channel++);
        }else if(typeof x==='number') gl.uniform1f(u,x);
        else if(x.length===2) gl.uniform2fv(u,x);
        else if(x.length===3) gl.uniform3fv(u,x);
        else gl.uniform4fv(u,x);
      }
      gl.drawArrays(gl.TRIANGLES,0,3);
    };
  }
  return {texture,target,pair,pass,gl};
}
