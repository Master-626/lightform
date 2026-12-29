import {renderer} from './renderer.js';

const views=[
  {title:'Caldera Overlook',eye:[0,10,23],yaw:-.022,pitch:.069,dist:23,fov:51,night:.04,haze:.96,surge:.39},
  {title:'Lava River Close-Up',eye:[.02,1.72,7.6],yaw:.167,pitch:.348,dist:5,fov:52,night:.29,haze:1.16,surge:.12},
  {title:'Fissure Eruption',eye:[5.7,3.75,-1.2],yaw:-.89,pitch:.032,dist:12.2,fov:58,night:.48,haze:1.38,surge:1.68},
  {title:'Ash Twilight',eye:[-7.9,12.8,11],yaw:.405,pitch:.047,dist:24,fov:56,night:1,haze:1.22,surge:.72},
];
const $=s=>document.querySelector(s);
const canvas=$('canvas'), ui=$('#ui'), options=$('#options');
const args=new URLSearchParams(location.search);
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const modes=['auto','high','eco'];
let viewIndex=0,mode='auto',paused=args.has('time'),saving=false,dirty=true;
let time=paused?Number(args.get('time'))||0:3;
const frameStep=Number(args.get('step'))||0;
let pitch,yaw,dist,pivot,view;
let autoScale=1,delay=0,samples=0;
function look() {
  return [Math.sin(yaw)*Math.cos(pitch),-Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)];
}
const markers=views.map(({title},i)=>{
  const b=document.createElement('button');
  b.setAttribute('aria-label',title);
  b.title=title+' ('+(i+1)+')';
  b.onclick=()=>select(i);
  $('#markers').append(b);
  return b;
});
function select(i) {
  viewIndex=(i+views.length)%views.length;
  view=views[viewIndex];
  ({pitch,yaw,dist}=view);
  pivot=look().map((f,k)=>view.eye[k]+dist*f);
  markers.forEach((m,j)=>m.setAttribute('aria-pressed',j===viewIndex));
  $('#current').textContent='0'+(viewIndex+1);
  $('h1').textContent=view.title;
  dirty=true;
}
function setQuality(name) {
  mode=modes.includes(name)?name:'auto';
  for(const b of options.children) {
    const active=b.dataset.quality===mode;
    b.setAttribute('aria-pressed',active);
    if(active) $('#quality span').textContent=b.textContent;
  }
  delay=samples=0;
  dirty=true;
  menu(false);
}
function menu(visible) {
  options.hidden=!visible;
  $('#quality').setAttribute('aria-expanded',visible);
}
function toggleUI() {
  ui.hidden=!ui.hidden;
  menu(false);
}
function showPlayback() {
  $('#play').classList.toggle('paused',paused);
  $('#play').title=(paused?'Resume':'Pause')+' (Space)';
  $('#play').setAttribute('aria-label',paused?'Resume':'Pause');
}
function play() {
  paused=!paused;
  showPlayback();
}
async function fullscreen() {
  try {
    if(document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch { $('#full').hidden=true; }
}
$('#full').hidden=!document.fullscreenEnabled;
document.addEventListener('fullscreenchange',()=>{
  const active=!!document.fullscreenElement;
  $('#full').classList.toggle('active',active);
  $('#full').setAttribute('aria-label',active?'Exit fullscreen':'Fullscreen');
  dirty=true;
});
$('#quality').onclick=()=>menu(options.hidden);
for(const b of options.children) b.onclick=()=>setQuality(b.dataset.quality);
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.quality')) menu(false)});
$('#hide').onclick=toggleUI;
$('#play').onclick=play;
$('#full').onclick=fullscreen;
$('#prev').onclick=()=>select(viewIndex-1);
$('#next').onclick=()=>select(viewIndex+1);
$('#photo').onclick=()=>{saving=dirty=true};
function download() {
  saving=false;
  const file='caldera-0'+(viewIndex+1)+'-'+Math.round(time*1000)+'.png';
  canvas.toBlob(blob=>{
    if(!blob) return;
    const link=document.createElement('a');
    link.href=URL.createObjectURL(blob);
    link.download=file;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),5000);
  },'image/png');
}

