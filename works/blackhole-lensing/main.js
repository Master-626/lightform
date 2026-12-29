import {createRenderer} from './renderer.js'

const $ = id => document.getElementById(id)
const canvas = $('space')
const query = new URLSearchParams(location.search)
const clamp = (value,lo,hi) => Math.min(Math.max(value,lo),hi)
const mix = (a,b,t) => a+(b-a)*t
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const presets = [
  {name:'Gargantua Horizon', radius:52, pitch:.123, roll:.19, yaw:-.29, fov:.229, x:-.07, y:-.042,
    exposure:.95, temperature:4890, glow:.34, jets:0},
  {name:'Edge-On Photon Ring', radius:44, pitch:.034, roll:-.032, yaw:1.1, fov:.248, x:-.082, y:0,
    exposure:1, temperature:8530, glow:.28, jets:0},
  {name:'Polar Plunge', radius:59, pitch:1.249, roll:-.45, yaw:-.68, fov:.26, x:-.17, y:-.056,
    exposure:1.16, temperature:5390, glow:.27, jets:0},
  {name:'Distant Quasar', radius:91, pitch:.287, roll:.56, yaw:-.34, fov:.285, x:.15, y:-.028,
    exposure:1.26, temperature:4910, glow:.29, jets:1}
]
let selected = clamp(parseInt(query.get('view')) || 1,1,4)-1
let camera = {...presets[selected]}
let target = {...camera}
let orbit = !reduced
let playing = !query.has('t') && !reduced
let time = clamp(Number(query.get('t')) || 0,0,1e6)
const stillSamples = clamp(parseInt(query.get('samples')) || 4,1,16)
let flight, renderer, previous = 0, samples = 0, dirty = true
let quality = 'auto', frameMs = 0, count = 0, autoScale = 1
let lastTime = 0, travel = 0, lastView
let timer, saveNext = false

const modes = [...document.querySelectorAll('#modes button')]
const marks = presets.map(({name},i)=>{
  const mark = document.createElement('button')
  mark.title = name + ' (' + (i+1) + ')'
  mark.setAttribute('aria-label',name)
  mark.onclick = () => select(i)
  $('marks').append(mark)
  return mark
})

function feedback(message) {
  clearTimeout(timer)
  $('toast').textContent = message
  $('toast').hidden = false
  timer = setTimeout(()=>{ $('toast').hidden = true },1600)
}
function invalidate() {
  dirty = true
  samples = 0
}
function reflect(){
  $('number').textContent = '0'+(selected+1)
  $('view').textContent = presets[selected].name
  marks.forEach((b,i)=>b.setAttribute('aria-pressed',i===selected))
  $('jet').setAttribute('aria-pressed',target.jets>0)
  $('orbit').setAttribute('aria-pressed',orbit)
  $('play').setAttribute('aria-label',playing ? 'Pause' : 'Play')
  $('pauseIcon').toggleAttribute('hidden',!playing)
  $('playIcon').toggleAttribute('hidden',playing)
  modes.forEach(b=>b.setAttribute('aria-pressed',b.dataset.mode===quality))
  invalidate()
}
function select(index){
  selected = (index + presets.length)%presets.length
  target = {...presets[selected]}
  // Take the shorter route around the spin axis after a long orbit.
  const delta = target.yaw-camera.yaw
  target.yaw = camera.yaw+Math.atan2(Math.sin(delta),Math.cos(delta))
  flight = {from:{...camera},elapsed:0}
  travel = 0
  reflect()
}
function hideUI(hidden) {
  panel(false)
  document.body.classList.toggle('clean',hidden)
  $('ui').inert = hidden
}
function panel(open) {
  $('settings').hidden = !open
  $('tune').setAttribute('aria-expanded',open)
}
function setQuality(value){
  quality = modes.some(b=>b.dataset.mode===value)?value:'auto'
  frameMs = count = 0
  autoScale = Math.min(1,1100 / Math.sqrt(innerWidth*innerHeight)/Math.min(devicePixelRatio,2))
  reflect()
}
function resize() {
  setQuality(quality)
}
function beginManual(){
  if(flight) {
    flight = null
    const jets = target.jets
    target = {...camera,jets}
  }
}
function orbitBy(x,y){
  beginManual()
  target.yaw -= x
  target.pitch = clamp(target.pitch+y,-1.55,1.55)
  orbit = false
  reflect()
}
function zoom(factor){
  beginManual()
  target.radius = clamp(target.radius*factor,32.5,154)
  invalidate()
}

