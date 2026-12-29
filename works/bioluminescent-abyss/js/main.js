import {canvas, state} from './gl.js'
import {resize, begin, end} from './water.js'
import {trench} from './trench.js'
import {currents, plankton} from './current.js'
import {medusae} from './medusae.js'
import {colony} from './colony.js'

const $=s=>document.querySelector(s)
const query=new URLSearchParams(location.search)
const clamp=(x,l,h)=>Math.max(l,Math.min(h,x))
const lerp=(a,b,x)=>a+(b-a)*x
const scenes=[
  {name:'Twilight Caustics',zone:'Mesopelagic zone',depth:240,offset:1.31,yaw:0,tilt:0,distance:8.6},
  {name:'Abyssal Bloom',zone:'Bathypelagic zone',depth:1640,offset:-.95,yaw:-.115,tilt:-.051,distance:9.0},
  {name:'Hydrothermal Vent',zone:'Abyssopelagic zone',depth:3720,offset:.55,yaw:.12,tilt:.025,distance:8.8},
  {name:'Midnight Drift',zone:'Hadal zone',depth:6280,offset:-.34,yaw:-.07,tilt:-.026,distance:9.1}
]
let active=clamp(Math.floor(+query.get('scene')||1)-1,0,3)
let layer=active, transfer=null, dwell=0, direction=1
let time=Number(query.get('t')||query.get('start')||0)||0
const speed=clamp(Number(query.get('speed'))||1,.05,1)
let paused=false, update=true, last=0, changed=true
let performanceSum=0,frames=0,autoScale=1
let quality='auto',snap=false
let yaw=0,pitch=0,zoom=1,toYaw=0,toPitch=0,toZoom=1
let wake=[0,0],vortex=[0,0,0,0], wind=0
let captionTimer, toastTimer
const panel=$('#panel'), config=$('#config'), tour=$('#tour'), drift=$('#drift')
tour.checked=!query.has('scene')&&!query.has('t')
function flash(msg){
  clearTimeout(toastTimer)
  $('#status').textContent=msg
  toastTimer=setTimeout(()=>$('#status').textContent='',1700)
}
function setPanel(show){
  panel.hidden=!show
  config.setAttribute('aria-expanded',String(show))
}
config.onclick=()=>setPanel(panel.hidden)
addEventListener('pointerdown',e=>{
  if(!config.contains(e.target)&&!panel.contains(e.target)) setPanel(false)
})
function toggleUI(){
  setPanel(false)
  const off=$('#interface').classList.toggle('off')
  $('#interface').inert=off
  $('#restore').hidden=!off||!matchMedia('(pointer:coarse)').matches
}
$('#restore').onclick=$('#hide').onclick=$('.hide').onclick=toggleUI
if(query.get('ui')==='0')toggleUI()
function qualityMode(name){
  quality=['auto','eco','high'].includes(name)?name:'auto'
  document.querySelectorAll('[data-quality]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.quality===quality)))
  autoScale=1
  changed=true
}
document.querySelectorAll('[data-quality]').forEach(b=>b.onclick=()=>qualityMode(b.dataset.quality))
qualityMode(query.get('quality'))
function togglePause(){
  paused=!paused
  const button=$('#pause')
  button.title=''
  const action=paused?'Resume':'Pause'
  button.setAttribute('aria-label',action)
  button.dataset.tip=action+' · Space'
  button.querySelector('path').setAttribute('d',paused?'M6.5 4.5v15l12-7.5Z':'M8.5 5.5v13m7-13v13')
}
$('#pause').onclick=togglePause
if(query.has('t'))togglePause()
$('#capture').onclick=()=>{snap=true}
function download(){
  const filename='abyss-'+scenes[active].name.toLowerCase().replaceAll(' ','-')+'.png'
  canvas.toBlob(blob=>{
    if(!blob) return flash('Image unavailable')
    const link=document.createElement('a')
    link.href=URL.createObjectURL(blob)
    link.download=filename
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    flash('Image saved')
  })
}
async function fullscreen(){
  try{
    if(document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }catch{flash('Fullscreen unavailable')}
}
if(!document.fullscreenEnabled)$('#screen').hidden=true
$('#screen').onclick=fullscreen
document.addEventListener('fullscreenchange',()=>{
  const full=!!document.fullscreenElement
  const action=full?'Exit fullscreen':'Fullscreen'
  $('#screen').dataset.tip=action+' · F'
  $('#screen').setAttribute('aria-label',action)
  $('#screen path').setAttribute('d',full?'M9 4v5H4m11-5v5h5M4 15h5v5m6 0v-5h5':'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5')
})
function reset(){
  toYaw=0;toPitch=0;toZoom=1
  update=true
}
$('#reset').onclick=reset
drift.onchange=()=>{update=true}
tour.onchange=()=>{dwell=0}
const indicators=scenes.map(({name},i)=>{
  const b=document.createElement('button')
  b.setAttribute('aria-label',name)
  b.dataset.tip=name
  b.onclick=()=>go(i)
  $('#stops').append(b)
  return b
})
for(let i=0;i<31;i++){
  const tick=document.createElement('i')
  if(i===15) tick.className='active'
  $('#scale').append(tick)
}
function caption(){
  $('h1').textContent=scenes[active].name
  $('#zone').textContent=scenes[active].zone
  $('#number').textContent='0'+(active+1)
  indicators.forEach((b,i)=>b.setAttribute('aria-current',String(i===active)))
  $('.caption').classList.remove('enter')
}
caption()
function go(index,automatic=false){
  index=(index+scenes.length)%scenes.length
  reset()
  dwell=0
  if(!automatic)tour.checked=false
  if(index===active)return
  active=index
  transfer={from:layer,start:performance.now(),length:1.86+.7*Math.abs(active-layer)}
  $('.caption').classList.add('enter')
  clearTimeout(captionTimer)
  captionTimer=setTimeout(caption,320)
}
$('#prev').onclick=()=>go(active-1)
$('#next').onclick=()=>go(active+1)
document.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||e.repeat)return
  switch(e.key.toLowerCase()){
    case 'arrowright': case 'arrowdown': go(active+1);break
    case 'arrowleft': case 'arrowup': go(active-1);break
    case '1':case '2':case '3':case '4':go(+e.key-1);break
    case 'p':snap=true;break
    case 'h':toggleUI();break
    case 'q':qualityMode({high:'auto',auto:'eco',eco:'high'}[quality]);flash('Quality · '+quality);break
    case ' ':togglePause();break
    case 'f':fullscreen();break
    case 'r':reset();break
    case 'escape':setPanel(false);break
    default:return
  }
  e.preventDefault()
})
const touches=new Map()
function pinch(){
  const [a,b]=touches.values()
  return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))
}
canvas.addEventListener('pointerdown',e=>{
  canvas.setPointerCapture(e.pointerId)
  touches.set(e.pointerId,{x:e.clientX,y:e.clientY})
  tour.checked=false
})
canvas.addEventListener('pointermove',e=>{
  const x=e.clientX,y=e.clientY,p=touches.get(e.pointerId)
  if(p){
    if(touches.size===2){
      const r=pinch()
      Object.assign(p,{x,y})
      toZoom=clamp(toZoom*r/pinch(),.53,1.55)
    }else{
      toYaw=clamp(toYaw-(x-p.x)*.0038,-.71,.71)
      toPitch=clamp(toPitch+(y-p.y)*.0034,-.37,.69)
      Object.assign(p,{x,y})
    }
  }
  const speed=Math.hypot(e.movementX,e.movementY)
  vortex[0]=x/innerWidth*2-1
  vortex[1]=1-y/innerHeight*2
  wind=Math.min(3.6,wind+.026*speed)
  update=true
})
for(const event of ['lostpointercapture','pointerup','pointercancel']){
  canvas.addEventListener(event,e=>touches.delete(e.pointerId))
}
canvas.addEventListener('wheel',e=>{
  e.preventDefault()
  tour.checked=false
  toZoom=clamp(toZoom*Math.exp(clamp(e.deltaY*(e.deltaMode?14:1),-230,230)*.001),.53,1.55)
  update=true
},{passive:false})
canvas.ondblclick=reset
addEventListener('resize',()=>changed=true)
canvas.addEventListener('webglcontextlost',e=>e.preventDefault())
canvas.addEventListener('webglcontextrestored',()=>location.reload())

