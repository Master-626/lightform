'use strict';

const find = selector => document.querySelector(selector);
const canvas = find('#valley');
const ui = find('#interface');
const splash = find('#start');
const options = new URLSearchParams(location.search);
const buttons = Array.from(document.querySelectorAll('#presets button'));
const modes = Array.from(document.querySelectorAll('[data-mode]'));
const quality = find('#quality');
const motionOff = matchMedia('(prefers-reduced-motion: reduce)');
const coarse = matchMedia('(pointer: coarse)');
if(coarse.matches)find('[data-mode=fly] small').textContent='Drag to look · Use the pad to move';
const panels = [[find('#tune'),find('#settings')],[find('#mode'),find('#cameras')]];
const keySet = new Set(), pointers = new Map();

let view;
let index = Math.max(0,scenes.findIndex(s=>s.id===options.get('preset')));
let pose = composeState(scenes[index]);
let mode = 'orbit', transition = null, tourTime = 0;
let time = 3, wind = 2;
let paused = options.has('paused') ? options.get('paused')==='1' : motionOff.matches;
let clean = options.get('ui')==='0';
let dirty = true, resized = true, lost = false;
let noticeTimer, capturePending = false;
let tabFocus=false;
let padX = 0, padZ = 0;
let aspect=1, narrow=0;
let lastTick=0, lastDraw=0, animationFrame=0;
const weather = {mist:1,breeze:1,exposure:1};

function notify(message){
  const note=find('#notice');
  note.textContent=message;
  note.classList.add('show');
  clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>note.classList.remove('show'),2450);
}
function closePanels(keep=null){
  for(const [button,panel] of panels){
    if(panel===keep)continue;
    panel.hidden=true;
    button.setAttribute('aria-expanded','false');
  }
}
for(const [button,panel] of panels){
  button.onclick=()=>{
    closePanels(panel);
    panel.hidden=!panel.hidden;
    button.setAttribute('aria-expanded',String(!panel.hidden));
  };
  panel.querySelector('.close').onclick=()=>{closePanels();button.focus()};
}
document.addEventListener('pointerdown',event=>{
  tabFocus=false;
  if(!panels.some(([btn,panel])=>panel.contains(event.target)||btn.contains(event.target)))closePanels();
});
function showUI(visible){
  closePanels();
  clean=!visible;
  ui.hidden=clean;
  document.body.classList.toggle('clean',clean);
  if(clean)canvas.focus({preventScroll:true});
}
function setPaused(value){
  paused=value;
  const label=paused?'Play':'Pause';
  const button=find('#pause');
  button.dataset.tip=label+' · Space';
  button.setAttribute('aria-label',label+' animation');
  find('#playShape').setAttribute('d',paused?'M7 5.5v13l11-6.5Z':'M8.2 5.7v12.6m7.6-12.6v12.6');
  find('#playShape').setAttribute('fill',paused?'currentColor':'none');
  lastDraw=0;
  dirty=true;
}
function mark(indexOfScene){
  index=indexOfScene;
  buttons.forEach((btn,i)=>btn.setAttribute('aria-pressed',String(i===index)));
  canvas.dataset.preset=scenes[index].id;
}
function setMode(name){
  mode=name;
  find('#mode use').setAttribute('href','#'+name+'Icon');
  const title=name[0].toUpperCase()+name.slice(1);
  find('#mode span').textContent=title;
  find('#mode').setAttribute('aria-label','Camera mode · '+title);
  for(let btn of modes)btn.setAttribute('aria-pressed',String(btn.dataset.mode===mode));
  find('#pad').hidden=mode!=='fly'||!coarse.matches;
  canvas.dataset.mode=mode;
  keySet.clear();
  clearPad();
  closePanels();
  dirty=true;
}
function changeScene(i,reset=false){
  const target=scenes[i];
  if(!reset)mark(i);
  setMode('orbit');
  const duration=motionOff.matches?0:reset?550:1050;
  if(duration){
    // Return from multiple revolutions in fly mode by the shortest arc.
    const turn=pose.yaw-target.yaw;
    const yaw=target.yaw+Math.atan2(Math.sin(turn),Math.cos(turn));
    transition={from:{...pose,yaw},to:target,start:performance.now(),duration};
  }else{
    transition=null;
    pose=composeState(target);
  }
}
function chooseMode(name){
  if(mode===name){closePanels();return}
  if(transition||mode==='tour'){
    pose={...composeState(scenes[index]),eye:pose.eye,yaw:pose.yaw,pitch:pose.pitch,fov:pose.fov};
    transition=null;
  }
  setMode(name);
  if(name==='tour'){
    tourTime=index*shotLength;
    pose=journey(tourTime);
    setPaused(false);
  }else if(name==='fly'){
    notify(coarse.matches?'Drag to look · Use the pad to move':'Drag to look · WASD to move · Q/E for height');
  }else{
    changeScene(index,true);
  }
}
buttons.forEach((btn,i)=>btn.onclick=()=>changeScene(i));
modes.forEach(btn=>btn.onclick=()=>chooseMode(btn.dataset.mode));
find('#reset').onclick=()=>changeScene(index,true);
find('#hide').onclick=()=>showUI(false);
find('#pause').onclick=()=>setPaused(!paused);

