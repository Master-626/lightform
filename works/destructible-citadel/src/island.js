import {PI,TAU,sin,cos,max,floor,add,mul,mix,polar} from './math.js'
import {tint,gold,rune,wood} from './geometry.js'
export const heart=[.62,-6.14,8.58]

export function landscape(g){
  const {piece,fixed,group,rand,tri,quad,bridge,lid,ring,drum,bar,local,box,falls}=g
  const rock=[.285,.244,.255,1], soil=[.313,.252,.122,1],leaf=[.41,.39,.127,6]
  const pick=a=>a[floor(rand(0,a.length))]
  // Offset the rings independently to split the cliff into ledges and sheared basalt.
  function crag(p,w,d,h,c=rock,depth=1,n=7){
    const az=rand(0,TAU),sx=rand(-.3,.3),sz=rand(-.32,.32)
    const base=ring([0,0,0],1,n,az).map(v=>mul(v,rand(.8,1.15)))
    let old
    for(const [y,r] of (depth===2?[[0,.81],[.055,1],[.345,.965],[.39,.86],[.69,.72],[1,.27]]:depth===1?[[0,.78],[.15,1],[.735,.76],[1,.26]]:[[0,.56],[.35,1],[1,.27]])){
      const rim=base.map(([x,_,z])=>add(p,[w*(x*r*rand(.87,1.13)+y*sx),-h*(y+rand(-.052,.052)),d*(z*r*rand(.87,1.13)+y*sz)]))
      if(!old)lid(rim,c)
      else bridge(old,rim,tint(c,rand(.83,1.15)),.135)
      old=rim
    }
    lid(old,c)
  }
  function root(p,r,h,angle,vine=false){
    let v=p
    const c=vine?leaf:tint(wood,rand(.87,1.32))
    for(let i=0;i<8;i++){
      const k=(i+1)/8
      let q=add(v,polar(angle+rand(-1.3,1.3),h*(.067-k*.097)+rand(-.08,.08),-h*rand(.065,.166)))
      bar(v,q,r*(1.13-k),r*(1.01-k),c,4)
      if(i===2&&r>.105)root(v,r*.34,h*.53,angle+rand(-1.7,1.7))
      v=q
    }
  }
  function cluster(p,s,c){
    const bot=add(p,[0,-s*.65,0]),top=add(p,[0,s*.85,0]),r=rand(0,TAU)
    const edge=ring(p,s,6,r).map(v=>add(v,[0,rand(-.23,.24)*s,0]))
    for(let i=0;i<6;i++){
      tri(edge[i],edge[(i+1)%6],top,tint(c,rand(.73,1.28)))
      tri(edge[i],edge[(i+1)%6],bot,tint(c,rand(.51,.89)))
    }
  }
  function tree(p,h){
    const col=pick([[.85,.31,.056,6],[.681,.14,.033,6],[.94,.49,.084,6],[.54,.276,.072,6]])
    const q=add(p,[rand(-.14,.14),h*.68,rand(-.14,.14)])
    bar(p,q,.054*h,.02*h,wood)
    for(let i=0;i<9;i++){
      const t=TAU*i/9
      const b=add(q,polar(t,h*rand(.07,.26),rand(-.14,.26)*h))
      bar(mix(p,q,.56),b,.023*h,.009*h,wood,4)
      for(let j=0;j<3;j++)cluster(add(b,polar(rand(0,TAU),rand(.01,.135)*h,h*rand(0,.12))),rand(.081,.172)*h,col)
    }
  }
  function pine(p,h){
    bar(p,add(p,[0,h,0]),.037*h,.006,wood)
    for(let i=0;i<5;i++){
      const b=add(p,[0,h*(.11+.14*i),0])
      drum(b,h*.36,h*(.206-.024*i),.005,tint([.146,.238,.157,6],rand(.86,1.21)),7,rand())
    }
  }
  function isle(x,z,y,rx,rz,length,total,main=false){
    fixed()
    crag([x,y-.34,z],rx*.86,rz*.88,length*.715,rock,2,17)
    drum([x,y-1.41,z],1.417,rz*.89,rz*1.01,soil,21)
    const K=main?1:.55
    for(let j=0;j<total;j++){
      const a=j*TAU/total
      const r=rand(.726,.949)
      const p=[x+rx*sin(a)*r,y+rand(-.12,.295)*K,z+rz*cos(a)*r]
      const h=length*rand(.295,.88)*(main?1-.48*max(0,cos(2*a))+.14*cos(a*7):1)
      const w=rand(1.1,2.23)*K
      crag(p,w*1.086,w,h,tint(rock,rand(.89,1.34)),2)
      for(let j=0;j<4;j++){
        const m=add(p,polar(a+rand(-.76,.76),rand(.76,1.025)*w,rand(-.91,-.15)))
        crag(m,w*rand(.24,.63),w*.42,h*rand(.42,1.07),tint(rock,rand(.82,1.29)),1,5)
        if(rand()>.45)root(m,rand(.049,.165),rand(.69,1.45)*h,a)
      }
      for(let j=0;j<9;j++){
        const m=add(p,polar(rand(0,TAU),rand(.3,1.27)*K,rand(-.25,.24)))
        cluster(m,rand(.14,.43)*K,tint(leaf,rand(.64,1.21)))
        if(rand()<.27)root(m,rand(.04,.086),rand(.75,2.58),a,true)
      }
      if(rand()<.37)tree(p,rand(1.27,2.96)*K)
      else if(rand()<.91)pine(p,rand(.86,2.24)*K)
    }
    for(let i=0;i<total*.76;i++){
      const a=rand(0,TAU), r=rand(.32,.64)
      const h=rand(.48,.963)*length*(main?1-.33*max(cos(a),0):1)
      crag([x+sin(a)*rx*r,y-1.66,z+cos(a)*rz*r],1.42*K,1.73*K,h,tint(rock,rand(.76,1.28)),2)
    }
    for(let i=0;i<total*3;i++){
      const a=rand(0,TAU),r=rand(.65,1.42),s=rand(.041,.397)*K
      const p=[x+sin(a)*rx*r,y-rand(.21,1.03)*length,z+cos(a)*rz*r]
      crag(p,s,s,s*rand(1.15,2.88),rock,0,5)
    }
  }
  isle(0,0,0,10.65,7.74,10.32,42,true)
  isle(-24.17,-2.78,-.08,2.93,2.49,5.65,14)
  isle(24.04,-5.3,.07,3.52,2.83,7.47,16)
  falls.push([-5.72,.24,7.85,1.025,17.1,-.35],[-6.925,.12,6.68,.285,14,-.8],[7.83,.16,5.68,.698,15.1,.74],[8.54,.24,5.27,.225,12.95,.93],[22.92,.32,-2.72,.53,13.9,-.33],[-24.3,.12,-.15,.38,11,.17],[-5,.14,-6.66,.8,13,3.42])
  // Wet tendrils and hanging cliff gardens.
  for(const [x,y,z] of [[-8.8,.01,4.88],[-4.48,-.61,7.3],[-2.95,-.37,7.43],[2.96,-.21,7.82],[4.8,-.28,7.26],[6.39,-.26,6.71],[10,-.65,3.08],[25.87,-.6,-3.45],[-25.64,-.53,-1.29]]){
    const angle=Math.atan2(x*.56,z)
    for(let k=0;k<18;k++){
      const x1=x+rand(-.67,.67),z1=z+rand(-.24,.16)
      const start=[x1,y,z1]
      const h=rand(1.9,6.3)
      root(start,rand(.032,.129),h,angle,k%3!==1)
      for(let j=0;j<5;j++){
        const t=rand(0,1)
        cluster(add(start,polar(angle,.33+.59*t,.439-t*2.35)),rand(.068,.246),tint(leaf,rand(.48,1.27)))
      }
    }
  }
  // Astrolabe with interrupted rings, axial jewels and inscribed radial ticks.
  function astrolabe(){
    const p=heart
    const pos=(a,r,z=0)=>add(p,[cos(a)*r,sin(a)*r,z])
    for(let j=0;j<64;j++){
      const a=j*TAU/64,b=a+TAU/64
      if(j%16<14){
        bar(pos(a,2.31),pos(b,2.31),.13,.135,gold,5)
        bar(pos(a,2.215,.11),pos(b,2.215,.11),.019,.018,rune,4)
      }
      if(j%16<10)bar(pos(a+.42,1.82,.258),pos(b+.42,1.82,.258),.046,.046,gold,4)
      bar(pos(a,2.42,.02),pos(a,2.535+(j%4===0?.166:0),.02),.036,.016,j%4===0?rune:gold,4)
      if(j%8===0){
        const q=pos(a,2.32,.21)
        drum(add(q,[0,-.27,0]),.24,.001,.156,rune,5)
        drum(add(q,[0,-.03,0]),.25,.156,.002,rune,5)
      }
    }
    const crystal=[.21,1,1,11]
    for(let i=0;i<7;i++){
      const b=i===0?add(p,[0,0,.48]):pos(i*TAU/6+.35,1.36,.53)
      const r=i===0?.739:.125, h=i===0?1.83:.338
      const pt=y=>add(b,[0,y*h,0])
      drum(pt(-1),h*.818,.002,r*.72,crystal,6,.5,.42)
      drum(pt(-.182),h*.44,r*.72,r,crystal,6,.5,.53)
      drum(pt(.258),h*.742,r,.002,crystal,6,.5,.59)
    }
    for(let j=0;j<2;j++){
      const s=j*2-1
      for(let i=0;i<6;i++){
        const t=PI*.5+s*(.22+i*.23)
        let v=pos(t,2.53)
        for(let k=0;k<4;k++){
          const q=add(v,[s*rand(.13,.56),rand(.18,.445),rand(-.55,.08)])
          bar(v,q,.038,.022,rune,4);v=q
        }
      }
    }
  }
  astrolabe()

  // Distant rock formations have their own world positions and parallax.
  for(const [a,d,y,s] of [[-1.075,105,-25,4.76],[-.432,73,-9.63,1.95],[-.109,123,-2,2.67],
      [.246,109,-26,6.2],[.701,75,-16,2.4],[1.196,92,-11,3.79],[1.743,71,-7,1.46],
      [1.98,146,-23,2.8],[2.37,83,-16,4],[2.98,117,-4,3.35],[-2.47,124,-18,3],[-1.76,88,-9,2.12]]){
    const p=polar(a+PI,d,y),c=[.25,.23,.255,9]
    crag(p,s,s,1.31*s,c,2)
    for(let j=0;j<13;j++){
      const q=add(p,polar(j*.484,.77*s,rand(-.24,.17)*s))
      crag(q,.31*s,.28*s,rand(.47,1.38)*s,c,1,5)
      if(rand()>.48){
        const h=s*rand(.15,.82)
        drum(q,h,s*.08,s*.086,c,6)
        drum(add(q,[0,h,0]),s*.34,s*.1,.002,c,6)
      }
      crag(add(q,polar(j*.484,s*.38,-rand(.6,1.6)*s)),.063*s,.049*s,.23*s,c,0,4)
    }
  }
}
