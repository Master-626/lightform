const $ = id => document.getElementById(id);
const canvas = $('art');
const options = new URLSearchParams(location.search);
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const number = (key, fallback) => {
  const x = Number(options.get(key));
  return options.has(key) && Number.isFinite(x) ? x : fallback;
};
const presets = ['solstice','ember','nocturne'];
const views = {
  studio: [.19, .414, .844, -.03, 1.222],
  portrait: [.816, .595, 1.014, -.045, 1.24],
  side: [-.12, .35, .884, .018, 1.20],
  detail: [0.583, 0.411, 1.65, 0.862, 0.722],
  high: [.08, .69, .81, 0, 1.20],
};
// A closed camera move. The time coordinate is in turns, so captures
// are independent of frame rate or time spent compiling the shaders.
function tourPose(turns){
  const a=turns*2*Math.PI;
  if(innerWidth<.79*innerHeight)return {
    yaw:.78+.127*Math.cos(a),
    pitch:.575+.095*Math.sin(a),
    zoom:.946+.035*Math.cos(a+.31),
    x:-.04, y:1.245,
  };
  return {
    yaw:.091+.206*Math.cos(a),
    pitch:.417+.094*Math.sin(a),
    zoom:.858+.021*Math.cos(a+.62),
    x:-.008, y:1.225+.017*Math.cos(a),
  };
}
const camera = (name) => {
  if(name==='tour')return tourPose(number('time',0));
  const [yaw, pitch, zoom, x, y] = Object.hasOwn(views,name)?views[name]:views.studio;
  return {yaw, pitch, zoom, x, y};
};
const homeView=()=>camera(innerWidth<.79*innerHeight?'portrait':'studio');
let atHome=!['cam','yaw','pitch','zoom','x','y'].some(k=>options.has(k));
let view=atHome?homeView():camera(options.get('cam'));
for(const k in view) view[k] = number(k, view[k]);
view.yaw=clamp(view.yaw,-1.17,1.17);
view.pitch=clamp(view.pitch,.035,1.32);
view.zoom=clamp(view.zoom,.7,2.5);
view.x=clamp(view.x,-2.5,2.5);
view.y=clamp(view.y,.1,3.5);
let touring=false, turn=0, lastTime=0;
const quality=options.get('quality');
let pixelBudget=2350000, motionBudget=430000;
let preset = Math.max(0,presets.indexOf(options.get('preset')));
const seed = number('seed',82)|0;
const limit = 1+3*(clamp(Math.round(number('spp',256)),1,2048)-1);
const samples=()=>Math.floor((pass+2)/3);
const complete=()=>pass%3===1;
let play = true, pass = 0, lowRes = false, dirty = true, redraw = true;
let idleTimer, sync, previous, next, scale=1;
let width=0, height=0, running=false, scheduled=false, pausedLimit=1;
let submitted=null, shown=null, saveQueued=false;
const gl = canvas.getContext('webgl2', {antialias:false,depth:false,alpha:false,stencil:false,preserveDrawingBuffer:true});
const sliders = [...document.querySelectorAll('#panel input')];
const value = id => Number($(id).value);
const inputs = new Map(sliders.map(el => [el.id,el]));
const buttons = [...document.querySelectorAll('[data-preset]')];
const file = async path => {
  const response = await fetch(path);
  if(!response.ok) throw new Error('Missing file '+path);
  return response;
};
const source = async path => (await file('shaders/'+path)).text();
const image = async name => createImageBitmap(await (await file('assets/'+name)).blob(),{colorSpaceConversion:'none',premultiplyAlpha:'none'});
const vertex = `#version 300 es
void main(){
  vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(2.*p-1.,0.,1.);
}`;

function program(fragment){
  const program = gl.createProgram();
  for(const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const shader = gl.createShader(type);
    gl.shaderSource(shader,src);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader, gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(program));
  const locations = new Map();
  const uniform = name => {
    if(!locations.has(name))locations.set(name, gl.getUniformLocation(program,'u'+name));
    return locations.get(name);
  };
  return {
    use:()=>gl.useProgram(program),
    int:(name,x)=>gl.uniform1i(uniform(name),x),
    float:(name,x)=>gl.uniform1f(uniform(name),x),
    vec2:(name,x,y)=>gl.uniform2f(uniform(name),x,y),
    vec3:(name,...a)=>gl.uniform3fv(uniform(name),a),
    array:(name,x,n)=>gl['uniform'+n+'fv'](uniform(name),x),
  };
}

