import {min,random,plate} from './paint.js'
import {seasons} from './palettes.js'
import {landscape} from './landscape.js'
import {understory,ledge,shrine,gate,gateLayout,mapleTree} from './grove.js'

export const maps=[
  [[0,766,536],[918,1380,558],[1540,1840,506],[2030,2530,475],[2690,2960,535],[3170,3400,468],[3550,4170,511]],
  [[0,762,521],[944,1260,460],[1440,1650,543],[1850,2160,481],[2390,2910,543],[3130,3350,460],[3580,3800,424],[4000,4610,504]],
  [[0,762,555],[952,1210,502],[1420,1630,429],[1840,2040,493],[2250,2700,465],[2940,3200,402],[3420,3600,471],[3810,3990,414],[4230,4860,390]]
]

// Private random streams mean painting a future pass, cancelling it,
// or changing the batch size cannot perturb either scene.
function* paint(scene,seed){
  const {level,scale,blocks,finish,gates,layers,stage}=scene
  const p=seasons[level],r=random(seed+level*4021)
  scene.sky=yield* landscape(p,level,seed+1171*level,finish,scale,layers)
  function* add(x,y,w,h,brush,speed=1,front=false,detail=1){
    const b=yield* plate(x,y,w,h,scale*detail,brush)
    stage.push(Object.assign(b,{speed,front}))
    yield
  }
  yield* add(-212,-268,1050,870,c=>mapleTree(c,r,p,8,545,1.04),.83)
  const bank=blocks[2],treeX=min(1647,bank.end-29)
  yield* add(treeX-836,bank.y-868,1060,934,c=>mapleTree(c,r,p,treeX,bank.y+12,1.11,-1,bank))
  // The first four near sheets cover even the widest opening camera.
  // They have their own seed so their order cannot change the landscape.
  const fronds=random(seed+7109+level*2441)
  function* foreground(x){
    yield* add(x-460,548,965,289,c=>understory(c,fronds,p,x),1.24,true,.84)
  }
  for(let x=0;x<3280;x+=820)yield* foreground(x)
  for(const b of blocks){
    const {x,end,y,i}=b
    if(i===1)yield* add(...gates[0].rect,c=>gate(c,r,p,gates[0]))
    if(i===3||i===blocks.length-2){
      yield* add(x-127,y-645,908,701,c=>mapleTree(c,r,p,x+67,y+8,.82,1,b))
    }
    if(i===blocks.length-1)yield* add(...gates[1].rect,c=>gate(c,r,p,gates[1]))
    if(i===0||i===Math.floor(blocks.length/2)){
      const u=x+(i===0?271:92)
      yield* add(u-110,y-192,220,226,c=>shrine(c,p,u,y,i===0?1.58:1.09))
    }
    yield* add(x-61,y-81,end-x+122,512,c=>ledge(c,r,p,b))
    if(i===2){scene.opening=true;yield}
  }
  for(let x=3280;x<finish+1100;x+=820)yield* foreground(x)
}

// Keep partially painted sheets private. The controller can swap the finished
// scene atomically, or release every backing store if a request is superseded.
export function plan(level,seed,scale){
  const blocks=maps[level].map(([x,end,y],i)=>({x,end,y,i}))
  const finish=blocks.at(-1).end-268
  const gates=[gateLayout(blocks[1]),gateLayout(blocks.at(-1),finish)]
  const scene={level,scale,blocks,finish,gates,layers:[],stage:[],opening:false,ready:false}
  const brush=paint(scene,seed)
  scene.batch=(limit=Infinity,deadline=Infinity)=>{
    for(let i=0;i<limit&&!scene.ready;i++){
      scene.ready=brush.next().done
      if(deadline!==Infinity&&performance.now()>=deadline)break
    }
    return scene.ready
  }
  scene.release=()=>{
    brush.return()
    for(const b of scene.stage)b.release()
    for(const b of scene.layers)b.sheet.release()
    scene.stage.length=scene.layers.length=0
  }
  return scene
}
