import {createRenderer} from './renderer.js';
import {Orbit,presets,clamp} from './camera.js';

const $=id=>document.getElementById(id);
const canvas=$('view');
const opt=new URLSearchParams(location.search);
const number=(name,def)=>opt.has(name) && Number.isFinite(+opt.get(name)) ? +opt.get(name):def;
const still=opt.has('t');
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const orbit=new Orbit();
const tiers=[
  {pixels:639000, samples:16, error:17},
  {pixels:930000, samples:23, error:13},
  {pixels:1690000,samples:32, error:9},
  {pixels:3000000,samples:44, error:6.5}
];

let renderer, active, playing=!still&&!reduce, time=0, tier=2;
let cut=true, settle=0, needsFrame=true, last=0;
let fpsStart=0, frameCount=0, slow=0, fast=0;
let timer;
const pointers=new Map();

function invalidate(reset=false) {
  needsFrame=true;
  if(reset) {cut=true;settle=0;}
}
function notice(text) {
  $('notice').textContent=text;
  $('notice').hidden=false;
  clearTimeout(timer);
  timer=setTimeout(()=>{$('notice').hidden=true;},1800);
}
function updateLabels(){
  $('angle').textContent=Number($('sun').value).toFixed(1)+'°';
  $('metres').textContent=Number($('fog').value).toLocaleString('en-US')+' m';
  const e=Number($('ev').value);
  $('stops').textContent=(e>0?'+':'')+e.toFixed(1)+' EV';
}
function motion(value) {
  playing=value;
  const action=playing?'Pause':'Play';
  $('motion').classList.toggle('stopped',!playing);
  $('motion').title=action+' (Space)';
  $('motion').setAttribute('aria-label',action);
  fpsStart=0;
  if(!playing) $('fps').textContent='Paused';
  invalidate(true);
}
function selectView(idx) {
  active=(idx+presets.length)%presets.length;
  const v=presets[active];
  orbit.set(v,innerWidth/innerHeight);
  time=v.time;
  $('glide').checked=!reduce;
  $('title').textContent=v.name;
  $('index').textContent=String(active+1).padStart(2,'0');
  $('counter').style.setProperty('--progress',((active+1)/presets.length)*100+'%');
  for(const [i,b] of [...$('views').children].entries())
    b.setAttribute('aria-current',i===active?'true':'false');
  $('sun').value=v.sun;
  $('fog').value=v.fog;
  $('ev').value=0;
  updateLabels();
  invalidate(true);
}
function panel(open) {
  $('panel').hidden=!open;
  $('tune').setAttribute('aria-expanded',String(open));
}
function toggleUI(){
  panel(false);
  $('ui').hidden=!$('ui').hidden;
  if($('ui').hidden) document.activeElement?.blur();
}
async function fullscreen(){
  try {
    if(document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch { notice('Fullscreen unavailable'); }
}
function resize(){
  const scale=Math.min(devicePixelRatio,2,Math.sqrt(3200000/(innerWidth*innerHeight)));
  canvas.width=Math.max(2,Math.round(innerWidth*scale));
  canvas.height=Math.max(2,Math.round(innerHeight*scale));
  orbit.aspect=canvas.width/canvas.height;
  invalidate(true);
}

function draw({frozen=false,quality,repeat=1}={}) {
  const q=quality??tiers[$('quality').value==='auto'?tier:Number($('quality').value)];
  const scale=Math.min(1,Math.sqrt(q.pixels/(canvas.width*canvas.height)));
  const camera=orbit.camera(renderer.heightAt);
  const settings={time,still:frozen,samples:q.samples,error:q.error,
    w:Math.round(canvas.width*scale),h:Math.round(canvas.height*scale),
    elevation:Number($('sun').value),cloudLine:Number($('fog').value),
    exposure:2**Number($('ev').value)};
  for(let i=0;i<repeat;i++) {
    renderer.render(camera,{...settings,cut});
    cut=false;
  }
  needsFrame=false;
}

// Use windows of presented frames. A slower recovery avoids bouncing
// between neighbouring tiers on machines near a threshold.
function measure(ts) {
  if(!fpsStart) {fpsStart=ts;frameCount=0;return;}
  frameCount++;
  if(ts-fpsStart<1150) return;
  const fps=frameCount*1000/(ts-fpsStart);
  $('fps').textContent=fps.toFixed(fps<10?1:0)+' FPS';
  fpsStart=ts;frameCount=0;
  if($('quality').value!=='auto') return;
  slow=fps<32 ? slow+1:0;
  fast=fps>54 ? fast+1:0;
  if((slow>=2||fps<16)&&tier>0) {tier--;slow=fast=0;invalidate(true);}
  if(fast>=4&&tier<3) {tier++;slow=fast=0;invalidate(true);}
}
function animate(ts) {
  const dt=last?clamp((ts-last)*.001,.001,.105):0;
  last=ts;
  const moving=orbit.update(dt);
  if(playing) {
    time+=dt;
    if($('glide').checked) orbit.pathTime+=dt;
    measure(ts);
  }
  if(moving) {settle=0;needsFrame=true;}
  if(!playing && !moving && !still && settle<7) {
    if(!settle) cut=true;
    settle++;needsFrame=true;
  }
  if((playing||needsFrame)&&!document.hidden) draw({frozen:!playing&&!moving});
  requestAnimationFrame(animate);
}
function save(){
  if(!renderer||$('photo').disabled) return;
  $('photo').disabled=true;
  notice('Rendering image…');
  requestAnimationFrame(()=>{
    cut=true;
    draw({frozen:true,quality:tiers[3],repeat:5});
    canvas.toBlob(blob=>{
      $('photo').disabled=false;
      if(!blob) {notice('Image unavailable');return;}
      const link=document.createElement('a');
      link.href=URL.createObjectURL(blob);
      link.download='alpenglow-'+presets[active].name.toLowerCase().replaceAll(' ','-')+'.png';
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),5000);
      notice('Image saved');
    });
    cut=true;
  });
}