const pointers=new Map();
const gap=()=>{
  const [a,b]=pointers.values();
  return Math.hypot(a.x-b.x,a.y-b.y);
};
function zoom(factor) {
  dist=clamp(dist*factor,view.dist*.28,view.dist*1.17);
  dirty=true;
}
let tap;
canvas.onpointerdown=e=>{
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  tap=pointers.size===1?[e.clientX,e.clientY]:null;
};
canvas.onpointermove=e=>{
  const last=pointers.get(e.pointerId);
  if(!last) return;
  const before=pointers.size===2?gap():0;
  const dx=e.clientX-last.x, dy=e.clientY-last.y;
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  if(before>0) zoom(before/Math.max(gap(),1));
  else {
    yaw-=dx*3/innerWidth;
    pitch=clamp(pitch+dy*2/innerHeight,-.17,1.41);
    dirty=true;
  }
};
canvas.onpointerup=e=>{
  if(tap && ui.hidden && Math.hypot(e.clientX-tap[0],e.clientY-tap[1])<4) toggleUI();
  pointers.delete(e.pointerId);
};
canvas.onlostpointercapture=e=>pointers.delete(e.pointerId);
canvas.onwheel=e=>{
  e.preventDefault();
  zoom(Math.exp(clamp(e.deltaY*(e.deltaMode===1 ? .032:.0012),-.56,.56)));
};
window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey) return;
  const key=e.key.toLowerCase();
  if(e.repeat && !key.startsWith('arrow')) return;
  if(key===' ' && document.activeElement.matches('button:focus-visible')) return;
  if(/^[1-4]$/.test(key)) select(Number(key)-1);
  else switch(key) {
    case 'arrowright': select(viewIndex+1);break;
    case 'arrowleft': select(viewIndex-1);break;
    case 'escape': menu(false); break;
    case 'h': toggleUI();break;
    case 'f': fullscreen();break;
    case 'p': saving=dirty=true;break;
    case 'q': setQuality(modes[(modes.indexOf(mode)+1)%3]);break;
    case 'r': select(viewIndex);break;
    case ' ': play();break;
    default:return;
  }
  e.preventDefault();
});
addEventListener('resize',()=>{dirty=true});
document.addEventListener('visibilitychange',()=>{delay=samples=0;dirty=true});
canvas.addEventListener('webglcontextlost',e=>e.preventDefault());
canvas.addEventListener('webglcontextrestored',()=>location.reload());
select(clamp(parseInt(args.get('view'))||1,1,4)-1);
setQuality(args.get('quality'));
showPlayback();

async function start() {
  const {resize,render,clearance}=await renderer(canvas);
  function orbit(forward) {
    let radius=dist;
    // Shorten the boom only when an obstacle stands between it and the pivot.
    for(let s=1.7;s<radius+.55;s+=.23) {
      const x=pivot[0]-s*forward[0], z=pivot[2]-s*forward[2];
      const y=Math.max(.53,pivot[1]-s*forward[1]);
      const weight=clamp((clearance(x,z)-y+.5)*2,0,1);
      radius-=weight*Math.max(0,radius-s+.53);
    }
    const eye=forward.map((f,i)=>pivot[i]-radius*f);
    eye[1]=Math.max(.53,eye[1]);
    return eye;
  }
  let previous=0;
  function frame(now) {
    const dt=previous?now-previous:0;
    previous=now;
    if(!paused || dirty) {
      if(!paused) time+=frameStep||Math.min(.084,dt*.001);
      if(!paused && dt>0 && mode==='auto' && !document.hidden) {
        delay+=Math.min(dt,120);
        samples++;
        if(samples>=32) {
          const mean=delay/samples;
          if(mean>33) autoScale=Math.max(.58,autoScale-.12);
          if(mean<21) autoScale=Math.min(1,autoScale+.07);
          samples=delay=0;
        }
      }
      const aspect=innerWidth/innerHeight;
      const budget=mode==='high'?4147200:mode==='auto'?2073600:921600;
      const dpi=Math.min(devicePixelRatio,Math.sqrt(budget/(innerWidth*innerHeight)));
      const ratio=dpi*(mode==='eco' ? .72:mode==='auto'?autoScale:1);
      resize(Math.max(2,Math.round(innerWidth*ratio)),Math.max(2,Math.round(innerHeight*ratio)));
      const vertical=Math.tan(view.fov*Math.PI/360)*Math.pow(Math.max(1,1.34/aspect),.54);
      const forward=look(), right=[Math.cos(yaw),0,Math.sin(yaw)];
      const up=[Math.sin(yaw)*Math.sin(pitch),Math.cos(pitch),-Math.cos(yaw)*Math.sin(pitch)];
      const eye=orbit(forward);
      render({eye,right,up,forward,lens:[vertical*aspect,vertical],time,
              night:view.night,haze:view.haze,surge:view.surge,
              steps:mode==='eco'||(mode==='auto'&&autoScale<.8)?22:46});
      if(saving) download();
      dirty=false;
      if(!$('#loading').hidden) {
        $('#loading').hidden=true;
        ui.hidden=args.get('ui')==='0';
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
start().catch(error=>{
  $('#loading').textContent=error.message;
  $('#loading').className='error';
  console.error(error);
});
