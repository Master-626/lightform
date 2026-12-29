'use strict';
const presets=[
  {name:'Emerald Curtain',phase:15.5,accent:'#97ffda',eye:[0,4.3,0],yaw:0,pitch:.076,fov:62,climate:[0,0,0],sun:[.223,.177,1],intensity:1.02,exposure:1},
  {name:'Solar Storm Violet',phase:9.7,accent:'#efb8ff',eye:[-4.2,8.4,8],yaw:.155,pitch:.224,fov:74,climate:[0,1,0],sun:[.43,.31,1],intensity:1.33,exposure:1.04},
  {name:'Iceberg Reflections',phase:2,accent:'#9deaff',eye:[2,1.79,5.7],yaw:-.29,pitch:-.044,fov:53,climate:[0,0,1],sun:[-.18,.218,1],intensity:1.17,exposure:1.06},
  {name:'Polar Dawn',phase:3.5,accent:'#ffcf9c',eye:[7.7,10.7,11.5],yaw:-.236,pitch:-.066,fov:55,climate:[1,0,0],sun:[-.082,.116,1],intensity:.54,exposure:.87}
];
for(const p of presets) p.sun=p.sun.map(x=>x/Math.hypot(...p.sun));

const $=id=>document.getElementById(id);
const clamp=(x,min,max)=>Math.min(Math.max(x,min),max);
const canvas=$('fjord');
const gl=canvas.getContext('webgl2',{antialias:false,alpha:false,preserveDrawingBuffer:true});
const params=new URLSearchParams(location.search);
const coarse=matchMedia('(pointer:coarse)').matches;

function fail(message) {
  $('hud').hidden=true;
  $('error').hidden=false;
  if(message)$('error').textContent=message;
}
if(!gl) fail();
else start();