for(let id in weather){
  const input=find('#'+id);
  input.oninput=()=>{
    weather[id]=Number(input.value)*.01;
    find('output[for='+id+']').value=input.value+'%';
    dirty=true;
  };
}
if(['high','medium','low'].includes(options.get('quality')))quality.value=options.get('quality');
quality.onchange=()=>{
  autoLevel=3;
  resetMeasurements();
  resized=dirty=true;
};
find('#defaults').onclick=()=>{
  for(let id in weather){
    const input=find('#'+id);
    input.value=100;
    input.oninput();
  }
  quality.value='auto';
  quality.onchange();
};

const full=find('#full');
if(!document.fullscreenEnabled)full.hidden=true;
full.onclick=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{notify('Fullscreen is unavailable in this window')}
};
document.addEventListener('fullscreenchange',()=>{
  const active=!!document.fullscreenElement;
  full.dataset.tip=active?'Exit fullscreen':'Fullscreen';
  full.setAttribute('aria-label',active?'Exit fullscreen':'Enter fullscreen');
  find('#fullShape').setAttribute('d',active?'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5':'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5');
});

// Orbit about a point on the garden path. A bounded arc preserves the
// composition, and the free camera can leave that arc in any direction.
function heading(yaw,pitch){
  return [Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
}
function leaveTour(){
  const {eye,yaw,pitch,fov}=pose;
  pose={...composeState(scenes[index]),eye,yaw,pitch,fov};
  setMode('orbit');
}
function steer(dx,dy){
  if(!dx&&!dy)return;
  if(mode==='tour')leaveTour();
  const current=transition?transition.to:pose;
  transition=null;
  const {yaw,pitch,eye,fov}=current;
  if(mode==='orbit'){
    const home=scenes[index];
    const y=clamp(yaw-dx,home.yaw-.265,home.yaw+.265);
    const p=clamp(pitch+dy,-.26,.20);
    const before=heading(yaw,pitch), after=heading(y,p);
    pose={...current,yaw:y,pitch:p,eye:eye.map((v,i)=>v+5.7*(before[i]-after[i]))};
  }else{
    pose={...current,yaw:yaw+dx,pitch:clamp(pitch-dy,-1.38,1.38),fov};
  }
  dirty=true;
}
function move(dx,dy,dz){
  const {eye,yaw,pitch}=pose;
  const angle=yaw+.061*narrow;
  const dir=heading(angle,pitch-.051*narrow);
  pose={...pose,eye:[
    clamp(eye[0]+Math.cos(angle)*dx+dir[0]*dz,-24,29),
    clamp(eye[1]+dy+dir[1]*dz,3.05,25),
    clamp(eye[2]-Math.sin(angle)*dx+dir[2]*dz,-6,57)
  ]};
  dirty=true;
}
function zoom(delta){
  if(mode==='tour')leaveTour();
  if(transition){pose=composeState(transition.to);transition=null}
  if(mode==='fly')move(0,0,-delta*4);
  else pose={...pose,fov:clamp(pose.fov*Math.exp(delta),.32,1.12)};
  dirty=true;
}
function pinchSpan(){
  const [a,b]=pointers.values();
  return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
}
canvas.onpointerdown=event=>{
  if(event.button!==0)return;
  canvas.setPointerCapture(event.pointerId);
  canvas.classList.add('dragging');
  pointers.set(event.pointerId,{x:event.clientX,y:event.clientY,tap:pointers.size===0});
  if(pointers.size>1)for(const p of pointers.values())p.tap=false;
};
canvas.onpointermove=e=>{
  const p=pointers.get(e.pointerId);
  if(!p)return;
  const dx=e.clientX-p.x, dy=e.clientY-p.y;
  const span=pointers.size===2?pinchSpan():0;
  if(p.tap&&Math.hypot(dx,dy)<3)return;
  p.x=e.clientX;p.y=e.clientY;p.tap=false;
  if(span) zoom(Math.log(span/pinchSpan()));
  if(pointers.size===1){
    const unit=(mode==='fly'?1.54:.72)*pose.fov/Math.min(innerWidth,innerHeight);
    steer(dx*unit,dy*unit);
  }
};
function releasePointer(e){
  const p=pointers.get(e.pointerId);
  if(p&&p.tap&&clean&&e.type==='pointerup')showUI(true);
  pointers.delete(e.pointerId);
  if(!pointers.size)canvas.classList.remove('dragging');
}
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=releasePointer;
canvas.addEventListener('wheel',e=>{
  e.preventDefault();
  zoom(clamp(e.deltaY*(e.deltaMode? .032 : .00115),-.29,.29));
},{passive:false});
canvas.ondblclick=()=>changeScene(index,true);

const pad=find('#pad');
function clearPad(){
  padX=padZ=0;
  pad.firstElementChild.style.transform='';
}
pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);pad.onpointermove(e)};
pad.onpointermove=e=>{
  if(!pad.hasPointerCapture(e.pointerId))return;
  const box=pad.getBoundingClientRect();
  const x=e.clientX-box.x-box.width/2, y=e.clientY-box.y-box.height/2;
  const r=Math.max(box.width*.3,Math.hypot(x,y));
  padX=x/r;padZ=-y/r;
  pad.firstElementChild.style.transform='translate('+padX*26+'px,'+-padZ*26+'px)';
};
pad.onlostpointercapture=clearPad;
window.addEventListener('blur',()=>{keySet.clear();pointers.clear();canvas.classList.remove('dragging');clearPad()});