const pointers = new Map()
let distance = 0
const span = ()=>{
  const [a,b] = pointers.values()
  return Math.hypot(a.x-b.x,a.y-b.y)
}
canvas.onpointerdown = e=>{
  if(e.button!==0) return
  panel(false)
  canvas.setPointerCapture(e.pointerId)
  pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,dragged:false})
  if(pointers.size===2) distance = span()
}
canvas.onpointermove = e=>{
  const p = pointers.get(e.pointerId)
  if(!p) return
  const dx = e.clientX-p.x,dy = e.clientY-p.y
  if(!p.dragged && Math.hypot(dx,dy)<2) return
  p.x=e.clientX
  p.y=e.clientY
  p.dragged = true
  if(pointers.size===1){
    const sensitivity = 2/Math.max(420,innerHeight)
    orbitBy(dx*sensitivity,dy*sensitivity)
  } else if(pointers.size===2){
    const now = span()
    if(distance>1 && now>1) zoom(distance/now)
    distance = now
    for (const point of pointers.values()) point.dragged = true
  }
}
canvas.onpointerup = e=>{
  const p = pointers.get(e.pointerId)
  if(p && !p.dragged && document.body.classList.contains('clean')) hideUI(false)
  pointers.delete(e.pointerId)
}
canvas.onlostpointercapture = canvas.onpointercancel = e=>pointers.delete(e.pointerId)
canvas.addEventListener('wheel',e=>{
  e.preventDefault()
  zoom(Math.exp(clamp(e.deltaY*(e.deltaMode ? .026 : .0012),-.35,.35)))
},{passive:false})

$('prev').onclick = ()=>select(selected-1)
$('next').onclick = ()=>select(selected+1)
$('jet').onclick = ()=>{ target.jets = 1-target.jets; reflect() }
$('orbit').onclick = ()=>{ orbit = !orbit; reflect() }
$('play').onclick = ()=>{ playing = !playing; lastTime = 0; reflect() }
$('hide').onclick = ()=>hideUI(true)
$('capture').onclick = ()=>{
  if(!playing && !dirty && samples>=stillSamples) save()
  else saveNext = true
}
$('tune').onclick = ()=>panel($('settings').hidden)
$('close').onclick = ()=>{ panel(false); $('tune').focus() }
$('expand').onclick = async ()=>{
  try {
    if(document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch { feedback('Fullscreen unavailable') }
}
document.addEventListener('fullscreenchange',()=>{
  $('expand').setAttribute('aria-label',document.fullscreenElement?'Exit fullscreen (F)':'Enter fullscreen (F)')
  $('expand').querySelector('path').setAttribute('d',document.fullscreenElement?
    'M8 4v5H3m18 0h-5V4M3 15h5v5m8 0v-5h5':'M3 9V4h5m8 0h5v5m0 6v5h-5m-8 0H3v-5')
})
modes.forEach(b=>b.onclick=()=>setQuality(b.dataset.mode))

const sliders = {exposure:0,bloom:1,speed:1}
function updateSliders(){
  for(const id of Object.keys(sliders)){
    const el = $(id)
    const v = el.valueAsNumber
    sliders[id] = v
    el.style.setProperty('--fill',100*(v-el.min)/(el.max-el.min)+'%')
    $(id+'Value').textContent = id==='exposure' ? v.toFixed(2)+' EV'
      : id==='speed' ? v.toFixed(1)+'×' : Math.round(v*100)+'%'
  }
  invalidate()
}
for(const id of Object.keys(sliders)) $(id).oninput = updateSliders
$('reset').onclick = ()=>{
  for(const id of Object.keys(sliders)) $(id).value = $(id).defaultValue
  updateSliders()
  orbit = !reduced
  select(selected)
  setQuality('auto')
}

addEventListener('keydown',e=>{
  if(e.altKey || e.ctrlKey || e.metaKey) return
  const k = e.key.toLowerCase()
  if(k==='escape'){
    panel(false)
    hideUI(false)
    return
  }
  if(e.target instanceof HTMLInputElement && (k.startsWith('arrow') || k===' ')) return
  if(e.repeat && !k.startsWith('arrow') && !['+','-','='].includes(k)) return
  const action = {p:'capture',o:'orbit',j:'jet',f:'expand',' ':'play',arrowleft:'prev',arrowright:'next',r:'reset'}[k]
  if(action){
    if(k===' ' && e.target.matches('button:focus-visible')) return
    e.preventDefault()
    $(action).click()
  } else if(k==='h') hideUI(!document.body.classList.contains('clean'))
  else if(k==='q'){
    setQuality(modes[(modes.findIndex(b=>b.dataset.mode===quality)+1)%modes.length].dataset.mode)
    feedback('Quality · '+modes.find(b=>b.dataset.mode===quality).textContent)
  } else if(k==='+' || k==='=') zoom(.9)
  else if(k==='-') zoom(1/.9)
  else if(k==='arrowup' || k==='arrowdown') orbitBy(0,k==='arrowup' ? .055 : -.055)
  else if(/^[1-4]$/.test(k)) select(Number(k)-1)
})
addEventListener('resize',resize)
document.addEventListener('visibilitychange',()=>{ lastTime=0 })
canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault()
  renderer = null
  feedback('Graphics interrupted. Restoring…')
})
canvas.addEventListener('webglcontextrestored',start)

