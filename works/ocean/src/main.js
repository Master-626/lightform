import {renderer} from './renderer.js';
import {lighting, transitionLight} from './sky.js';

const $ = id => document.getElementById(id);
let canvas = $('ocean');
const q = new URLSearchParams(location.search);
const clamp = (x,low,high) => Math.min(high,Math.max(low,x));
function numeric(value, fallback, lo, hi) {
  return value !== null && value !== '' && Number.isFinite(+value) ? clamp(+value,lo,hi) : fallback;
}
function clock(value) {
  const m = Math.round(value*60);
  return [Math.floor(m/60)%24, m%60].map(n => String(n).padStart(2,'0')).join(':');
}
const qualities = ['low','medium','high'];
let quality = qualities.includes(q.get('quality')) ? q.get('quality') : 'medium';
const seed = numeric(q.get('seed'),24,0,2147483647)|0;
const scenes = [
  {id:'dawn', name:'First Light', label:'Dawn', hour:6.25, wind:5.5, scale:.8, chop:.71, foam:.36, storm:0},
  {id:'day', name:'Open Blue', label:'Day', hour:14.5, wind:10, scale:1.0, chop:.95, foam:.64, storm:0},
  {id:'sunset', name:'Golden Hour', label:'Sunset', hour:18, wind:12, scale:1, chop:1, foam:.66, storm:0},
  {id:'night', name:'Moonrise', label:'Night', hour:22, wind:7, scale:.85, chop:.81, foam:.47, storm:0},
  {id:'storm', name:'Squall', label:'Storm', hour:16.5, wind:21, scale:1.3, chop:1.19, foam:1, storm:1}
];
const controls = [
  ['hour','Time of day',0,24,1/12,clock],
  ['wind','Wind speed',0,28,.5,x => +x.toFixed(1) + ' m/s'],
  ['scale','Wave scale',.2,2,.05,x => +x.toFixed(2)+'×'],
  ['chop','Choppiness',0,1.5,.01,x => Math.round(x*100)+'%'],
  ['foam','Foam amount',0,1,.01,x => Math.round(x*100)+'%']
];
const waterKeys = ['wind','scale','chop','foam'];
const skyKeys = ['hour','storm'];
const parameters = [...waterKeys,...skyKeys];
const rad = Math.PI/180;
function cameraValues([yaw,pitch,height,fov]) {
  return {
    yaw: numeric(yaw,-1,-360,360)*rad,
    pitch: numeric(pitch,3.3,-12,42)*rad,
    height: numeric(height,3.75,2.35,22),
    fov: numeric(fov,50,28,76)*rad
  };
}
const targetCamera = cameraValues((q.get('cam') || '').split(','));
const camera = {...targetCamera};
let scene = scenes.find(s => s.id===q.get('preset')) || scenes[2];
const targetSettings = {};
for(const [id,,min,max] of controls) targetSettings[id] = numeric(q.get(id),scene[id],min,max);
targetSettings.storm = scene.storm;
const settings = {...targetSettings,boatEnabled: q.get('boat')==='0'?0:1,birds:q.get('birds')==='0'?0:1};
let t = numeric(q.get('time'),12.5,0,86400);
let paused = q.has('time') || q.get('paused')==='1';
let engine, dirty = true, resized = true, resetFoam = true, prev;
let frame, generation=0, recoveryTimer;
let impacts = [];
let light = lighting(settings.hour,settings.storm);
let previousLight, fade = 1;

const on = (id, click) => $(id).addEventListener('click',click);

