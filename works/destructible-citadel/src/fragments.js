import {tint,stone,dark} from './geometry.js'
export const rockPool=480
export function fragments(g){
  g.group()
  for(let i=0;i<rockPool;i++){
    g.piece()
    const s=g.rand(.065,.273)
    g.drum([0,0,0],s*g.rand(.69,2.61),s,s*g.rand(.26,.99),tint(i%3?stone:dark,g.rand(.58,1.27)),4,g.rand(0,3))
  }
}