function save(){
  saveNext = false
  canvas.toBlob(blob=>{
    if(!blob){ feedback('Image unavailable'); return }
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'umbra-'+presets[selected].name.toLowerCase().replaceAll(' ','-')+'.png'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(url),15000)
    feedback('Image saved')
  })
}

// Adjust the working area with hysteresis. Pausing accumulates subpixel
// samples at full scale, independent of the interactive frame rate.
function adapt(ms){
  if(quality!=='auto'||!playing||ms<=0||ms>2500||previous<4) return
  frameMs+=ms
  if(++count<(frameMs>1100 ? 5 : 16)) return
  const avg=frameMs/count
  const floor = Math.min(.795,585/Math.sqrt(innerWidth*innerHeight)/Math.min(2,devicePixelRatio))
  if(avg>34) autoScale=Math.max(floor,autoScale*clamp(Math.sqrt(29/avg),.73,.95))
  else if(avg<20) autoScale=Math.min(1,autoScale+.055)
  frameMs = count = 0
}

const keys = Object.keys(camera).filter(k=>k!=='name')
function move(dt,elapsed) {
  if(flight) {
    flight.elapsed += elapsed
    const u = reduced ? 1 : Math.min(1,flight.elapsed/2.85)
    const t = u*u*u*(10.+u*(-15.+6.*u))
    for(const k of keys) camera[k] = mix(flight.from[k],target[k],t)
    camera.radius *= 1+.1*Math.sin(Math.PI*t)
    if(u===1) flight = null
    return true
  }
  if(playing && orbit && !pointers.size){
    const phase = travel
    travel += dt*sliders.speed
    const pan = .0065*(travel-phase)
    const tilt = (selected === 1 ? .009 : .026)*(Math.sin(travel*.18)-Math.sin(phase*.18))
    const sway = Math.sin(travel*.16)-Math.sin(phase*.16)
    target.roll += .053*sway
    target.radius = clamp(target.radius*(1-.066*Math.sin(travel*.18))/(1-.066*Math.sin(phase*.18)),32.5,154)
    target.yaw += pan
    target.pitch = clamp(target.pitch+tilt,-1.55,1.55)
  }
  let changing = false
  for(const k of keys) {
    const delta = Math.abs(target[k]-camera[k])
    if(delta>1e-5){
      camera[k] = mix(camera[k],target[k],1.-Math.exp(-elapsed*13))
      changing=true
    } else camera[k]=target[k]
  }
  return changing
}

function frame(timestamp){
  if(!renderer) return
  requestAnimationFrame(frame)
  if(document.hidden || !renderer.ready()) return
  const ms = lastTime ? timestamp-lastTime : 0
  lastTime = timestamp
  adapt(ms)
  const dt = Math.min(.12,ms*.001)
  if(playing) time += dt*sliders.speed
  const moving = move(dt,Math.min(1,ms*.001))
  if(!playing && !moving && !dirty && samples>=stillSamples) return
  const still = !playing && !moving
  if(!still) samples = 0
  const scale = saveNext||still||quality==='native' ? 1 : quality==='auto'?autoScale:.57
  renderer.resize(innerWidth,innerHeight,scale)
  const portrait = Math.min(1,innerWidth/innerHeight)
  const options = {...camera,time,scale,
    offset:[camera.x*52/camera.radius*portrait,camera.y+.16*(1-portrait)],
    fov:camera.fov / Math.pow(portrait,.56),
    stride:still || saveNext ? .124 : scale<.8 ? .203 : .163,
    exposure:camera.exposure * 2**sliders.exposure,
    glow:camera.glow*sliders.bloom
  }
  const motion = lastView
    ? (Math.abs(lastView.pitch-camera.pitch)+Math.abs(lastView.yaw-camera.yaw)) * innerHeight / camera.fov
      + Math.abs(lastView.radius-camera.radius)*innerHeight/camera.radius + Math.abs(lastView.roll-camera.roll)*innerHeight
    : Infinity
  const steady = !dirty && !flight && motion<8 && !pointers.size
  const persistence = steady && playing ? .55/(1+dt*6) : 0
  const i = still ? samples : previous
  const size = still ? 1 : persistence>0 ? .68 : 0
  const jitter = [((i*.754877666+.5)%1-.5)*size,((i*.569840296+.5)%1-.5)*size]
  renderer.render(options,samples,jitter,persistence)
  lastView = {...camera}
  if(still) samples++
  if(saveNext && (!still || samples>=stillSamples)) save()
  if(still || canvas.dataset.samples!=='0') canvas.dataset.samples = String(samples)
  previous++
  dirty = false
}

async function start() {
  try {
    renderer = await createRenderer(canvas)
    resize()
    requestAnimationFrame(frame)
  } catch(error) {
    $('message').hidden = false
    $('message').textContent = error.message
    console.error(error)
  }
}
hideUI(query.get('ui')==='0')
if(query.has('jets')) target.jets = camera.jets = Number(query.get('jets')==='1')
updateSliders()
setQuality(query.get('quality'))
start()
