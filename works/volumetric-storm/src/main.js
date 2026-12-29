import {canvas, render} from './renderer.js';
import {scenes,lightningAt} from './scenes.js';

const params = new URLSearchParams(location.search);
const clamp=(v,lo,hi)=>Math.max(lo, Math.min(hi,v));
let index=clamp((Number(params.get('preset'))||1)-1,0,3)|0;
let preset=scenes[index];
let seconds=Math.max(0,Number(params.get('still'))||0);
let playing=!params.has('still');
let manual=null, strikes=0;
let orbit=0, tilt=0, zoom=1;
function camera(){
  const [x,y,z]=preset.position;
  const aspect=innerWidth/innerHeight;
  const horizon=clamp(preset.horizon+tilt,.08,.44);
  const lens=Math.min(preset.lens*zoom*Math.min(1.17,Math.max(1,1.09/aspect)),2.7/aspect);
  const yaw=preset.yaw+orbit;
  return {eye:[x-5.5*Math.sin(orbit),y,z+5.5*(1-Math.cos(orbit))],
    yaw,horizon,lens};
}
const $=selector=>document.querySelector(selector);
const all=selector=>Array.from(document.querySelectorAll(selector));
const hud=$('#hud');
const levels=['auto','eco','high'];
let quality=levels.includes(params.get('quality')) ? params.get('quality') : 'auto';
let autoLevel=2, total=0, samples=0, fast=0;
let dirty=true, previousTime=0, ignore=3;

function adapt(delta){
  if(quality!=='auto'||!playing||document.hidden)return;
  if(ignore>0){ignore--;return;}
  total+=delta;
  samples++;
  if(samples<14 && total<.62)return;
  const ms=1000*total/samples;
  fast=ms<22 ? fast+1 : 0;
  const next=clamp(autoLevel+(ms>35?-1:fast>3?1:0),0,5);
  if(next!==autoLevel){autoLevel=next;ignore=3;fast=0;}
  total=samples=0;
}

function paint(capture=false){
  if(manual && seconds-manual.time>1.38)manual=null;
  const tier=quality==='auto' ? autoLevel : quality==='eco' ? 0 : 5;
  const still=capture||!playing;
  render(preset,camera(),lightningAt(preset,seconds,manual),seconds,still?6:tier,still);
  dirty=false;
}
function tick(now){
  const dt=previousTime ? (now-previousTime)/1000 : 0;
  previousTime=now;
  if(playing && !document.hidden){
    adapt(dt);
    // Cap simulation steps if a GPU stalls so a whole discharge can't be skipped.
    seconds+=Math.min(dt,.095);
    dirty=true;
  }
  if(dirty)paint();
  requestAnimationFrame(tick);
}

function sync(){
  $('#number').textContent='0'+(index+1);
  $('#title').textContent=preset.name;
  all('.counter i').forEach((item,i)=>item.classList.toggle('active',i===index));
  all('#choices button').forEach((item,i)=>item.setAttribute('aria-pressed',i===index));
  const label=playing?'Pause':'Play';
  $('#play').classList.toggle('playing',playing);
  $('#play').setAttribute('aria-label',label);
  $('#play').title=label+' (Space)';
  all('#levels button').forEach(item=>{
    const current=item.dataset.quality===quality;
    if(current)$('#quality span').textContent=item.textContent;
    item.setAttribute('aria-pressed',current);
  });
  dirty=true;
}
function reset(){
  orbit=tilt=0;
  zoom=1;
  dirty=true;
}
function selectScene(value){
  index=(value+scenes.length)%scenes.length;
  preset=scenes[index];
  manual=null;
  seconds=0;
  strikes=0;
  previousTime=0;
  reset();
  sync();
}
const menus=[[$('#scene'),$('#choices')],[$('#quality'),$('#levels')]];
function closeMenus(){
  for(const [toggle,menu] of menus){
    toggle.setAttribute('aria-expanded','false');
    menu.hidden=true;
  }
}
for(const [toggle,menu] of menus){
  toggle.onclick=()=>{
    const opening=menu.hidden;
    closeMenus();
    if(opening) {
      menu.hidden=false;
      toggle.setAttribute('aria-expanded','true');
    }
  };
  toggle.onkeydown=e=>{
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();
      if(menu.hidden)toggle.click();
      menu.querySelector('[aria-pressed=true]').focus();
    }
  };
}
document.addEventListener('pointerdown',e=>{
  if(!e.target.closest('.select'))closeMenus();
});
scenes.forEach((s,i)=>{
  const option=document.createElement('button');
  const n=document.createElement('span');
  n.textContent='0'+(i+1);
  option.append(n,document.createTextNode(s.name));
  option.onclick=()=>{selectScene(i);closeMenus();};
  $('#choices').append(option);
});
function setQuality(value){
  quality=value;
  samples=fast=total=0;
  ignore=3;
  sync();
  closeMenus();
}
all('#levels button').forEach(item=>item.onclick=()=>setQuality(item.dataset.quality));
function toggleHUD(){
  closeMenus();
  hud.hidden=!hud.hidden;
  if(hud.hidden)document.activeElement?.blur();
}
function togglePlayback(){
  previousTime=0;
  playing=!playing;
  sync();
}
function strike(){
  manual={time:seconds,index:(++strikes+(index===3?3:0))%6};
  dirty=true;
}
let noticeTimer;
function notify(message){
  const notice=$('#notice');
  notice.textContent=message;
  notice.classList.add('on');
  clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>notice.classList.remove('on'),1700);
}
function save(){
  const slug=preset.name.toLowerCase().replaceAll(' ','-');
  paint(true);
  ignore=5;
  canvas.toBlob(blob=>{
    if(!blob){notify('Image unavailable');return;}
    const url=URL.createObjectURL(blob);
    const anchor=document.createElement('a');
    anchor.href=url;
    anchor.download='stormglass-'+slug+'.png';
    anchor.click();
    setTimeout(()=>URL.revokeObjectURL(url),5000);
    if(!hud.hidden)notify('Image saved');
  },'image/png');
}
async function fullscreen(){
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{notify('Fullscreen unavailable');}
}