function bind(unit,texture){
  gl.activeTexture(gl.TEXTURE0+unit);
  gl.bindTexture(gl.TEXTURE_2D,texture);
}
function texture(unit, img, repeat=false){
  const tex=gl.createTexture();
  bind(unit,tex);
  const mode=repeat?gl.REPEAT:gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,mode);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,mode);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  if(img){
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,img);
    gl.generateMipmap(gl.TEXTURE_2D);
    img.close?.();
  }
  return tex;
}
// A cutout in front of the windows. Rasterize the branches once, then
// sample different mip levels for the sharp and diffuse parts of the shadow.
function windowCutout(){
  const mask=document.createElement('canvas');
  mask.width=1024;
  mask.height=768;
  const c=mask.getContext('2d',{alpha:false});
  c.fillStyle='white';
  c.fillRect(0,0,mask.width,mask.height);
  c.setTransform(1024/12,0,0,-1024/12,512,512);
  c.fillStyle='black';
  let state=139;
  function random(){
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return state/4294967296;
  }
  function branch(x,y,angle,len,bend,scale,count){
    c.save();
    c.translate(x,y);
    c.rotate(angle);
    c.beginPath();
    c.moveTo(0,0);
    c.quadraticCurveTo(len*.53,bend,len,0);
    c.lineWidth=.038*scale;
    c.stroke();
    for(let i=0;i<count;i++){
      const t=(i+.6*random())/count;
      const size=scale*(.6+.53*random())*(1.-.32*t);
      const side=i%2?1:-1;
      c.save();
      c.translate(t*len,2*t*(1-t)*bend);
      c.rotate(Math.atan(2*(1-2*t)*bend/len)+side*(.25+random()*1.08));
      c.scale(size,side*size*(.56+.68*random()));
      c.beginPath();
      c.moveTo(0,0);
      c.bezierCurveTo(.31,.31,.53,.19,.91,-.11);
      c.bezierCurveTo(.55,-.035,.33,-.26,0,0);
      c.fill();
      c.restore();
    }
    c.restore();
  }
  branch(5.6,3.4,3.65,3.7,.26,1.13,11);
  branch(4.7,2.8,4.13,2.41,-.16,1.17,9);
  branch(3.8,2.3,3.72,2.15,-.26,.91,8);
  branch(4.3,1.83,3.72,2.04,-.26,.84,7);
  branch(5.7,1.07,3.36,1.95,.21,.94,7);
  branch(-5.8,1.55,-.57,3.32,-.36,1.17,10);
  branch(-5.2,1.05,-1.12,2.3,.21,1.38,8);
  return mask;
}
function target(w,h,mips=true){
  const tex=texture(0);
  // Both history targets can be displayed. Bloom only reads through level 5.
  const levels=mips?Math.min(6,Math.floor(Math.log2(Math.max(w,h)))+1):1;
  gl.texStorage2D(gl.TEXTURE_2D,levels,gl.RGBA16F,w,h);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAX_LEVEL,levels-1);
  const fbo=gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw new Error('Floating-point target unavailable');
  return {w,h,tex,fbo};
}
function dispose(t){
  if(t){gl.deleteFramebuffer(t.fbo); gl.deleteTexture(t.tex);}
}
function wake(){
  if(!running || scheduled)return;
  scheduled=true;
  requestAnimationFrame(tick);
}
function invalidate(){
  // A fence from the previous view may still be outstanding. It can release
  // the GPU queue, but must never certify a frame for the new view.
  shown=submitted=null;
  redraw=true;
  wake();
}
function reset(){
  dirty=true;
  // A paused edit gets a short lens and spectrum preview, then sleeps again.
  if(!play)pausedLimit=Math.min(limit,10);
  invalidate();
}
function tour(on){
  if(touring===on)return;
  touring=on;
  lastTime=0;
  clearTimeout(idleTimer);
  lowRes=on;
  if(on){play=true;atHome=false;}
  $('tour').setAttribute('aria-pressed',String(on));
  $('tour').title=(on?'Stop orbit':'Auto orbit')+' (O)';
  updateToggle();
  reset();
}
function moving(){
  tour(false);
  lowRes=true;reset();
  clearTimeout(idleTimer);
  idleTimer=setTimeout(()=>{lowRes=false;reset();},180);
}
function bufferSize(){
  const w=Math.max(1,innerWidth), h=Math.max(1,innerHeight);
  const dpr=Math.min(2,window.devicePixelRatio,Math.sqrt(4200000/(w*h)));
  return [Math.max(1,Math.round(w*dpr)),Math.max(1,Math.round(h*dpr))];
}
function resize(){
  const [x,y]=bufferSize();
  if(x===width && y===height)return;
  if(atHome)view=homeView();
  // Keep the previous image on screen until its replacement can be drawn.
  width=x;
  height=y;
  scale=quality==='full'?1:quality==='draft'?.5:Math.min(1,Math.sqrt(pixelBudget/(width*height)));
  reset();
}
// Only recreate storage when dimensions change. The first pass overwrites
// all pixels, so a camera or light reset needs no explicit framebuffer clear.
function rebuild(){
  const ratio=lowRes?Math.min(scale, Math.sqrt(motionBudget/(width*height))):scale;
  const w=Math.max(2,Math.round(width*ratio)), h=Math.max(2,Math.round(height*ratio));
  if(!previous || previous.w!==w || previous.h!==h){
    dispose(previous);dispose(next);
    previous=target(w,h);
    next=target(w,h);
  }
  pass=0;dirty=false;
}
let trace, display, cardShader, cards, lastPreset = -1;
function cameraUniforms(){
  const {yaw,pitch,zoom,x,y}=view;
  const c=Math.cos(yaw),s=Math.sin(yaw),a=Math.cos(pitch),b=Math.sin(pitch);
  const distance=9.85;
  trace.vec3('Eye',x+distance*s*a,y+distance*b,distance*c*a);
  trace.vec3('Right',c,0,-s);
  trace.vec3('Up',-b*s,a,-b*c);
  trace.vec3('Forward',-s*a,-b,-c*a);
  trace.float('Slope',.222*Math.max(1,1.145*height/Math.max(1,width))/zoom);
  trace.float('Focus',distance+value('focus'));
  trace.float('Aperture',value('aperture'));
  if(!pass && !$('panel').hidden)slider($('focus'));
}
function render(){
  if(dirty)rebuild();
  if(lastPreset!==preset){
    cardShader.use();
    gl.viewport(0,0,cards.w,cards.h);
    gl.bindFramebuffer(gl.FRAMEBUFFER,cards.fbo);
    cardShader.vec2('Size',cards.w,cards.h);
    cardShader.int('Preset',preset);
    gl.drawArrays(gl.TRIANGLES,0,3);
    bind(4,cards.tex);
    lastPreset=preset;
  }
  const {w,h}=previous;
  trace.use();
  gl.viewport(0,0,w,h);
  bind(0,previous.tex);
  gl.bindFramebuffer(gl.FRAMEBUFFER,next.fbo);
  cameraUniforms();
  trace.vec2('Size',w,h);
  trace.int('Pass',pass);
  trace.int('Seed',seed);
  trace.int('Moving',lowRes?1:0);
  trace.int('Preset',preset);
  trace.float('Intensity',value('caustics'));
  trace.float('Prism',value('dispersion'));
  gl.drawArrays(gl.TRIANGLES,0,3);
  [previous,next]=[next,previous];
  pass++;
}
function present(){
  const {w,h,tex}=previous;
  if(canvas.width!==width)canvas.width=width;
  if(canvas.height!==height)canvas.height=height;
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.viewport(0,0,canvas.width,canvas.height);
  bind(0,tex);
  gl.generateMipmap(gl.TEXTURE_2D);
  display.use();
  display.vec2('Size',w,h);
  display.vec2('View',canvas.width,canvas.height);
  display.float('Count',samples());
  display.int('Moving',lowRes?1:0);
  display.float('Exposure',.83*Math.pow(2,value('exposure')));
  gl.drawArrays(gl.TRIANGLES,0,3);
  submitted={preset:presets[preset], samples:samples(), touring:touring && play};
  redraw=false;
}

