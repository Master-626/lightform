import {volume} from './sky.js';
import {lake, shore, reduce, finish} from './land.js';
import {channels, boltVertex, boltFragment} from './lightning.js';

export const canvas = document.querySelector('#lake-view');
const gl = canvas.getContext('webgl2',{alpha:false, antialias:false, depth:false, preserveDrawingBuffer:true});
if(!gl) {
  document.querySelector('#loading').textContent='WebGL 2 is required to view the storm.';
  throw new Error('WebGL 2 unavailable');
}
const hdr=gl.getExtension('EXT_color_buffer_float');
const fullVertex = `#version 300 es
out vec2 uv;
void main() {
    uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
    gl_Position=vec4(uv*2.-1.,0.,1.);
}`;
function program(source, vert=fullVertex) {
  const id=gl.createProgram();
  for(const [type,text] of [[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,source]]){
    const s=gl.createShader(type);
    gl.shaderSource(s,text);
    gl.compileShader(s);
    gl.attachShader(id,s);
    gl.deleteShader(s);
  }
  gl.linkProgram(id);
  if(!gl.getProgramParameter(id,gl.LINK_STATUS)){
    throw new Error(gl.getAttachedShaders(id).map(s=>gl.getShaderInfoLog(s)).join(' ') + gl.getProgramInfoLog(id));
  }
  const uniforms=[];
  for(let i=0;i<gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS);i++){
    const {name,type}=gl.getActiveUniform(id,i);
    uniforms.push({name,loc:gl.getUniformLocation(id,name),type});
  }
  return {id,uniforms};
}
const skyPass=program(volume);
const strikePass=program(boltFragment,boltVertex);
const shorePass=program(shore);
const lakePass=program(lake);
const blurPass=program(reduce);
const filmPass=program(finish);
function texture(target,wrap){
  const tex = gl.createTexture();
  gl.bindTexture(target,tex);
  gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(target,gl.TEXTURE_WRAP_S,wrap);
  gl.texParameteri(target,gl.TEXTURE_WRAP_T,wrap);
  if(target===gl.TEXTURE_3D)gl.texParameteri(target,gl.TEXTURE_WRAP_R,wrap);
  return tex;
}
async function field(name,w,h,d){
  const response=await fetch('./assets/'+name+'.bin');
  if(!response.ok)throw new Error('Missing field '+name);
  let data=new Uint8Array(await response.arrayBuffer());
  if(name==='cell'){
    const spans=new DataView(data.buffer);
    const dense=new Uint8Array(w*h*d*4);
    for(let i=0;i<data.length;){
      const start=spans.getUint32(i,true)*4;
      const bytes=spans.getUint32(i+4,true)*4;
      i+=8;
      dense.set(data.subarray(i,i+bytes),start);
      i+=bytes;
    }
    data=dense;
  }
  const tex=texture(gl.TEXTURE_3D,name==='cell'?gl.CLAMP_TO_EDGE:gl.REPEAT);
  gl.texImage3D(gl.TEXTURE_3D,0,gl.RGBA8,w,h,d,0,gl.RGBA,gl.UNSIGNED_BYTE,data);
  return tex;
}
async function landscape(name){
  const bitmap=await createImageBitmap(await (await fetch('./assets/'+name+'.png')).blob(),
    {premultiplyAlpha:'none',colorSpaceConversion:'none'});
  const tex=texture(gl.TEXTURE_2D,gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,bitmap);
  bitmap.close();
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  return tex;
}
const [ranges,station,cell,noiseMap]=await Promise.all([
  landscape('ranges'), landscape('station'), field('cell',288,108,180),field('turbulence',96,96,96)
]);
const surfaces=[];
function target(w,h){
  w=Math.max(1,Math.round(w));h=Math.max(1,Math.round(h));
  const tex=texture(gl.TEXTURE_2D,gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D,0,hdr?gl.RGBA16F:gl.RGBA8,w,h,0,gl.RGBA,hdr?gl.HALF_FLOAT:gl.UNSIGNED_BYTE,null);
  const fbo=gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
  const result={fbo,tex,w,h};
  surfaces.push(result);
  return result;
}
const vao=gl.createVertexArray();
gl.bindVertexArray(vao);
const lightning=gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER,lightning);
for(const i of [0,1,2]){
  gl.enableVertexAttribArray(i);
  gl.vertexAttribPointer(i,3,gl.FLOAT,false,36,i*12);
  gl.vertexAttribDivisor(i,1);
}
gl.bindVertexArray(null);
let sky,history,light,land,water,bloom;
function setup(w,h,scale,horizon){
  surfaces.forEach(s=>{ gl.deleteTexture(s.tex);gl.deleteFramebuffer(s.fbo); });
  surfaces.length=0;
  const hSky=Math.round(h*(1-horizon));
  sky=target(w*scale,hSky*scale);
  history=target(sky.w,sky.h);
  light=target(w,hSky);
  land=target(w,hSky);
  water=target(w,h);
  bloom=Array.from({length:5},(_,i)=>target(w/(2<<i),h/(2<<i)));
}
const common={cell, noiseMap,ranges,station};
function draw(pass,buffer,values,vertices=0){
  gl.bindFramebuffer(gl.FRAMEBUFFER,buffer?.fbo||null);
  gl.viewport(0,0,buffer?.w||canvas.width,buffer?.h||canvas.height);
  gl.useProgram(pass.id);
  let unit=0;
  for(const {name,type,loc} of pass.uniforms){
    const v=values[name]??common[name];
    if(type===gl.SAMPLER_2D||type===gl.SAMPLER_3D){
      gl.activeTexture(gl.TEXTURE0+unit);
      gl.bindTexture(type===gl.SAMPLER_2D?gl.TEXTURE_2D:gl.TEXTURE_3D,v);
      gl.uniform1i(loc,unit++);
    }else if(type===gl.FLOAT)gl.uniform1f(loc,v);
    else if(type===gl.FLOAT_VEC2)gl.uniform2fv(loc,v);
    else if(type===gl.FLOAT_VEC3)gl.uniform3fv(loc,v);
    else if(type===gl.FLOAT_VEC4)gl.uniform4fv(loc,v);
  }
  if(vertices){
    gl.bindVertexArray(vao);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE,gl.ONE);
    gl.drawArraysInstanced(gl.TRIANGLES,0,6,vertices);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }else gl.drawArrays(gl.TRIANGLES,0,3);
}
// Budgets separate postprocessing resolution, volume resolution and march length.
export const budgets=[
  {pixels:470000,volume:354,steps:36},
  {pixels:840000,volume:480,steps:44},
  {pixels:1270000,volume:660,steps:57},
  {pixels:1800000,volume:865,steps:68},
  {pixels:2180000,volume:1112,steps:84},
  {pixels:2830000,volume:1550,steps:103},
  {pixels:3950000,volume:2400,steps:138}
];
let lastBudget,lastView='',frame=0,lastFlash=0,lastSheet=0,channelID=-1,count;
export function render(preset, camera, event, seconds, tier, still=false){
  const budget=budgets[tier];
  const {solar}=preset;
  const {yaw,lens,horizon,eye}=camera;
  const {discharge,seed,secondary}=event;
  const ratio=Math.min(2,Math.max(1,devicePixelRatio),Math.sqrt(budget.pixels/(innerWidth*innerHeight)));
  const w=Math.round(innerWidth*ratio),h=Math.round(innerHeight*ratio);
  if(canvas.width!==w||canvas.height!==h||lastBudget!==budget){
    canvas.width=w;
    canvas.height=h;
    // Use a fixed allocation per preset even while dragging the lens up and down.
    setup(w,h,Math.min(1,budget.volume/Math.sqrt(w*h*16/9)),preset.horizon);
    lastBudget=budget;
    lastView='';
  }
  const view=[yaw,lens,horizon,w/h];
  const transform=[...eye,...view,preset.name].join();
  const stable=transform===lastView && !still;
  const change=Math.abs(lastFlash-discharge[2])+Math.abs(lastSheet-discharge[3]);
  const blend=stable ? .62*Math.max(0,1-6*change) : 0;
  lastFlash=discharge[2]; lastSheet=discharge[3]; lastView=transform;
  [sky,history]=[history,sky];
  Object.assign(common,preset,event,{solar:solar.map(v=>v/Math.hypot(...solar)),t:seconds+preset.offset,
    view,eye,skyMap:sky.tex,lightMap:light.tex});
  draw(skyPass,sky,{steps:budget.steps,jitter:stable?(++frame*.618034)%1:0,prior:history.tex,blend});
  gl.bindFramebuffer(gl.FRAMEBUFFER,light.fbo);
  gl.clear(gl.COLOR_BUFFER_BIT);
  if(discharge[2]>.008){
    const key=seed+':'+secondary[0];
    if(channelID!==key){
      channelID=key;
      const first=channels(seed,discharge[0],discharge[1]);
      const next=secondary[0]!==0 ? channels(seed+54,secondary[0],discharge[1],1) : [];
      const path=new Float32Array(first.length+next.length);
      path.set(first);
      path.set(next,first.length);
      count=path.length/9;
      gl.bindBuffer(gl.ARRAY_BUFFER,lightning);
      gl.bufferData(gl.ARRAY_BUFFER,path,gl.STATIC_DRAW);
    }
    draw(strikePass,light,{size:[light.w,light.h]},count);
  }
  draw(shorePass,land,{});
  draw(lakePass,water,{sceneMap:land.tex});
  let prev=water;
  for(const buf of bloom){
    draw(blurPass,buf,{sceneMap:prev.tex,delta:[.73/prev.w,.73/prev.h],first:+(prev===water)});
    prev=buf;
  }
  draw(filmPass,null,{sceneMap:water.tex,...Object.fromEntries(bloom.map(({tex},i)=>['b'+i,tex]))});
}
