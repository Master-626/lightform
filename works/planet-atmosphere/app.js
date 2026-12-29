import {createRenderer} from './renderer.js';

const planets=[
  {id:'terra', name:'Terra', kind:'Temperate world', offset:0, beta:[7.6,22,60],mist:11, ozone:[1.05,3.45,.22],clouds:.85,wind:0, distance:3.55, time:17.8, lat:.13},
  {id:'cinder', name:'Cinder',kind:'Desert world', offset:.34,beta:[42,16,7],mist:19,ozone:[.1,1.,1.7],clouds:.13,wind:.13,distance:3.7,time:16.3,lat:-.14},
  {id:'niveus', name:'Niveus',kind:'Ice world',offset:.48,beta:[10,39,53],mist:8,ozone:[1.,.2,.6],clouds:.33,wind:.45,distance:3.62,time:18.1,lat:.35},
  {id:'vesper', name:'Vesper',kind:'Ringed giant',offset:.23,beta:[28,16,33],mist:9,ozone:[.25,.42,.25],clouds:0,wind:.2,distance:5.76,time:17.25,lat:-.08}
];
// Screenshot compositions. On a narrow screen keep the setting sun inside
// the frame by compensating for the smaller horizontal field of view.
const views=[
  {name:'Nightfall',index:0,cam:'-5,12,2.08,8',time:18.72,angle:42,elapsed:6,x:.55,y:.457,exposure:1.04,storm:true},
  {name:'Sunset',index:0,cam:'horizon',time:19.36,angle:71,x:.572,y:.477,sunOffset:.513},
  {name:'Polar lights',index:2,cam:'-12,52,1.125,-16',time:19.8,angle:76,sunOffset:.368},
  {name:'Ring shadow',index:3,cam:'4,-5.5,5.16,-4',time:17.38,angle:11},
  {name:'Dust basins',index:1,cam:'-59,-12,2.66,12',time:17.52,angle:46,x:.558,y:.359},
  {name:'Cloud tops',index:0,cam:'horizon',time:18.52,angle:52}
];
const query=new URLSearchParams(location.search);
const pi=Math.PI,rad=pi/180;
const $=s=>document.querySelector(s);
const cl=(x,a,b)=>Math.min(b,Math.max(a,x));
const smooth=x=>{x=cl(x,0,1);return x*x*(3-2*x)};
const param=(key,fallback)=>{
  const raw=query.get(key)?.trim();
  return raw&&Number.isFinite(+raw)?+raw:fallback;
};
const minDistance=1.036;
const normal=[-.245,.902,.355];
const ringN=normal.map(v=>v/Math.hypot(...normal));
const seed=param('seed',0);
const quality=['high','low'].includes(query.get('quality'))?query.get('quality'):'auto';
const state={index:Math.max(0,planets.findIndex(p=>p.id===query.get('preset'))),time:0,yaw:0,pitch:0,distance:0,roll:0,elapsed:0,exposure:1,bloom:.125,clouds:1,cityPower:1,starPower:1};
function pose(cam){
  const spec=planets[state.index];
  Object.assign(state,{yaw:0,pitch:spec.lat,distance:spec.distance,roll:0});
  if(cam==='horizon')Object.assign(state,{distance:1.071,roll:-.23});
  else if(cam==='close')Object.assign(state,{distance:2.08,roll:.12});
  else if(cam==='wide')state.distance=spec.distance*1.33;
  else if(cam?.includes(',')){
    const [lon,lat,d,r=0]=cam.split(',').map(v=>v.trim()?Number(v):NaN);
    if([lon,lat,d,r].every(Number.isFinite)){
      Object.assign(state,{yaw:lon*rad,pitch:cl(lat*rad,-1.54,1.54),distance:cl(d,minDistance,12),roll:r*rad});
    }
  }
}
pose(query.get('cam'));
state.time=param('time',planets[state.index].time);
state.elapsed=param('t',0);
state.exposure=cl(param('exposure',1),.35,2.1);
const canvas=$('#space');
let draw,framing,featured;