function updateSlider(id) {
  const [, ,min,max,,format] = controls.find(c=>c[0]===id);
  const value = targetSettings[id];
  $(id).value = value;
  $(id).style.setProperty('--progress', ((value-min)/(max-min)*100)+'%');
  $(id).setAttribute('aria-valuetext',format(value));
  $(id+'Text').textContent = format(value);
}
function updateReadout(waveHeight) {
  const time = clock(settings.hour);
  const wind = +settings.wind.toFixed(1)+' m/s';
  const significant = waveHeight.toFixed(1)+' m';
  for (const [id,text] of [['clock',time],['speed',wind],['height',significant]]) {
    if($(id).textContent !== text) $(id).textContent = text;
  }
  const h = settings.hour;
  const icon = (h<5.8||h>18.7) ? 'moon' : (h<7.5||h>17.25) ? 'sunset' : 'sun';
  if ($('timeIcon').getAttribute('href')!=='#i-'+icon) $('timeIcon').setAttribute('href','#i-'+icon);
}
function updateUI() {
  $('sceneName').textContent = scene.name;
  const nav = $('presets');
  for (const button of nav.children) {
    const selected = button.dataset.id === scene.id;
    button.setAttribute('aria-pressed',String(selected));
    if (selected && nav.contains(document.activeElement)) button.focus({preventScroll:true});
  }
  for(const [id] of controls) updateSlider(id);
  $('sailboat').checked = !!settings.boatEnabled;
  $('flock').checked = !!settings.birds;
}
function choose(preset) {
  previousLight = light;
  fade = 0;
  scene = preset;
  for(const name of parameters) targetSettings[name] = scene[name];
  resetFoam = dirty = true;
  engine?.cancelPicks();
  impacts = [];
  updateUI();
}
function reset() {
  Object.assign(targetCamera,cameraValues([]));
  settings.boatEnabled = settings.birds = 1;
  choose(scene);
}
function playbackIcon() {
  $('play').querySelector('use').setAttribute('href',paused?'#i-play':'#i-pause');
  const action = paused?'Play':'Pause';
  $('play').title = action+' (Space)';
  $('play').setAttribute('aria-label',action);
}
function playback() {
  paused = !paused;
  prev = performance.now();
  playbackIcon();
}
function panel(open) {
  if (!open && $('panel').contains(document.activeElement)) document.activeElement.blur();
  $('panel').hidden = !open;
  $('settings').setAttribute('aria-expanded',String(open));
}
function togglePanel() { panel($('panel').hidden); }
function ui(visible, clean=false) {
  panel(false);
  $('interface').hidden = !visible;
  $('restore').hidden = visible || clean;
}
async function fullscreen() {
  if (document.fullscreenElement) await document.exitFullscreen();
  else if(document.fullscreenEnabled) await document.documentElement.requestFullscreen();
}
function initUI() {
  for (const preset of scenes) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'preset';
    button.dataset.id = preset.id;
    button.innerHTML = '<span class="thumb"></span>'+preset.label;
    button.querySelector('span').style.backgroundImage = 'url(scenes/'+preset.id+'.webp)';
    button.title = preset.name + ' ('+(scenes.indexOf(preset)+1)+')';
    button.addEventListener('click',event=>{
      choose(preset);
      panel(false);
      if(event.detail>0) canvas.focus({preventScroll:true});
    });
    $('presets').append(button);
  }
  for(const [id,name,min,max,step] of controls) {
    const row = document.createElement('div');
    row.className = 'track';
    row.innerHTML = `<label for="${id}">${name} <output id="${id}Text" for="${id}"></output></label>
      <input id="${id}" type="range" min="${min}" max="${max}" step="${step}">`;
    $('sliders').append(row);
    $(id).addEventListener('input',()=>{
      targetSettings[id] = +$(id).value;
      if(id!=='hour') resetFoam = true;
      else fade = 1;
      dirty = true;
      updateSlider(id);
    });
  }
  for(const [el,flag] of [['sailboat','boatEnabled'],['flock','birds']]) {
    $(el).addEventListener('change',()=>{settings[flag] = +$(el).checked; dirty=true});
  }
  $('quality').value = quality;
  $('quality').addEventListener('change',()=>{
    quality = $('quality').value;
    rebuild();
  });
  on('retry',()=>{
    const fresh = canvas.cloneNode();
    canvas.replaceWith(fresh);
    canvas = fresh;
    listen();
    rebuild();
  });
  on('settings',togglePanel);
  on('close',()=>{panel(false);$('settings').focus()});
  on('reset',reset);
  on('play',playback);
  on('expand',fullscreen);
  on('hide',()=>ui(false));
  on('restore',()=>ui(true));
  if(!document.fullscreenEnabled) $('expand').hidden = true;
  document.addEventListener('fullscreenchange',()=>{
    const full = document.fullscreenElement;
    const label = full?'Exit fullscreen':'Enter fullscreen';
    $('expand').querySelector('use').setAttribute('href',full?'#i-shrink':'#i-expand');
    $('expand').title = label+' (F)';
    $('expand').setAttribute('aria-label',label);
  });
  document.addEventListener('keydown',event=>{
    if(!engine || event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
    if(event.target.matches('select') && event.key!=='Escape') return;
    if(!$('panel').hidden && event.target.matches('input') && (event.key.startsWith('Arrow') || event.key===' ')) return;
    const key = event.key.toLowerCase();
    if(key===' ' && event.target.matches('button')) return;
    if(key==='escape') ui(true);
    if(key==='h') ui($('interface').hidden,true);
    if(key==='f') fullscreen();
    if(key==='r') reset();
    if(key==='c') { if($('interface').hidden) ui(true); togglePanel(); }
    if(key===' ') {event.preventDefault(); playback()}
    if(/^[1-5]$/.test(key)) choose(scenes[+key-1]);
    if(key==='arrowleft' || key==='arrowright') {
      event.preventDefault();
      const index = scenes.indexOf(scene) + (key==='arrowleft' ? -1 : 1);
      choose(scenes[(index+scenes.length) % scenes.length]);
    }
  });
  updateUI();
  playbackIcon();
  ui(q.get('ui')!=='0',true);
}

