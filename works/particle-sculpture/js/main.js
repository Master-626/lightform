import { Renderer, qualityLevels } from './renderer.js';
import { glyph } from './glyphs.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const number = (x, fallback) => x !== null && Number.isFinite(+x) ? +x : fallback;
const names = ['Trefoil','Bloom','Galaxy','Butterfly','Orbit','Wave'];
const order = [3,0,4,1,5,2];
const next = (form, direction=1) => order[(order.indexOf(form)+direction+order.length)%order.length];
function shape(key) {
  const v = (key || '').toLowerCase();
  if (/^[1-6]$/.test(v)) return order[+v-1];
  const form=names.findIndex(n=>n.toLowerCase()===v);
  return form<0 ? order[0] : form;
}

// Colors are specified in linear light, as two pairs of shadow and highlight.
const palettes = {
  tide: ['Solar Tide', '#93e4ff', '#186ede,#7bf8ff,#ffd987,#ff7337',
    [.021,.033,.54, .029,1.08,1.18, .94,.044,.013, 1.38,.86,.26]],
  orchid: ['Orchid', '#e5bcff', '#6743fa,#b694ff,#ff79bc,#ffc569',
    [.124,.011,.63, .52,.34,1., .98,.019,.21, 1.,.63,.27]],
  aurora: ['Aurora', '#78ffdc', '#4c3aff,#7493ff,#3ff2ba,#e5ff9b',
    [.05,.018,.57, .24,.53,1., .004,.59,.38, .47,1.,.5]],
  ember: ['Ember', '#ffba84', '#bb134b,#ff5834,#ffb331,#fff1a1',
    [.63,.009,.043, 1.,.14,.036, 1.,.24,.012, 1.,.86,.37]],
  pearl: ['Moonstone', '#e7e8ff', '#50617a,#cbdaff,#f6f7ff,#d0c1b8',
    [.058,.088,.29, .61,.82,1.12, .58,.33,.30, 1.16,.96,.72]]
};
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const defaultLevel = matchMedia('(max-width: 800px), (pointer: coarse)').matches ? 'medium' : 'high';
const level = Object.hasOwn(qualityLevels,params.get('quality')) ? params.get('quality') : defaultLevel;
const seed = number(params.get('seed'),28)>>>0;
const cam = (params.get('cam')||'0,0,1').split(',').map(Number);
const initial = shape(params.get('preset'));
const duration=12, transition=3.6;
const defaults = {turbulence:1, trails:1, aperture:1, bloom:1, exposure:1};
let playing = params.has('play') ? params.get('play')==='1' : !params.has('time') && !reduced;
let auto = params.has('auto') ? params.get('auto')==='1' : !params.has('preset');
let phase=0, manual=null, active=-1, palette, colorFade;
const o={
  formA:initial,formB:initial,morph:0,
  time:0,delta:0,reset:true,ui:params.get('ui')!=='0',
  yaw:(number(cam[0],0)%360)*Math.PI/180,pitch:clamp(number(cam[1],0),-85,85)*Math.PI/180,
  zoom:clamp(number(cam[2],1),.5,3),pointer:[0,0,0],...defaults
};
const scene=$('scene');
let renderer;
try {
  renderer = new Renderer(scene,level,seed);
} catch(e) {
  $('ui').hidden=true;
  $('error').hidden=false;
  $('error').textContent=e.message;
  throw e;
}