// Fit the initial composition once. Dragging never changes the fit.
const ringEdge=Array.from({length:128},(_,i)=>{
  const [nx,ny,nz]=ringN, xy=Math.hypot(nx,ny);
  const a=2*pi*i/128,u=2.24*Math.cos(a),v=2.24*Math.sin(a);
  const x=(ny*u-nx*nz*v)/xy,y=(-nx*u-ny*nz*v)/xy,z=xy*v;
  return [x,y,z];
});
function viewPoint([x,y,z],yaw,pitch,roll){
  const east=x*Math.cos(yaw)-z*Math.sin(yaw);
  const depth=z*Math.cos(yaw)+x*Math.sin(yaw);
  const north=y*Math.cos(pitch)-depth*Math.sin(pitch);
  return [east*Math.cos(roll)+north*Math.sin(roll),
    north*Math.cos(roll)-east*Math.sin(roll),depth*Math.cos(pitch)+y*Math.sin(pitch)];
}
function satellite(model,yaw,pitch,roll=0){
  return viewPoint([2.98,model.id==='vesper'?2.17:1.54,-4.83],yaw,pitch-model.lat,roll);
}
function frameOrbit(model){
  const w=innerWidth,h=innerHeight;
  const giant=model.id==='vesper',ui=!$('#ui').hidden;
  const anchor=giant&&featured?featured:{yaw:0,pitch:model.lat,roll:0,distance:model.distance};
  const {yaw,pitch,roll,distance}=anchor;
  const edge=giant?ringEdge.map(p=>viewPoint(p,yaw,pitch,roll)):[];
  const [mx,my,mz]=satellite(model,yaw,pitch,roll);
  const stacked=ui&&getComputedStyle($('.world')).transform==='none';
  const picker=$('.world').getBoundingClientRect();
  const zoom=$('.zoom').getBoundingClientRect();
  const nav=$('nav').getBoundingClientRect();
  const gap=Math.min(w,h)*.035;
  const left=ui&&!stacked?picker.right+gap:gap;
  const right=zoom.width?zoom.left-gap:w-gap;
  const top=stacked?$('header').getBoundingClientRect().bottom+gap:gap;
  const bottom=stacked?picker.top-gap:h-gap;
  function bounds(d){
    const focal=h/.65;
    const r=1.01*focal/Math.sqrt(d*d-1.01**2);
    let x0=-r,x1=r,y0=-r,y1=r;
    for(const [x,y,z] of edge){
      const scale=focal/(d-z);
      x0=Math.min(x0,x*scale); x1=Math.max(x1,x*scale);
      y0=Math.min(y0,y*scale); y1=Math.max(y1,y*scale);
    }
    const moonRight=(mx+.31)*focal/(d-mz),moonTop=(my+.31)*focal/(d-mz);
    if(giant&&(ui||featured))x1=Math.max(x1,moonRight);
    return {x0,x1,y0,y1,moonRight,moonTop};
  }
  let low=distance,high=low;
  const fits=b=>{
    if(b.x1-b.x0>right-left || b.y1-b.y0>bottom-top)return false;
    // Keep the satellite to the left of the controls or below the header.
    return !ui || !giant || left-b.x0+b.moonRight<=nav.left-gap ||
      bottom+b.y0-b.moonTop>=nav.bottom+gap;
  };
  if(!fits(bounds(low))){
    high=80;
    for(let i=0;i<16;i++){
      const d=(low+high)/2;
      if(fits(bounds(d)))high=d;
      else low=d;
    }
  }
  const {x0,x1,y0,y1,moonRight,moonTop}=bounds(high);
  const preferred=ui&&!stacked?w*(giant?.566:.608):(left+right-x0-x1)*.5;
  let cx=cl(preferred,left-x0,right-x1);
  let cy=cl(stacked?(top+bottom+y0+y1)*.5:h*.497,top+y1,bottom+y0);
  if(ui&&giant&&cx+moonRight>nav.left-gap&&cy-moonTop<nav.bottom+gap){
    if(nav.bottom+gap+moonTop<=bottom+y0)cy=nav.bottom+gap+moonTop;
    else cx=nav.left-gap-moonRight;
  }
  return {
    distance,scale:high/distance,
    x:cx/w,y:1-cy/h,
    horizonX:ui&&!stacked?.64:.5
  };
}
function render(active=false){
  if(!draw)return;
  const model=planets[state.index];
  if(!framing)framing=frameOrbit(model);
  const fit=smooth((state.distance-1.6)/(framing.distance-1.6));
  const d=state.distance*(1+(framing.scale-1)*fit);
  const textShade=.13+.87*smooth((1-fit)*1.6);
  const ui=$('#ui');
  if(!ui.hidden&&ui.style.getPropertyValue('--shade')!==String(textShade)){
    ui.style.setProperty('--shade',textShade);
  }
  const tilt=Math.max(0,Math.asin(1/d)-.10)*smooth((1.7-d)/.49);
  let centerX=.5+(framing.x-.5)*fit+(framing.horizonX-.5)*smooth((1.65-d)/.5);
  let centerY=.503+(framing.y-.503)*fit;
  if(featured){
    const aspect=innerWidth/innerHeight;
    // Ease the preset's framing out when zooming away from its subject.
    const amount=1-smooth(Math.abs(Math.log((state.distance-1)/(featured.distance-1))));
    let targetX=centerX;
    if(aspect<1.5 && featured.sunOffset){
      targetX=.32+featured.sunOffset/aspect;
    }else if(aspect<1 && featured.storm){
      targetX=.55+.31*smooth((1-aspect)/.54);
    }else if(ui.hidden){
      targetX=featured.x??centerX;
    }else if(aspect>1.5 && featured.distance<3){
      targetX=Math.max(.65,centerX);
    }
    centerX+=(targetX-centerX)*amount;
    centerY+=((featured.y??centerY)-centerY)*amount;
  }else{
    centerX=param('x',centerX);
    centerY=param('y',centerY);
  }
  const az=(state.time-12)*pi/12;
  const angle=(state.angle??param('angle',34))*rad;
  const sun=[-Math.sin(az)*Math.cos(angle),Math.sin(az)*Math.sin(angle),Math.cos(az)];
  const moonPos=satellite(model,state.yaw,state.pitch);
  const pixels=innerWidth*innerHeight;
  const budget=quality==='high'?8500000:quality==='low'?620000:3500000;
  const ratio=Math.min(2,devicePixelRatio,Math.sqrt(budget/pixels));
  const w=Math.round(innerWidth*ratio), h=Math.round(innerHeight*ratio);
  draw(w,h,{
    planet:state.index, eye:[0,0,d],sun,moonPos,ringN,roll:state.roll,tilt,
    shiftX:centerX,shiftY:centerY,
    rotation:state.yaw,latitude:state.pitch,beta:model.beta,ozone:model.ozone,mist:model.mist,
    wind:model.wind+.00041*state.elapsed+seed*.137,offset:model.offset+seed*.367,
    clouds:state.clouds*model.clouds,cityPower:state.cityPower,starPower:state.starPower,
    exposure:state.exposure,bloom:state.bloom,
    samples:quality==='high'?28:quality==='low'||active?9:16
  },active);
}
const defaults={exposure:1,bloom:.125,clouds:1,cityPower:1,starPower:1};
const buttons=Array.from(document.querySelectorAll('#worlds button'));
const inputs=Array.from(document.querySelectorAll('[data-key]'));
let playing=false, speed=.2, frame=0, previous=0, settle=0, restoreTimer,noticeTimer;
const pointers=new Map();
const wrap=hours=>(hours%24+24)%24;
const two=n=>String(n).padStart(2,'0');
function progress(el){
  el.style.setProperty('--progress',100*(el.value-el.min)/(el.max-el.min)+'%');
  if(el.dataset.key){
    const digits=el.dataset.key==='bloom'?3:2;
    el.parentElement.dataset.value=el.disabled?'—':Number(el.value).toFixed(digits);
  }
}
function clock(){
  const minute=Math.floor(wrap(state.time)*60+.00001);
  $('#clock').value=two(Math.floor(minute/60))+':'+two(minute%60);
  $('#time').value=minute;
  $('#time').setAttribute('aria-valuetext',$('#clock').value);
  const icon=minute>=360&&minute<1080?'#sun':'#crescent';
  const use=$('.time use');
  if(use.getAttribute('href')!==icon)use.setAttribute('href',icon);
  progress($('#time'));
}
function describe(){
  framing=null;
  const model=planets[state.index];
  $('#ui').dataset.world=model.id;
  $('#title').textContent=model.name;
  $('#number').textContent=two(state.index+1);
  $('#kind').textContent=model.kind;
  buttons.forEach((el,i)=>el.setAttribute('aria-pressed',i===state.index));
  inputs.forEach(el=>{
    el.disabled=(el.dataset.key==='clouds'&&state.index===3)||(el.dataset.key==='cityPower'&&state.index!==0);
    el.value=state[el.dataset.key];
    progress(el);
  });
  clock();
}
function choose(index){
  state.angle=undefined;
  if(!$('#views').hidden)panel(false);
  state.index=(index+planets.length)%planets.length;
  state.time=planets[state.index].time;
  state.elapsed=0;
  setCamera('orbit');
  describe();
  refresh();
}
function setCamera(name){
  featured=null;
  framing=null;
  pose(name);
  $('#camera').value=name;
  refresh();
}
function openView(view){
  play(false);
  Object.assign(state,{index:view.index,time:view.time,angle:view.angle,
    elapsed:view.elapsed??0,exposure:view.exposure??1});
  pose(view.cam);
  featured={...view,distance:state.distance,yaw:state.yaw,pitch:state.pitch,roll:state.roll};
  $('#camera').value=view.cam==='horizon'?'horizon':'custom';
  describe();
  panel(false);
  $('#gallery').focus({preventScroll:true});
}
function refresh(moving=false){
  if(!draw)return;
  if(moving){
    clearTimeout(settle);
    settle=setTimeout(()=>{settle=0;refresh()},180);
  }
  if(!frame)frame=requestAnimationFrame(tick);
}
function tick(now){
  frame=0;
  if(playing){
    const dt=previous?cl((now-previous)/1000,0,.12):0;
    previous=now;
    state.time=wrap(state.time+speed*dt);
    state.elapsed+=dt;
    clock();
  }
  try{
    render(Boolean(playing||settle));
  }catch{
    failed();
    return;
  }
  if(playing)refresh();
}
function play(enabled){
  playing=enabled;
  previous=0;
  $('#toggle use').setAttribute('href',playing?'#pause':'#play');
  const label=playing?'Pause solar cycle':'Play solar cycle';
  $('#toggle').setAttribute('aria-label',label);
  $('#toggle').title=label+' (Space)';
  refresh();
}
function panel(open,showViews=false){
  $('#panel').hidden=!open||showViews;
  $('#views').hidden=!open||!showViews;
  $('#settings').setAttribute('aria-expanded',open&&!showViews);
  $('#gallery').setAttribute('aria-expanded',open&&showViews);
  if(open && document.activeElement.matches(':focus-visible')){
    $(showViews?'#shots button':'#camera').focus({preventScroll:true});
  }
}
function showUI(visible){
  panel(false);
  $('#ui').hidden=!visible;
  $('#restore').hidden=visible;
  $('#restore').classList.remove('reveal');
  if(!visible)document.activeElement.blur();
  framing=null;
  refresh();
}
function zoom(mult){
  state.distance=1+cl((state.distance-1)*mult,minDistance-1,11);
  $('#camera').value='custom';
  refresh(true);
}
function orbit(dx,dy){
  const scale=Math.min(1.0,(state.distance-1)**.67)*2.36/innerHeight;
  state.yaw-=dx*scale;
  state.pitch=cl(state.pitch+dy*scale,-1.54,1.54);
  $('#camera').value='custom';
  refresh(true);
}
async function full(){
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{
    clearTimeout(noticeTimer);
    $('#notice').textContent='Fullscreen is unavailable in this browser.';
    $('#notice').hidden=false;
    noticeTimer=setTimeout(()=>$('#notice').hidden=true,3600);
  }
}
function bindInterface(){
  describe();
  showUI(query.get('ui')!=='0');
  const cam=query.get('cam')||'orbit';
  $('#camera').value=cam.includes(',')?'custom':cam;
  $('#speed').value=speed;
  buttons.forEach((el,i)=>el.onclick=()=>choose(i));
  views.forEach((view,i)=>{
    const button=document.createElement('button');
    button.style.setProperty('--row',i*100/(views.length-1)+'%');
    button.textContent=view.name;
    button.setAttribute('aria-label',view.name+' on '+planets[view.index].name);
    button.onclick=()=>openView(view);
    $('#shots').appendChild(button);
  });
  $('#gallery').onclick=()=>panel($('#views').hidden,true);
  $('#closeViews').onclick=()=>{panel(false);$('#gallery').focus()};
  $('#settings').onclick=()=>panel($('#panel').hidden);
  $('#closePanel').onclick=()=>{panel(false);$('#settings').focus()};
  $('#reset').onclick=()=>setCamera('orbit');
  $('#visibility').onclick=()=>showUI(false);
  $('#restore').onclick=()=>showUI(true);
  $('#fullscreen').onclick=full;
  if(!document.fullscreenEnabled)$('#fullscreen').hidden=true;
  document.addEventListener('fullscreenchange',()=>{
    $('#fullscreen use').setAttribute('href',document.fullscreenElement?'#contract':'#expand');
  });
  $('#time').oninput=()=>{
    state.time=+$('#time').value/60;
    clock();refresh(true);
  };
  $('#toggle').onclick=()=>play(!playing);
  $('#camera').onchange=e=>setCamera(e.target.value);
  $('#speed').onchange=e=>speed=Number(e.target.value);
  inputs.forEach(el=>el.oninput=()=>{
    state[el.dataset.key]=+el.value;
    progress(el); refresh(true);
  });
  $('#defaults').onclick=()=>{
    Object.assign(state,defaults);
    $('#speed').value=speed=.2;
    play(false);
    choose(state.index);
  };
  $('#closer').onclick=()=>zoom(.72);
  $('#farther').onclick=()=>zoom(1/.72);
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();
    zoom(Math.exp(cl(e.deltaY*(e.deltaMode?16:1)*.0023,-.48,.48)));
  },{passive:false});
  const separation=()=>{
    const [a,b]=pointers.values();
    return Math.max(4,Math.hypot(a.x-b.x,a.y-b.y));
  };
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    panel(false);
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('dragging');
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if($('#ui').hidden){
      clearTimeout(restoreTimer);
      $('#restore').classList.add('reveal');
      restoreTimer=setTimeout(()=>$('#restore').classList.remove('reveal'),2300);
    }
  });
  canvas.addEventListener('pointermove',e=>{
    const pos=pointers.get(e.pointerId);
    if(!pos)return;
    const multi=pointers.size===2;
    const prev=multi?separation():0;
    const dx=e.clientX-pos.x,dy=e.clientY-pos.y;
    pos.x=e.clientX; pos.y=e.clientY;
    if(multi)zoom(prev/separation());
    else orbit(dx,dy);
  });
  function release(e){
    pointers.delete(e.pointerId);
    if(!pointers.size)canvas.classList.remove('dragging');
  }
  canvas.addEventListener('lostpointercapture',release);
  canvas.addEventListener('pointercancel',release);
  canvas.addEventListener('dblclick',()=>setCamera('orbit'));
  window.addEventListener('resize',()=>{framing=null;refresh(true)});
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    const key=e.key.toLowerCase();
    if(key==='escape'){
      const trigger=!$('#views').hidden?'#gallery':!$('#panel').hidden?'#settings':null;
      showUI(true);
      if(trigger)$(trigger).focus();
      return;
    }
    if((e.target.tagName==='SELECT'&&!['h','s','g'].includes(key))||
       (e.target.tagName==='INPUT'&&key.startsWith('arrow')))return;
    if(key===' '&&e.target.tagName==='BUTTON'&&e.target.matches(':focus-visible'))return;
    const actions={
      ' ':()=>play(!playing),h:()=>showUI($('#ui').hidden),f:full,r:()=>setCamera('orbit'),
      s:()=>{const open=$('#panel').hidden;showUI(true);panel(open)},
      g:()=>{const open=$('#views').hidden;showUI(true);panel(open,true)},
      arrowleft:()=>choose(state.index-1),arrowright:()=>choose(state.index+1),
      arrowup:()=>zoom(.82),arrowdown:()=>zoom(1.22),
      '+':()=>zoom(.82),'=':()=>zoom(.82),'-':()=>zoom(1.22)
    };
    if(/^[1-4]$/.test(key))choose(Number(key)-1);
    else if(actions[key]){e.preventDefault();actions[key]();}
  });
  document.addEventListener('visibilitychange',()=>{previous=0});
  if(query.get('play')==='1')play(true);
}