function splash(x,y) { engine?.pick(x/innerWidth,1-y/innerHeight); }
function zoom(delta) {
  targetCamera.height = clamp(targetCamera.height*Math.exp(delta*.00084),2.35,22);
  targetCamera.fov = clamp(targetCamera.fov*Math.exp(delta*.00022),32*rad,68*rad);
  dirty = true;
}
function listen() {
  const pointers = new Map();
  let travel=0, lastSplash=0;
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    if(event.target!==canvas) return;
    pointers.clear();
    suspend('Restoring ocean');
    recoveryTimer = setTimeout(()=>showError('Graphics recovery is taking longer than expected.'),15000);
  });
  canvas.addEventListener('webglcontextrestored',event=>{
    if(event.target===canvas) rebuild();
  });
  function pinch() {
    const [a,b] = [...pointers.values()];
    return Math.hypot(a.x-b.x,a.y-b.y);
  }
  canvas.addEventListener('pointerdown',event=>{
    const {clientX:x,clientY:y,pointerId:id} = event;
    if(!engine || event.button!==0) return;
    const dismissed = !$('panel').hidden;
    panel(false);
    canvas.setPointerCapture(id);
    pointers.set(id,{x,y});
    travel = pointers.size===1&&!dismissed ? 0 : 10;
  });
  canvas.addEventListener('pointermove',event=>{
    const pos = pointers.get(event.pointerId);
    if(!engine || !pos) return;
    const before = pointers.size===2 ? pinch() : 0;
    const {clientX:x,clientY:y} = event;
    const dx=x-pos.x,dy=y-pos.y;
    travel += Math.hypot(dx,dy);
    Object.assign(pos,{x,y});
    if(before) zoom((before-pinch())*4);
    else if(event.shiftKey) {
      if(performance.now()-lastSplash>85) {splash(x,y);lastSplash=performance.now()}
    } else {
      targetCamera.yaw -= dx*camera.fov/innerHeight;
      targetCamera.pitch = clamp(targetCamera.pitch-dy*camera.fov/innerHeight,-12*rad,42*rad);
      dirty = true;
    }
  });
  canvas.addEventListener('pointerup',event=>{
    if (!pointers.has(event.pointerId)) return;
    pointers.delete(event.pointerId);
    if(travel<5) splash(event.clientX,event.clientY);
  });
  canvas.addEventListener('pointercancel',e=>pointers.delete(e.pointerId));
  canvas.addEventListener('wheel',event=>{
    event.preventDefault();
    if(!engine) return;
    zoom(clamp(event.deltaY*(event.deltaMode?24:1),-240,240));
  },{passive:false});
}