const buttons=new Map();
for(const [i,form] of order.entries()) {
  const title=names[form];
  const b=document.createElement('button');
  b.className='tile';
  b.setAttribute('aria-label',title);
  b.setAttribute('aria-keyshortcuts',String(i+1));
  const study=glyph(form);
  b.style.setProperty('--study','url('+study.toDataURL()+')');
  b.dataset.shortcut=i+1;
  b.append(study);
  b.onclick=()=>select(form);
  buttons.set(form,b);
  $('forms').append(b);
}
function mark(form){
  if (active===form) return;
  if (active>=0 && playing && !reduced) {
    $('name').animate([{opacity:.35,transform:'translateY(4px)'},{opacity:1,transform:'none'}],
      {duration:320,easing:'ease-out'});
  }
  active=form;
  $('name').textContent=names[form];
  $('index').textContent=String(order.indexOf(form)+1).padStart(2,'0');
  for(const [id,b] of buttons) b.setAttribute('aria-pressed',String(id===form));
}
function updatePlay() {
  const action=playing?'Pause':'Play';
  $('play').classList.toggle('stopped',!playing);
  $('play').title=action+' (Space)';
  $('play').setAttribute('aria-label',action);
  $('auto').setAttribute('aria-checked',String(auto));
}
function togglePlay(){
  syncClock();
  playing=!playing;
  if(manual) manual.whilePaused=false;
  updatePlay();
  invalidate();
}
function toggleAuto() {
  syncClock();
  // Finish an in-flight change even if its timer has just been disabled.
  if(auto && o.formB!==o.formA && !manual) manual={progress:o.morph,seconds:transition};
  auto=!auto;
  phase=0;
  if(auto) playing=true;
  updatePlay();
  invalidate();
}
$('play').onclick=togglePlay;
$('auto').onclick=toggleAuto;

function select(form){
  syncClock();
  if(form===o.formB) {
    if(auto) toggleAuto();
    if(manual && !playing) {manual.whilePaused=true; invalidate()}
    return;
  }
  if(o.formA!==o.formB) {
    renderer.snapshot();
    o.formA=-1;
  }
  o.formB=form;
  o.morph=0;
  phase=0;
  auto=false;
  if (reduced && !playing) {
    o.formA=form;
    o.reset=true;
    manual=null;
  } else manual={progress:0,seconds:2.45,whilePaused:!playing};
  updatePlay();
  mark(form);
  invalidate();
}

function cyclePhase(){
  o.morph=clamp((phase-duration+transition)/transition,0,1);
  o.formB=o.morph>0 ? next(o.formA) : o.formA;
}
function seek(seconds){
  manual=null;
  colorFade=null;
  o.colors=palettes[palette][3];
  o.time=clamp(number(seconds,0),0,86400);
  // A held selection remains the capture subject, even during its arrival.
  o.formA=o.formB;
  phase=0;
  if(auto) {
    o.formA=next(initial,Math.floor(o.time/duration)%order.length);
    phase=o.time%duration;
  }
  cyclePhase();
  force=o.pointer[2]=0;
  o.reset=true;
  render(0);
}

function transport() {
  mark((manual || o.morph>=.5) ? o.formB : o.formA);
  $('elapsed').setAttribute('stroke-dashoffset',1-(manual ? o.morph : auto ? phase/duration : 0));
}

// The phase follows visible time, including frames skipped by the GPU fence.
function advance(dt, runClock) {
  if(runClock) o.time+=dt;
  let remainder=dt;
  if(manual && (runClock || manual.whilePaused)){
    remainder=Math.max(0,dt-(1-manual.progress)*manual.seconds);
    manual.progress+=dt/manual.seconds;
    o.morph=Math.min(1,manual.progress);
    if(o.morph>=1) {
      o.formA=o.formB;
      manual=null;
      o.morph=0;
    }
  }
  if (!manual && auto && runClock) {
    phase+=remainder;
    const crossed=Math.floor(phase/duration);
    if (crossed) o.formA=next(o.formA,crossed%order.length);
    phase%=duration;
    cyclePhase();
  }
  if(colorFade){
    colorFade.t=Math.min(1,colorFade.t+dt*2.4);
    const t=colorFade.t*colorFade.t*(3-2*colorFade.t);
    o.colors=palettes[palette][3].map((x,i)=>colorFade.from[i]*(1-t)+x*t);
    if(colorFade.t===1) colorFade=null;
  }
  o.pointer[2]+=(force-o.pointer[2])*(1-Math.exp(-16*dt));
  if(Math.abs(o.pointer[2])<.0005) o.pointer[2]=0;
}

