import {renderer} from './renderer.js';
import {airflow} from './fire.js';

const $=id=>document.getElementById(id);
const url=new URLSearchParams(location.search);
const valid=(key,values,fallback)=>values.includes(url.get(key))?url.get(key):fallback;
const presets={campfire:[.12,1],gust:[.79,1.06],embers:[-.18,.28]};
const cameras=['clearing','close','low'];
const view=$('view');
const number=Number(url.get('seed')??17);
const seed=Number.isFinite(number)?number|0:17;
const sceneAssets={};
const loop=url.get('loop')==='1';
const start=valid('preset',Object.keys(presets),'campfire');
let preset=start,wind,wake,fuel,pop=-Infinity,drag=0,pointer=null;
let time=url.has('time')?Number(url.get('time'))||0:4.2;
if(!Number.isFinite(time))time=4.2;
let paused=url.has('time'),dirty=true,resize=true,last=0;
let app,lost=false,failed=false,recoveryTimer;
let lastWidth=0,lastHeight=0;
let level=0,slow=0,fast=0;

$('angle').value=valid('cam',cameras,'clearing');
$('quality').value=valid('quality',['auto','low','high','ultra'],'auto');

function mode(name){
  preset=name;
  [wind,fuel]=presets[name];
  $('breeze').value=wind*100;$('power').value=fuel*100;
  for(const b of document.querySelectorAll('[data-preset]'))b.setAttribute('aria-pressed',b.dataset.preset===name);
  drag=0;wake=wind;pop=-Infinity;dirty=true;
  readout();
}