function start(){
  const ui=$('hud'),panel=$('settings');
  let render, pending=null, lost=false, dirty=true;
  let index=clamp((parseInt(params.get('scene'),10)||1)-1,0,3);
  const specified=params.has('time')&&Number.isFinite(Number(params.get('time')));
  let time=specified?clamp(Number(params.get('time')),0,100000):presets[index].phase;
  let paused=specified||matchMedia('(prefers-reduced-motion: reduce)').matches;
  let hidden=params.get('ui')==='0', fly=false, capture=false;
  let last=0, noticeTimer, estimate=0, samples=0;
  const levels=[
    {scale:.60,slices:3},{scale:.74,slices:4},{scale:.88,slices:5},
    {scale:1,slices:6},{scale:1,slices:8}
  ];
  let level=3;
  const quality=$('quality');
  if(['auto','low','medium','high'].includes(params.get('quality')))quality.value=params.get('quality');
  let camera;
  const keys=new Set(), pointers=new Map();
  const movement=['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','ShiftLeft','ShiftRight'];

  function notice(label){
    clearTimeout(noticeTimer);
    $('notice').textContent=label;
    $('notice').hidden=hidden;
    noticeTimer=setTimeout(()=>$('notice').hidden=true,1750);
  }
  function setPanel(open){
    panel.hidden=!open;
    $('tune').setAttribute('aria-expanded',String(open));
  }
  function showUI(visible){
    setPanel(false);
    hidden=!visible;
    ui.hidden=hidden;
    $('notice').hidden=true;
  }
  function actionLabel(id,label,shortcut) {
    $(id).setAttribute('aria-label',label);
    $(id).dataset.tip=label+' · '+shortcut;
  }
  function setPause(value){
    paused=value;
    $('play').classList.toggle('paused',paused);
    actionLabel('play',paused?'Play':'Pause','Space');
    last=0;
    dirty=true;
  }
  function fullscreenChanged(){
    const full=!!document.fullscreenElement;
    $('fullscreen').classList.toggle('expanded',full);
    actionLabel('fullscreen',full?'Exit full screen':'Full screen','F');
    dirty=true;
  }
  async function fullscreen() {
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else if(document.fullscreenEnabled)await document.documentElement.requestFullscreen();
      else notice('Full screen unavailable in this browser');
    }catch{notice('Full screen unavailable in this window')}
  }
  function saveFrame(){
    const filename='polaris-'+presets[index].name.toLowerCase().replaceAll(' ','-')+'.png';
    canvas.toBlob(blob=>{
      if(!blob){notice('Unable to save the frame');return;}
      const a=document.createElement('a');
      a.href=URL.createObjectURL(blob);
      a.download=filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      notice('PNG captured');
    },'image/png');
  }
  function screenshot(){
    capture=true;
    dirty=true;
  }
  function updateRanges(){
    $('light-value').textContent=$('light').value+'%';
    $('speed-value').textContent=Number($('speed').value)/100+'×';
    dirty=true;
  }
  function changeMode(next) {
    fly=next;
    for(const key of keys)if(!key.startsWith('Shift'))keys.delete(key);
    canvas.classList.toggle('fly',fly);
    $('orbit').setAttribute('aria-pressed',String(!fly));
    $('fly').setAttribute('aria-pressed',String(fly));
    $('drag').textContent=fly?'Drag to look':'Drag to orbit';
    $('wheel').textContent=fly?(coarse?'Pinch to fly':'WASD to fly'):(coarse?'Pinch to zoom':'Scroll to zoom');
    $('howto').textContent=coarse
      ?(fly?'Drag to look around. Pinch to fly forward or back. Tap the scene to restore hidden controls.'
            :'Drag to orbit and pinch to zoom. Tap the scene to restore hidden controls.')
      :(fly?'Drag to look around. Fly with WASD, rise with E and descend with Q. Hold Shift to speed up. Press C to orbit.'
            :'Drag to orbit and scroll to zoom. Press C to fly, 1–4 to switch presets and H to toggle the interface.');
  }
  function resetCamera(){
    const p=presets[index];
    camera={eye:[...p.eye],yaw:p.yaw,pitch:p.pitch,fov:p.fov,radius:8};
    dirty=true;
  }
  function selectPreset(next,initial=false){
    index=(next+presets.length)%presets.length;
    const p=presets[index];
    if(!initial)time=specified?clamp(Number(params.get('time')),0,100000):p.phase;
    resetCamera();
    setPanel(false);
    $('title').textContent=p.name;
    $('number').textContent=String(index+1).padStart(2,'0');
    ui.style.setProperty('--accent',p.accent);
    [...$('presets').children].forEach((btn,i)=>btn.setAttribute('aria-pressed',String(i===index)));
    last=0;
  }
  presets.forEach(({name},i)=>{
    const b=document.createElement('button');
    b.className='thumb';
    b.setAttribute('aria-label',name);
    b.setAttribute('aria-keyshortcuts',String(i+1));
    b.dataset.tip=name;
    b.style.backgroundImage='url("assets/0'+(i+1)+'.webp")';
    b.onclick=()=>selectPreset(i);
    $('presets').append(b);
  });
  $('play').onclick=()=>setPause(!paused);
  $('capture').onclick=screenshot;
  $('fullscreen').onclick=fullscreen;
  $('fullscreen').hidden=!document.fullscreenEnabled;
  document.addEventListener('fullscreenchange',fullscreenChanged);
  $('tune').onclick=()=>setPanel(panel.hidden);
  $('close').onclick=()=>{setPanel(false);$('tune').focus()};
  $('light').oninput=$('speed').oninput=updateRanges;
  quality.onchange=()=>{level=3;samples=0;estimate=0;dirty=true};
  $('orbit').onclick=()=>changeMode(false);
  $('fly').onclick=()=>changeMode(true);
  $('reset').onclick=resetCamera;
  $('hide').onclick=$('h-key').onclick=()=>showUI(false);
  document.addEventListener('pointerdown',event=>{
    if(!panel.hidden&&!panel.contains(event.target)&&!$('tune').contains(event.target))setPanel(false);
  });
  showUI(!hidden);
  setPause(paused);
  selectPreset(index,true);
  changeMode(false);

  // Orbit holds a point in front of the eye fixed. Flight rotates in place.
  function direction(){
    const {yaw,pitch}=camera;
    return [Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
  }
  function move(x,y,z){
    const p=camera.eye;
    p[0]=clamp(p[0]+x,-28,28);
    p[1]=clamp(p[1]+y,.48,37);
    p[2]=clamp(p[2]+z,-33,58);
    dirty=true;
  }
  function turn(dx,dy){
    const a=direction();
    const speed=camera.fov*.019/Math.max(1,canvas.clientHeight);
    camera.yaw-=dx*speed;
    camera.pitch=clamp(camera.pitch+dy*speed,-1.39,1.39);
    if(!fly){
      const b=direction();
      move(...a.map((v,i)=>(v-b[i])*camera.radius));
    }
    dirty=true;
  }
  function zoom(steps){
    if(fly)move(...direction().map(v=>-v*steps*6));
    else{
      const old=camera.radius;
      camera.radius=clamp(old*Math.exp(steps*.55),2.25,23);
      camera.fov=clamp(camera.fov*Math.exp(.24*steps),32,91);
      move(...direction().map(v=>v*(old-camera.radius)));
    }
  }
  function travel(dt){
    const [x,y,z]=direction();
    const speed=dt*(keys.has('ShiftLeft')||keys.has('ShiftRight')?13:4.1);
    const axis=(a,b)=>speed*(Number(keys.has(a))-Number(keys.has(b)));
    const fw=axis('KeyW','KeyS'),right=axis('KeyD','KeyA'),rise=axis('KeyE','KeyQ');
    if(fw||right||rise)move(x*fw+right*Math.cos(camera.yaw),y*fw+rise,z*fw-right*Math.sin(camera.yaw));
  }
  function span(){
    const [a,b]=pointers.values();
    return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
  }
  let tapped;
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    tapped=pointers.size===1&&e.pointerType==='touch';
    canvas.focus({preventScroll:true});
  });
  canvas.addEventListener('pointermove',e=>{
    const p=pointers.get(e.pointerId);
    if(!p)return;
    const dx=e.clientX-p.x,dy=e.clientY-p.y;
    if(dx||dy)tapped=false;
    const before=pointers.size===2?span():0;
    p.x=e.clientX;p.y=e.clientY;
    if(before)zoom(1.65*Math.log(before/span()));
    else if(pointers.size===1)turn(dx,dy);
  });
  canvas.addEventListener('pointerup',e=>{
    if(tapped&&hidden)showUI(true);
    pointers.delete(e.pointerId);
  });
  for(const type of ['pointercancel','lostpointercapture'])canvas.addEventListener(type,e=>pointers.delete(e.pointerId));
  canvas.addEventListener('wheel',e=>{
    e.preventDefault();
    zoom(clamp(e.deltaY*(e.deltaMode===1?.052:.0019),-.65,.65));
  },{passive:false});
  addEventListener('keydown',e=>{
    if(e.metaKey||e.altKey||e.ctrlKey)return;
    if(e.code==='Escape'){
      if(hidden)showUI(true);
      if(!panel.hidden){setPanel(false);$('tune').focus()}
      return;
    }
    if(e.target.matches('input,select')&&/^(Arrow|Space|Digit)/.test(e.code))return;
    if(e.code==='Space'&&e.target.matches('button:focus-visible')&&e.target!==$('play'))return;
    if(movement.includes(e.code)){
      if(!fly&&!e.code.startsWith('Shift'))changeMode(true);
      keys.add(e.code);
      return;
    }
    if(e.repeat){if(e.code==='Space')e.preventDefault();return;}
    if(/^Digit[1-4]$/.test(e.code))selectPreset(Number(e.code.at(-1))-1);
    else switch(e.code){
      case 'ArrowLeft':selectPreset(index-1);break;
      case 'ArrowRight':selectPreset(index+1);break;
      case 'KeyC':changeMode(!fly);notice(fly?'Fly camera':'Orbit camera');break;
      case 'KeyH':showUI(hidden);break;
      case 'KeyF':fullscreen();break;
      case 'KeyP':screenshot();break;
      case 'KeyR':resetCamera();notice('Camera reset');break;
      case 'Space':setPause(!paused);break;
      default:return;
    }
    e.preventDefault();
  });
  addEventListener('keyup',e=>keys.delete(e.code));
  addEventListener('blur',()=>{keys.clear();pointers.clear()});
  document.addEventListener('visibilitychange',()=>{last=0;keys.clear()});
  addEventListener('resize',()=>{dirty=true});

  // Monitor completed frames, skipping warmup and resize transients. Require
  // more evidence before raising detail to avoid oscillation around a limit.
  function adapt(ms){
    if(quality.value!=='auto'||paused||capture||!ms)return;
    estimate=estimate?estimate*.87+Math.min(200,ms)*.13:Math.min(200,ms);
    samples++;
    const lower=estimate>39&&samples>=12&&level>0;
    const raise=estimate<22&&samples>=70&&level<4;
    if(lower||raise){
      level+=raise?1:-1;
      samples=0;estimate=0;
    }
  }
  function draw(){
    const fixed={low:0,medium:2,high:4}[quality.value];
    const q=levels[capture?4:fixed??(paused?4:level)];
    const w=Math.max(innerWidth,1),h=Math.max(innerHeight,1);
    const density=Math.min(devicePixelRatio,2,Math.sqrt(2600000/(w*h)),4096/Math.max(w,h))*q.scale;
    render.resize(Math.max(1,Math.round(w*density)),Math.max(1,Math.round(h*density)));
    const p=presets[index];
    const portrait=clamp((1.12-w/h)/.68,0,1);
    const fov=clamp(camera.fov+portrait*17,32,98);
    // Leave room for the near bergs in the narrower portrait frustum.
    const eye=[...camera.eye];
    eye[0]-=portrait*[2.55,1.35,2.35,0][index];
    eye[2]-=portrait*[4.5,7.4,4.6,0][index];
    render.frame({...p,...camera,eye,fov,time,slices:q.slices,intensity:p.intensity*Number($('light').value)/100});
    dirty=false;
    if(capture){
      saveFrame();
      capture=false;
    }
    pending=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
    gl.flush();
  }
  function tick(now){
    if(lost)return;
    requestAnimationFrame(tick);
    if(document.hidden)return;
    // Do not enqueue more work while the GPU is finishing the previous frame.
    if(pending){
      const status=gl.clientWaitSync(pending,0,0);
      if(status===gl.TIMEOUT_EXPIRED)return;
      gl.deleteSync(pending);
      pending=null;
    }
    const elapsed=last?Math.max(0,now-last):0;
    last=now;
    const dt=Math.min(.12,elapsed/1000);
    if(fly&&keys.size)travel(dt);
    if(paused&&!dirty)return;
    adapt(elapsed);
    if(!paused)time+=dt*Number($('speed').value)/100;
    draw();
  }
  function initialise(){
    try{
      render=createRenderer(gl);
      pending=null;
      last=0;
      lost=false;
      $('error').hidden=true;
      ui.hidden=hidden;
      draw();
      requestAnimationFrame(tick);
    }catch(error){
      fail('Unable to initialize WebGL2. Try enabling graphics acceleration and reload.');
      console.error(error);
    }
  }
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();
    lost=true;
    fail('Restoring the graphics context…');
  });
  canvas.addEventListener('webglcontextrestored',initialise);
  initialise();
}
