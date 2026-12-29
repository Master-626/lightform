import { unlock, silence, fx } from './sound.js'
import { use } from './paint.js'
import { Round, STEP } from './world.js'
import { sky, title, play, overlay } from './scene.js'

const canvas = document.querySelector('canvas')
const ctx = canvas.getContext('2d', {alpha:false})
const main = document.querySelector('main')
const nav = document.querySelector('nav')
const status = document.querySelector('output')
const controls = new Map()
const labels={
  solo:'单人挑战 · Solo Challenge',duel:'双人对战 · 2P Friend Duel',
  help:'玩法 · How to play',sound:'音效 · Sound',pause:'暂停 · Pause',resume:'继续 · Resume',
  retry:'再来一局 · Replay',home:'主菜单 · Home',close:'关闭 · Close',drop:'放下楼层 · Drop'
}
const read = k => {try{return Number(localStorage.getItem('sky.'+k)) || 0}catch{return 0}}
function save(k,v){try{localStorage.setItem('sky.'+k,v)}catch{}}
const images={}
for(const key of ['sky','title','kitten','meltdown']){
  images[key]=new Image()
  images[key].src='assets/'+key+'.webp'
}
const ui={t:0,round:null,modal:'',muted:!!read('mute'),images,hit,best:read('height'),bestScore:read('points')}
const active = new Set()
let blocked=false,hover='',ratio=1
function hit(name,x,y,w,h){
  if(blocked)return false
  active.add(name)
  let el=controls.get(name)
  if(!el){
    el=document.createElement('button')
    el.type='button'
    el.dataset.action=name
    el.setAttribute('aria-label',labels[name])
    el.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')hover=name})
    el.addEventListener('pointerleave',()=>{if(hover===name)hover=''})
    el.addEventListener('click',e=>{
      if(e.detail)el.blur()
      if(name!=='drop'||e.detail===0)action(name)
    })
    if(name==='drop')el.addEventListener('pointerdown',e=>{
      if(e.isPrimary && e.button===0)action('drop')
    })
    controls.set(name,el)
    nav.appendChild(el)
  }
  if(name==='sound' && el.getAttribute('aria-pressed')!==String(!ui.muted)){
    el.setAttribute('aria-pressed',String(!ui.muted))
  }
  const geometry=[x,y,w,h,ratio].join(',')
  if(el.dataset.geom!==geometry){
    el.dataset.geom=geometry
    Object.assign(el.style,{left:x*ratio+'px',top:y*ratio+'px',width:w*ratio+'px',height:h*ratio+'px',zIndex:name==='drop'?'1':'2'})
  }
  return hover===name
}
function resize(){
  const w=main.clientWidth, h=main.clientHeight
  const d=Math.min(window.devicePixelRatio||1,2,Math.sqrt(4200000/(w*h)))
  canvas.width=Math.round(w*d)
  canvas.height=Math.round(h*d)
  ui.wide=w/h>=1.08
  ratio=Math.min(w/540,h/(ui.wide?810:960))
  const css=getComputedStyle(main)
  Object.assign(ui,{w:w/ratio,h:h/ratio})
  for(const side of ['Top','Bottom','Left','Right'])ui[side.toLowerCase()]=parseFloat(css['padding'+side])/ratio
  ctx.setTransform(ratio*d,0,0,ratio*d,0,0)
  use(ctx)
}
function onEvent(type,num){
  const r=ui.round
  if(type==='turn'){
    status.textContent=(r.duel?r.player+1+'P 回合 · ':'')+r.piece.name
    return
  }
  if(!ui.muted)fx(type,num)
  if(type==='place'||type==='groan'||type==='perfect'){
    if(!r.duel){
      if(r.n>ui.best)save('height',ui.best=r.n)
      if(r.score>ui.bestScore)save('points',ui.bestScore=r.score)
    }
    status.textContent=r.n+' 层 · '+r.score+' 分'
  }
  if(type==='end')status.textContent=r.duel? (2-r.player)+'P 胜出':'本局 '+r.score+' 分'
}
function start(duel,first=0){
  ui.modal=''
  ui.round=new Round(duel,onEvent,first)
  ui.previousBest=ui.bestScore
  status.textContent=duel?'双人对战 · '+(first+1)+'P 先手':'单人挑战'
}
export function action(name){
  if(!ui.muted || name==='sound')unlock()
  const r=ui.round
  switch(name){
    case 'sound':ui.muted=!ui.muted;save('mute',Number(ui.muted));break
    case 'solo':start(false);break
    case 'duel':start(true);break
    case 'help':ui.modal='help';break
    case 'pause':if(r?.active)ui.modal='pause';break
    case 'close':case 'resume':ui.modal='';break
    case 'home':ui.round=null;ui.modal='';break
    case 'retry':start(r.duel,r.duel?r.player:0);break
    case 'drop':if(!ui.modal)r?.release();break
  }
  silence(ui.muted)
  if(name!=='drop' && !ui.muted)fx('button')
  draw()
}
function key(e){
  if(e.repeat||e.ctrlKey||e.metaKey||e.altKey)return
  const code=e.code, r=ui.round
  if(!['KeyM','Escape','KeyP','Space','Enter','Digit1','Digit2','KeyA','KeyL','KeyR'].includes(code))return
  if((code==='Enter'||code==='Space') && e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible') && e.target.dataset.action!=='drop')return
  e.preventDefault()
  if(code==='KeyM')return action('sound')
  if(code==='Escape'||code==='KeyP')return action(ui.modal?'close':r?.state==='end'?'home':r?'pause':'help')
  const ok=code==='Space'||code==='Enter'
  if(ui.modal){if(ok)action('close');return}
  if(!r){
    if(code==='Digit2')action('duel')
    else if(ok||code==='Digit1')action('solo')
  }else if(r.state==='end'){
    if(ok||code==='KeyR')action('retry')
  }else if(ok||r.duel&&code===(r.player?'KeyL':'KeyA'))action('drop')
}
function draw(){
  active.clear()
  blocked=!!ui.modal || ui.round?.state==='end'
  sky(ui)
  if(ui.round)play(ui)
  else title(ui)
  if(blocked){blocked=false;overlay(ui)}
  for(const [name,el] of controls.entries()){
    if(!active.has(name)){
      el.remove()
      controls.delete(name)
      if(hover===name)hover=''
    }
  }
}
let last=0,acc=0
export function advance(seconds,render=true){
  acc+=seconds
  while(acc>=STEP){
    ui.t+=STEP
    if(!ui.modal)ui.round?.tick()
    acc-=STEP
  }
  if(render)draw()
}
function frame(t){
  const dt=last?Math.min((t-last)/1000,0.083):0
  last=t
  advance(dt)
  requestAnimationFrame(frame)
}
export function round(){return ui.round}
window.addEventListener('resize',resize)
window.addEventListener('keydown',key)
document.addEventListener('visibilitychange',()=>{
  if(document.hidden && ui.round?.active)action('pause')
  last=0
})
resize()
draw()
requestAnimationFrame(frame)