window.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey)return;
  const k=e.key.toLowerCase();
  if(k==='tab')tabFocus=true;
  if(k==='escape'){
    if(clean)showUI(true);
    else closePanels();
    return;
  }
  if((k===' '||k.startsWith('arrow'))&&e.target.matches?.('input,select'))return;
  if(k===' '&&tabFocus&&e.target.matches?.('button'))return;
  if(k.startsWith('arrow')||k===' ')e.preventDefault();
  if(e.repeat)return;
  if(k>='1'&&k<='4'&&k.length===1)changeScene(+k-1);
  if(k==='f')chooseMode(mode==='fly'?'orbit':'fly');
  if(k==='t')chooseMode(mode==='tour'?'orbit':'tour');
  if(k==='r')changeScene(index,true);
  if(k===' ')setPaused(!paused);
  if(k==='h')showUI(clean);
  if(k==='p')capture();
  const flyKey=['w','a','s','d','q','e'].includes(k);
  if(flyKey&&mode!=='fly')chooseMode('fly');
  if(k.startsWith('arrow')&&mode==='tour')leaveTour();
  if(e.shiftKey)keySet.add('shift');
  if(flyKey||k.startsWith('arrow')){
    keySet.add(k);
    // A brief tap may begin and end between two animation frames.
    controls(1/60);
  }
});
window.addEventListener('keyup',e=>keySet.delete(e.key.toLowerCase()));
function axis(pos,neg){
  return Number(keySet.has(pos))-Number(keySet.has(neg));
}
function controls(dt){
  const x=axis('arrowright','arrowleft'), y=axis('arrowup','arrowdown');
  const speed=mode==='fly'?1.06:.33;
  if(x||y)steer(x*dt*speed*(mode==='fly'?1:-1),y*dt*speed*(mode==='fly'?-1:1));
  if(mode!=='fly')return;
  const side=axis('d','a')+padX, up=axis('e','q'), z=axis('w','s')+padZ;
  if(side||up||z){
    transition=null;
    const step=dt*(keySet.has('shift')?8:3.5)/Math.max(1,Math.hypot(side,up,z));
    move(side*step,up*step,z*step);
  }
}