// Keep the timeline and controls independent of the lifetime of GPU resources.
function issue(message){
  $('message').textContent=message;
  $('issue').hidden=!message;
}
view.addEventListener('webglcontextlost',event=>{
  event.preventDefault();
  lost=true;app=null;last=0;resize=true;
  recoveryTimer=setTimeout(()=>issue('Graphics were interrupted. Waiting for the display to reconnect.'),1200);
});
view.addEventListener('webglcontextrestored',()=>{
  clearTimeout(recoveryTimer);
  lost=failed=false;
  resize=dirty=true;
  draw();
});
$('retry').onclick=()=>{
  if(lost){
    // A browser may permanently revoke a context after repeated GPU failures.
    location.reload();
    return;
  }
  failed=false;last=0;resize=true;
  draw();
};
function draw(){
  if(lost||failed||document.hidden)return;
  try{
    if(resize){
      const w=lastWidth=view.clientWidth,h=lastHeight=view.clientHeight;
      if(!w||!h){last=0;return;}
      app??=renderer(view,seed,sceneAssets);
      const bottom=$('hud').hidden?0:h-$('modes').getBoundingClientRect().top;
      app.resize($('angle').value,$('quality').value,w,h,bottom,level);
      resize=false;
    }
    let age=time>=pop?time-pop:Infinity;
    if(paused)wake=wind+drag;
    const breeze=airflow(time,wind+drag,wake,loop);
    // Optional four-second demonstration. The gust and the stoke both
    // settle before the repeat. Seeking still works at any point.
    if(loop){
      const u=(time%4+4)%4;
      if(u>=.93)age=Math.min(age,u-.93);
      app.draw(4.2+u,breeze,fuel,age,u);
    }else app.draw(time,breeze,fuel,age);
    dirty=false;
    if(!$('issue').hidden)issue('');
  }catch(error){
    failed=true;last=0;
    issue(error.message||'The scene could not be drawn.');
  }
}
// Use sustained submission intervals, ignoring startup, layout and tab changes.
// Hysteresis prevents resolution changes on isolated expensive frames.
function adapt(dt){
  if($('quality').value!=='auto'||!dt)return;
  slow=dt>.052?slow+1:0;
  fast=dt<.024?fast+1:0;
  if((slow>=10&&level<2)||(fast>=150&&level>0)){
    level+=slow>=10?1:-1;
    resize=true;
    slow=fast=0;
  }
}
function tick(ms){
  if(!paused&&!lost&&!failed&&!document.hidden){
    const dt=last?Math.max(0,(ms-last)*.001):0;
    last=ms;
    time+=dt;
    if(!pointer)drag*=Math.exp(-dt*2.2);
    wake+=(wind+drag-wake)*(1-Math.exp(-dt*3.5));
    if(!resize)adapt(dt);
    dirty=true;
  }else last=0;
  if(dirty||resize)draw();
  requestAnimationFrame(tick);
}
document.addEventListener('visibilitychange',()=>{last=0;});
function pause(state){
  paused=state;last=0;
  $('toggle').querySelector('use').setAttribute('href',paused?'#play':'#pause');
  const text=paused?'Play':'Pause';
  $('toggle').title=text+' (Space)';
  $('toggle').setAttribute('aria-label',text);
}
function readout(){
  const id=$('panel').dataset.active;
  if(id)$('reading').value=$(id).value+'%';
  for(const [key,name] of [['breeze','windValue'],['power','fuelValue']]){
    const slider=$(key),value=slider.valueAsNumber;
    const end=100*(value-slider.min)/(slider.max-slider.min);
    const start=key==='breeze'?50:0;
    slider.style.setProperty('--from',Math.min(start,end)+'%');
    slider.style.setProperty('--to',Math.max(start,end)+'%');
    $(name).textContent=value+'%';
    slider.setAttribute('aria-valuetext',value+'%');
  }
}
function adjust(id){
  if(id){
    $('panel').dataset.active=id;
    readout();
    $(id).focus();
  }else{
    const old=$('panel').dataset.active;
    delete $('panel').dataset.active;
    if(old)document.querySelector('[data-adjust="'+old+'"]').focus();
  }
}
function panel(show){
  adjust(null);
  $('panel').hidden=!show;$('options').setAttribute('aria-expanded',show);
}
function ui(show){
  const restoreFocus=$('restore')===document.activeElement;
  panel(false);
  $('hud').hidden=!show;
  $('restore').hidden=show||url.get('ui')==='0';
  if(show&&restoreFocus)$('options').focus();
  resize=true;
}
function full(){
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
  else document.documentElement.requestFullscreen?.().catch(()=>{});
}
document.onfullscreenchange=()=>{
  const active=!!document.fullscreenElement;
  const label=active?'Exit fullscreen':'Fullscreen';
  $('screen').setAttribute('aria-label',label);
  $('screen').title=label+' (F)';
  $('screen').querySelector('use').setAttribute('href',active?'#shrink':'#expand');
};
if(!document.fullscreenEnabled)$('screen').hidden=true;
$('toggle').onclick=()=>pause(!paused);
$('options').onclick=()=>panel($('panel').hidden);
$('screen').onclick=full;
$('hide').onclick=()=>ui(false);$('restore').onclick=()=>ui(true);
$('reset').onclick=()=>mode(preset);
$('breeze').oninput=e=>{wind=e.target.value/100;dirty=true;readout();};
$('power').oninput=e=>{fuel=e.target.value/100;dirty=true;readout();};
$('quality').onchange=()=>{level=slow=fast=0;resize=true;};
$('angle').onchange=window.onresize=()=>{resize=true;};
new ResizeObserver(()=>{
  if(view.clientWidth!==lastWidth||view.clientHeight!==lastHeight)resize=true;
}).observe(view);
for(const b of document.querySelectorAll('[data-preset]'))b.onclick=()=>mode(b.dataset.preset);
for(const b of document.querySelectorAll('[data-adjust]'))b.onclick=()=>adjust(b.dataset.adjust);
$('done').onclick=()=>adjust(null);
view.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return;
  if(!$('panel').hidden){panel(false);return;}
  view.setPointerCapture(e.pointerId);
  pointer={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
};
view.onpointermove=e=>{
  if(pointer?.id!==e.pointerId)return;
  const dx=e.clientX-pointer.x;
  if(Math.hypot(dx,e.clientY-pointer.y)>5)pointer.moved=true;
  drag=Math.max(-1.6,Math.min(1.6,dx/Math.max(1,view.clientWidth)*4.8));dirty=true;
};
view.onpointerup=e=>{
  if(pointer?.id!==e.pointerId)return;
  if(!pointer.moved){pop=time;pause(false);}
  pointer=null;
};
view.onpointercancel=view.onlostpointercapture=e=>{
  if(pointer?.id===e.pointerId)pointer=null;
};
window.onkeydown=e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||e.repeat)return;
  if(e.key==='Escape'){
    if($('panel').dataset.active)adjust(null);
    else if(!$('panel').hidden){panel(false);$('options').focus();}
    return;
  }
  if(e.target.matches('select,input'))return;
  switch(e.key.toLowerCase()){
    case ' ':
      if(e.target===view||e.target===document.body){e.preventDefault();pause(!paused);}
      break;
    case 'f':full();break;
    case 's':if($('hud').hidden)ui(true);panel($('panel').hidden);break;
    case 'h':ui($('hud').hidden);break;
    case 'c':$('angle').value=cameras[(cameras.indexOf($('angle').value)+1)%3];resize=true;break;
    case '1':case '2':case '3':mode(Object.keys(presets)[+e.key-1]);break;
  }
};
window.cinder={
  seek(seconds){
    if(!Number.isFinite(seconds))throw new TypeError('A finite time in seconds is required.');
    if(level){level=slow=fast=0;resize=true;}
    pause(true);time=seconds;dirty=true;draw();
  },
  stoke(){pop=time;dirty=true;}
};
mode(start);
pause(paused);
ui(url.get('ui')!=='0');
draw();
requestAnimationFrame(tick);