for(const [i,v] of presets.entries()){
  const button=document.createElement('button');
  button.title=v.name+' ('+(i+1)+')';
  button.setAttribute('aria-label',v.name);
  button.innerHTML='<img src="assets/view-'+(i+1)+'.jpg" alt="" draggable="false">';
  button.onclick=()=>selectView(i);
  $('views').append(button);
}
$('motion').onclick=()=>motion(!playing);
$('expand').onclick=fullscreen;
$('expand').hidden=!document.fullscreenEnabled;
$('tune').onclick=()=>panel($('panel').hidden);
$('photo').onclick=save;
$('reset').onclick=()=>selectView(active);
$('hide').onclick=toggleUI;
$('meter').onchange=()=>{$('fps').hidden=!$('meter').checked;};
for(const id of ['sun','fog','ev','quality']) $(id).oninput=()=>{updateLabels();invalidate(true);};
document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||!renderer) return;
  const key=e.key.toLowerCase();
  if(key==='escape') {panel(false);$('ui').hidden=false;return;}
  const adjusting=e.target.matches('input,select');
  if(adjusting && ['arrowleft','arrowright',' '].includes(key)) return;
  if(e.repeat && key!=='arrowleft' && key!=='arrowright') return;
  switch(key) {
    case 'h': toggleUI(); break;
    case 'p': save(); break;
    case 'f': fullscreen(); break;
    case 's': $('ui').hidden=false;panel($('panel').hidden);break;
    case 'g': $('meter').click(); break;
    case 'r': selectView(active);break;
    case ' ': motion(!playing);break;
    case 'arrowleft': selectView(active-1);break;
    case 'arrowright': selectView(active+1);break;
    default:
      if(!/^[1-4]$/.test(key))return;
      selectView(Number(key)-1);
  }
  e.preventDefault();
});
function span(){
  const [a,b]=pointers.values();
  return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
}
let moved=false;
canvas.addEventListener('contextmenu',event=>event.preventDefault());
canvas.addEventListener('pointerdown',e=>{
  panel(false);
  canvas.setPointerCapture(e.pointerId);
  if(!e.isPrimary && e.pointerType!=='touch') return;
  pointers.set(e.pointerId,e);
  moved=pointers.size>1;
});
canvas.addEventListener('pointermove',e=>{
  const prev=pointers.get(e.pointerId);
  if(!prev) return;
  const dx=e.clientX-prev.clientX,dy=e.clientY-prev.clientY;
  if(!moved && Math.abs(dx)+Math.abs(dy)<3) return;
  moved=true;
  const old=pointers.size===2?span():0;
  pointers.set(e.pointerId,e);
  if(pointers.size===1) orbit.rotate(dx,dy);
  if(pointers.size===2 && old>0) orbit.zoom(old/Math.max(1,span()));
  $('glide').checked=false;
  invalidate();
});
for(const event of ['pointerup','pointercancel','lostpointercapture'])
  canvas.addEventListener(event,e=>{
    if(event==='pointerup'&&!moved&&$('ui').hidden) toggleUI();
    pointers.delete(e.pointerId);
  });
canvas.addEventListener('wheel',e=>{
  e.preventDefault();
  const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?innerHeight:1);
  orbit.zoom(Math.exp(clamp(delta*.001,-.28,.28)));
  $('glide').checked=false;
  invalidate();
},{passive:false});
window.addEventListener('resize',resize);
document.addEventListener('visibilitychange',()=>{last=0;fpsStart=0;});
canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault();
  $('loading').textContent='Graphics context lost. Waiting for recovery…';
  $('loading').hidden=false;
});
canvas.addEventListener('webglcontextrestored',()=>location.reload());

try {
  resize();
  selectView(clamp(Math.trunc(number('view',1)),1,4)-1);
  if(opt.has('sun')) $('sun').value=number('sun',4.4);
  if(opt.has('fog')) $('fog').value=number('fog',2760);
  if(opt.has('ev')) $('ev').value=number('ev',0);
  if(['0','1','2','3'].includes(opt.get('quality'))) $('quality').value=opt.get('quality');
  if(opt.has('fps')) $('meter').click();
  updateLabels();
  motion(playing);
  renderer=await createRenderer(canvas);
  const lockedQuality={pixels:3200000,samples:clamp(number('samples',36),8,56),error:clamp(number('error',9),5,24)};
  // Deterministic capture and playback for reproducing a view at a given time.
  function seek(seconds,aa=1) {
    orbit.pathTime=seconds;
    time=presets[active].time+seconds;
    draw({frozen:aa>1,quality:lockedQuality,repeat:aa});
  }
  if(still) {
    window.alpenglow={seek,selectView};
    seek(number('t',0),clamp(Math.round(number('aa',4)),1,12));
  } else draw();
  $('loading').hidden=true;
  $('ui').hidden=opt.get('ui')==='0';
  requestAnimationFrame(animate);
} catch(e) {
  $('loading').textContent=e.message;
  console.error(e);
}