// Pixel budgets are in physical pixels. The fog pass also changes
// resolution and integration count when crossing quality levels.
const budgets=[
  {dpr:.78,pixels:518400,fog:0},
  {dpr:1,pixels:921600,fog:0},
  {dpr:1.25,pixels:1440000,fog:1},
  {dpr:1.6,pixels:2073600,fog:1},
  {dpr:2,pixels:3686400,fog:2}
];
let autoLevel=3, samples=0, spent=0, goodWindows=0;
function resetMeasurements(){samples=spent=goodWindows=lastDraw=0}
function measure(now){
  if(quality.value!=='auto'||paused||!lastDraw||resized)return;
  spent+=now-lastDraw;
  samples++;
  if(spent<1300||samples<5)return;
  const ms=spent/samples;
  samples=spent=0;
  goodWindows=ms<19?goodWindows+1:0;
  let next=autoLevel;
  if(ms>36)next=Math.max(0,autoLevel-1);
  if(goodWindows>=3)next=Math.min(4,autoLevel+1);
  if(next!==autoLevel){
    autoLevel=next;
    resized=true;
    resetMeasurements();
  }
}
function sizeView(exporting=false){
  const level=({low:0,medium:2,high:4,auto:autoLevel})[quality.value];
  const profile=budgets[level];
  const w=Math.max(innerWidth,1),h=Math.max(innerHeight,1);
  aspect=w/h;
  narrow=ease((1.3-aspect)/.73);
  const factor=exporting ?
    Math.min(3840/Math.max(w,h),Math.sqrt(8294400/(w*h)),Math.max(devicePixelRatio,1920/Math.max(w,h))) :
    Math.min(profile.dpr,devicePixelRatio,Math.sqrt(profile.pixels/(w*h)),3840/Math.max(w,h));
  const width=Math.max(1,Math.round(w*factor)),height=Math.max(1,Math.round(h*factor));
  view.resize(width,height,exporting?2:profile.fog);
  if(!exporting)find('#resolution').textContent=width+' × '+height;
  resized=exporting;
  resetMeasurements();
}
window.addEventListener('resize',()=>{resized=dirty=true});
document.addEventListener('visibilitychange',()=>{
  lastTick=0;
  resetMeasurements();
  dirty=true;
});
function renderState(){
  const s=composeState(pose,time,wind);
  // Keep both ends of the bridge within reach of a portrait screen.
  s.fov=Math.min(1.58,2*Math.atan(Math.tan(pose.fov*.5)*clamp((.95+.05*narrow)/aspect,1,2.12)));
  s.yaw+=.061*narrow;
  s.pitch-=.051*narrow;
  s.mistWeight*=weather.mist;
  s.speed*=weather.breeze;
  s.gain*=weather.exposure;
  return s;
}

function capture(){
  if(capturePending||find('#photo').disabled||lost)return;
  capturePending=true;
  find('#photo').disabled=true;
  closePanels();
  dirty=true;
}
find('#photo').onclick=capture;
function saveImage(){
  const name='bamboo-veil-'+scenes[index].id+'.png';
  const dimensions=canvas.width+' × '+canvas.height;
  canvas.toBlob(blob=>{
    find('#photo').disabled=false;
    if(!blob){notify('Could not save this frame');return}
    const link=document.createElement('a');
    link.href=URL.createObjectURL(blob);
    link.download=name;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    notify('Image saved · '+dimensions);
  },'image/png');
  capturePending=false;
  dirty=true; // restore the working resolution on the next available frame
}
function frame(now){
  animationFrame=requestAnimationFrame(frame);
  if(lost||document.hidden)return;
  const dt=lastTick?clamp((now-lastTick)*.001,0,.12):0;
  lastTick=now;
  if(transition){
    const f=ease((now-transition.start)/transition.duration);
    if(f===1){
      pose=composeState(transition.to);
      transition=null;
    }else pose=blendScenes(transition.from,transition.to,f);
    dirty=true;
  }
  if(!paused){
    if(mode==='tour'){
      tourTime+=dt;
      pose=journey(tourTime);
      if(pose.index!==index)mark(pose.index);
    }
    time+=dt;
    wind+=dt*pose.speed*weather.breeze;
    dirty=true;
  }
  controls(dt);
  if(!dirty||!view.ready())return;
  measure(now);
  if(resized||capturePending)sizeView(capturePending);
  lastDraw=now;
  view.render(renderState());
  dirty=false;
  if(capturePending)saveImage();
}

function showStatus(text){
  ui.hidden=true;
  splash.querySelector('span').textContent=text;
  splash.hidden=false;
}
function init(){
  try{
    view=createView(canvas);
    if(!lost){
      const initial=options.get('mode');
      setMode(initial==='tour'||initial==='fly'?initial:'orbit');
      if(mode==='tour')tourTime=index*shotLength;
    }
    setPaused(paused);
    mark(index);
    sizeView();
    view.render(renderState());
    dirty=false;
    lost=false;
    splash.hidden=true;
    showUI(!clean);
    animationFrame=requestAnimationFrame(frame);
  }catch(error){
    showStatus('This valley needs WebGL2. Enable graphics acceleration and reload.');
    if(canvas.getContext('webgl2'))throw error;
  }
}
canvas.addEventListener('webglcontextlost',event=>{
  event.preventDefault();
  cancelAnimationFrame(animationFrame);
  lost=true;
  keySet.clear();
  clearPad();
  lastTick=0;
  capturePending=false;
  find('#photo').disabled=false;
  showStatus('Restoring the valley…');
});
canvas.addEventListener('webglcontextrestored',init);
init();
