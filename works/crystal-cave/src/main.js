import {makeRenderer} from './renderer.js'
import {duration,length,rail,wrap,clamp,chapters,chapterTime} from './path.js'

const query=new URLSearchParams(location.search)
const $=selector=>document.querySelector(selector)
const canvas=$('canvas'), ui=$('main'), timeline=$('input'), help=$('aside')
const cue=$('#cue')
const status=$('#load'), retry=$('#load button'), end=+timeline.max
const num=(key,defaultValue)=>query.has(key)&&Number.isFinite(+query.get(key))?+query.get(key):defaultValue
const quality=query.get('quality')||'medium'
const start={glass:.38,orchid:31.91,cathedral:62.25}[query.get('preset')]||0
const speed=clamp(num('speed',1),.05,4)
let time=clamp(num('time',start),0,end),envTime=time
let playing=query.has('play')?num('play',0)===1:!query.has('time')
let free=query.get('cam')==='free', camera=rail(time*length/duration)
let dirty=true, renderer, previous, frame, recoveryTimer
const keys=new Set(), pointers=new Map()
const fmt=t=>[Math.floor(t/60),Math.floor(t)%60].map(n=>String(n).padStart(2,'0')).join(':')
const chapter=()=>Math.floor(time*3/duration)%3

function labels(){
  const i=chapter()
  ui.dataset.chapter=i
  $('#index').textContent='0'+(i+1)
  $('#place').textContent=free?'Free flight':chapters[i]
  const action=(playing?'Pause':'Play')+(free?' ambient motion':'')
  $('#play').title=action+' (Space)'
  $('#play').setAttribute('aria-label',action)
  $('#clock').classList.toggle('ambient',free)
  timeline.setAttribute('aria-label',free?'Return to route at flight time':'Flight time')
  $('#symbol').setAttribute('d',playing?'M8 5v14 M16 5v14':'M8 5l11 7-11 7Z')
  $('#symbol').setAttribute('fill',playing?'none':'currentColor')
  $('#symbol').setAttribute('stroke-width',playing?3.6:1.5)
  $('#camera').setAttribute('aria-pressed',free)
  $('#camera').setAttribute('aria-label',free?'Resume route':'Free camera')
  $('#camera').title=free?'Resume route (C)':'Free camera (C)'
  $('#chapter').title=free?'Return to route':'Next chamber'
}
function draw(){
  if(!renderer)return
  const budget=quality==='low'?460800:quality==='high'?8400000:2073600
  const scale=Math.min(quality==='high'?Math.max(1.2,devicePixelRatio):devicePixelRatio,Math.sqrt(budget/(innerWidth*innerHeight)))
  renderer.resize(Math.max(1,Math.round(innerWidth*scale)),Math.max(1,Math.round(innerHeight*scale)))
  if(!free)camera=rail(time*length/duration)
  const view=camera.slice()
  view[3]+=num('yaw',0)*Math.PI/180
  view[4]+=num('pitch',0)*Math.PI/180
  renderer.render(view,envTime,clamp(num('exposure',1),.1,3),clamp(num('fov',view[6]),32,95))
  if(!ui.hidden){
    timeline.value=Math.min(time,end)
    timeline.style.setProperty('--t',timeline.value*100/end+'%')
    const label=free?(playing?'Ambient • on':'Ambient • off'):fmt(time)+'  /  '+fmt(duration)
    if($('#clock').textContent!==label)$('#clock').textContent=label
    const spoken=chapters[chapter()]+' '+fmt(time)
    if(timeline.getAttribute('aria-valuetext')!==spoken)timeline.setAttribute('aria-valuetext',spoken)
  }
  dirty=false
}
function navigate(t){
  free=false
  time=envTime=clamp(t,0,end)
  previous=undefined
  dirty=true
  labels()
}
function mode(value){
  if(value&&!free)camera=rail(time*length/duration)
  free=value
  dirty=true
  labels()
}
function controls(show){
  help.hidden=!show
  $('#info').setAttribute('aria-expanded',show)
}
function play(){playing=!playing;previous=undefined;labels()}
function fullscreen(){
  if(document.fullscreenElement)document.exitFullscreen()
  else document.documentElement.requestFullscreen?.().catch(()=>{})
}
function move(forward,side,vertical){
  const yaw=camera[3]+num('yaw',0)*Math.PI/180
  const rise=camera[4]+num('pitch',0)*Math.PI/180
  renderer?.fly(camera,side*Math.cos(yaw)+forward*Math.sin(yaw)*Math.cos(rise),
    vertical+forward*Math.sin(rise),forward*Math.cos(yaw)*Math.cos(rise)-side*Math.sin(yaw))
  dirty=true
}
function tick(now){
  if(!renderer)return
  const dt=previous===undefined?0:Math.max(0,(now-previous)*.001)
  previous=now
  if(playing){
    envTime+=dt*speed
    if(!free){
      const current=chapter()
      time=wrap(time+dt*speed,duration)
      if(chapter()!==current)labels()
    }
    dirty=true
  }
  if(free){
    const step=Math.min(.1,dt)*(keys.has('ShiftLeft')||keys.has('ShiftRight')?6.5:2.2)
    const axis=(a,b)=>step*(keys.has(a)-keys.has(b))
    const z=axis('KeyW','KeyS'), x=axis('KeyD','KeyA'), y=axis('KeyE','KeyQ')
    if(z||x||y)move(z,x,y)
  }
  if(dirty)draw()
  frame=requestAnimationFrame(tick)
}
// Pointer-activated controls give Space back to the flight. Keyboard focus stays native.
ui.addEventListener('click',event=>{
  if(event.detail>0)event.target.closest('button')?.blur()
})
$('#play').onclick=play
$('#info').onclick=()=>controls(help.hidden)
$('#fullscreen').onclick=fullscreen
$('#fullscreen').hidden=!document.fullscreenEnabled
$('#camera').onclick=()=>mode(!free)
$('#chapter').onclick=()=>free?mode(false):navigate(chapterTime((chapter()+1)%3))
timeline.oninput=()=>navigate(+timeline.value)
timeline.onpointermove=e=>{
  if(e.pointerType==='touch')return
  const {left,width}=timeline.getBoundingClientRect()
  const x=clamp(e.clientX-left,0,width)
  const t=clamp((x-4)/(width-8),0,1)*end
  cue.textContent=chapters[Math.floor(t*3/duration)]+'  ·  '+fmt(t)
  cue.style.left=clamp(x,83,width-83)+'px'
  cue.hidden=false
}
timeline.onpointerleave=timeline.onpointercancel=()=>{cue.hidden=true}
canvas.onpointerdown=e=>{
  controls(false)
  canvas.setPointerCapture(e.pointerId)
  pointers.set(e.pointerId,[e.clientX,e.clientY])
}
canvas.onlostpointercapture=e=>pointers.delete(e.pointerId)
canvas.onpointermove=e=>{
  if(!pointers.has(e.pointerId))return
  const [x,y]=pointers.get(e.pointerId)
  pointers.set(e.pointerId,[e.clientX,e.clientY])
  if(!free)mode(true)
  if(pointers.size>1)move((y-e.clientY)*.02,(e.clientX-x)*.01,0)
  else {
    camera[3]+=(e.clientX-x)*.004
    camera[4]=clamp(camera[4]+(y-e.clientY)*.004,-1.45,1.45)
    camera[5]=0
    dirty=true
  }
}
canvas.onwheel=e=>{
  e.preventDefault()
  if(!free)mode(true)
  move(-clamp(e.deltaY,-120,120)*.005,0,0)
}
window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey)return
  if(e.code==='Space'&&e.target instanceof HTMLButtonElement)return
  if(['Space','ArrowRight','ArrowLeft'].includes(e.code))e.preventDefault()
  keys.add(e.code)
  if(e.repeat)return
  if(/^Key[WASDQE]$/.test(e.code)&&!free)mode(true)
  if(/^Digit[123]$/.test(e.code))navigate(chapterTime(+e.code.slice(-1)-1))
  switch(e.code){
    case 'Space':play();break
    case 'ArrowRight':navigate(time+3);break
    case 'ArrowLeft':navigate(time-3);break
    case 'KeyC':mode(!free);break
    case 'KeyF':fullscreen();break
    case 'KeyH':ui.hidden=!ui.hidden;cue.hidden=true;controls(false);dirty=true;break
    case 'Slash':ui.hidden=false;controls(help.hidden);dirty=true;break
    case 'Escape':if(!help.hidden)controls(false);else mode(false);break
  }
})
window.addEventListener('keyup',e=>keys.delete(e.code))
window.onblur=()=>{keys.clear();pointers.clear()}
window.onresize=()=>{dirty=true}
document.addEventListener('visibilitychange',()=>{previous=undefined})
retry.onclick=()=>location.reload()
canvas.addEventListener('webglcontextlost',event=>{
  event.preventDefault()
  cancelAnimationFrame(frame)
  renderer=null
  previous=undefined
  keys.clear()
  pointers.clear()
  status.hidden=false
  $('#load span').textContent='Restoring the cave…'
  recoveryTimer=setTimeout(()=>{retry.hidden=false},10000)
})
function initialize(){
  clearTimeout(recoveryTimer)
  try{
    renderer=makeRenderer(canvas,num('seed',8),quality)
    previous=undefined
    labels()
    draw()
    status.hidden=retry.hidden=true
    frame=requestAnimationFrame(tick)
  }catch(error){
    renderer=null
    status.hidden=retry.hidden=false
    $('#load span').textContent=error.message
  }
}
canvas.addEventListener('webglcontextrestored',initialize)
ui.hidden=query.get('ui')==='0'
window.seek=t=>{if(Number.isFinite(t)){playing=false;navigate(t);draw()}}
initialize()
