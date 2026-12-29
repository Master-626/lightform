'use strict';

const $=id=>document.getElementById(id);
const canvas=$('scene');
const url=new URLSearchParams(location.search);
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse=matchMedia('(pointer: coarse)').matches;
const initial={exposure:1.02,bloom:.266,rays:.64,corona:1,lights:1,traffic:true};
const options={...initial};
const keys=new Set(), pointers=new Map();
const buttons=[...document.querySelectorAll('nav button')];
let index=clamp(Math.trunc(Number(url.get('view'))||1)-1,0,3);
let time=clamp(Number(url.get('t'))||0,0,86400);
let paused=url.has('paused') ? url.get('paused')==='1' : reduceMotion;
let camera=track(index,time), guided=true, flying=false, transition=null;
let gpu, request=0, lastFrame=0, lost=false, saving=false;
let toastTimer, lastTap=0, renderScale=1, sampleTime=0, samples=0;
let quality=['eco','high','ultra'].includes(url.get('quality'))?url.get('quality'):'auto';

function toast(text){
  clearTimeout(toastTimer);
  $('toast').textContent=text;
  $('toast').hidden=$('interface').hidden;
  toastTimer=setTimeout(()=>$('toast').hidden=true,1700);
}

function showPanel(id) {
  for(const b of [$('tune'),$('help')]){
    const panel=$(b.getAttribute('aria-controls'));
    panel.hidden=panel.id!==id;
    b.setAttribute('aria-expanded',String(!panel.hidden));
  }
}
function togglePanel(id){ showPanel($(id).hidden?id:null); }
function hideUI(hide=!$('interface').hidden){
  showPanel(null);
  $('interface').hidden=hide;
  $('toast').hidden=true;
  if(hide) canvas.focus({preventScroll:true});
}
function updatePlayback(){
  const label=paused?'Resume':'Pause';
  $('play').dataset.paused=paused;
  $('play').title=label+' (Space)';
  $('play').setAttribute('aria-label',label);
}
function togglePlay(){
  paused=!paused;
  lastFrame=0;
  updatePlayback();
  wake();
}

function setMode(fly){
  flying=fly;
  canvas.classList.toggle('fly',fly);
  $('orbit').setAttribute('aria-pressed',String(!fly));
  $('fly').setAttribute('aria-pressed',String(fly));
  $('movement').textContent=fly?'Drag to look':'Drag to orbit';
  $('wheel').textContent=fly?'WASD to fly':coarse?'Pinch to zoom':'Scroll to zoom';
  if(coarse && innerWidth<=735) $('movement').textContent+=fly?' · Pinch to fly':' · Pinch to zoom';
}
function takeControl(){
  transition=null;
  guided=false;
  wake();
}
function orbitFromEye(p){
  if(!p.eye) return {...p};
  const [x,y,z]=p.eye, yaw=Math.atan2(x,z), pitch=Math.atan2(y,Math.hypot(x,z));
  const result={...p,d:Math.hypot(x,y,z),yaw,pitch,look:p.look+p.yaw-yaw,tilt:p.tilt+p.pitch-pitch};
  delete result.eye;
  return result;
}
function turnTo(target){
  const from=orbitFromEye(camera);
  camera=from;
  if(reduceMotion) camera=target;
  else transition={from,target,started:performance.now()};
  wake();
}
function mode(fly){
  if(flying===fly) return;
  takeControl();
  if(fly) camera.eye=view(camera,innerWidth/innerHeight).eye;
  else turnTo({...orbitFromEye(camera),look:0,tilt:0,x:0,y:0});
  setMode(fly);
}
function selectView(next,animate=true){
  index=(next+4)%4;
  setMode(false);
  keys.clear();
  transition=null;
  guided=true;
  const target=track(index,time);
  if(animate) turnTo(target);
  else camera=target;
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
  showPanel(null);
  wake();
}
function turn(dx,dy){
  takeControl();
  const k=camera.fov*.022/Math.max(260,innerHeight);
  const c=Math.cos(camera.roll),s=Math.sin(camera.roll);
  const h=(dx*c-dy*s)*k, v=(dy*c+dx*s)*k;
  if(flying){
    camera.look-=h;
    camera.tilt=clamp(camera.pitch+camera.tilt+v,-1.56,1.56)-camera.pitch;
  }else{
    camera.yaw-=h;
    camera.pitch=clamp(camera.pitch+v,-1.54,1.54);
  }
}
function displace(delta){
  let pos=add(camera.eye,delta);
  const distance=Math.hypot(...pos);
  if(distance<.001) return;
  camera.eye=mul(pos,clamp(distance,SUN+.29,140)/distance);
}
function zoom(delta){
  takeControl();
  if(flying) displace(mul(view(camera,innerWidth/innerHeight).front,-delta*.005));
  else camera.fov=clamp(camera.fov*Math.exp(delta*.00092),9,98);
}
function flyStep(dt){
  const down=k=>Number(keys.has(k));
  const right=down('d')-down('a'), up=down('e')-down('q'), forward=down('w')-down('s');
  if(!flying||!(right||up||forward)) return;
  const cam=view(camera,innerWidth/innerHeight);
  const move=add(add(mul(cam.front,forward),mul(cam.rightDir,right)),mul(cam.up,up));
  displace(mul(unit(move),dt*(keys.has('shift')?10:2.75)));
}