function layout(){
  const pixels=innerWidth*innerHeight
  const base=Math.min(devicePixelRatio||1,2)
  const scale=quality==='high'?Math.min(base,Math.sqrt(4.2e6/pixels)):
    quality==='eco'?Math.min(.77*base,Math.sqrt(8e5/pixels)):
    Math.min(base,Math.sqrt(2.12e6/pixels))*autoScale
  canvas.width=Math.max(2,Math.round(innerWidth*scale))
  canvas.height=Math.max(2,Math.round(innerHeight*scale))
  resize(canvas.width,canvas.height,quality==='eco'||autoScale<.79)
  frames=performanceSum=0
  changed=false
}
function adaptive(dt){
  if(quality!=='auto'||dt>.85||transfer||paused)return
  frames++
  if(frames>6) performanceSum+=dt
  if(frames>=48){
    const avg=performanceSum/(frames-6)
    const minScale=innerWidth*innerHeight<7e5?.75:.55
    const next=clamp(autoScale+(avg>.031?-.125:avg<.018?.0625:0),minScale,1)
    changed=next!==autoScale
    autoScale=next
    frames=performanceSum=0
  }
}
function move(dt){
  const a=1-Math.exp(-9*dt)
  const dy=(toYaw-yaw)*a, dp=(toPitch-pitch)*a
  yaw+=dy;pitch+=dp;zoom=lerp(zoom,toZoom,a)
  wake=[wake[0]*Math.exp(-dt*4)+dy,wake[1]*Math.exp(-dt*4)+dp]
  vortex[2]=lerp(vortex[2],wind,a)
  wind*=Math.exp(-dt*2.4)
  if(transfer){
    const t=clamp(.001*(performance.now()-transfer.start)/transfer.length,0,1)
    layer=lerp(transfer.from,active,t*t*(3-2*t))
    if(t>=1){transfer=null;layer=active}
  }
  const index=Math.min(2,Math.floor(layer))
  const setting=key=>lerp(scenes[index][key],scenes[index+1][key],layer-index)
  const driftX=drift.checked?.046*Math.sin(time*.29):0
  const driftY=drift.checked?.022*Math.sin(time*.34):0
  const angle=yaw+setting('yaw')+driftX
  const tilt=pitch+setting('tilt')+driftY
  const u=Math.cos(angle),v=Math.sin(angle),c=Math.cos(tilt),s=Math.sin(tilt)
  const aspect=innerWidth/innerHeight
  // Keep a near-side ridge out of the orbit even during a deep tilt.
  const distance=Math.max(zoom*setting('distance'),4.18/Math.max(.5,u*c))
  const targetX=clamp(1.35-aspect,0,1)*setting('offset')
  const eye=[targetX+distance*v*c,-16*layer+distance*s,distance*u*c]
  const basis=[u,0,-v,-v*s,c,-u*s,-v*c,-s,-u*c]
  Object.assign(state,{eye,basis,layer,time,aspect,focus:2.38*clamp(aspect/1.16,.64,1),cursor:vortex,wake})
  const meters=Math.round(setting('depth')-distance*(s-Math.sin(setting('tilt'))))
  $('#depth').textContent=meters.toLocaleString('en-US')
  update=!!transfer||Math.abs(toYaw-yaw)+Math.abs(toPitch-pitch)+Math.abs(toZoom-zoom)>.0001
}
function frame(now){
  const dt=last?(now-last)*.001:0
  last=now
  if(!paused||update||changed||snap){
    adaptive(dt)
    if(changed)layout()
    const step=paused?0:Math.min(.067,dt)*speed
    time+=step
    if(!paused&&tour.checked&&!transfer){
      dwell+=Math.min(dt,.25)
      if(dwell>=26){
        if(active===3)direction=-1
        if(active===0)direction=1
        go(active+direction,true)
      }
    }
    move(Math.min(.3,dt))
    const main=begin()
    trench()
    currents(main)
    medusae(step)
    colony(step)
    plankton()
    end()
    if(snap){snap=false;download()}
  }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