$('#prev').onclick=()=>selectScene(index-1);
$('#next').onclick=()=>selectScene(index+1);
$('#play').onclick=togglePlayback;
$('#photo').onclick=save;
$('#hide').onclick=toggleHUD;
$('#strike').onclick=strike;
$('#screen').onclick=fullscreen;
$('#screen').hidden=!document.fullscreenEnabled;
document.addEventListener('fullscreenchange',()=>{
  $('#screen path').setAttribute('d',document.fullscreenElement
    ? 'M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5'
    : 'M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5');
});
document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||e.defaultPrevented)return;
  const key=e.key.toLowerCase();
  if(key==='escape'){
    closeMenus();
    hud.hidden=false;
    return;
  }
  if(key==='arrowup'||key==='arrowdown'){
    const items=all('.menu:not([hidden]) button');
    if(items.length){
      const i=items.indexOf(document.activeElement);
      items[(i+items.length+(key==='arrowdown'?1:-1))%items.length].focus();
      e.preventDefault();
    }
    return;
  }
  const command={
    h:toggleHUD,p:save,l:strike,f:fullscreen,' ':togglePlayback,r:reset,
    arrowleft:()=>selectScene(index-1),arrowright:()=>selectScene(index+1),
    q:()=>setQuality(levels[(levels.indexOf(quality)+1)%levels.length])
  }[key];
  if(command||/^[1-4]$/.test(key)){
    e.preventDefault();
    if(e.repeat)return;
    closeMenus();
    if(command)command();
    else selectScene(Number(key)-1);
  }
});

const pointers=new Map();
let dragged=false;
function spread(){
  const [a,b]=pointers.values();
  return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
}
function magnify(factor){
  zoom=clamp(zoom*factor,.58,1.28);
  dirty=true;
}
canvas.addEventListener('pointerdown',e=>{
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  dragged=pointers.size>1;
});
canvas.addEventListener('pointermove',e=>{
  const last=pointers.get(e.pointerId);
  if(!last)return;
  const dx=e.clientX-last.x,dy=e.clientY-last.y;
  const distance=pointers.size===2?spread():0;
  last.x=e.clientX;last.y=e.clientY;
  if(distance){magnify(distance/spread());return;}
  if(dx||dy)dragged=true;
  const strength=camera().lens/innerHeight;
  orbit=clamp(orbit-dx*strength*1.28,-.48-preset.yaw,.48-preset.yaw);
  tilt=clamp(tilt-dy/innerHeight,.08-preset.horizon,.44-preset.horizon);
  dirty=true;
});
canvas.addEventListener('pointerup',e=>{
  pointers.delete(e.pointerId);
  if(!dragged&&hud.hidden&&pointers.size===0)toggleHUD();
});
canvas.addEventListener('pointercancel',e=>pointers.delete(e.pointerId));
canvas.addEventListener('dblclick',reset);
canvas.addEventListener('wheel',e=>{
  e.preventDefault();
  magnify(Math.exp(e.deltaY*.001*(e.deltaMode?16:1)));
},{passive:false});
window.addEventListener('resize',()=>{dirty=true;ignore=4;});
document.addEventListener('visibilitychange',()=>{previousTime=0;ignore=4;});
canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault();
  playing=false;
  dirty=false;
  notify('Restoring the view…');
});
canvas.addEventListener('webglcontextrestored',()=>location.reload());

// Frame-exact stills and offline sequences use the same camera and simulation as playback.
window.storm={
  seek(value){
    if(!Number.isFinite(value)||value<0)return;
    seconds=value;
    playing=false;
    manual=null;
    sync();
    paint();
  },
  get time(){return seconds;},
  get scene(){return preset.name;},
  get level(){return autoLevel;}
};
hud.hidden=params.has('clean');
sync();
paint();
$('#loading').hidden=true;
requestAnimationFrame(tick);
