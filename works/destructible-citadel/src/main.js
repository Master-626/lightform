import {polar,cos,sin,add,view,norm,mul,clamp,hypot,min,max} from './math.js'
import {simulation} from './demolition.js'
import {fragments} from './fragments.js'
import {effects} from './effects.js'
import {renderer} from './render.js'
import {builder} from './geometry.js'
import {castle} from './castle.js'
import {landscape} from './island.js'

const canvas=document.querySelector('canvas'), params=new URLSearchParams(location.search)
const sky=new Image();sky.src='assets/dusk.png'
const g=builder(430);landscape(g);castle(g);fragments(g)
const scene=g.finish()
await sky.decode()
const gpu=renderer(canvas,scene,sky)
scene.data=null // The full vertex buffer lives on the GPU from here on.
const fx=effects(gpu,scene.falls)
const sim=simulation(scene,gpu,fx)
const presets=[
  {name:'Golden Bastion',yaw:.255,pitch:.122,dist:55.6,focus:[0,3.82,0],sun:norm([-.91,.484,-.374]),key:[2.61,1.54,.755],fill:[.209,.246,.364],haze:[.683,.352,.181],magic:[.015,.782,1.21],exposure:1},
  {name:'Arcane Eclipse',yaw:-.41,pitch:.041,dist:55,focus:[-.48,4.98,0],sun:norm([-.76,.65,-.71]),key:[1.24,.88,2.24],fill:[.18,.186,.376],haze:[.18,.118,.4],magic:[.05,1,1.66],exposure:.83},
  {name:'Storm Siege',yaw:.705,pitch:.255,dist:54,focus:[0,4.69,0],sun:norm([-.74,.71,-.2]),key:[1.23,1.42,1.77],fill:[.22,.26,.31],haze:[.206,.292,.37],magic:[.126,1.26,1.5],exposure:.89},
  {name:'Shattered Slow-Mo',yaw:-.28,pitch:.189,dist:39.5,focus:[0,6.69,0],sun:norm([-.8,.415,-.52]),key:[2.69,1.14,.412],fill:[.33,.279,.37],haze:[.72,.22,.147],magic:[.05,.75,1.25],exposure:.934},
]
const el=id=>document.getElementById(id)
const clean=params.has('clean')||params.has('film')
const still=params.has('still')
const movie=params.has('film')
const fixed=still||movie
let time=0,slow=false,mode=0,cam,manual=false,yaw,pitch,dist,focus
let scale=1,quality='auto',budget=0,samples=0,first=9
let last=0,toastTimer
const pointers=new Map()

function resize(){
  const dpr=quality==='low'?.69:quality==='auto'?min(devicePixelRatio,1.5,Math.sqrt(2080000/innerWidth/innerHeight))*scale:min(2,devicePixelRatio)
  gpu.resize(max(2,Math.round(innerWidth*dpr)),max(2,Math.round(innerHeight*dpr)),quality==='low'||scale<.78)
  first=9;budget=0;samples=0
}
function level(name){
  quality=['low','auto','high'].includes(name)?name:'auto'
  scale=1;resize()
  el('level').textContent=quality[0].toUpperCase()+quality.substring(1)
  for(const b of document.querySelectorAll('[data-quality]'))b.setAttribute('aria-pressed',b.dataset.quality===quality)
}
function auto(dt){
  if(quality!=='auto'||fixed)return
  if(first>0){first--;return}
  budget+=dt;samples++
  if(samples>=36){
    const average=budget/samples
    budget=0;samples=0
    const next=clamp(scale+(average>.034?-.14:average<.019?.07:0),.62,1)
    if(Math.abs(next-scale)>.01){scale=next;resize()}
  }
}
function notify(text){
  el('notice').textContent=text
  el('notice').classList.add('show')
  clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>el('notice').classList.remove('show'),1460)
}
function slowMotion(on){
  slow=on
  el('slow').setAttribute('aria-pressed',on)
}
function choose(i){
  mode=(i+4)%4
  const preset=presets[mode]
  yaw=preset.yaw;pitch=preset.pitch;dist=preset.dist
  focus=preset.focus.slice()
  time=1;manual=false;sim.reset()
  el('name').textContent=preset.name
  el('number').textContent='0'+(mode+1)
  slowMotion(mode===3)
  if(mode===3){
    sim.blast([1.03,6.32,1.76],4.78)
    sim.advance(still?clamp(Number(params.get('age'))||.48,.01,5):.112)
  }
}
function snapshot(){
  render()
  canvas.toBlob(blob=>{
    if(!blob){notify('Image unavailable');return}
    const url=URL.createObjectURL(blob),a=document.createElement('a')
    a.href=url;a.download='aetherfall-'+presets[mode].name.toLowerCase().replaceAll(' ','-')+'.png'
    a.click();setTimeout(()=>URL.revokeObjectURL(url),4000)
    notify('Image saved')
  },'image/png')
}
function render(){
  const preset=presets[mode]
  const aspect=canvas.width/canvas.height
  const orbit=yaw+(manual||fixed?0:.034*sin((time-1)*.203))
  const padding=max(.53,min(1,aspect/.99))
  const eye=add(focus,polar(orbit,dist*cos(pitch)/padding,dist*sin(pitch)/padding))
  const event=fx.events.at(-1)
  const shake=event && event.age<.81 ? .27*(1-event.age/.81)**3 : 0
  cam=view(eye,add(focus,[shake*sin(time*42),shake*cos(time*68),0]),.694,aspect)
  const skyTilt=[.122,.109,.191,.149][mode]+.55*(pitch-preset.pitch)
  sim.light(cam)
  gpu.draw(cam,{...preset,skyAz:(movie?orbit:preset.yaw)-.034,skyTilt,mode},time,fx)
}
// Camera move for the silent preview. Advance simulation time in small fixed
// increments so software capture can follow the same debris paths as the demo.
let take=0
function cinematic(){
  const u=clamp(take/179)
  const f=u*u*(3-2*u)
  yaw=.255-.388*f
  pitch=.122+.069*f
  dist=55.6-18.5*f
  focus=[0,3.82+2.612*f,0]
  if(take===50)sim.blast([1.03,6.32,1.76],4.78)
  const dt=take<50?.016:.0074
  sim.advance(dt);time+=dt
  take++
  render()
  if(take<245)requestAnimationFrame(cinematic)
}
function frame(now){
  const elapsed=last?min(.2,(now-last)*.001):0
  last=now
  auto(elapsed)
  const dt=min(.075,elapsed)*(slow?.25:1)
  time+=dt
  sim.advance(dt)
  render()
  requestAnimationFrame(frame)
}