// Loss invalidates every GL object, including programs, lookup tables and
// extensions. Leave the UI state and the playback preference in JS.
let build, bound=false;
function suspend(message,retry=false){
  cancelAnimationFrame(frame);
  clearTimeout(settle);
  frame=settle=previous=0;
  build?.abort();
  draw?.dispose();
  draw=null;
  pointers.clear();
  canvas.classList.remove('dragging');
  document.body.dataset.ready='false';
  $('#message').textContent=message;
  $('#status').hidden=false;
  $('#retry').hidden=!retry;
}
function failed(){
  suspend('Could not start WebGL 2.',true);
}
async function init(){
  const controller=new AbortController();
  build=controller;
  $('#retry').hidden=true;
  $('#message').textContent=bound?'Restoring orbit':'Entering orbit';
  try{
    const renderer=await createRenderer(canvas,controller.signal,quality);
    if(controller.signal.aborted){renderer.dispose();return;}
    if(!bound){
      bindInterface();
      bound=true;
      window.orbital={state,render,pose,planets};
    }
    draw=renderer;
    render(playing);
    $('#status').hidden=true;
    document.body.dataset.ready='true';
    if(playing)refresh();
  }catch{
    if(!controller.signal.aborted)failed();
  }
}
canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault();
  suspend('Restoring orbit');
});
canvas.addEventListener('webglcontextrestored',init);
$('#retry').onclick=init;
init();