function presented(){
  shown=submitted;
  submitted=null;
  $('samples').textContent=shown.touring?'Orbit':shown.samples+' spp';
  updateToggle();
  $('loading').hidden=true;
  if(saveQueued)download();
}
// Keep at most one unfinished pass in flight. A slow GPU should never
// queue a backlog of old camera positions while the pointer is moving.
function tick(timestamp){
  scheduled=false;
  if(gl.isContextLost())return;
  if(sync){
    if(gl.clientWaitSync(sync,0,0)===gl.TIMEOUT_EXPIRED){wake();return;}
    gl.deleteSync(sync);sync=null;
    if(submitted)presented();
  }
  if(touring && play && timestamp){
    if(lastTime)turn+=clamp(timestamp-lastTime,0,70)/15500;
    lastTime=timestamp;
    view=tourPose(turn);
    dirty=true;
  }
  const refine=!lowRes && pass<(play?limit:pausedLimit);
  // An exposure-only update can reuse an entire RGB result. If red or
  // green has already been traced, finish that triplet even on pause.
  const repaint=redraw && complete();
  if(dirty || !complete() || (refine && !repaint)){
    render();
    if(complete())redraw=true;
  }else if(!repaint)return;
  if(redraw && complete())present();
  sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
  gl.flush();
  wake();
}