// Measure elapsed time between rendered frames. Separate thresholds and a
// long recovery window prevent rapid framebuffer changes at the boundary.
function adapt(ms){
  if(quality!=='auto'||paused||document.hidden||ms<=0) return;
  samples++;
  sampleTime+=ms;
  if(samples<5||sampleTime<1300) return;
  const mean=sampleTime/samples;
  if(mean>31) renderScale=Math.max(.55,renderScale-.15);
  else if(mean<20 && sampleTime>2600) renderScale=Math.min(1,renderScale+.075);
  else if(mean<20) return;
  sampleTime=samples=0;
}
function dimensions(capture){
  const width=Math.max(2,innerWidth),height=Math.max(2,innerHeight);
  const pixels=width*height;
  const ratio=Math.min(2,devicePixelRatio||1);
  const display=capture?Math.max(ratio,1920/Math.max(width,height)):ratio;
  const factor=Math.min(display,Math.sqrt(8294400/pixels),4096/Math.max(width,height));
  const w=Math.max(2,Math.round(width*factor)),h=Math.max(2,Math.round(height*factor));
  if(capture) return [w,h,1];
  // Apply the automatic reduction after the display pixel budget. A high
  // DPR display can then still back off when rendering at the budget ceiling.
  const cap=quality==='auto'?2560000:quality==='eco'?1080000:6800000;
  const target={auto:1,eco:.65,high:1,ultra:1.8}[quality];
  const limit=Math.min(target,Math.sqrt(cap/(w*h)),4096/Math.max(w,h));
  const floor=Math.min(limit,Math.sqrt(360000/(w*h)));
  const scale=quality==='auto'?Math.max(floor,limit*renderScale):limit;
  return [w,h,scale];
}
function render(capture=false){
  const [w,h,scale]=dimensions(capture);
  gpu.resize(w,h,scale);
  gpu.draw(view(camera,w/h),time,options);
  if(!capture){
    const info=Math.round(w*scale)+' × '+Math.round(h*scale);
    if($('resolution').textContent!==info) $('resolution').textContent=info;
  }
}
function wake(){
  if(!request && !lost && !document.hidden) request=requestAnimationFrame(frame);
}
function frame(now){
  request=0;
  if(lost||document.hidden||!gpu) return;
  if(!gpu.ready()){ wake(); return; }
  const ms=lastFrame?Math.max(0,now-lastFrame):0;
  lastFrame=now;
  adapt(ms);
  const dt=Math.min(ms*.001,.125);
  if(!paused) time+=dt*Number($('speed').value);
  if(transition){
    const u=clamp((now-transition.started)/1150,0,1);
    const to=guided?track(index,time):transition.target;
    camera=interpolate(transition.from,to,u*u*(3-2*u));
    if(u===1) transition=null;
  }else if(guided) camera=track(index,time);
  flyStep(dt);
  render();
  if(!paused||transition||(flying&&keys.size)) wake();
  else lastFrame=0;
}
function resetQuality(){
  quality=$('quality').value;
  renderScale=1;
  samples=sampleTime=0;
  wake();
}
function screenshot(){
  if(saving||lost||!gpu) return;
  saving=true;
  const name='helion-'+String(index+1).padStart(2,'0')+'-'+presets[index].name.toLowerCase().replaceAll(' ','-')+'.png';
  // Read back in the same frame, without preserving a buffer every frame.
  render(true);
  canvas.toBlob(blob=>{
    saving=false;
    if(!blob){ toast('Capture unavailable'); return; }
    const link=document.createElement('a');
    link.download=name;
    link.href=URL.createObjectURL(blob);
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    toast('PNG captured');
  },'image/png');
  lastFrame=0;
  wake();
}