const header=document.querySelector('header'), footer=document.querySelector('footer');
let raf=0, last=null, pending=0, settle=0, force=0, lost=false, layoutDirty=true;
function layout(){
  const previous=renderer.quality;
  renderer.resize();
  if(previous!==renderer.quality) qualityChanged();
  o.stageWidth=1;
  if(o.ui) {
    const top=header.getBoundingClientRect().bottom;
    const bottom=Math.min(footer.getBoundingClientRect().top,$('forms').getBoundingClientRect().top);
    const gap=clamp(innerHeight*.027,9,38);
    const h=Math.max(1,innerHeight);
    o.margins=[Math.min(.38,(top+gap)/h),Math.min(.49,(h-bottom+gap)/h)];
    $('ui').style.setProperty('--menu-height',Math.max(50,bottom-top-24)+'px');
    // Keep a live view beside the controls wherever there is room for it.
    const dialog=document.querySelector('.popover:not([hidden])');
    if(dialog && innerWidth>=innerHeight) {
      const available=dialog.getBoundingClientRect().left;
      if(available>=200) o.stageWidth=available/innerWidth;
    }
  }
  layoutDirty=false;
}
function render(dt) {
  transport();
  if(layoutDirty) layout();
  // A long stall skips obsolete spring targets and their light history.
  // Both live and deterministic playback use the same integration bound.
  if(dt>.25) o.reset=true;
  o.delta=Math.min(.25,dt);
  renderer.frame(o);
  o.reset=false;
}
function syncClock() {
  if(last===null) return;
  const now=performance.now();
  const elapsed=Math.max(0,(now-last)*.001);
  last=now;
  if(manual?.whilePaused) settle=.85;
  settle=Math.max(0,settle-elapsed);
  pending+=elapsed;
  advance(elapsed,playing);
}
function invalidate(seconds=0) {
  settle=Math.max(settle,seconds);
  if(!raf && !lost && !document.hidden) {
    last??=performance.now();
    raf=requestAnimationFrame(tick);
  }
}
function tick() {
  raf=0;
  syncClock();
  if(!renderer.ready()) {transport(); invalidate(); return}
  render(pending);
  pending=0;
  if (playing || manual?.whilePaused || colorFade || settle>0) invalidate();
  else last=null;
}
function stopFrames() {
  cancelAnimationFrame(raf);
  raf=0; last=null; pending=0;
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){ syncClock(); stopFrames(); }
  else invalidate();
});
window.addEventListener('resize',()=>{layoutDirty=true; invalidate()});
scene.addEventListener('webglcontextlost',e=>{
  e.preventDefault(); lost=true; stopFrames();
  $('error').hidden=false;
  $('error').textContent='Graphics paused. Waiting for WebGL to recover…';
});
scene.addEventListener('webglcontextrestored',()=>{
  renderer=new Renderer(scene,$('quality').value,seed);
  qualityChanged();
  $('error').hidden=true;
  lost=false; layoutDirty=true; invalidate();
});