function select(index){
  preset=(index+3)%3;
  buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(preset===i)));
  reset();
}
// Camera-space depths of representative points on the glass. Give the
// readout a landmark only near that plane, even when viewing from the side.
const landmarks=[];
function focusHint(offset){
  const {yaw,pitch,x,y}=view;
  const c=Math.cos(pitch);
  let near=.39, label=offset<0?'Near':'Far';
  for(const [name,cx,cy,cz,r] of landmarks){
    const z=(cx-x)*Math.sin(yaw)*c+(cy-y)*Math.sin(pitch)+cz*Math.cos(yaw)*c;
    const delta=Math.abs(offset+z+r);
    if(delta<near){near=delta;label=name;}
  }
  return label+' · '+(offset+9.85).toFixed(2);
}
function slider(input){
  const {id}=input;
  const n=Number(input.value);
  const formatted=id==='exposure'?n.toFixed(2)+' EV':id==='focus'?focusHint(n):id==='aperture'?n.toFixed(3):n.toFixed(2)+'×';
  input.previousElementSibling.value=formatted;
  input.style.setProperty('--fraction',100*(n-input.min)/(input.max-input.min)+'%');
  input.setAttribute('aria-valuetext',formatted);
}
function compact(on){
  $('panel').classList.toggle('compact',on);
  $('interface').classList.toggle('editing',on && !$('panel').hidden);
  const title=on?'Show all adjustments':'Compact adjustments';
  $('compact').title=title;
  $('compact').setAttribute('aria-label',title);
  $('compact').querySelector('use').setAttribute('href',on?'#large':'#small');
  for(const input of sliders)input.parentElement.hidden=on && input.id!==$('property').value;
}
function panel(show){
  $('panel').hidden=!show;
  $('adjust').setAttribute('aria-expanded',String(show));
  compact($('panel').classList.contains('compact'));
  if(show)slider($('focus'));
}
// A submitted final sample still leaves the pause button on screen until
// its fence clears. Only the displayed checkmark should restart tracing.
function finished(){
  return play && !!shown && !submitted && !lowRes && !touring && pass>=limit;
}
function updateToggle(){
  const done=finished();
  const name=done?'Restart tracing':(play?'Pause':'Resume')+(touring?' orbit':' tracing');
  const btn=$('toggle');
  btn.title=name+' (Space)';
  btn.setAttribute('aria-label',name);
  btn.classList.toggle('paused',done||!play);
  btn.querySelector('use').setAttribute('href',done?'#done':play?'#pause':'#play');
}
function pause(){
  if(finished())reset();
  else{
    play=!play;
    pausedLimit=1;
    lastTime=0;
    // Refine the exact frozen pose with the still camera settings.
    if(touring){lowRes=play;reset();}
  }
  updateToggle();
  wake();
}
function download(){
  // The viewport can have changed before the browser delivers 'resize'.
  if(running)resize();
  if(!shown || submitted || dirty || redraw || gl.isContextLost()){
    saveQueued=true;
    $('download').setAttribute('aria-busy','true');
    wake();
    return;
  }
  saveQueued=false;
  $('download').removeAttribute('aria-busy');
  const name='Caustica-'+shown.preset+'.png';
  canvas.toBlob(blob=>{
    if(!blob)return;
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download=name;
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),5000);
  });
}
function controls(){
  $('emblem').innerHTML=Array.from({length:16},(_,i)=>'<ellipse rx="6.3" ry="18.4" transform="rotate('+i*11.25+')" />').join('');
  $('interface').hidden=options.get('ui')==='0';
  buttons.forEach((button,i)=>button.onclick=()=>select(i));
  select(preset);
  $('toggle').onclick=pause;
  $('adjust').onclick=()=>panel($('panel').hidden);
  $('compact').onclick=()=>compact(!$('panel').classList.contains('compact'));
  $('property').onchange=()=>compact(true);
  const small=matchMedia('(max-width: 1199px), (max-aspect-ratio: 4/3)');
  compact(small.matches);
  small.addEventListener('change',()=>compact(small.matches));
  $('close').onclick=()=>panel(false);
  $('download').onclick=download;
  $('fullscreen').onclick=async()=>{
    if(document.fullscreenElement)await document.exitFullscreen();
    else if(document.fullscreenEnabled)await document.documentElement.requestFullscreen();
  };
  if(!document.fullscreenEnabled)$('fullscreen').hidden=true;
  document.addEventListener('fullscreenchange',()=>$('fullscreen').querySelector('use').setAttribute('href',document.fullscreenElement?'#contract':'#expand'));
  $('home').onclick=()=>{tour(false);atHome=true;view=homeView();reset();};
  $('framing').onchange=event=>{
    tour(false);
    atHome=false;
    view=camera(event.target.value);
    event.target.value='';
    panel(false);
    reset();
    canvas.focus();
  };
  $('tour').onclick=()=>tour(!touring);
  $('defaults').onclick=()=>{for(const input of sliders){input.value=input.defaultValue;slider(input);} reset();};
  for(const [key,input] of inputs){
    input.value=number(key,input.defaultValue);
    slider(input);
    input.oninput=()=>{
      $('property').value=key;
      if($('panel').classList.contains('compact'))compact(true);
      slider(input);
      if(key==='exposure')invalidate();else moving();
    };
  }
  window.addEventListener('keydown',event=>{
    if(event.altKey||event.ctrlKey||event.metaKey)return;
    if(event.key==='Escape'){panel(false);$('interface').hidden=false;return;}
    if(event.target.tagName==='SELECT' && !event.target.closest('[hidden]'))return;
    if(event.target.tagName==='INPUT' && event.key.startsWith('Arrow'))return;
    if(event.key===' ' && event.target.tagName==='BUTTON')return;
    switch(event.key.toLowerCase()){
      case 'h':$('interface').hidden=!$('interface').hidden;break;
      case '1':case '2':case '3':select(Number(event.key)-1);break;
      case 'arrowleft':select(preset-1);break;
      case 'arrowright':select(preset+1);break;
      case ' ':event.preventDefault();pause();break;
      case 'r':$('home').click();break;
      case 's':download();break;
      case 'o':tour(!touring);break;
      case 'f':$('fullscreen').click();break;
      case 'a':$('adjust').click();break;
    }
  });
  const touches=new Map();
  const separation=()=>{
    const [a,b]=touches.values();
    return b?Math.hypot(b.x-a.x,b.y-a.y):0;
  };
  canvas.onpointerdown=e=>{
    panel(false);
    tour(false);
    canvas.setPointerCapture(e.pointerId);
    touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
  };
  canvas.onpointermove=e=>{
    const last=touches.get(e.pointerId);
    if(!last)return;
    atHome=false;
    const gap=separation();
    touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(gap){
      view.zoom=clamp(view.zoom*separation()/gap,.7,2.5);
    }else{
      view.yaw=clamp(view.yaw-(e.clientX-last.x)*.004,-1.17,1.17);
      view.pitch=clamp(view.pitch+(e.clientY-last.y)*.0034,.035,1.32);
    }
    moving();
  };
  canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=e=>touches.delete(e.pointerId);
  canvas.onwheel=e=>{e.preventDefault();atHome=false;view.zoom=clamp(view.zoom*Math.exp(-.001*e.deltaY),.7,2.5);moving();};
  canvas.ondblclick=$('home').onclick;
  window.onresize=resize;
  window.studio={
    get samples(){return shown?.samples??0;},
    get settled(){
      const [w,h]=bufferSize();
      if(w!==width || h!==height)return false;
      const stationary=!lowRes || (touring && !play);
      return stationary && !!shown && !dirty && !redraw && !sync && pass>=(play?limit:pausedLimit);
    },
    get ready(){return this.settled && !lowRes && pass>=limit;},
    select,
    camera(params){tour(false);atHome=false;Object.assign(view,params);reset();},
    pose(t){tour(false);atHome=false;view=tourPose(t);reset();},
  };
  if(options.get('cam')==='tour'&&!options.has('time'))tour(true);
}
async function start(){
  controls();
  if(!gl||!gl.getExtension('EXT_color_buffer_float'))throw new Error('This study needs WebGL2 with floating-point color buffers.');
  const [header,studio,environment,fragment,post,key,rim,stone,entrance]=await Promise.all([
    source('scene.h'),source('studio.glsl'),source('cards.frag'),source('trace.frag'),source('display.frag'),image('key.png'),image('rim.png'),image('stone.jpg'),image('entrance.png')
  ]);
  const scene=header.replace(/\\\r?\n/g,' ');
  for(const [,name,coords] of scene.matchAll(/BALL\((\w+),([^)]+)\)/g)){
    const [x,z,r]=coords.split(',').map(Number);
    landmarks.push([name[0]+name.slice(1).toLowerCase(),x,r,z,r]);
  }
  const dimension=key=>Number(scene.match(new RegExp('#define '+key+' (.+)'))[1]);
  landmarks.push(['Vessel',dimension('VX'),1.23,dimension('VZ'),.94]);
  slider($('focus'));
  function include(code){
    return code.replace('#include "scene.h"',scene).replace('#include "studio.glsl"',studio);
  }
  cards=target(896,896,false);
  cardShader=program(include(environment));
  trace=program(include(fragment));
  display=program(post);
  trace.use();
  // The C baker and the shader use the same quadratic coefficients.
  const bands=Array.from(scene.matchAll(/BAND\(([^)]+)\)/g),m=>m[1].split(',').map(Number));
  trace.array('Band[0]',bands.flatMap(b=>b.slice(2)),4);
  trace.array('Height[0]',bands.flatMap(b=>b.slice(0,2)),2);
  // Seeded air bubbles form a broken helix inside the largest sphere.
  let state = 643;
  const rng = () => (state = (Math.imul(state,1664525)+1013904223)>>>0) / 4294967296;
  const spheres=[];
  const globe=scene.match(/BALL\(CRYSTAL,([^)]+)\)/)[1].split(',').map(Number);
  const [gx,gz,gr]=globe;
  while(spheres.length<56){
    const t=rng(),angle=t*5.85-.62;
    const spread=.36+rng()*.30;
    const x=Math.cos(angle)*spread+(rng()-.5)*.33;
    const y=(t-.5)*1.18+(rng()-.5)*.29;
    const z=Math.sin(angle)*spread+(rng()-.5)*.39;
    const r=.004+.025*Math.pow(rng(),4);
    if(Math.hypot(x,y,z)+r>.845 || spheres.some(([a,b,c,d])=>Math.hypot(x-a,y-b,z-c)<r+d+.006))continue;
    spheres.push([x,y,z,r]);
  }
  trace.array('Bubble[0]',spheres.flatMap(([x,y,z,r])=>[gx+x,gr+y,gz+z,r]),4);
  trace.int('Cards',4);trace.int('Key',1);trace.int('Rim',2);trace.int('Stone',3);
  trace.int('Entrance',5);trace.int('Cutout',6);
  texture(1,key);texture(2,rim);texture(3,stone,true);texture(5,entrance);
  texture(6,windowCutout());

  const info=gl.getExtension('WEBGL_debug_renderer_info');
  const soft=info && /swiftshader|llvmpipe/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
  if(soft){pixelBudget=1240000;motionBudget=164000;}
  resize();
  running=true;
  wake();
}
function showError(message){
  $('interface').hidden=true;
  const loading=$('loading');
  loading.hidden=false;
  loading.textContent=message;
  const still=document.createElement('a');
  still.href='previews/final-solstice.webp';
  still.textContent='View a still';
  loading.append(still);
}
canvas.addEventListener('webglcontextlost',event=>{
  event.preventDefault();
  running=false;
  invalidate();
  showError('Graphics context lost. Waiting for the renderer to recover.');
});
canvas.addEventListener('webglcontextrestored',()=>location.reload());
start().catch(error=>{
  console.error(error);
  showError('The studio could not start. Use a WebGL2 browser with floating-point color buffers.');
});
