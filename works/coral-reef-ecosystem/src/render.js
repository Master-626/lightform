import {gl,canvas,program,target,bind,screen,fullVertex,unit,cross} from './gl.js'
import {makeTides} from './tides.js'
import {garden,reefPasses} from './reef.js'
import {shoals} from './fish.js'
import {shafts,ocean,snowVert,snowFrag,blur,grade} from './ocean.js'

export const views=[
  {name:'Reef Crest',eye:[.03,3.41,9.42],yaw:-.029,pitch:.142,fov:70,sun:[.44,.8,-.8],gold:0},
  {name:"Looking Up Through the Surface",eye:[.08,4.27,6.54],yaw:-.06,pitch:1.556,fov:114,sun:[.53,.873,-.44],gold:0},
  {name:'Fish School Swarm',eye:[-2.83,5.29,2.65],yaw:.49,pitch:.074,fov:53,sun:[.48,.7,-.94],gold:0},
  {name:'Golden Shallow Tide',eye:[1.62,2.05,6.26],yaw:-.428,pitch:.289,fov:74,sun:[-.74,.852,-.57],gold:1}
]
export function camera(view,time,aspect){
  const {yaw,pitch,fov,eye,sun,gold}=view
  const right=[Math.cos(yaw),0,Math.sin(yaw)]
  const f=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)]
  const lensY=Math.tan(fov*Math.PI/360)
  return {eye,forward:f,right,up:cross(right,f),lens:[lensY*aspect,lensY],time,gold,light:unit(sun)}
}

export function renderer(){
  const {opaque,shadow}=reefPasses()
  const volume=program(fullVertex,shafts,'volumetric lighting')
  const composite=program(fullVertex,ocean,'underwater optics')
  const particles=program(snowVert,snowFrag,'particles')
  const bloom=program(fullVertex,blur,'bloom')
  const output=program(fullVertex,grade,'tone mapping')
  const fish=shoals(),tides=makeTides()
  const draw=garden()
  const shadowTarget=target(1536,1536,true,[])
  let lighting='',world,scattering,frame,glow=[]
  function resize(w,h){
    if(world?.w===w&&world.h===h)return
    for(const t of [world,scattering,frame,...glow])t?.dispose()
    canvas.width=w;canvas.height=h
    world=target(w,h,true)
    const reduced=d=>target(Math.max(1,Math.floor(w/d)),Math.max(1,Math.floor(h/d)))
    scattering=reduced(2)
    frame=target(w,h)
    glow=[2,4,8,16].map(reduced)
  }
  function render(cam,dt,reset=false){
    const {w,h}=world
    const uniforms={...cam,pixel:[1/w,1/h]}
    if(dt>0||reset)fish.advance(cam,dt,reset)
    gl.enable(gl.DEPTH_TEST)
    if(lighting!==cam.light.toString()){
      lighting=cam.light.toString()
      bind(shadowTarget)
      gl.clear(gl.DEPTH_BUFFER_BIT)
      shadow(uniforms)
      draw()
    }
    bind(world)
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    opaque(uniforms,{tides,shadowMap:shadowTarget.depth})
    draw(cam)
    fish.draw(cam,tides)
    gl.disable(gl.DEPTH_TEST)
    bind(scattering)
    volume(uniforms,{tides,zmap:world.depth})
    screen()
    bind(frame)
    composite(uniforms,{tides,zmap:world.depth,scene:world.tex,volume:scattering.tex})
    screen()
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE,gl.ONE)
    particles(uniforms,{zmap:world.depth})
    gl.drawArrays(gl.POINTS,0,2444)
    gl.disable(gl.BLEND)
    let t=frame
    for(const g of glow){
      bind(g)
      bloom({stepUV:[1.23/t.w,1.23/t.h],filterBright:+(t===frame)},{inputImage:t.tex})
      screen()
      t=g
    }
    bind(null)
    output(uniforms,{image:frame.tex,glow1:glow[0].tex,glow2:glow[1].tex,glow3:glow[2].tex,glow4:glow[3].tex})
    screen()
  }
  return {render,resize}
}
