import {add,sub,mul,norm,rotate,hypot,min,max,cos,sin,clamp,random} from './math.js'
import {rockPool} from './fragments.js'

const STEP=1/90
function intersects(p,v,b){
  let begin=0,end=Infinity
  for(let i=0;i<3;i++){
    const a=(b.lo[i]-p[i])/(v[i]||1e-10),z=(b.hi[i]-p[i])/(v[i]||1e-10)
    begin=max(begin,min(a,z));end=min(end,max(a,z))
    if(begin>end)return Infinity
  }
  return begin
}

export function simulation(scene,gpu,fx){
  const {bodies}=scene
  const {poses}=gpu
  const masonry=bodies.slice(1,-rockPool),chips=bodies.slice(-rockPool)
  let rng,live=[],index=0,carry=0,volley=0,count=0
  const vector=()=>[rng(-1,1),rng(-1,1),rng(-1,1)]
  function hide(b){poses.set([0,-700,0,1,0,0,0,1],b.id*8)}
  function reset(){
    rng=random(95)
    live=[];index=0;carry=0;volley=0;count=0
    fx.events.length=0;fx.flash=0;fx.shock=[0,0,0,0]
    poses.fill(0)
    for(const b of masonry)b.active=false
    for(const b of chips){b.active=false;hide(b)}
    gpu.update()
  }
  reset()

  function loose(b,p,v,wait,chip=false){
    if(!b.active)live.push(b)
    b.active=true
    b.chip=chip
    b.x=p.slice();b.v=v
    b.age=-wait;b.spin=rng(1.37,5.8)/(1+.41*b.radius)*(chip?1.91:1)
    b.axis=norm(vector());b.angle=0;b.rest=false
    b.support=p[1]>.2
    if(!chip)count++
  }
  function select(cam,x,y){
    const dir=cam.ray(x,y)
    let target,closest=Infinity,alt,miss=Infinity
    for(const b of masonry){
      if(b.active)continue
      const t=intersects(cam.eye,dir,b)
      if(t<closest){closest=t;target=b}
      const [u,v,d]=cam.project(b.p)
      const delta=hypot((2*u-1-x)*cam.sy/cam.sx,2*v-1-y)+d*.00082
      if(d>0&&delta<miss){miss=delta;alt=b}
    }
    return target?add(cam.eye,mul(dir,closest+.37)):(alt?.p||[0,3,3])
  }
  function blast(p,radius=4.18){
    const clusters=new Map()
    const eligible=[]
    for(const b of masonry){
      if(b.active)continue
      const dist=hypot(...sub(b.p,p))-.61*b.radius
      const hit=dist<radius*(b.radius>1.8?.89:rng(.92,1.08))
      eligible.push({b,dist,hit})
      if(hit)clusters.set(b.cluster,(clusters.get(b.cluster)||0)+1)
    }
    for(const {b,dist,hit} of eligible){
      // Once enough lower courses break, upper courses lose support in sequence.
      const collapse=!hit && clusters.get(b.cluster)>=5 && b.p[1]>p[1]+.25 && dist<radius*3.12
      if(!hit&&!collapse)continue
      const dir=norm(add(sub(b.p,p),mul(vector(),1.58)))
      const force=(collapse?4.2:10.6*(1.52-.87*clamp(dist/radius)))*rng(.62,1.48)
      const velocity=add(mul(dir,force),[rng(-2,2),rng(.6,5.5),rng(-1.3,3.9)])
      loose(b,b.p,velocity,collapse?.126+dist*.037+rng(.04,.14):max(0,dist)*.024)
    }
    for(let j=0;j<115;j++){
      const b=chips[index++%chips.length]
      const dir=norm(vector())
      const x=add(p,mul(dir,rng(.11,1.72)))
      loose(b,x,add(mul(dir,rng(5.5,24)),[0,rng(-1,6),rng(0,4)]),rng(0,.12),true)
      hide(b)
    }
    const clouds=Array.from({length:36},()=>({v:mul(vector(),rng(1.16,7.37)),r:rng(),s:rng(.84,2.31)}))
    const sparks=Array.from({length:277},()=>({v:mul(norm(vector()),rng(4,32)),s:rng(),r:rng()}))
    fx.events.push({p,clouds,sparks,age:0})
    if(fx.events.length>5)fx.events.shift()
    gpu.update()
  }
  function fire(cam,x,y){
    if(x!==undefined){
      blast(select(cam,x,y))
    }else{
      const spots=[[.2,5.69,2.6],[-4,7,1],[4.6,6.1,-.1],[-.4,10,-.86],[14.9,.2,-3.3],[-16,.3,-1.31],[-23.8,2,-2.51],[23.6,1,-5.36]]
      const aim=spots[volley++%spots.length]
      let point=aim
      // Find intact stone close to the intended target on successive volleys.
      let best=Infinity
      for(const b of masonry){
        if(b.active)continue
        const d=hypot(...sub(b.p,aim))
        if(d<best){best=d;point=b.p}
      }
      blast(point)
    }
  }
  function step(b){
    b.age+=STEP
    if(b.age<0||b.rest)return
    const x=b.x,v=b.v
    v[1]-=15.4*STEP
    for(let i=0;i<3;i++){v[i]*=.9982;x[i]+=v[i]*STEP}
    b.angle+=b.spin*STEP
    // Elliptical ground proxies leave the gaps underneath the aqueducts open.
    if(b.support&&x[1]<b.size+.21&&v[1]<0){
      const floor=(x[0]/9.49)**2+(x[2]/7.15)**2<1||
        hypot(x[0]-24,x[2]+5.3)<3.3||hypot(x[0]+24.2,x[2]+2.76)<2.6
      if(floor&&x[1]>-.6){
        x[1]=b.size+.213
        v[1]*=-.314;v[0]*=.66;v[2]*=.66;b.spin*=.54
        if(hypot(...v)<1.19)b.rest=true
      }else b.support=false
    }
  }
  function advance(dt){
    for(const event of fx.events)event.age+=dt
    while(fx.events.length&&fx.events[0].age>2.91)fx.events.shift()
    if(!live.length)return
    carry+=dt
    while(carry>=STEP){
      for(const b of live)step(b)
      carry-=STEP
    }
    live=live.filter(b=>{
      if(b.age<0)return true
      if(b.x[1]<-44||b.age>9){hide(b);if(b.chip)b.active=false;return false}
      const q=[...mul(b.axis,sin(b.angle*.5)),cos(b.angle*.5)]
      const offset=sub(b.x,rotate(b.p,q))
      poses.set([...offset,1,...q],b.id*8)
      if(b.rest&&b.chip)b.active=false
      return !b.rest
    })
    gpu.update()
  }
  function light(cam){
    const event=fx.events.at(-1)
    if(event){
      const {p,age}=event
      const [x,y,z]=cam.project(p)
      fx.impact=p;fx.flash=7.1*Math.exp(-age*4.97)
      fx.shock=[x,y,(1.34+age*15)*.86*cam.sy/(2*max(.2,z)),clamp(1.05-age*1.27)]
    }else{fx.flash=0;fx.shock[3]=0}
  }
  return {fire,blast,reset,advance,light,get count(){return count},get total(){return masonry.length}}
}
