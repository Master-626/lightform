import {finishPass} from './post.js'
import {sin,cos,abs,min,max,clamp,mix,random,alpha,grad,box,oval,halo,path,mod} from './paint.js'
import {seasons} from './palettes.js'
import {maps,plan} from './scene.js'
import {maple,gateLights,leafFall} from './grove.js'
import {traveler} from './hero.js'
import {crossing,pulse,spirit} from './spirits.js'
import {sound} from './audio.js'

const $=s=>document.querySelector(s),search=new URLSearchParams(location.search)
const numeric=(name,fallback=0)=>{
  const value=Number(search.get(name))
  return search.has(name)&&Number.isFinite(value)?value:fallback
}
const seed=numeric('seed',3481), preset=seasons.findIndex(q=>q.id===search.get('preset'))
const ui=search.get('ui')!=='0',fixed=search.has('time')
const low=search.get('quality')==='low'
// Low quality draws directly to the display. The full renderer needs a
// separate source for GL uploads and as its backup during context loss.
const canvas=low?$('#world'):document.createElement('canvas')
const c=canvas.getContext('2d',{alpha:false,willReadFrequently:low})
let prev=0
const output=finishPass($('#world'),canvas,{fixed,redraw(){render();prev=performance.now()}})
const keys=new Set(),touch=matchMedia('(pointer:coarse)').matches||search.get('touch')==='1'
let W,H,ratio,dirty=true
let state=preset<0?'title':'play',t=numeric('time'),level=0,lives=3,total=0,collected=0,cam=0,cy=0
let p,stage,sky,items,blocks,gates,a,spawn,finish,foes,dust,rings,buffer,grace,shake,caption,flash,fade,stepTime=0
const introView=()=>state==='title'||state==='help'
function cameraTarget(){
  // Keep the next landing in view even on a portrait screen.
  const narrow=clamp((920-W)/360)
  return clamp(a.x-W*(.36-.065*narrow)+narrow*a.vx*.145,0,max(0,finish-W*.6))
}
function resize(){
  const screen=$('#world')
  let w=max(1,screen.clientWidth),h=max(1,screen.clientHeight)
  const dpr=min(devicePixelRatio,(low?960:2160)/w,(low?900:1540)/h)
  const width=Math.round(w*dpr),height=Math.round(h*dpr)
  if(screen.width!==width||screen.height!==height){
    screen.width=width;screen.height=height
    if(screen!==canvas){canvas.width=width;canvas.height=height}
  }
  H=clamp(1280*h/w,615,720)
  if(!introView())H=max(H,min(1360,560*h/w))
  W=H*w/h
  ratio=canvas.height/H
  dirty=true
}
resize()
window.addEventListener('resize',()=>{
  resize()
  if(a&&!introView())cam=cameraTarget()
  refreshScale()
  if(fixed)render()
})
let active,pending,resizeTimer,reveal=0,loading=false
const heldOnLoad=new Set()
const cacheScale=()=>low?.8:clamp(ratio,1,1.5)
function discard(){
  pending?.release()
  pending=null
}
function yieldPaint(work){
  // Once there is a scene to animate, queue ordinary tasks. A chain of
  // boosted yield continuations can delay a waiting animation frame.
  if(!loading&&window.scheduler?.postTask)scheduler.postTask(work)
  else if(window.scheduler?.yield)scheduler.yield().then(work)
  else setTimeout(work,0)
}
function install(next){
  active?.release()
  active=next
  pending=null
  stage=active.stage
  sky=active.sky
  dirty=true
}
function enter(next){
  install(next)
  level=active.level
  p=seasons[level]
  blocks=active.blocks
  gates=active.gates
  finish=active.finish
  items=[];foes=[]
  for(const {x,end,y,i} of blocks){
    if(!i)continue
    const last=blocks[i-1]
    for(let j=0;j<3;j++){
      const d=(j+1)/4
      items.push({x:mix(last.end-40,x+40,d),y:mix(last.y,y,d)-[136,165,136][j]})
    }
    if((i===3&&!level)||(level&&end-x>250&&i<blocks.length-1)){
      foes.push({x:end-129,y:y-26,range:min(78,(end-x)*.16)})
    }
  }
  reset()
  prev=performance.now()
}
// A live return to the first valley gets the same time slicing as a crossing.
// Fixed captures must be usable as soon as the module finishes evaluating.
function loadPass(i,destination,initial=false){
  discard()
  clearTimeout(resizeTimer)
  loading=true
  keys.clear()
  heldOnLoad.clear()
  $('#loading').hidden=false
  $('#ui').inert=true
  const next=plan(i,seed,cacheScale())
  const firstView=!fixed&&destination==='title'
  function finishValley(){
    if(active!==next||next.ready)return
    if(!next.batch(Infinity,performance.now()+5))yieldPaint(finishValley)
  }
  function paintOpening(){
    const done=next.batch(Infinity,fixed?Infinity:performance.now()+7)
    if(!done&&!(firstView&&next.opening)){
      yieldPaint(paintOpening)
      return
    }
    enter(next)
    loading=false
    $('#ui').inert=false
    setState(destination)
    if(initial&&search.has('cam')&&destination==='play')placeCamera()
    if(heldOnLoad.has('begin'))begin()
    for(const k of heldOnLoad)if(k!=='begin')down(k)
    heldOnLoad.clear()
    render()
    $('#loading').hidden=true
    prev=performance.now()
    refreshScale()
    if(!done)yieldPaint(finishValley)
    if(initial&&!fixed)requestAnimationFrame(frame)
  }
  paintOpening()
}
function scheduleBatch(){
  const scene=pending
  yieldPaint(()=>{if(pending===scene)paintBatch()})
}
function paintBatch(){
  if(!pending)return
  if(!pending.batch(Infinity,performance.now()+(fade>0?8:5))){
    scheduleBatch()
  }else if(pending.level===level){
    install(pending)
    if(fixed)render()
  }
}
function prepare(i){
  discard()
  pending=plan(i,seed,cacheScale())
  if(!fixed||i===level)scheduleBatch()
}
function refreshScale(){
  clearTimeout(resizeTimer)
  if(!active||loading||low)return
  resizeTimer=setTimeout(()=>{
    if(pending&&pending.level!==level)return
    if(Math.abs(cacheScale()-active.scale)>.21)prepare(level)
    else if(pending)discard()
  },280)
}
function reset(){
  if(pending&&pending.level!==level)discard()
  reveal=0
  dust=[];rings=[];grace=shake=flash=stepTime=0;fade=0;cam=cy=0;caption=2.9
  lives=3;collected=0
  items.forEach(e=>e.got=false)
  foes.forEach(e=>e.cleared=false)
  spawn=0
  respawn()
  if(W<1040)cam=cameraTarget()
}
function respawn(){
  let b=blocks[spawn]
  a={x:spawn?b.x+55:682,y:b.y,dir:1,vx:0,vy:0,squash:0,step:0,ground:true,airJump:true,inv:0}
  grace=.115;buffer=null
}
const moveCodes={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowUp:'jump',KeyW:'jump',Space:'jump'}
let returnFocus,pointerTool
// Browsers may switch :focus-visible on during the Space keydown itself.
// Remember whether a tool got focus from the pointer or from Tab.
$('#tools').addEventListener('pointerdown',e=>{pointerTool=e.target.closest('button')})
function setState(s){
  const intro=introView()
  const wasOpen=!$('#dialog').hidden
  const opens=['pause','lost','win','help'].includes(s)
  if(opens&&!wasOpen)returnFocus=document.activeElement
  state=s;keys.clear();buffer=null;dirty=true
  if(intro!==introView()){
    resize()
    refreshScale()
    if(W<1040)cam=cameraTarget()
  }
  $('#title').hidden=s!=='title'
  $('#dialog').hidden=!opens
  $('#tools').inert=opens
  $('#hud').hidden=$('#pause').hidden=s!=='play'
  $('#touch').hidden=s!=='play'||!touch
  $('#caption').hidden=true
  if(ui&&s==='play')updateHud()
  $('#restart').hidden=s!=='pause'
  const controls=touch?'Hold <kbd>‹</kbd> or <kbd>›</kbd> to move. Tap <kbd>↑</kbd> to jump.':'<kbd>← →</kbd> or <kbd>A D</kbd> Move &nbsp; · &nbsp; <kbd>Space</kbd> <kbd>↑</kbd> <kbd>W</kbd> Jump'
  const shortcuts=touch?'':'<br><kbd>Esc</kbd> Pause &nbsp; · &nbsp; <kbd>R</kbd> Restart &nbsp; · &nbsp; <kbd>M</kbd> Sound'
  let page={
    help:['How to Play','Follow the embers to the <b>golden seal</b>.<br>Leap over spirits or land on them to bounce.<br>Every five embers restore one lost heart.<div class="controls">'+controls+'<br>Hold for height. Jump again in midair.'+shortcuts+'</div>','Begin Journey'],
    pause:['Paused',p.name+' &nbsp; · &nbsp; '+collected+' / '+items.length+' embers','Resume'],
    lost:['A fading light','The pass has claimed your last flame.<br>'+p.name+' awaits another crossing.','Retry Pass'],
    win:['Beyond the Veil','Three gates opened. The mountain glows again.<br><b>✦ &nbsp; '+(total+collected)+' / '+maps.reduce((s,m)=>s+3*(m.length-1),0)+' embers carried home</b>','Play Again']
  }[s]
  if(page){
    $('h2').innerText=page[0];$('#description').innerHTML=page[1];$('#resume span').innerText=page[2]
    $('#resume').focus({preventScroll:true})
  }else if(wasOpen){
    const target=returnFocus?.offsetParent?returnFocus:s==='title'?$('#start'):$('#world')
    target.focus({preventScroll:true})
    returnFocus=null
  }
}
function begin(){
  sound.unlock()
  if(state==='win'){total=0;loadPass(0,'play');return}
  if(state==='lost'||state==='title'||state==='help')reset()
  setState('play')
}
function title(){
  total=0
  if(level){loadPass(0,'title');return}
  reset();setState('title')
}
function pause(){
  if(state==='play')setState('pause')
  else if(state==='pause')begin()
  else if(state==='help')setState('title')
}
function soundIcon(){
  $('#sound').innerHTML='<svg viewBox="0 0 24 24"><path d="M3 9h4l5-4v14l-5-4H3Z" fill="currentColor"/><path d="'+(sound.on?'M16 9q3 3 0 6M19 6q6 6 0 12':'M16 10l5 5m0-5-5 5')+'"/></svg>'
  $('#sound').setAttribute('aria-pressed',sound.on)
}
soundIcon()
$('#start').onclick=$('#resume').onclick=begin
$('#pause').onclick=pause
$('#restart').onclick=()=>{reset();setState('play')}
$('#help').onclick=()=>setState('help')
$('#back').onclick=title
$('#sound').onclick=()=>{sound.toggle();soundIcon()}
$('#full').onclick=async()=>{
  try{if(!document.fullscreenElement)await document.documentElement.requestFullscreen()
    else await document.exitFullscreen()}catch{}
}
if(!document.fullscreenEnabled)$('#full').hidden=true
function down(k){
  if(state!=='play'||output.suspended)return
  sound.unlock()
  if(k==='jump'&&!keys.has('jump'))buffer={left:.15,released:false}
  keys.add(k)
}
function trimJump(){
  if(a.vy<-340)a.vy*=.65
}
function up(k){
  if(!keys.delete(k)||k!=='jump')return
  if(buffer)buffer.released=true
  else trimJump()
}
addEventListener('keydown',e=>{
  const code=e.code,k=moveCodes[code]
  if(loading){
    if(k||code==='Enter')e.preventDefault()
    if(!e.repeat){
      if(state==='title'&&(k==='jump'||code==='Enter')){sound.unlock();heldOnLoad.add('begin')}
      else if(k)heldOnLoad.add(k)
    }
    return
  }
  const button=document.activeElement
  if(code==='Tab')pointerTool=null
  if(!$('#dialog').hidden&&code==='Tab'){
    const first=$('#resume'),last=$('#back')
    if(e.shiftKey&&button===first){e.preventDefault();last.focus()}
    if(!e.shiftKey&&button===last){e.preventDefault();first.focus()}
    return
  }
  if((code==='Enter'||code==='Space')&&button?.tagName==='BUTTON'&&button.offsetParent&&!button.dataset.key){
    // Space still jumps after a pointer click on an in-game tool.
    if(code==='Enter'||state!=='play'||button!==pointerTool){
      e.preventDefault()
      if(!e.repeat)button.click()
      return
    }
  }
  if(k||code==='Enter')e.preventDefault()
  if(e.repeat)return
  if(code==='Escape'||code==='KeyP')pause()
  if(code==='KeyM')$('#sound').click()
  if(code==='KeyF')$('#full').click()
  if(code==='KeyR'&&!introView())$('#restart').click()
  if((k==='jump'||code==='Enter')&&state!=='play'){begin();return}
  if(k&&state==='play')down(k)
})
addEventListener('keyup',e=>{
  // Space is handled on keydown. A recent tap can leave the button active
  // long enough for a browser to synthesize another click on keyup.
  if(e.code==='Space')e.preventDefault()
  heldOnLoad.delete(moveCodes[e.code])
  if(state==='play'&&moveCodes[e.code])up(moveCodes[e.code])
})
addEventListener('blur',()=>{heldOnLoad.clear();if(!loading&&state==='play'&&!fixed)pause()})
for(let b of document.querySelectorAll('[data-key]')){
  b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);down(b.dataset.key)}
  b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>up(b.dataset.key)
}
function emit(x,y,n,col,v=110){
  for(let j=0;j<n;j++){
    let f=j*2.4,u=v*(.43+.56*sin(8*j+1))
    dust.push({x,y,vx:u*cos(f),vy:u*sin(f)-43,col,life:.7,s:1+1.7*cos(j)**2})
  }
}
function ripple(x,y,color,flat=false){rings.push({x,y,color,flat,life:.48})}
function damage(){
  lives--;sound.tone(175,.55,.54,0,45,.01,'triangle')
  shake=13;flash=.5
  if(!lives){setState('lost');return}
  if(a.y>700){
    respawn()
    cam=cameraTarget()
  }else{
    a.vy=-290;a.vx=-a.dir*310;a.ground=false;a.airJump=true
  }
  a.inv=1.78
}
function foeX(e){return e.x+sin(t*1.96+e.x)*e.range}
function particles(dt){
  for(let q of dust){q.life-=dt;q.x+=q.vx*dt;q.vy+=118*dt;q.y+=q.vy*dt}
  dust=dust.filter(q=>q.life>0)
  for(let q of rings)q.life-=dt
  rings=rings.filter(q=>q.life>0)
}
function advance(dt){
  if(output.suspended||state==='pause'||state==='lost'||state==='help')return
  t+=dt
  if(state!=='play')return
  // Fixed captures consume a fixed number of batches per simulation tick.
  // Live play schedules small tasks independently of display refresh.
  // Give the direct Canvas path another jump's worth of lead time.
  if(level<maps.length-1&&a.x>=finish-(low?1200:900)&&pending?.level!==level+1)prepare(level+1)
  if(fixed&&pending?.level===level+1&&!pending.ready)pending.batch(6)
  particles(dt)
  reveal=max(0,reveal-dt)
  if(fade>0){
    fade+=dt
    if(fade>.66){
      if(level===2){setState('win');fade=0}
      else if(pending?.ready){
        total+=collected
        enter(pending)
        reveal=.39
        refreshScale()
      }
    }
    return
  }
  caption-=dt
  shake*=Math.exp(-dt*10)
  flash=max(0,flash-2*dt)
  if(buffer&&(buffer.left-=dt)<=0)buffer=null
  grace-=dt
  a.inv=max(0,a.inv-dt)
  a.squash*=Math.exp(-dt*15)
  let dir=Number(keys.has('right'))-Number(keys.has('left'))
  if(dir)a.dir=dir
  a.vx+=clamp(dir*315-a.vx,-dt*2310,dt*2310)
  a.x=clamp(a.x+a.vx*dt,74,finish+6)
  let trimOnTakeoff=false
  if(buffer&&(grace>0||a.airJump)){
    let air=grace<=0
    if(air)a.airJump=false
    trimOnTakeoff=buffer.released
    a.ground=false;a.vy=air?-581:-640;grace=0;buffer=null
    a.squash=-.12
    emit(a.x,a.y,air?31:14,air?'#ffe780':p.petal,air?190:87)
    if(air)ripple(a.x,a.y-5,'#ffcf54',true)
    sound.tone(air?490:310,.31,.24,0,air?1010:624)
    if(air)sound.tone(1060,.66,.12,.06)
  }
  let old=a.y
  a.vy=min(890,a.vy+dt*1540)
  a.y+=a.vy*dt
  // Even an entire press between two updates gets exactly one launch tick.
  if(trimOnTakeoff)trimJump()
  let hit=blocks.find(b=>a.x>b.x-9&&a.x<b.end+9&&old<=b.y+.01&&a.y>=b.y&&a.vy>=0)
  if(hit){
    if(!a.ground){
      a.squash=.16;shake=max(shake,a.vy*.004)
      emit(a.x,hit.y,13,p.grass[3])
      sound.tone(132,.18,.22,0,61,.01,'triangle')
    }
    if(hit.i===Math.floor(blocks.length/2)&&spawn===0){
      spawn=hit.i;caption=2;sound.tone(748,1.5,.27)
      ripple(hit.x+92,hit.y-59,p.foam)
      emit(hit.x+92,hit.y-59,32,p.foam)
    }
    a.y=hit.y;a.vy=0;a.ground=a.airJump=true;grace=.119
    a.step+=dt*abs(a.vx)*.049
  }else a.ground=false
  if(abs(a.vx)>60){
    stepTime+=dt
    if(stepTime>.045){
      emit(a.x-57*a.dir,a.y-52+sin(t*8)*7,1,p.petal,38)
      stepTime=0
    }
  }
  for(let e of items){
    if(!e.got&&Math.hypot(e.x-a.x,e.y-a.y+46)<57){
      e.got=true;collected++
      emit(e.x,e.y,17,'#ffe990',153)
      sound.tone(610*2**([0,3,7,10,12][(collected-1)%5]/12),.85,.27)
      if(collected%5===0&&lives<3){
        lives++
        ripple(a.x,a.y-44,'#ff9150')
        sound.tone(1219,.92,.13,.13)
      }
    }
  }
  for(let e of foes){
    if(e.cleared||abs(foeX(e)-a.x)>=35)continue
    // Approach the crown while falling to break the spirit and regain an air jump.
    if(!a.ground&&a.vy>0&&old<=e.y-6&&a.y>=e.y-25){
      e.cleared=true
      a.vy=-376;a.airJump=true;a.squash=.16;shake=4
      emit(foeX(e),e.y,21,'#ed4963',146)
      ripple(foeX(e),e.y,'#ffad79')
      sound.tone(246,.48,.3,0,749)
      sound.tone(998,.78,.17,.075)
    }else if(!a.inv&&abs(e.y-a.y+36)<50)damage()
  }
  if(a.y>811)damage()
  if(a.x>=finish&&a.ground&&!fade){
    fade=dt
    for(let j=0;j<4;j++)sound.tone([392,524,784,1048][j],2,.34,j*.13)
    emit(finish,a.y-85,72,'#ffea91',310)
  }
  cam=mix(cam,cameraTarget(),1-Math.exp(-dt*5))
  cy=mix(cy,clamp((a.y-530)*.28,-88,25),1-Math.exp(-dt*3.5))
}
function ember(x,y){
  c.save();c.translate(x,y)
  halo(c,0,0,52,53,'#ff9d15',.71,'screen')
  const flutter=sin(t*6.4+x)
  c.scale(1-.05*flutter,1+.058*flutter)
  c.lineJoin='round'
  const flame='M0 -16 Q1 -10 5 -6 L6 -9 Q15 8 0 12 Q-13 8 -7 -2 Q-3 -6 0 -16Z'
  path(c,flame,null,'#ab4812',3.9)
  path(c,flame,grad(c,0,-15,0,11,'#fff286','#ffb30f','#f45a0a'),'#ffffce',1.65)
  path(c,'M-1 -4 Q7 4 0 10Q-8 7 -1 -4','#fffce2')
  halo(c,0,0,19,24,'#ffd133',.39,'screen')
  oval(c,1,-21,1.13,1.9,'#fff6b4')
  for(let i=0;i<3;i++){
    const f=mod(t*.82+x+i*.37,1)
    oval(c,cos(6*f+i*4)*8,-9-25*f,1.16,1.9,alpha('#ffd044',1-f))
  }
  c.restore()
}
function render(){
  if(loading||!active)return
  const intro=introView()
  let dx=intro?max(0,682-W*(W<600?.47:.534)):cam,dy=intro?0:cy
  if(W>1280&&intro)dx=(1280-W)*.375
  dx+=sin(t*180)*shake;dy+=cos(t*152)*shake+(720-H)*(H>720?.58:.43)
  if(!intro){
    for(const g of gates){
      const distance=max(dx-g.x,g.x-dx-W)-g.eave
      const k=clamp(1-distance/296)
      dy=mix(dy,min(dy,g.tip-H*.063),k*k*(3-2*k))
    }
  }
  c.setTransform(ratio,0,0,ratio,0,0)
  if(fade>.66){
    // A slow device can linger here. Keep the seal moving until the new
    // painting is complete without redrawing the departing landscape.
    box(c,0,0,W,H,grad(c,0,0,0,H,'#fff4ce','#f9d495','#df9161'))
    crossing(c,W/2,H/2+89,t,p,0)
    output.draw()
    dirty=false
    return
  }
  sky.draw(c,t,dx,dy,W,H)
  for(let b of stage){
    if(b.front||b.x+b.w<dx*b.speed||b.x>dx*b.speed+W)continue
    b.draw(c,-dx*b.speed,-dy*b.speed)
  }
  c.save()
  c.translate(-dx,-dy)
  for(const g of gates)if(abs(g.x-dx-W*.5)<W*.5+222*g.scale)gateLights(c,g,p,t,dx,W)
  c.restore()
  if(intro&&ui){
    if(W<=H*.8){
      box(c,0,0,W,H,grad(c,0,0,0,H*.66,'#07172813','#07172cc9','#09142b00'))
      halo(c,W*.5,H*.36,W*.71,H*.234,'#0a192d',.61)
      halo(c,W*.5,H*.507,W*.41,H*.144,'#07182a',.65)
    }else{
      const square=W/H<=1.25
      box(c,0,0,W,H,grad(c,0,0,W*(square?.79:.62),0,'#051321b8','#041b2d9e','#09152100'))
      halo(c,W*(square?.385:.28),H*(square?.335:.464),W*(square?.5:.41),H*(square?.45:.63),'#04192c',.88)
    }
  }
  c.save();c.translate(-dx,-dy)
  if(intro){
    halo(c,699,439,148,120,p.beam,.44,'screen')
    halo(c,708,492,94,78,'#ff8e26',.34,'screen')
  }
  if(!intro){
    if(dx+W>finish-184)crossing(c,finish,blocks.at(-1).y,t,p,fade)
    if(spawn){
      const b=blocks[spawn]
      halo(c,b.x+92,b.y-59,94,91,p.foam,.68+.16*cos(t*3),'screen')
    }
    for(let e of items)if(!e.got&&abs(e.x-dx-W/2)<W*.61)ember(e.x,e.y+sin(t*3+e.x)*6)
    for(let e of foes){
      if(e.cleared||abs(foeX(e)-dx-W*.5)>W*.5+90)continue
      spirit(c,foeX(e),e.y,t,p,cos(t*1.96+e.x))
    }
  }
  for(let q of rings)pulse(c,q)
  for(let q of dust)oval(c,q.x,q.y,q.s,q.s,alpha(q.col,q.life*1.5))
  if(a.inv>0)c.globalAlpha=.63+.32*sin(t*31)
  traveler(c,a,t)
  c.restore()
  for(let b of stage)if(b.front&&b.x+b.w>dx*b.speed&&b.x<dx*b.speed+W)b.draw(c,-dx*b.speed,-dy*1.15)
  if(H>720)box(c,0,0,W,H,grad(c,0,643-dy,0,817-dy,p.black+'00',p.black))
  leafFall(c,p,t,dx,W,H)
  const r=random(7192)
  for(let i=0;i<min(134,134*W*H/(1040*720));i++){
    let z=r(.55,1.44),s=r(.53,2.13)*z,phi=r(0,42)
    let x=mod(r(0,W+50)-dx*z-12*t+sin(t*.55+phi)*37,W+50)-25
    let y=r(155,H+20)-dy*z+sin(t*1.45+phi)*16
    const glow=.5+.45*sin(phi+t*2)
    if(i%4!==3){
      if(s>1.3)halo(c,x,y,s*7,s*7,'#ff9e24',glow*.64,'screen')
      oval(c,x,y,s,s,alpha('#ffdf73',glow))
    }else{
      x+=sin(phi+t*.7)*42-22
      y=mod(y+27*t*z,H+68)-34
      const face=clamp((Math.hypot(x+dx-a.x,y+dy-a.y+75)-32)/24)
      const letters=intro&&ui?clamp(max((x-W*.48)/42,(abs(y-H*.37)-H*.15)/38)):1
      maple(c,r,x,y,s*3.4,alpha(p.leaves[2+i%3],.15+.85*min(face,letters)),phi+t*1.5)
    }
  }
  if(flash>0)box(c,0,0,W,H,alpha('#fc4542',flash*.52))
  if(fade>0||reveal>0)box(c,0,0,W,H,alpha('#ffecb3',max(fade/.66,reveal/.39)))
  output.draw()
  dirty=false
  if(ui&&state==='play')updateHud()
}
function updateHud(){
  function label(id,text){let node=$(id);if(node.textContent!==text)node.textContent=text}
  const life=$('#life')
  if(life.dataset.left!==String(lives)){
    life.dataset.left=lives
    life.setAttribute('aria-label',lives+(lives===1?' heart':' hearts'))
  }
  label('#count',collected+' / '+items.length)
  $('#caption').hidden=caption<=0
  $('#caption').style.opacity=clamp(caption*1.6)
  label('#chapter',spawn?'✦':['I','II','III'][level])
  label('#place',spawn?'Checkpoint':p.name)
}
function placeCamera(){
  cam=clamp(numeric('cam'),0,max(0,finish-W*.37))
  a.x=cam+W*.37
  let ground=blocks.find(b=>b.x<=a.x&&b.end>=a.x)
  if(ground)a.y=ground.y
  else{
    const after=blocks.findIndex(b=>b.x>a.x),l=blocks[after-1],r=blocks[after],k=(a.x-l.end)/(r.x-l.end)
    a.y=mix(l.y,r.y,k)-sin(k*Math.PI)*127
    a.ground=false;grace=0;a.vx=315
  }
  cy=clamp((a.y-530)*.28,-88,25)
  caption=0
}
function frame(ms){
  let dt=clamp((ms-prev)/1000,0,.15);prev=ms
  if(loading){requestAnimationFrame(frame);return}
  if(output.suspended){
    if(dirty)render()
    requestAnimationFrame(frame)
    return
  }
  const startLevel=level
  while(dt>0&&level===startLevel){let h=min(dt,1/120);advance(h);dt-=h}
  if(state!=='pause')sound.score(level)
  if(dirty||state==='play'||state==='title'||state==='win')render()
  requestAnimationFrame(frame)
}
$('#ui').hidden=!ui
loadPass(max(0,preset),state,true)

// Drive the real controller and simulation at fixed intervals for offline captures.
if(fixed)window.captureGame={
  frame(seconds=0,draw=true){
    let steps=Math.round(seconds*120)
    for(let i=0;i<steps;i++)advance(1/120)
    if(draw)render()
    return {state,level,lives,x:a.x,y:a.y,cam,ground:a.ground,collected,spawn}
  },
  down,up,
  draw:render
}