function paint(dt,updateOcean) {
  if(resized) {
    const limit = quality==='high'? 8294400 : quality==='low'? 900000 : 2457600;
    // Supersample high quality even on a 1x display, within the 4K budget.
    const density = quality==='high' ? 2 : Math.min(devicePixelRatio,quality==='low'?1:2);
    const ratio = Math.min(density,
      Math.sqrt(limit/Math.max(1,innerWidth*innerHeight)), engine.maxSize/Math.max(innerWidth,innerHeight));
    const width = Math.max(2,Math.round(innerWidth*ratio));
    const height = Math.max(2,Math.round(innerHeight*ratio));
    engine.resize(width,height);
    resized = false;
  }
  impacts = impacts.filter(({start})=>t-start<3.8);
  const drops = impacts.flatMap(({point,start})=>[point[0],point[1],t-start,point[2]]);
  light = fade<1 ? transitionLight(previousLight,lighting(targetSettings.hour,targetSettings.storm),fade)
                 : lighting(settings.hour,settings.storm);
  const waveHeight = engine.render({camera,settings,light,t,dt,drops,reset:resetFoam,updateOcean});
  updateReadout(waveHeight);
  resetFoam = dirty = false;
}

function approach(object,target,keys,blend) {
  let changed=false;
  for (const key of keys) {
    const delta = target[key]-object[key];
    if(delta!==0) {
      object[key] = Math.abs(delta)<.0001 ? target[key]:object[key]+delta*blend;
      changed=true;
    }
  }
  return changed;
}
function animate() {
  if(!engine) return;
  for(const point of engine.pollPicks()) {
    if(paused) playback();
    impacts.push({point,start:t});
    if(impacts.length>12) impacts.shift();
  }
  const now = performance.now();
  const dt = Math.min(quality==='low' ? .25 : .1,(now-prev)*.001);
  prev = now;
  if(!paused) t += dt;
  if(fade<1) {
    fade = Math.min(1,fade+dt*1.2);
    dirty = true;
  }
  const look = approach(camera,targetCamera,Object.keys(camera),1-Math.exp(-dt*13));
  const blend = paused ? 1 : 1-Math.exp(-dt*9);
  const waterChanged = approach(settings,targetSettings,waterKeys,blend);
  const skyChanged = approach(settings,targetSettings,skyKeys,blend);
  if(paused && waterChanged) resetFoam = true;
  if(!paused || dirty || waterChanged || skyChanged || look) paint(paused?0:dt,waterChanged||!paused);
  frame = requestAnimationFrame(animate);
}

function suspend(message) {
  generation++;
  cancelAnimationFrame(frame);
  clearTimeout(recoveryTimer);
  engine = null;
  document.body.classList.add('loading');
  $('loadingText').textContent = message;
  $('loading').hidden = false;
  $('error').hidden = true;
}
function showError(message) {
  $('loading').hidden = true;
  $('errorText').textContent = message;
  $('error').hidden = false;
}
async function rebuild() {
  engine?.dispose();
  suspend('Loading ocean');
  const current = generation;
  try {
    const next = await renderer(canvas,{seed,quality});
    if(current!==generation) {
      next.dispose();
      return;
    }
    engine = next;
    resized = resetFoam = true;
    paint(0,true);
    window.pelagic = capture;
    document.body.classList.remove('loading');
    prev = performance.now();
    frame = requestAnimationFrame(animate);
  } catch (error) {
    if(current!==generation) return;
    engine?.dispose();
    engine = null;
    showError(error.message || 'Unable to start the ocean renderer.');
  }
}

const capture = {
  // Frame stepping is independent of wall time for both stills and recordings.
  seek(seconds,pose) {
    if(!engine) return;
    engine.cancelPicks();
    if (pose) Object.assign(targetCamera,cameraValues(pose));
    t = numeric(seconds,t,0,86400);
    fade = 1;
    paused = resetFoam = true;
    impacts = [];
    Object.assign(camera,targetCamera);
    Object.assign(settings,targetSettings);
    playbackIcon();
    paint(0,true);
  },
  step(delta=1/30,pose) {
    if(!engine) return;
    if (pose) {
      Object.assign(targetCamera,cameraValues(pose));
      Object.assign(camera,targetCamera);
    }
    if(!paused) playback();
    const dt = numeric(delta,1/30,0,1);
    t += dt;
    paint(dt,dt>0);
  },
  get time() {return t},
  get paused() {return paused},
  get ready() {return !!engine},
  get quality() {return quality}
};

initUI();
listen();
window.addEventListener('resize',()=>{resized=dirty=true});
document.addEventListener('visibilitychange',()=>{prev=performance.now()});
rebuild();
