import {device} from './gl.js';
import {sheet,clamp,random} from './brushwork.js';
import {materials,printShader,composeShader} from './paper.js';
import {peaks,foreground} from './peaks.js';
import {grove,bamboo} from './bamboo.js';
import {pond,koi} from './koi.js';
import {solver} from './fluid.js';
import {score} from './score.js';

const $=s=>document.querySelector(s);
const canvas=$('#paper'), params=new URLSearchParams(location.search);
const seed=Number(params.get('seed')||43);
const fixed=params.has('time');
const low=params.get('quality')==='low';
const scenes={peaks:[peaks,foreground],bamboo:[grove,bamboo],koi:[pond,koi],blank:[]};
const AUTO_LENGTH=12;
const inks=[
  ['Sumi','#191f24',[4,3.72,3.4]],
  ['Smoke','#777b78',[1.02,.97,.91]],
  ['Indigo','#295178',[3.14,1.62,.92]],
  ['Jade','#477664',[2.46,1.13,1.4]],
  ['Ochre','#c98a37',[.31,.89,2.67]],
  ['Vermilion','#cc4025',[.136,2.05,3.19]]
];

function swatch(hex,i) {
  const cv=document.createElement('canvas'),r=random(i+45);
  cv.width=cv.height=108;
  const c=cv.getContext('2d',{willReadFrequently:true});
  c.fillStyle=hex;
  for(let j=0;j<9;j++){
    c.globalAlpha=j===0?.78:.21;c.beginPath();
    for(let t=0;t<6.29;t+=.07){
      const radius=r(39,49);
      c.lineTo(54+Math.sin(t)*radius,54+Math.cos(t)*radius);
    }
    c.fill();
  }
  c.globalCompositeOperation='source-atop';
  for(let j=0;j<1800;j++){
    c.fillStyle=r()<.69?'#180d05':'#fffceb';
    c.globalAlpha=r(0,.19);
    c.beginPath();c.arc(r(0,108),r(0,108),r(.4,2.65),0,7);c.fill();
  }
  return cv;
}
function run(){
  let g,noise,fiber,press,compose,simulation;
  function allocate(){
    g=device(canvas);
    ({noise,fiber}=materials(g,seed));
    press=g.pass(printShader);
    compose=g.pass(composeShader);
    simulation=solver(g);
  }
  let preset=Object.hasOwn(scenes,params.get('preset'))?params.get('preset'):'peaks';
  let clock=clamp(parseFloat(params.get('time'))||0,0,3600);
  let progress=params.get('auto')==='1'&&preset!=='blank'?clamp(clock/AUTO_LENGTH):1;
  let playing=progress<1&&!fixed;
  let page,sim,inkIndex=0,redraw=true,previous=0,frame=0,toastTimer;
  const history=[],queue=[];
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const touch=[0,0,0];
  let ripple=0,swell=0;
  let contact=null,request=0,lost=false,backup=null,backupTimer,debounce;

  function wake(){
    if(!lost&&!request)request=requestAnimationFrame(update);
  }
  function invalidate(){
    redraw=true;
    wake();
  }

  function toast(text){
    $('#toast').textContent=text;
    $('#toast').classList.add('show');
    clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),1800);
  }
  function labelAuto(){
    $('#auto span').textContent=playing?'Pause':progress<1?'Resume':'Auto-paint';
    $('#auto use').setAttribute('href',playing?'#pause':'#play');
    $('#auto').setAttribute('aria-label',$('#auto span').textContent);
    $('#auto').dataset.tip=(playing?'Pause':progress<1?'Resume':'Paint the scene')+' · Space';
  }
  function makeScene(){
    const {width:w,height:h}=canvas,aspect=innerWidth/innerHeight;
    const k=low?1:Math.min(2,2480/w,1690/h);
    const pw=Math.round(w*k),ph=Math.round(h*k);
    const b=sheet(pw,ph,seed,aspect);
    const d=sheet(pw,ph,seed+21,aspect);
    const pair=scenes[preset];
    b.fill('#ffffff');
    pair[0]?.(b);pair[1]?.(d);
    const art=g.texture(pw,ph,'rgba',b.canvas);
    const detail=g.texture(pw,ph,'rgba',d.canvas,false,true);
    const print=g.target(w,h,'rgba');
    $('#ui').classList.toggle('garden',preset==='bamboo'||preset==='koi');
    const subject={peaks:+(preset==='peaks'),pond:+(preset==='koi'),grove:+(preset==='bamboo')};
    press(print,{art,aspect,noiseMap:noise,...subject,sun:b.sun||[0,0,0]});
    ripple=swell=touch[2]=0;
    art.free();
    page?.print.free();page?.detail.free();page?.score.free();
    page={print,detail,noiseMap:noise,fiber,aspect,...subject,fish:b.fish||new Float32Array(12),frame:[b.span,1000],
      score:score(g,b.span,preset,d.revealPaths)};
    for(const btn of document.querySelectorAll('[data-scene]')){
      btn.classList.toggle('selected',btn.dataset.scene===preset);
      btn.setAttribute('aria-pressed',btn.dataset.scene===preset);
      if(btn.dataset.scene===preset){
        $('#scene span').textContent=btn.textContent;
        $('#scene use').setAttribute('href',btn.querySelector('use').getAttribute('href'));
      }
    }
    labelAuto();
    invalidate();
  }
  function size(){
    if(lost)return;
    flush();
    const scale=Math.min(devicePixelRatio,low?1366/innerWidth:2800/innerWidth,low?900/innerHeight:1920/innerHeight);
    canvas.width=Math.max(1,Math.round(innerWidth*scale));
    canvas.height=Math.max(1,Math.round(innerHeight*scale));
    const old=sim?.snapshot();
    sim?.free();
    sim=simulation(clamp(innerWidth/innerHeight,.28,4),noise,low);
    if(old){sim.reset(old);old.free();checkpoint()}
    makeScene();
  }
  function remember(){
    // Settled sheets already have a flattened copy. Keep a GPU snapshot
    // only if the wet front has moved since that copy, or it is still due.
    const needsSnapshot=!lost&&(sim.wet()||!backup?.bytes);
    history.push({preset,snapshot:needsSnapshot?sim.snapshot():null,progress,backup});
    if(history.length>10)history.shift().snapshot?.free();
    $('#back').disabled=false;
  }
  // Each entry shares either a checkpoint or a chain of strokes since it.
  // No synchronous GPU reads while the brush is moving.
  function checkpoint(){
    clearTimeout(backupTimer);
    if(lost||g.gl.isContextLost()||contact||queue.length)return;
    const snapshot=sim.snapshot();
    if(!snapshot){backup=null;return}
    const {w,h,fb}=snapshot;
    const bytes=new Uint8Array(w*h*4);
    const {gl}=g;
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
    snapshot.free();
    if(!gl.isContextLost())backup={w,h,bytes};
  }
  function scheduleBackup(){
    clearTimeout(backupTimer);
    backupTimer=setTimeout(checkpoint,350);
  }
  // After a graphics reset, earlier fluid velocities are unavailable. Keep
  // the saved deposits and replay newer brush paths with their original inks.
  function recover(saved){
    const strokes=[];
    while(saved?.marks){
      strokes.push(saved);
      saved=saved.base;
    }
    const sheet=saved && g.texture(saved.w,saved.h,'rgba',saved.bytes);
    sim.reset(sheet);
    sheet?.free();
    for(const {marks,pigment,water} of strokes.reverse()){
      for(let i=0;i<marks.length;i+=12){
        sim.step(1/60,marks.slice(i,i+12),pigment,water);
      }
    }
    if(strokes.length){
      const dry=sim.snapshot();
      sim.reset(dry);
      dry.free();
    }
  }
  // A stroke may span multiple frames, pause, and acquire more samples.
  // Take its single history entry only once all earlier work is on the sheet.
  function enqueue(sample){
    if(contact.next===contact.marks.length)queue.push(contact);
    contact.marks.push(sample);
    $('#back').disabled=false;
    wake();
  }
  function startStroke(stroke){
    if(stroke.started)return;
    remember();
    const {marks,pigment,water}=stroke;
    backup={base:backup,marks,pigment,water};
    stroke.started=true;
  }
  function advance(dt){
    const stroke=queue[0];
    if(!stroke)return sim.step(dt,[],inks[0][2],0);
    startStroke(stroke);
    const samples=stroke.marks.slice(stroke.next,stroke.next+12);
    stroke.next+=samples.length;
    if(stroke.next===stroke.marks.length)queue.shift();
    if(!contact&&!queue.length)scheduleBackup();
    return sim.step(dt,samples,stroke.pigment,stroke.water);
  }
  function flush(end=true){
    if(end)contact=null;
    while(queue.length)advance(1/60);
  }
  function switchScene(name,play=false){
    if(!Object.hasOwn(scenes,name))return;
    flush();
    remember();
    backup=null;
    playing=play;progress=play?0:1;
    preset=name;sim.reset();makeScene();
  }
  function undo(){
    flush();
    if(!history.length)return;
    const old=history.pop();
    playing=false;progress=old.progress;
    if(old.snapshot){
      sim.reset(old.snapshot);
      old.snapshot.free();
    }else recover(old.backup);
    checkpoint();
    if(preset!==old.preset){preset=old.preset;makeScene()}
    $('#back').disabled=!history.length;
    labelAuto();invalidate();
  }
  function autoPaint(){
    if(preset==='blank'){switchScene('peaks',true);return}
    if(progress===1){
      flush();remember();progress=0;playing=true;sim.reset();backup=null;
    }else playing=!playing;
    labelAuto();invalidate();
  }
  function choose(i){
    inkIndex=i;
    [...$('#inks').children].forEach((btn,index)=>btn.setAttribute('aria-pressed',index===i));
  }
  for(const [i,[name,hex]] of inks.entries()){
    const btn=document.createElement('button');
    btn.style.setProperty('--color',hex);
    btn.appendChild(swatch(hex,i));
    btn.dataset.tip=name+' · '+(i+1);
    btn.setAttribute('aria-label',name);
    btn.onclick=()=>choose(i);
    $('#inks').appendChild(btn);
  }
  choose(0);
  function paint(){
    const moving=fixed||(playing&&!reduced.matches);
    compose(null,{...page,...sim.fields(),clock,progress,touch,swell:moving?1:swell});
    redraw=false;
  }
  function update(now){
    request=0;
    if(lost||g.gl.isContextLost())return;
    const elapsed=previous?(now-previous)/1000:1/60;
    const dt=clamp(elapsed,.001,1/24);
    previous=now;
    if(!fixed&&(!reduced.matches||playing))clock+=Math.min(elapsed,.12);
    if(playing){
      progress=clamp(progress+Math.min(elapsed,.12)/AUTO_LENGTH);
      if(preset==='koi'&&!reduced.matches)swell=ripple=1;
      if(progress===1){playing=false;labelAuto()}
      redraw=true;
    }
    if(contact&&!queue.length&&now-contact.last>55){
      const {x,y,w}=contact;
      enqueue([x,y,x,y,w,w,.32,.33]);
      contact.last=now;
    }
    const wet=advance(dt);
    const river=!fixed&&!reduced.matches&&preset==='peaks';
    if(ripple>0){
      ripple=Math.max(0,ripple-elapsed*.57);
      touch[2]=Math.max(0,touch[2]-elapsed*.71);
      swell=Math.min(1,ripple,swell+dt*4.5);
      if(!ripple)redraw=true;
    }
    if(redraw||wet||((river||ripple>0)&&now-frame>=1000/32)){paint();frame=now}
    if(wet&&!sim.wet()&&!contact&&!queue.length)checkpoint();
    if(river||ripple>0||wet||playing||contact||queue.length)wake();
    else previous=0;
  }
  function download(){
    flush(false);
    paint();
    const filename='inkfall-'+preset+'.png';
    canvas.toBlob(blob=>{
      if(!blob){toast('Could not save this painting');return}
      const a=document.createElement('a');
      a.href=URL.createObjectURL(blob);a.download=filename;
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
    });
  }
  // The width setting is in thousandths of paper height on landscape sheets.
  // Scale the nominal size down a little for one-handed painting on phones.
  function radius(){return +$('#width').value*.0005*Math.min(1,Math.sqrt(innerWidth/innerHeight))}
  function cursorSize(){
    const style=$('#cursor').style;
    style.width=style.height=(contact?.w||radius())*2*innerHeight+'px';
  }
  function cursor(e){
    if(e.pointerType!=='mouse'&&e.pointerType!=='pen')return;
    cursorSize();
    const style=$('#cursor').style;
    style.display='block';
    style.left=e.clientX+'px';style.top=e.clientY+'px';
    canvas.classList.add('tracking');
  }
  function leave(){
    $('#cursor').style.display='none';canvas.classList.remove('tracking');
  }
  function point(e){return [e.clientX/innerWidth,e.clientY/innerHeight]}
  function stir(e){
    if(preset!=='koi'||fixed||reduced.matches||lost)return;
    if(touch[2]===0||e.type==='pointerdown'){
      [touch[0],touch[1]]=point(e);
      touch[2]=1;
    }
    ripple=1.7;
    wake();
  }
  canvas.onpointerdown=e=>{
    if(lost||contact||e.button!==0)return;
    if(!$('#scenes').hidden||!$('#settings').hidden){dismiss();return}
    e.preventDefault();
    stir(e);
    if(e.isTrusted)canvas.setPointerCapture(e.pointerId);
    clearTimeout(backupTimer);
    const [x,y]=point(e),w=radius()*.82;
    contact={id:e.pointerId,x,y,w,last:performance.now(),time:e.timeStamp,
      next:0,marks:[],started:false,pigment:inks[inkIndex][2],water:+$('#wetness').value/100};
    enqueue([x,y,x,y,w,w,1,.93]);
    cursor(e);
  };
  canvas.onpointermove=e=>{
    stir(e);
    if(!contact||contact.id!==e.pointerId){cursor(e);return}
    const [x,y]=point(e),p=contact;
    const length=Math.hypot((x-p.x)*page.aspect,y-p.y);
    if(length<.0004)return;
    const speed=1000*length/Math.max(5,e.timeStamp-p.time);
    let pressure=.19+.98/(1+.96*speed);
    if(e.pointerType==='pen'&&e.pressure)pressure=pressure*.55+e.pressure*.7;
    const w=Math.max(.0011,p.w*.46+radius()*pressure*.54);
    enqueue([p.x,p.y,x,y,p.w,w,.94,Math.min(.98,.58+.26*pressure)]);
    Object.assign(p,{x,y,w,time:e.timeStamp,last:performance.now()});
    cursor(e);
  };
  canvas.onpointercancel=canvas.onlostpointercapture=canvas.onpointerup=e=>{
    if(contact?.id===e.pointerId){
      if(e.isTrusted&&e.type==='pointerup')canvas.onpointermove(e);
      contact=null;
      cursorSize();
      if(!queue.length)scheduleBackup();
    }
    if(e.pointerType!=='mouse')leave();
  };
  canvas.onpointerleave=leave;

  function popup(menu,button,open){
    $(menu).hidden=!open;
    $(button).setAttribute('aria-expanded',open);
  }
  function dismiss(){popup('#scenes','#scene',false);popup('#settings','#water',false)}
  function toggle(menu,button){
    const open=$(menu).hidden;
    dismiss();popup(menu,button,open);
  }
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('.anchor,#nib,#paper'))dismiss()});
  $('#scene').onclick=()=>toggle('#scenes','#scene');
  $('#water').onclick=()=>toggle('#settings','#water');
  $('#nib').onclick=()=>{
    dismiss();
    $('#width').value=$('#width').defaultValue;
    $('#width').oninput();
    toast('Brush width '+$('#width').value);
  };
  for(const btn of document.querySelectorAll('[data-scene]')){
    btn.onclick=()=>{dismiss();switchScene(btn.dataset.scene)};
  }
  $('#width').oninput=()=>{
    $('#widthLabel').value=$('#width').value;
    cursorSize();
  };
  $('#wetness').oninput=()=>{
    const amount=+$('#wetness').value;
    $('#waterLabel').value=amount+'%';
    $('#waterFill').setAttribute('y',22-.2*amount);
    $('#water').setAttribute('aria-label','Water content '+amount+'%');
  };
  $('#wetness').oninput();
  $('#auto').onclick=autoPaint;
  $('#save').onclick=download;
  $('#back').onclick=undo;
  $('#clear').onclick=()=>switchScene('blank');
  $('#help').onclick=()=>{leave();$('#guide').showModal()};
  $('#dismiss').onclick=()=>$('#guide').close();
  $('#guide').onclick=e=>{if(e.target===$('#guide'))$('#guide').close()};
  $('#full').onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }catch{toast('Fullscreen is unavailable here')}
  };
  document.onfullscreenchange=()=>$('#full use').setAttribute('href',document.fullscreenElement?'#collapse':'#expand');
  $('#ui').hidden=params.get('ui')==='0';
  addEventListener('keydown',e=>{
    if(lost)return;
    if(e.key==='Escape'){
      if(!$('#settings').hidden)$('#water').focus();
      if(!$('#scenes').hidden)$('#scene').focus();
      dismiss();$('#ui').hidden=false;return;
    }
    if($('#guide').open||e.altKey)return;
    const key=e.key.toLowerCase();
    if(key==='z'&&(e.ctrlKey||e.metaKey)){undo();e.preventDefault();return}
    if(e.ctrlKey||e.metaKey)return;
    if(key===' '&&document.activeElement.matches('button:focus-visible'))return;
    if(key===' '){autoPaint();e.preventDefault()}
    if(key==='h')$('#ui').hidden=!$('#ui').hidden;
    if(key==='c')switchScene('blank');
    if(key==='f')$('#full').click();
    if(key==='w')$('#water').click();
    if(key==='?')$('#help').click();
    if(key==='s')download();
    if(/^[1-6]$/.test(key))choose(+key-1);
    if(key==='['||key===']'){
      $('#width').value=Number($('#width').value)+(key==='['?-5:5);
      $('#width').oninput();toast('Brush width '+$('#width').value);
    }
  });
  reduced.addEventListener('change',()=>{ripple=swell=touch[2]=0;invalidate()});
  addEventListener('resize',()=>{
    clearTimeout(debounce);debounce=setTimeout(size,170);
  });
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault();
    lost=true;
    cancelAnimationFrame(request);request=previous=0;
    clearTimeout(debounce);clearTimeout(backupTimer);
    for(const entry of history)entry.snapshot=null;
    for(const stroke of queue)startStroke(stroke);
    contact=null;queue.length=0;
    leave();$('#guide').close();dismiss();
    $('#back').disabled=true;
    $('#ui').inert=true;
    $('#error').textContent='Graphics paused. Waiting for the drawing surface to recover…';
    $('#error').hidden=false;
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    try{
      page=sim=null;
      allocate();lost=false;size();
      recover(backup);
      checkpoint();
      paint();
      $('#back').disabled=!history.length;
      $('#ui').inert=false;
      $('#error').hidden=true;
      toast('Graphics restored');
    }catch{
      lost=true;
      $('#error').textContent='The drawing surface could not recover. Reload to start again.';
    }
  });
  allocate();size();paint();
  // Deterministic frame stepping for offline captures.
  window.inkfall={seek(seconds,replay=true){
    if(lost)return;
    clock=seconds;playing=false;progress=replay?clamp(seconds/AUTO_LENGTH):1;
    labelAuto();paint();
  },step(n=1){
    if(lost)return;
    for(let j=0;j<n;j++)advance(1/30);
    paint();
  }};
}
requestAnimationFrame(()=>{
  try{run()}catch(e){$('#error').textContent=e.message;$('#error').hidden=false;throw e}
});