// Menus and adjustable optics.
const swatches=$('swatches'), panel=$('panel');
function openMenu(target,returnFocus=false) {
  const changed=target || !swatches.hidden || !panel.hidden;
  for(const [b,menu] of [[$('palette'),swatches],[$('settings'),panel]]) {
    const wasOpen=!menu.hidden;
    menu.hidden=target!==menu || !menu.hidden;
    b.setAttribute('aria-expanded',String(!menu.hidden));
    if(!menu.hidden) {
      menu.scrollTop=0;
      (menu.querySelector('[aria-pressed=true]') || menu.querySelector('button')).focus({preventScroll:true});
    } else if(wasOpen && (returnFocus || menu===target)) b.focus({preventScroll:true});
  }
  if(changed && o.ui) {
    layoutDirty=true;
    renderer.clear=true;
    invalidate();
  }
}
$('settings').onclick=()=>openMenu(panel);
$('palette').onclick=()=>openMenu(swatches);
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.popover,#palette,#settings')) openMenu(null)});
for(const [key,[title,,stops]] of Object.entries(palettes)){
  const b=document.createElement('button');
  b.dataset.key=key;
  b.innerHTML='<span class="swatch"></span>'+title;
  b.style.setProperty('--spectrum','linear-gradient(130deg,'+stops+')');
  b.onclick=()=>{changePalette(key);openMenu(null,true)};
  swatches.append(b);
}
function changePalette(key) {
  palette=key;
  const [title,accent,stops,colors]=palettes[key];
  document.documentElement.style.setProperty('--accent',accent);
  const [shade,ice,glint,fire]=stops.split(',');
  const style=document.documentElement.style;
  style.setProperty('--ice',ice);
  style.setProperty('--shade',shade);
  style.setProperty('--glint',glint);
  style.setProperty('--fire',fire);
  $('paletteName').textContent=title;
  $('palette').setAttribute('aria-label','Palette, '+title);
  $('sample').style.setProperty('--spectrum','linear-gradient(130deg,'+stops+')');
  for(const b of swatches.children) b.setAttribute('aria-pressed',String(b.dataset.key===key));
  if(o.colors && !reduced && playing) colorFade={from:o.colors,t:0};
  else {colorFade=null; o.colors=colors; renderer.clear=true}
  if (!playing) invalidate();
}
function countLabel() {
  $('quality').value=renderer.quality;
  $('count').textContent=renderer.count.toLocaleString('en-US')+' particles';
}
function setLevel(quality) {
  if(quality===renderer.quality) return;
  renderer.setQuality(quality);
  qualityChanged();
  invalidate();
}
function qualityChanged(){
  if(o.formA===-1) {o.formA=o.formB;o.morph=0;manual=null}
  o.reset=true;
  countLabel();
}
$('quality').onchange=e=>setLevel(e.target.value);
const sliders=[];
for(const [key,label] of Object.entries({turbulence:'Turbulence',aperture:'Depth of field',exposure:'Exposure',bloom:'Bloom',trails:'Motion trails'})){
  const row=document.createElement('label');
  row.className='slider';
  row.innerHTML=label+'<output></output><input type="range" min="0" max="2" step="0.05">';
  const input=row.querySelector('input'), value=row.querySelector('output');
  const refresh=()=>{
    input.value=o[key];
    input.style.setProperty('--fill',(o[key]*50)+'%');
    value.textContent=Math.round(o[key]*100)+'%';
    input.setAttribute('aria-label',label);
    input.setAttribute('aria-valuetext',value.textContent);
  };
  input.oninput=()=>{o[key]=+input.value;refresh();invalidate(.7)};
  refresh(); sliders.push(refresh);
  $('sliders').append(row);
}
function resetView(){
  Object.assign(o,{yaw:0,pitch:0,zoom:1});
  renderer.clear=true; invalidate();
}
$('reset').onclick=()=>{
  Object.assign(o,defaults);
  sliders.forEach(refresh=>refresh());
  setLevel(defaultLevel);resetView();changePalette('tide');invalidate(.7);
};
function showUI(){
  o.ui=!o.ui;
  $('ui').hidden=!o.ui;
  openMenu(null);
  layoutDirty=true;
  renderer.clear=true;
  invalidate();
}
async function fullscreen(){
  openMenu(null);
  try {
    if(document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    // The embedding page may block the fullscreen API. Provide a clear view.
    showUI();
  }
}
$('full').onclick=fullscreen;
if(!document.fullscreenEnabled) $('full').hidden=true;
document.addEventListener('fullscreenchange',()=>{
  $('full').setAttribute('aria-label',document.fullscreenElement?'Exit fullscreen':'Fullscreen');
});

// Mouse, touch and pen share the projection used for rendering.
const touches=new Map();
let orbit=false, dragX=0, dragY=0, pinch=1;
function aim(e,amount) {
  o.pointer[0]=e.clientX/innerWidth*2-1;
  o.pointer[1]=1-e.clientY/innerHeight*2;
  force=amount;
  invalidate(.9);
}
function pinchGesture(move){
  const [a,b]=touches.values();
  const d=Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]));
  const x=(a[0]+b[0])*.5, y=(a[1]+b[1])*.5;
  if(move) {
    o.zoom=clamp(o.zoom*d/pinch,.5,3);
    turnCamera(x,y);
  }
  pinch=d; dragX=x; dragY=y;
}
function turnCamera(x,y){
  o.yaw+=(x-dragX)*.006;
  o.pitch=clamp(o.pitch+(y-dragY)*.006,-1.49,1.49);
  dragX=x; dragY=y;
  cameraChanged();
}
scene.addEventListener('pointerdown',e=>{
  try { scene.setPointerCapture(e.pointerId); }
  catch(error) { if(error.name!=='NotFoundError') throw error; }
  touches.set(e.pointerId,[e.clientX,e.clientY]);
  orbit=e.shiftKey || e.button===2 || touches.size>1;
  dragX=e.clientX;dragY=e.clientY;
  if(touches.size>1) pinchGesture(false);
  aim(e,orbit?0:-1);
});
scene.addEventListener('pointermove',e=>{
  const down=touches.has(e.pointerId);
  if(down) touches.set(e.pointerId,[e.clientX,e.clientY]);
  if(down && touches.size>1) {
    pinchGesture(true);
  } else if(down && orbit) {
    turnCamera(e.clientX,e.clientY);
  } else aim(e,down ? -1 : .72);
});
scene.addEventListener('contextmenu',e=>e.preventDefault());
function release(e){
  touches.delete(e.pointerId);
  if(!touches.size) orbit=false;
  else if(touches.size===1) [dragX,dragY]=touches.values().next().value;
  else pinchGesture(false);
  force=0;invalidate(1.15);
}
scene.addEventListener('pointerup',release);
scene.addEventListener('pointercancel',release);
scene.addEventListener('pointerleave',e=>{if(!touches.has(e.pointerId)) release(e)});
scene.addEventListener('dblclick',resetView);
function cameraChanged() {
  if(!playing && !manual?.whilePaused) renderer.clear=true;
  invalidate();
}
scene.addEventListener('wheel',e=>{
  e.preventDefault();
  o.zoom=clamp(o.zoom*Math.exp(-e.deltaY*.001),.5,3);
  cameraChanged();
},{passive:false});