for(const [property,label,min,max] of [
  ['exposure','Exposure',.35,1.85],['bloom','Bloom',0,.9],['rays','Light shafts',0,1.8],
  ['corona','Corona',0,2],['lights','City lights',0,2.5]
]){
  const line=document.createElement('div');
  line.className='line';
  line.innerHTML='<label></label><input type="range" step="0.001"><output></output>';
  const [caption,slider,result]=line.children;
  caption.textContent=label;
  slider.id=caption.htmlFor=property;
  result.htmlFor.add(property);
  slider.min=min;
  slider.max=max;
  slider.value=options[property];
  result.value=options[property].toFixed(2);
  slider.oninput=()=>{
    options[property]=Number(slider.value);
    result.value=options[property].toFixed(2);
    wake();
  };
  $('sliders').append(line);
}
$('quality').value=quality;
$('quality').onchange=resetQuality;
$('traffic').onchange=()=>{options.traffic=$('traffic').checked; wake()};
$('defaults').onclick=()=>{
  Object.assign(options,initial);
  for(const input of document.querySelectorAll('input[type=range]')){
    input.value=initial[input.id]; input.oninput();
  }
  $('traffic').checked=initial.traffic;
  $('speed').value='1';
  $('quality').value='auto';
  resetQuality();
};
$('orbit').onclick=()=>mode(false);
$('fly').onclick=()=>mode(true);
$('play').onclick=togglePlay;
$('capture').onclick=$('saveHint').onclick=screenshot;
$('hide').onclick=()=>hideUI(true);
$('tune').onclick=()=>togglePanel('settings');
$('help').onclick=()=>togglePanel('guide');
$('home').onclick=()=>selectView(index);
document.querySelectorAll('.close').forEach(b=>b.onclick=()=>showPanel(null));
buttons.forEach((button,i)=>button.onclick=()=>selectView(i));

canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0)return;
  showPanel(null);
  canvas.focus({preventScroll:true});
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,moved:0});
});
canvas.addEventListener('pointermove',e=>{
  const p=pointers.get(e.pointerId);
  if(!p) return;
  const dx=e.clientX-p.x,dy=e.clientY-p.y;
  if(!dx&&!dy) return;
  p.moved+=Math.hypot(dx,dy);
  if(pointers.size===2){
    const other=[...pointers.values()].find(q=>q!==p);
    const before=Math.hypot(other.x-p.x,other.y-p.y);
    const after=Math.hypot(other.x-e.clientX,other.y-e.clientY);
    zoom(clamp(Math.log(Math.max(1,before)/Math.max(1,after))*980,-100,100));
    other.moved=p.moved=10;
  }else if(pointers.size===1) turn(dx,dy);
  p.x=e.clientX;p.y=e.clientY;
});
canvas.addEventListener('pointerup',e=>{
  const p=pointers.get(e.pointerId);
  pointers.delete(e.pointerId);
  if($('interface').hidden && p && p.moved<6){
    const n=performance.now();
    if(lastTap && n-lastTap<420) {hideUI(false); lastTap=0;}
    else lastTap=n;
  }
});
canvas.addEventListener('lostpointercapture',e=>pointers.delete(e.pointerId));
canvas.addEventListener('wheel',e=>{
  e.preventDefault();
  zoom(clamp(e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?innerHeight:1),-250,250));
},{passive:false});

const movement=['w','a','s','d','q','e'];
// Pointer activation leaves Space available for playback. Keyboard focus
// stays on buttons when the user navigates by Tab.
document.addEventListener('click',e=>{
  if(e.detail>0) e.target.closest('button')?.blur();
});
window.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey) return;
  const k=e.key.toLowerCase();
  if(k==='escape'){hideUI(false);return;}
  if(e.target.matches('input,select')&&['arrowup','arrowdown','arrowleft','arrowright',' ','enter'].includes(k))return;
  if(k===' ' && e.target.matches('button:focus-visible') && !e.repeat)return;
  if(movement.includes(k)){
    mode(true);
    keys.add(k); wake();
    return;
  }
  if(k==='shift'){ keys.add(k);return; }
  if(e.repeat)return;
  switch(k){
    case '1': case '2': case '3': case '4':selectView(Number(k)-1);break;
    case 'arrowleft':selectView(index-1);break;
    case 'arrowright':selectView(index+1);break;
    case 'f':mode(!flying);break;
    case 'r':selectView(index);break;
    case 'h':hideUI();break;
    case 'p':screenshot();break;
    case ' ':togglePlay();break;
    case '?':case '/':if($('interface').hidden)hideUI(false);togglePanel('guide');break;
    default:return;
  }
  e.preventDefault();
});
window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
window.addEventListener('blur',()=>{keys.clear();pointers.clear();});
window.addEventListener('resize',()=>{ setMode(flying); resetQuality(); });
document.addEventListener('visibilitychange',()=>{
  lastFrame=0;
  if(document.hidden){cancelAnimationFrame(request);request=0;}
  else wake();
});

function initialize(){
  try {
    gpu=renderer(canvas);
    lost=false;
    $('message').hidden=true;
    lastFrame=0;
    wake();
  } catch(err) {
    lost=true;
    $('message').textContent='Helion needs WebGL2. Check hardware acceleration or try a different browser. '+err.message;
    $('message').hidden=false;
  }
}
canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault();
  lost=true;
  $('message').textContent='Graphics context interrupted. Waiting for recovery…';
  $('message').hidden=false;
});
canvas.addEventListener('webglcontextrestored',initialize);
hideUI(url.get('ui')==='0');
selectView(index,false);
updatePlayback();
initialize();