function ui(show){
  el('hud').hidden=!show
  el('reveal').hidden=show||clean
  menus()
}
function menus(id){
  for(const [box,button] of [['help','guide'],['levels','quality']]){
    const show=id===box && el(box).hidden
    el(box).hidden=!show
    el(button).setAttribute('aria-expanded',show)
  }
}
function on(id,callback){
  el(id).addEventListener('click',()=>{
    if(id!=='guide'&&id!=='quality')menus()
    callback()
    el(id).blur()
  })
}
function fire(x,y){
  if(sim.count===sim.total)sim.reset()
  sim.fire(cam,x,y)
}
function reset(){sim.reset();notify('Citadel rebuilt')}
on('rebuild',reset)
on('fire',()=>fire())
on('slow',()=>slowMotion(!slow))
on('prev',()=>choose(mode-1))
on('next',()=>choose(mode+1))
on('hide',()=>ui(false))
on('reveal',()=>ui(true))
on('quality',()=>menus('levels'))
on('guide',()=>menus('help'))
on('photo',snapshot)
for(const b of document.querySelectorAll('[data-quality]'))b.onclick=()=>{level(b.dataset.quality);menus()}
window.addEventListener('resize',resize)
window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||e.repeat)return
  if(e.target.tagName==='BUTTON'&&['Space','Enter'].includes(e.code))return
  const action={
    ' ':()=>fire(),s:()=>slowMotion(!slow),r:reset,p:snapshot,h:()=>ui(el('hud').hidden),
    q:()=>level({auto:'high',high:'low',low:'auto'}[quality]),
    arrowright:()=>choose(mode+1),arrowleft:()=>choose(mode-1),
    '?':()=>menus('help'),escape:()=>{ui(true);menus()}
  }[e.key.toLowerCase()]
  if(action){e.preventDefault();action()}
  else if(/^[1-4]$/.test(e.key))choose(Number(e.key)-1)
})
function zoom(ratio){dist=clamp(dist*ratio,19,81)}
canvas.addEventListener('wheel',e=>{
  e.preventDefault()
  zoom(Math.exp(clamp(e.deltaY*(e.deltaMode?16:1),-160,160)*.00118))
},{passive:false})
canvas.addEventListener('contextmenu',e=>e.preventDefault())
canvas.addEventListener('pointerdown',e=>{
  if(!el('levels').hidden||!el('help').hidden){menus();return}
  canvas.setPointerCapture(e.pointerId)
  const x=e.clientX,y=e.clientY
  pointers.set(e.pointerId,{x,y,startX:x,startY:y,pan:e.button===2||e.shiftKey,drag:false})
  if(pointers.size>1)for(const p of pointers.values())p.drag=true
})
canvas.addEventListener('pointermove',e=>{
  const p=pointers.get(e.pointerId)
  if(!p)return
  const x=e.clientX,y=e.clientY
  if(!p.drag&&hypot(x-p.startX,y-p.startY)<5)return
  if(!manual&&!fixed)yaw+=.034*sin((time-1)*.203)
  p.drag=true;manual=true;canvas.classList.add('moving')
  const dx=x-p.x,dy=y-p.y
  if(pointers.size>1){
    const q=[...pointers.values()].find(item=>item!==p)
    zoom(max(4,hypot(q.x-p.x,q.y-p.y))/max(4,hypot(q.x-x,q.y-y)))
  }else if(p.pan){
    focus=add(focus,mul(add(mul(cam.r,-dx),mul(cam.u,dy)),dist*.74/innerHeight))
    focus[0]=clamp(focus[0],-16,16);focus[1]=clamp(focus[1],-6,15);focus[2]=clamp(focus[2],-13,13)
  }else{
    yaw-=dx*.0054;pitch=clamp(pitch+dy*.0043,-.39,.76)
  }
  p.x=x;p.y=y
})
function release(e){
  const p=pointers.get(e.pointerId)
  if(p && !p.drag && !p.pan && e.type==='pointerup')fire(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2)
  pointers.delete(e.pointerId)
  if(!pointers.size)canvas.classList.remove('moving')
}
for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,release)
ui(!clean)
level(params.get('quality'))
choose(/^[1-4]$/.test(params.get('scene'))?Number(params.get('scene'))-1:0)
render()
if(!still)requestAnimationFrame(movie?cinematic:frame)
