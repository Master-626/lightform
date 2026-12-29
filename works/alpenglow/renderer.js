import { lightAt } from './light.js';
import { Terrain, snowSources, boundRanges, drawRanges } from './terrain.js';

async function get(path) {
  const r = await fetch(path);
  if (!r.ok) throw new Error('Could not load ' + path);
  return r;
}

async function loadData() {
  const r = await get('assets/relief.gz');
  // Some static hosts decode .gz as an HTTP content encoding themselves.
  let data = await r.arrayBuffer();
  if (new DataView(data).getUint16(0)===0x1f8b) {
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));
    data = await new Response(stream).arrayBuffer();
  }
  if(data.byteLength!==3*(2049**2+1025**2)) throw new Error('Incomplete terrain data.');
  const near = new Terrain(data,0,false);
  return [near,new Terrain(data,near.end,true)];
}

const source = async name => (await get('shaders/'+name)).text();
const bytes = async name => new Uint8Array(await (await get('assets/'+name+'.bin')).arrayBuffer());

export async function createRenderer(canvas) {
  const gl=canvas.getContext('webgl2',{antialias:false, alpha:false, powerPreference:'high-performance'});
  if (!gl) throw new Error('This view requires WebGL 2.');
  const hdr=!!gl.getExtension('EXT_color_buffer_float');
  const half=hdr ? gl.RGBA16F : gl.RGBA8;
  const type=hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
  const [common,full,grainData,vaporData]=await Promise.all([
    source('common.glsl'),source('full.vert'),bytes('grain'),bytes('vapor')
  ]);
  function shader(kind,src) {
    const s=gl.createShader(kind);
    gl.shaderSource(s,'#version 300 es\n'+(hdr?'':'#define LDR\n')+common+'\n'+src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  async function program(name,custom=false) {
    const [vert,frag]=await Promise.all([custom?source(name+'.vert'):full,source(name+'.frag')]);
    const p=gl.createProgram();
    for(const s of [shader(gl.VERTEX_SHADER,vert),shader(gl.FRAGMENT_SHADER,frag)]) {
      gl.attachShader(p,s);
      gl.deleteShader(s);
    }
    gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS)) throw new Error(name+' '+gl.getProgramInfoLog(p));
    const uniforms=[];
    for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++) {
      const u=gl.getActiveUniform(p,i);
      uniforms.push({name:u.name,type:u.type,loc:gl.getUniformLocation(p,u.name)});
    }
    return (args)=>{
      gl.useProgram(p);
      let unit=0;
      for(const {name,type,loc} of uniforms) {
        const value=args[name];
        if(value===undefined) throw new Error('Missing uniform '+name);
        switch(type) {
          case gl.SAMPLER_2D: case gl.SAMPLER_3D:
            gl.activeTexture(gl.TEXTURE0+unit);
            gl.bindTexture(type===gl.SAMPLER_2D?gl.TEXTURE_2D:gl.TEXTURE_3D,value);
            gl.uniform1i(loc,unit++);
            break;
          case gl.FLOAT_MAT3: gl.uniformMatrix3fv(loc,false,value);break;
          case gl.FLOAT_VEC2: gl.uniform2fv(loc,value);break;
          case gl.FLOAT_VEC3: gl.uniform3fv(loc,value);break;
          case gl.FLOAT_VEC4: gl.uniform4fv(loc,value);break;
          case gl.INT: gl.uniform1i(loc,value);break;
          default: gl.uniform1f(loc,value);
        }
      }
    };
  }
  const [fields,terrain,sky,compose,film,mist,drift,down,resolve,flight]=await Promise.all([
    loadData(),program('terrain',true),program('sky'),program('compose'),program('film'),program('mist'),program('drift',true),program('down'),program('resolve'),program('flight',true)
  ]);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
  function tex(w,h,internal,format,storage,pixels=null,mip=false,repeat=false,nearest=false) {
    const t=gl.createTexture();
    const target=gl.TEXTURE_2D;
    gl.bindTexture(target,t);
    gl.texImage2D(target,0,internal,w,h,0,format,storage,pixels);
    const filter=nearest ? gl.NEAREST:gl.LINEAR;
    gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,filter);
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,mip?gl.LINEAR_MIPMAP_LINEAR:filter);
    for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])
      gl.texParameteri(target,axis,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE);
    if(mip) gl.generateMipmap(target);
    return t;
  }
  const grain=tex(512,512,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,grainData,true,true);
  const vapor=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_3D,vapor);
  gl.texImage3D(gl.TEXTURE_3D,0,gl.RG8,96,96,96,0,gl.RG,gl.UNSIGNED_BYTE,vaporData);
  gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_3D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);

  const layers=fields.map(f=>{
    const n=f.n;
    const vao=gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,f.height,gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0,1,gl.FLOAT,false,0,0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
    gl.bindVertexArray(null);
    return {n,spacing:f.step,vao,
      relief:tex(n,n,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,f.surface,true),
      shadow:tex(n,n,gl.R16F,gl.RED,gl.FLOAT),
      visibility:tex(n,n,gl.R8,gl.RED,gl.UNSIGNED_BYTE),
    };
  });
  const parcels=snowSources(fields[0]);
  const snow=gl.createVertexArray();
  gl.bindVertexArray(snow);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,parcels,gl.STATIC_DRAW);
  for(let i=0;i<2;i++) {
    gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,i*16);
    gl.enableVertexAttribArray(i);
    gl.vertexAttribDivisor(i,1);
  }
  gl.bindVertexArray(null);
  let lastSlope,lastError;
  function updateSun(slope) {
    if(slope===lastSlope) return;
    lastSlope=slope;
    fields[1].sunlight(slope);
    fields[0].sunlight(slope,fields[1]);
    for(let i=0;i<2;i++) {
      const {n,light,ceiling}=fields[i];
      gl.bindTexture(gl.TEXTURE_2D,layers[i].shadow);
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,n,n,gl.RED,gl.FLOAT,ceiling);
      gl.bindTexture(gl.TEXTURE_2D,layers[i].visibility);
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,n,n,gl.RED,gl.UNSIGNED_BYTE,light);
    }
  }
  function tessellate(error) {
    if(lastError===error) return;
    lastError=error;
    layers.forEach((l,i)=>{
      const indices=fields[i].mesh(i?error*9:error);
      l.ranges=boundRanges(indices,fields[i]);
      gl.bindVertexArray(l.vao);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
      gl.bindVertexArray(null);
    });
  }
  const targets=[];
  function buffer(w,h,depth=false) {
    const fb=gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    const color=tex(w,h,half,gl.RGBA,type);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,color,0);
    if(depth) {
      depth=tex(w,h,gl.DEPTH_COMPONENT24,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null,false,false,true);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depth,0);
    }
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)
      throw new Error('Could not allocate a render target.');
    const b={fb,w,h,color,depth};
    targets.push(b);
    return b;
  }
  let scene,composite,volume,bloom,history,write,previous=null,frame=0;
  const jitterCycle=[[0,0],[-.25,.333],[.25,-.333],[-.375,-.111],
                     [.125,.222],[-.125,-.445],[.375,.111],[.0625,-.222],
                     [-.438,.445],[.3125,.40],[-.19,-.29],[.435,-.08]];
  function resize(w,h) {
    if(scene && w===scene.w && h===scene.h) return;
    for(const target of targets){
      gl.deleteFramebuffer(target.fb);
      gl.deleteTexture(target.color);
      if(target.depth) gl.deleteTexture(target.depth);
    }
    targets.length=0;
    scene=buffer(w,h,true);
    composite=buffer(w,h);
    history=buffer(w,h);
    write=buffer(w,h);
    previous=null;
    bloom=[2,4,8,16,32].map(s=>buffer(Math.max(1,Math.ceil(w/s)),Math.max(1,Math.ceil(h/s))));
    volume=buffer(Math.ceil(w/2),Math.ceil(h/2));
  }
  function bind(dest) {
    gl.bindFramebuffer(gl.FRAMEBUFFER,dest?.fb??null);
    gl.viewport(0,0,dest?.w??canvas.width,dest?.h??canvas.height);
  }
  function screen(dest,pass,uniforms) {
    bind(dest);
    pass(uniforms);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  function render(camera,settings) {
    const {w,h,error,elevation,exposure,time}=settings;
    resize(w,h);
    tessellate(error);
    const a=elevation*Math.PI/180;
    updateSun(Math.tan(a));
    const sun=[-Math.cos(a),Math.sin(a),0];
    if(settings.cut || !previous) frame=0;
    const offset=jitterCycle[frame%jitterCycle.length];
    const props={...camera,sun,exposure,time,grain,vapor,size:[w,h],
      jitter:[2*offset[0]/w,2*offset[1]/h],
      ...lightAt(elevation)};
    bind(scene);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.depthFunc(gl.LESS);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    for(const layer of layers) {
      terrain({...props,...layer});
      gl.bindVertexArray(layer.vao);
      drawRanges(gl,layer.ranges,camera);
    }
    gl.bindVertexArray(null);
    gl.disable(gl.CULL_FACE);
    flight(props);
    gl.drawArraysInstanced(gl.TRIANGLES,0,54,6);
    gl.depthFunc(gl.LEQUAL);
    screen(scene,sky,props);
    gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    drift({...props,nearShadow:layers[0].shadow});
    gl.bindVertexArray(snow);
    gl.drawArraysInstanced(gl.TRIANGLES,0,3,parcels.length/8);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.disable(gl.DEPTH_TEST);
    screen(volume,mist,{...props,depth:scene.depth,nearShadow:layers[0].shadow,
        farShadow:layers[1].shadow,cloudLine:settings.cloudLine,samples:settings.samples,seed:(frame*.61803399)%1});
    screen(composite,compose,{...props,scene:scene.color,depth:scene.depth,mist:volume.color});
    const old=previous??camera;
    const still=settings.still ? 1 : 0;
    const historyWeight=Math.min(still?1:.8,frame/(frame+1));
    screen(write,resolve,{...props,still,historyWeight,currentMap:composite.color,
      historyMap:history.color,depth:scene.depth,oldBasis:old.basis,oldLens:old.lens,oldEye:old.eye});
    [history,write]=[write,history];
    previous=camera;
    frame++;
    let inputMap=history.color;
    for(let i=0;i<bloom.length;i++){
      screen(bloom[i],down,{inputMap,first:i===0 ? 1:0});
      inputMap=bloom[i].color;
    }
    screen(null,film,{...props,image:history.color,bloom1:bloom[1].color,
      bloom2:bloom[2].color,bloom3:bloom[3].color,bloom4:bloom[4].color});
  }
  function heightAt(x,z){
    return fields[Number(Math.max(Math.abs(x),Math.abs(z))>6144)].sample(x,z);
  }
  return {render,heightAt};
}
