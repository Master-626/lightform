import {swim,turtle} from './turtle.js'
import {gl,canvas,program,target,bind,screen,fullVertex,unit,cross} from './gl.js'
import {makeTides} from './tides.js'
import {garden,reefPasses} from './reef.js'
import {shoals} from './fish.js'
import {shafts,ocean,snowVert,snowFrag,blur,grade} from './ocean.js'

export const views=[
  {name:'Reef Crest',eye:[.03,3.24,9.53],yaw:-.011,pitch:.137,fov:66,sun:[.45,.755,-.867],gold:0,minAspect:1.135},
  {name:"Snell’s Window Looking Up",eye:[.59,4.32,4.04],yaw:-.06,pitch:1.556,fov:114,sun:[.53,.873,-.44],gold:0},
  {name:'Fish School Swarm',eye:[-2.69,5.27,1.58],yaw:.384,pitch:.161,fov:59,sun:[.48,.7,-.94],gold:0},
  {name:'Golden Shallow Tide',eye:[1.62,2.05,6.21],yaw:-.428,pitch:.254,fov:73,sun:[-.74,.852,-.57],gold:1}
]
export function camera(view,time,aspect){
  const {yaw,pitch,fov,eye,sun,gold}=view
  const right=[Math.cos(yaw),0,Math.sin(yaw)]
  const f=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch)]
  // Keep the full opening stroke inside a phone frame. Ease the widening
  // on the other views, especially the lens looking straight up.
  const portrait=view.minAspect?Math.min(2.55,Math.max(1,view.minAspect/aspect)):
    Math.min(1.72,Math.pow(Math.max(1,1.24/aspect),.68))
  const lensY=Math.tan(fov*Math.PI/360)*portrait
  return {...swim(time),eye,forward:f,right,up:cross(right,f),lens:[lensY*aspect,lensY],time,gold,light:unit(sun)}
}

export function renderer(){
  const {opaque,shadow}=reefPasses()
  const volume=program(fullVertex,shafts,'volumetric lighting')
  const composite=program(fullVertex,ocean,'underwater optics')
  const particles=program(snowVert,snowFrag,'particles')
  const bloom=program(fullVertex,blur,'bloom')
  const output=program(fullVertex,grade,'tone mapping')
  const fish=shoals(),tides=makeTides()
  const draw=garden(),drawTurtle=turtle()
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
    drawTurtle(cam,tides)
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
