import {Mesh} from './mesh.js'

// Four lobes meet at the thorax. Each outer contour is split into panels
// radiating from the wing hinge, with a longer streamer on the hindwing.
const upper=[[.04,.085],[.26,.4],[.52,.57],[.83,.7],[1,.72],[.94,.5],[.87,.37],
  [.87,.33],[.76,.21],[.77,.17],[.58,.05],[.33,-.01],[.03,-.055]]
const lower=[[.06,.025],[.51,.08],[.69,-.02],[.65,-.16],[.58,-.23],[.57,-.34],
  [.49,-.39],[.45,-.38],[.4,-.54],[.29,-.87],[.29,-.65],[.34,-.39],[.24,-.43],
  [.15,-.37],[.09,-.28],[.035,-.11]]

export function moths(){
  const mesh=new Mesh()
  // Anchor, wing radius, phase and roll. A few pairs occupy the clearings
  // between the turns. Leave the narrows and the skylight open.
  for(const [x,y,z,r,phase,roll] of [
    [1.65,2.95,6.05,.287,-.5,.34],[1.03,2.84,8.71,.19,2.9,-.45],
    [1.47,1.75,18.67,.247,1.75,.4],[1.2,2.24,21.8,.175,5.8,-.13],
    [2.7,2.6,30.9,.24,2.,-.26],
    [1.81,2.92,44.35,.29,-.027,-.36],[1.02,3.32,46.4,.19,4.5,.24],
    [-3.29,1.61,52.43,.24,1.34,-.32],[-3.6,1.42,54.28,.17,3.4,.52],
    [-3.92,2.16,71.6,.24,.9,.17],
    [3.46,3.75,80.34,.36,3.91,-.27],[3.07,4.67,81.78,.23,2.76,.57],
    [2.7,5.7,83.73,.2,5.83,.38],[.32,2.3,92,.23,1.4,.47]
  ]){
    const vertex=(u,v,w,lobe,edge,index)=>
      mesh.vertex([x,y,z],[u,v,w],[r,phase,roll],lobe,edge,index,0)
    for(const side of [-1,1]){
      for(const [shape,lobe] of [[upper,1],[lower,2]]){
        const fan=vertex(.04*side,lobe===1?.064:-.03,0,lobe,0,0)
        for(let i=0;i<shape.length;i++){
          const [u,v]=shape[i]
          const k=vertex(u*side,v,0,lobe,1,i)
          if(i)mesh.tri(fan,k-1,k)
        }
      }
      for(let i=0;i<6;i++){
        const t=i*.2
        const u=side*t*(.11+t*.085),v=.141+.21*t,w=.011-.008*t
        const k=vertex(u-w,v,t*.066,0,1,0)
        vertex(u+w,v,t*.066,0,1,0)
        if(i)mesh.quad(k-2,k-1,k+1,k)
      }
    }
    const pole=vertex(0,-.36,0,0,0,0)
    for(const [v,w] of [[-.1,.037],[.024,.056],[.15,.036]]){
      const k=mesh.vertices.length/13
      for(let i=0;i<8;i++)vertex(w*Math.cos(i*Math.PI/4),v,w*Math.sin(i*Math.PI/4),0,0,0)
      if(k===pole+1)mesh.fan(pole,k,8)
      else for(let i=0;i<8;i++){
        const a=k+i,b=k+(i+1)%8
        mesh.quad(a-8,b-8,b,a)
      }
    }
    const head=vertex(0,.184,0,0,0,0)
    mesh.fan(head,head-8,8,true)
  }
  return mesh
}
