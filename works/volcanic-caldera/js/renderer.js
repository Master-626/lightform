import {crater, landscape, lake} from './landscape.js';
import * as scene from './scene.js';
import * as effects from './effects.js';
import * as post from './post.js';

export async function renderer(canvas) {
  const gl = canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'});
  if(!gl) throw new Error('This scene requires WebGL2. Enable hardware acceleration and reload.');
  const hdr=!!gl.getExtension('EXT_color_buffer_float');
  const target=gl.TEXTURE_2D;
  const units={drift:0,basalt:1,crust:2,ash:3,heightMap:4,source:5,layer:6};
  function bind(unit,tex,kind=target) {
    gl.activeTexture(gl.TEXTURE0+unit);
    gl.bindTexture(kind,tex);
  }
  async function load(name) {
    const binary=name==='ash';
    const response=await fetch('assets/'+name+(binary?'.bin':'.png'));
    if(!response.ok) throw new Error('Unable to load '+name);
    const data=binary ? new Uint8Array(await response.arrayBuffer()) :
      await createImageBitmap(await response.blob(),{colorSpaceConversion:'none'});
    const kind=binary ? gl.TEXTURE_3D : target;
    bind(units[name],gl.createTexture(),kind);
    if(binary) gl.texImage3D(kind,0,gl.R8,96,96,96,0,gl.RED,gl.UNSIGNED_BYTE,data);
    else {
      gl.texImage2D(kind,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,data);
      data.close();
    }
    gl.generateMipmap(kind);
    gl.texParameteri(kind,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  }
  const loading=Promise.all(['drift','basalt','crust','ash'].map(load));
  function program(vert,frag) {
    const handle=gl.createProgram();
    for(const [stage,code] of [[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]]) {
      const shader=gl.createShader(stage);
      gl.shaderSource(shader,scene.common+code);
      gl.compileShader(shader);
      gl.attachShader(handle,shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
    }
    gl.linkProgram(handle);
    if(!gl.getProgramParameter(handle,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(handle));
    gl.useProgram(handle);
    const loc={};
    for(let i=0;i<gl.getProgramParameter(handle,gl.ACTIVE_UNIFORMS);i++) {
      const {name}=gl.getActiveUniform(handle,i);
      loc[name]=gl.getUniformLocation(handle,name);
      if(name in units) gl.uniform1i(loc[name],units[name]);
    }
    return values=>{
      gl.useProgram(handle);
      for(const name in values) {
        if(!loc[name]) continue;
        const v=values[name];
        if(typeof v==='number') gl.uniform1f(loc[name],v);
        else if(v.length===2) gl.uniform2fv(loc[name],v);
        else gl.uniform3fv(loc[name],v);
      }
      return loc;
    };
  }
  function mesh(data,sizes,idx=null,instanced=false) {
    const vao=gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
    const stride=sizes.reduce((a,b)=>a+b);
    let offset=0;
    sizes.forEach((size,i)=>{
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i,size,gl.FLOAT,false,stride*4,offset);
      if(instanced) gl.vertexAttribDivisor(i,1);
      offset+=4*size;
    });
    if(idx) {
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,idx,gl.STATIC_DRAW);
    }
    gl.bindVertexArray(null);
    return ()=>{
      gl.bindVertexArray(vao);
      if(instanced) gl.drawArraysInstanced(gl.TRIANGLES,0,6,data.length/stride);
      else if(idx) gl.drawElements(gl.TRIANGLES,idx.length,gl.UNSIGNED_SHORT,0);
      else gl.drawArrays(gl.TRIANGLES,0,data.length/stride);
      gl.bindVertexArray(null);
    };
  }
  function texture(w,h,depth,useHDR) {
    const tex=gl.createTexture();
    bind(7,tex);
    gl.texStorage2D(target,1,depth?gl.DEPTH_COMPONENT24:(useHDR&&hdr?gl.RGBA16F:gl.RGBA8),w,h);
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,depth?gl.NEAREST:gl.LINEAR);
    gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,depth?gl.NEAREST:gl.LINEAR);
    gl.texParameteri(target,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    return tex;
  }
  function buffer(w,h,useHDR=true,depth=false,onlyDepth=false) {
    const fb=gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    const tex=onlyDepth?null:texture(w,h,false,useHDR);
    if(tex) gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,target,tex,0);
    else {
      gl.drawBuffers([gl.NONE]);
      gl.readBuffer(gl.NONE);
    }
    const z=depth?texture(w,h,true):null;
    if(z) gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,target,z,0);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)
      throw new Error('Framebuffer unavailable.');
    return {w,h,tex,z,fb};
  }
  const set=buf=>{
    gl.bindFramebuffer(gl.FRAMEBUFFER,buf?.fb||null);
    gl.viewport(0,0,buf?.w||canvas.width,buf?.h||canvas.height);
  };
  const {rocks,streams,clearance}=landscape(), {points,indices}=lake();
  const stone=mesh(rocks,[3,2]), ocean=mesh(points,[2],indices), falls=mesh(streams,[3,2]);
  const plan=program(scene.planView,scene.depthOnly), sky=program(scene.screen,scene.sky);
  const cliff=program(scene.solid,scene.cliff), lava=program(scene.water,scene.melt);
  const relight=program(scene.screen,scene.relight);
  const spill=program(scene.solid,scene.waterfall);
  const pyramid=program(scene.screen,post.pyramid), develop=program(scene.screen,post.develop);
  const finish=program(scene.screen,post.finish);
  const jets=mesh(effects.fountain(),[2,3]);
  const liquid=program(effects.jetVertex,effects.jet);
  const plume=program(scene.screen,effects.ashColumn);
  const steam=program(effects.particleVertex,effects.steam);
  const discharge=program(effects.arcVertex,effects.arcFrag);
  const leaders=mesh(effects.leaders(),[3,3,2],null,true);
  const hot=program(effects.particleVertex,effects.spark);
  const {smoke,sparks}=effects.particles();
  const mists=mesh(smoke,[3,2,4],null,true);
  const fire=mesh(sparks,[3,2,4],null,true);
  const top=buffer(1024,1024,false,true,true);
  set(top);
  plan({});
  gl.enable(gl.DEPTH_TEST);
  gl.clear(gl.DEPTH_BUFFER_BIT);
  stone();
  bind(4,top.z);
  await loading;

  let main,terrain,pose,ldr,levels=[],ups=[];
  function resize(w,h) {
    if(main?.w===w && main?.h===h) return;
    for(const b of [main,terrain,ldr,...levels,...ups]) {
      if(!b) continue;
      gl.deleteFramebuffer(b.fb);
      gl.deleteTexture(b.tex);
      gl.deleteTexture(b.z);
    }
    canvas.width=w; canvas.height=h;
    main=buffer(w,h,true,true);
    terrain=buffer(w,h,true,true);
    pose=null;
    ldr=buffer(w,h,false);
    levels=[]; ups=[];
    for(let i=0;i<5;i++) {
      w=Math.max(1,w>>1); h=Math.max(1,h>>1);
      levels.push(buffer(w,h));
      if(i<4) ups.push(buffer(w,h));
    }
  }
  const triangle=()=>gl.drawArrays(gl.TRIANGLES,0,3);
  function render(frame) {
    const u={steps:40,viewport:main.h,...frame,cone:crater,scaleHDR:hdr?1:1/8};
    gl.enable(gl.DEPTH_TEST);
    const camera=[...u.eye,...u.forward,...u.lens,u.night,u.haze,u.surge];
    if(!pose || camera.some((v,i)=>v!==pose[i])) {
      pose=camera;
      set(terrain);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      cliff(u); stone();
    }
    set(main);
    gl.depthFunc(gl.ALWAYS);
    bind(5,terrain.tex);
    bind(6,terrain.z);
    relight(u); triangle();
    gl.depthFunc(gl.LESS);
    lava(u); ocean();
    spill(u); falls();
    liquid(u); jets();
    gl.depthFunc(gl.LEQUAL);
    sky(u); triangle();
    gl.depthFunc(gl.LESS);
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    plume(u); triangle();
    steam(u); mists();
    gl.blendFunc(gl.ONE,gl.ONE);
    if(u.night>.82) {discharge(u); leaders();}
    hot(u); fire();
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.disable(gl.DEPTH_TEST);
    let src=main;
    function blur(dest,i,stage) {
      set(dest);
      bind(5,src.tex);
      bind(6,stage===2?levels[i].tex:null);
      const zoom=stage===2 ? .8:1.15;
      const loc=pyramid({scaleHDR:u.scaleHDR,texel:[zoom/src.w,zoom/src.h]});
      gl.uniform1i(loc.stage,stage);
      triangle();
      src=dest;
    }
    levels.forEach((dest,i)=>blur(dest,i,i?1:0));
    for(let i=ups.length-1;i>=0;i--) blur(ups[i],i,2);
    set(ldr);
    bind(5,main.tex);
    bind(6,src.tex);
    develop(u); triangle();
    set(null);
    bind(5,ldr.tex);
    finish({time:u.time,texel:[1/main.w,1/main.h]});
    triangle();
  }
  return {resize,render,clearance};
}