document.addEventListener('keydown',e=>{
  if(e.altKey || e.ctrlKey || e.metaKey) return;
  const key=e.key.toLowerCase();
  if(key==='escape') {
    if(!o.ui) showUI();
    openMenu(null,true);
    return;
  }
  if(key==='tab' && (!panel.hidden || !swatches.hidden)){
    const menu=panel.hidden ? swatches : panel;
    const options=Array.from(menu.querySelectorAll('button,select,input'));
    const index=options.indexOf(document.activeElement);
    const target=(index+(e.shiftKey?-1:1)+options.length)%options.length;
    options[target].focus();
    e.preventDefault();
    return;
  }
  if(e.target.matches('input,select') || (key===' ' && e.target.matches('button:focus-visible'))) return;
  if(key===' ') togglePlay();
  else if(key==='arrowleft') select(next(active,-1));
  else if(key==='arrowright') select(next(active));
  else if(/^[1-6]$/.test(key)) select(order[+key-1]);
  else if(key==='a') toggleAuto();
  else if(key==='s') { if(!o.ui)showUI(); openMenu(panel) }
  else if(key==='h') showUI();
  else if(key==='f') fullscreen();
  else if(key==='c') {
    const list=Object.keys(palettes);
    changePalette(list[(list.indexOf(palette)+1)%list.length]);
  } else if(key==='r') resetView();
  else return;
  e.preventDefault();
});

$('ui').hidden=!o.ui;
countLabel();
updatePlay();
changePalette(Object.hasOwn(palettes,params.get('palette')) ? params.get('palette') : 'tide');
stopFrames();
seek(params.get('time'));
if(playing) invalidate();

// Fixed-step recording on slow devices. Paused snapshots do not depend on RAF.
function holdFrame() {
  playing=false; updatePlay(); stopFrames(); settle=0;
  if(manual) manual.whilePaused=false;
}
window.forma = {
  seek(seconds) { holdFrame(); seek(seconds) },
  step(seconds=1/30) {
    holdFrame();
    const dt=clamp(number(seconds,1/30),0,86400);
    advance(dt,true);
    render(dt);
  },
  get state() {
    return {name:names[active],particles:renderer.count,quality:renderer.quality,
      time:o.time,morph:o.morph,playing,auto,palette,seed,hdr:renderer.hdr};
  }
};
