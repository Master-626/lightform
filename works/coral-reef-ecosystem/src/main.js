import {renderer,views,camera} from './render.js'
import {gl,canvas,clamp,unit,add} from './gl.js'

const $=id=>document.getElementById(id)
const query=new URLSearchParams(location.search)
const number=(key,fallback=0)=>query.has(key)&&Number.isFinite(+query.get(key))?+query.get(key):fallback
const loader=$('loading')
if(!gl){
  loader.querySelector('span').textContent='WebGL2 is needed to explore this reef'
}else{
  const reef=renderer()
  start(reef)
}

function start(reef){
  let index=clamp(Math.trunc(number('view',1)),1,4)-1
  let view,distance,time=clamp(number('t'),0,3600)
  let paused=query.has('still'),hidden=query.has('clean'),dirty=true,first=true,save=false
  let quality='auto',autoScale=1,avg=16,frames=0
  let last=0,toastTimeout,restoreTimeout,singleStep=false
  let pointer=[0,0],alarm=0
  const keys=new Set(),pointers=new Map()
  const schedule=()=>{dirty=true}
  const nav=$('presets')
  views.forEach(({name},i)=>{
    const b=document.createElement('button')
    b.setAttribute('aria-label',name)
    b.dataset.tip=name
    const img=document.createElement('img')
    img.alt=''
    img.src='media/view-'+(i+1)+'.webp'
    img.draggable=false
    b.append(img)
    b.onclick=()=>select(i)
    nav.append(b)
  })
  function select(n){
    index=(n+views.length)%views.length
    view={...views[index]}
    distance=[7.5,5.9,6,6.9][index]
    $('num').textContent='0'+(index+1)
    $('title').textContent=view.name
    for(const [i,b] of [...nav.children].entries())b.setAttribute('aria-current',i===index)
    alarm=0
    menu(false)
    schedule()
  }
  function qualityMode(mode){
    if(!['auto','eco','high'].includes(mode))mode='auto'
    quality=mode
    autoScale=1
    frames=0
    avg=16
    for(const b of $('quality').children)b.setAttribute('aria-pressed',b.value===mode)
    schedule()
  }
  function resolution(){
    const ratio=devicePixelRatio||1
    const scale=quality==='high'?Math.max(1.25,Math.min(ratio,2)):quality==='eco'?.667:autoScale*Math.min(1.4,ratio)
    const maxPixels=quality==='high'?4200000:2600000
    const factor=Math.min(scale,Math.sqrt(maxPixels/Math.max(innerWidth*innerHeight,1)))
    reef.resize(Math.max(1,Math.round(innerWidth*factor)),Math.max(1,Math.round(innerHeight*factor)))
  }
  function adapt(elapsed){
    if(quality!=='auto'||paused||!last||query.has('preview'))return
    avg=avg*.9+.1*Math.min(100,elapsed)
    if(++frames<36)return
    const prior=autoScale
    if(avg>26)autoScale=Math.max(.58,autoScale*.83)
    else if(avg<18.1)autoScale=Math.min(1,autoScale+.065)
    if(autoScale!==prior)dirty=true
    frames=0
  }
  function menu(open){
    $('settings').hidden=!open
    $('adjust').setAttribute('aria-expanded',open)
  }
  function showUI(show){
    menu(false)
    hidden=!show
    $('ui').hidden=hidden
    $('restore').hidden=true
    $('message').hidden=true
  }
  function play(on){
    paused=!on
    $('playPath').setAttribute('d',paused?'M7 5l11 7-11 7Z':'M8 5v14M16 5v14')
    $('playPath').setAttribute('fill',paused?'currentColor':'none')
    $('pause').dataset.tip=(paused?'Play':'Pause')+'  ·  Space'
    $('pause').setAttribute('aria-label',paused?'Play':'Pause')
    schedule()
  }
  function toast(text){
    clearTimeout(toastTimeout)
    $('message').textContent=text
    $('message').hidden=false
    toastTimeout=setTimeout(()=>$('message').hidden=true,1800)
  }
  async function fullscreen(){
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    }catch{toast('Fullscreen is unavailable in this browser')}
  }
  if(!document.fullscreenEnabled)$('fullscreen').hidden=true
  document.addEventListener('fullscreenchange',()=>{
    const full=!!document.fullscreenElement
    const label=full?'Exit fullscreen':'Fullscreen'
    $('fullscreen').setAttribute('aria-label',label)
    $('fullscreen').dataset.tip=label+'  ·  F'
    $('corners').setAttribute('d',full?'M4 10h6V4m4 0v6h6M4 14h6v6m4 0v-6h6':'M4 10V4h6m4 0h6v6M4 14v6h6m4 0h6v-6')
  })
  function capture(){save=true;schedule()}
  function download(){
    const filename='pelagia-0'+(index+1)+'-'+view.name.toLowerCase().replace('’','').replaceAll(' ','-')+'.png'
    canvas.toBlob(blob=>{
      if(!blob){toast('Image capture unavailable');return}
      const a=document.createElement('a')
      a.download=filename
      const url=URL.createObjectURL(blob)
      a.href=url
      a.click()
      setTimeout(()=>URL.revokeObjectURL(url),3000)
    },'image/png')
    save=false
  }
  $('pause').onclick=()=>play(paused)
  $('adjust').onclick=()=>menu($('settings').hidden)
  $('photo').onclick=capture
  $('fullscreen').onclick=fullscreen
  $('home').onclick=()=>select(index)
  $('hide').onclick=()=>{showUI(false);toast('Press H or tap the reef for controls')}
  $('restore').onclick=()=>showUI(true)
  for(const b of $('quality').children)b.onclick=()=>qualityMode(b.value)
  document.addEventListener('pointerdown',e=>{
    if(!$('settings').contains(e.target)&&!$('adjust').contains(e.target))menu(false)
  })
  function limit(){
    view.eye=[clamp(view.eye[0],-11,11),clamp(view.eye[1],.8,9.52),clamp(view.eye[2],-13,13)]
  }
  function orbit(dx,dy){
    const aim=add(view.eye,camera(view,time,1).forward,distance)
    view.yaw-=dx/innerHeight*1.88
    view.pitch=clamp(view.pitch+dy/innerHeight*1.59,-1.39,1.56)
    view.eye=add(aim,camera(view,time,1).forward,-distance)
    limit()
    schedule()
  }
  function zoom(scale){
    view.fov=clamp(view.fov*scale,27,123)
    schedule()
  }
  function scatter(e,strength){
    pointer=[2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight]
    alarm=Math.max(alarm,strength)
  }
  function pinch(){
    const [a,b]=[...pointers.values()]
    return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))
  }
  canvas.addEventListener('pointerdown',e=>{
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,travel:0})
    canvas.classList.add('dragging')
  })
  canvas.addEventListener('pointermove',e=>{
    const p=pointers.get(e.pointerId)
    if(!p){
      if($('scatter').checked&&e.pointerType==='mouse')scatter(e,.79)
      return
    }
    const prev=pointers.size===2?pinch():0
    const dx=e.clientX-p.x,dy=e.clientY-p.y
    p.x=e.clientX;p.y=e.clientY;p.travel+=Math.hypot(dx,dy)
    if(prev)zoom(prev/pinch())
    else if(pointers.size===1)orbit(dx,dy)
  })
  function release(e){
    const p=pointers.get(e.pointerId)
    if(p&&p.travel<6&&e.type==='pointerup'){
      scatter(e,2.12)
      if(hidden){
        $('restore').hidden=false
        clearTimeout(restoreTimeout)
        restoreTimeout=setTimeout(()=>$('restore').hidden=true,2300)
      }
    }
    pointers.delete(e.pointerId)
    if(pointers.size===0)canvas.classList.remove('dragging')
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,release)
  canvas.addEventListener('wheel',e=>{
    e.preventDefault()
    zoom(Math.exp(clamp(e.deltaY*(e.deltaMode===1?.031:.001),-.38,.38)))
  },{passive:false})
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey)return
    const k=e.key.toLowerCase()
    if(k===' '&&(e.target.tagName==='BUTTON'||e.target.tagName==='INPUT')&&e.target.matches(':focus-visible'))return
    if('wasdeq'.includes(k))keys.add(k)
    if(e.repeat)return
    if(k==='h')showUI(hidden)
    if(k==='p')capture()
    if(k==='.'&&paused){singleStep=true;schedule()}
    if(k==='f')fullscreen()
    if(k===' '){e.preventDefault();play(paused)}
    if(k==='escape'){menu(false);showUI(true)}
    if(k==='arrowright')select(index+1)
    if(k==='arrowleft')select(index-1)
    if(k==='r')select(index)
    if(/^[1-4]$/.test(k))select(+k-1)
  })
  window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()))
  window.addEventListener('blur',()=>keys.clear())
  window.addEventListener('resize',schedule)
  canvas.addEventListener('webglcontextlost',e=>{
    e.preventDefault()
    loader.hidden=false
    loader.querySelector('span').textContent='Reconnecting to the reef'
  })
  canvas.addEventListener('webglcontextrestored',()=>location.reload())
  select(index)
  showUI(!hidden)
  play(!paused)
  qualityMode(query.get('quality'))

  function frame(now){
    requestAnimationFrame(frame)
    if(gl.isContextLost())return
    const elapsed=last?now-last:0
    const delta=(query.has('preview')?1/24:Math.min(.057,elapsed/1000))
    adapt(elapsed)
    last=now
    if(keys.size){
      const step=Math.min(.08,elapsed/1000)*3.92
      const basis=camera(view,time,1)
      const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b))
      view.eye=add(add(view.eye,basis.forward,step*axis('w','s')),basis.right,step*axis('d','a'))
      view.eye[1]+=step*axis('e','q')
      limit()
      schedule()
    }
    if(!dirty&&paused)return
    if(dirty)resolution()
    const dt=first?0:singleStep?1/12:paused?0:delta
    singleStep=false
    time+=dt
    const cam=camera(view,time,canvas.width/canvas.height)
    const ray=unit(add(add(cam.forward,cam.right,pointer[0]*cam.lens[0]),cam.up,pointer[1]*cam.lens[1]))
    alarm*=Math.exp(-3.2*dt)
    reef.render({...cam,predator:[...ray,alarm]},dt,first)
    if(save)download()
    if(first){first=false;loader.hidden=true}
    dirty=false
  }
  requestAnimationFrame(frame)
}
