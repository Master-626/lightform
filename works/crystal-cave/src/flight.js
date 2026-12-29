import {clamp, wrap, length} from './path.js'
import {limitFlight} from './world.js'

// The camera has a small clearance sphere. Index only surfaces within reach of
// the flight envelope. Each padded 1 m cell can be queried without its neighbors.
const radius=.19
const cell=(x,y,z)=>(wrap(z)*16+y)*32+x+16
export function flightMap(sections){
  const cells=[], points=[]
  const bounds=Array.from({length},(_,z)=>{
    const lo=[-20,15,z+.5], hi=[20,15,z+.5], roof=[0,15,z+.5]
    limitFlight(lo,0,0)
    limitFlight(hi,0,0)
    roof[0]=(lo[0]+hi[0])/2
    limitFlight(roof,0,0)
    return [Math.floor(lo[0]-1),Math.ceil(hi[0]+1),Math.ceil(roof[1]+1)]
  })
  for(const s of sections) for(const {vertices:v,indices:f} of [s.rock,s.gem,s.flora]){
    for(let i=0;i<f.length;i+=3){
      const a=13*f[i],b=13*f[i+1],c=13*f[i+2]
      const x0=Math.floor(Math.min(v[a],v[b],v[c])-radius)
      const x1=Math.floor(Math.max(v[a],v[b],v[c])+radius)
      const y0=Math.max(0,Math.floor(Math.min(v[a+1],v[b+1],v[c+1])-radius))
      const y1=Math.floor(Math.max(v[a+1],v[b+1],v[c+1])+radius)
      const z0=Math.floor(Math.min(v[a+2],v[b+2],v[c+2])-radius)
      const z1=Math.floor(Math.max(v[a+2],v[b+2],v[c+2])+radius)
      const index=points.length
      for(let z=z0;z<=z1;z++){
        const [l,h,top]=bounds[wrap(z)]
        if(x0>h||x1<l||y0>top||y1<0)continue
        if(index===points.length)points.push(v[a],v[a+1],v[a+2],v[b],v[b+1],v[b+2],v[c],v[c+1],v[c+2])
        for(let x=Math.max(l,x0);x<=Math.min(h,x1);x++)
          for(let y=y0;y<=Math.min(top,y1);y++)(cells[cell(x,y,z)]??=[]).push(index)
      }
    }
  }
  return makePilot(new Float32Array(points),cells.map(list=>new Uint32Array(list)))
}

function makePilot(vertices,cells){
  // Project onto the face or its closest edge. Resolve the deepest contact
  // first so triangulated banks slide like one surface.
  function separate(p){
    const list=cells[cell(Math.floor(p[0]),Math.floor(p[1]),Math.floor(p[2]))]
    if(!list)return false
    let best=radius*radius-1e-8, dx=0,dy=0,dz=0
    const v=vertices
    for(const i of list){
      const x=p[0]-v[i],y=p[1]-v[i+1],z=wrap(p[2]-v[i+2]+length/2)-length/2
      const ax=v[i+3]-v[i],ay=v[i+4]-v[i+1],az=v[i+5]-v[i+2]
      const bx=v[i+6]-v[i],by=v[i+7]-v[i+1],bz=v[i+8]-v[i+2]
      const aa=ax*ax+ay*ay+az*az,bb=bx*bx+by*by+bz*bz,ab=ax*bx+ay*by+az*bz
      const u=x*ax+y*ay+z*az,w=x*bx+y*by+z*bz
      const det=aa*bb-ab*ab, s=u*bb-w*ab,t=w*aa-u*ab
      const face=det>0&&s>=0&&t>=0&&s+t<=det
      for(let j=0;j<(face?1:3);j++){
        let a,b
        if(face){a=s/det;b=t/det}
        else if(j===0){a=clamp(u/aa,0,1);b=0}
        else if(j===1){a=0;b=clamp(w/bb,0,1)}
        else {b=clamp((w-u+aa-ab)/(aa+bb-2*ab),0,1);a=1-b}
        const rx=x-a*ax-b*bx,ry=y-a*ay-b*by,rz=z-a*az-b*bz
        const d=rx*rx+ry*ry+rz*rz
        if(d<best){best=d;dx=rx;dy=ry;dz=rz}
      }
    }
    if(best>=radius*radius-1e-8)return false
    const scale=radius/Math.sqrt(Math.max(1e-12,best))-1
    p[0]+=scale*dx
    p[1]+=scale*dy
    p[2]=wrap(p[2]+scale*dz)
    return true
  }
  return function fly(camera,dx,dy,dz){
    const steps=Math.max(1,Math.ceil(Math.hypot(dx,dy,dz)/.075))
    for(let i=0;i<steps;i++){
      const p=[camera[0],camera[1],wrap(camera[2]+dz/steps)]
      limitFlight(p,dx/steps,dy/steps)
      for(let j=0;j<8;j++){
        if(!separate(p))break
        if(j===7)return
        p[1]=Math.max(radius,p[1])
      }
      camera[0]=p[0];camera[1]=p[1];camera[2]=p[2]
    }
  }
}
