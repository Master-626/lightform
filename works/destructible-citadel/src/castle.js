import {PI,TAU,sin,cos,min,max,hypot,add,sub,mix,polar} from './math.js'
import {tint,stone,trim,dark,roof,gold,lamp} from './geometry.js'

export function castle(g){
  const {piece,fixed,group,rand,tri,quad,bridge,lid,ring,drum,bar,local,box}=g
  const lift=(p,h)=>add(p,[0,h,0])
  function flag(p,s){
    bar(lift(p,-.34*s),lift(p,1.16*s),.044*s,.032*s,gold)
    const red=[.76,.048,.025,7], piping=[1,.59,.195,7]
    const pt=(f,j)=>add(p,[s*f*2.05,s*(1.1-.55*j+f*(j*.32-.24)+.065*sin(f*7)),s*.15*sin(f*11)])
    for(let i=0;i<14;i++){
      const a=i/14,b=(i+1)/14
      for(const [j,k,c] of [[0,.07,piping],[.07,1,red]]){
        quad(pt(a,j),pt(b,j),pt(b,k),pt(a,k),c,a*.8,b*.8)
      }
    }
  }
  // Nested lancets sit proud of the masonry, with a stone reveal, inset and tracery.
  function lancet(p,t,w,h,lit=1,detail=1){
    const pos=(x,y,z)=>local(p,t,x,y,z)
    function panel(width,base,high,z,c){
      const x=width*.5,y=high-.68*width
      quad(pos(-x,base,z),pos(x,base,z),pos(x,y,z),pos(-x,y,z),c)
      tri(pos(-x,y,z),pos(x,y,z),pos(0,high,z),c)
    }
    const gap=max(.016,w*.05)
    panel(w*1.35,-.045*w,h+.26*w,0,trim)
    panel(w*1.12,0,h+.122*w,gap,[.115,.101,.106])
    panel(w*.69,.095*w,h-.11*w,2*gap,lit?tint(lamp,lit):[.08,.065,.056])
    if(detail){
      box(pos(0,-.04*w,gap),1.52*w,.14*w,.39*w,trim,t)
      box(pos(0,h*.44,3*gap),w*.082,h*.91,.078*w,dark,t)
      box(pos(0,h-.8*w,3*gap),w*.79,.083*w,.078*w,dark,t)
    }
  }
  function finial(p,r,h,spire=true){
    drum(p,h*.32,r,r*.78,trim,6)
    drum(lift(p,h*.28),h*.077,r*1.15,r*1.15,gold,6)
    drum(lift(p,h*.36),h*.64,r*1.09,.002,spire?roof:gold,6)
    if(r>.18)drum(lift(p,h*.91),h*.25,r*.19,.001,gold,5)
  }
  function crown(p,r,h,n,banner,ornate){
    const level=(y,a,b,z,c)=>drum(lift(p,y*h),h*(z-y),a*r,b*r,c,n,0,.04)
    piece()
    level(0,1.17,1.19,.035,gold)
    level(.034,1.22,.94,.143,roof)
    level(.142,.95,.60,.40,roof)
    level(.398,.63,.60,.418,gold)
    piece()
    level(.416,.62,.165,.87,roof)
    level(.868,.186,.16,.903,gold)
    level(.9,.172,.023,1.05,roof)
    if(ornate){
      for(let j=0;j<n;j++){
        const a=(j-.5)*TAU/n
        bar(add(p,polar(a,.958*r,.14*h)),add(p,polar(a,.162*r,.88*h)),r*.021,.008,gold,3)
      }
    }
    drum(lift(p,1.01*h),.18*h,.065*r,.001,gold,6)
    if(banner)flag(lift(p,1.091*h),banner)
  }
  function tower(x,z,y,r,h,cap=0,banner=0,style=0){
    group()
    const n=style===2?12:r>=1.05?10:8, p=[x,y,z]
    const floors=max(1,Math.round(h/(r*1.95+.32)))
    const fh=h/floors, a=cos(PI/n)*r, w=2*sin(PI/n)*r
    const col=tint(stone,rand(.91,1.08))
    for(let k=0;k<floors;k++){
      const base=lift(p,k*fh),top=k===floors-1
      for(let j=0;j<n;j++){
        const t=j*TAU/n
        piece()
        const q=(dx,dy,dz)=>local(base,t,dx,dy,dz)
        // Individual wedges keep an actual opening when struck.
        const lo=[q(-w*.5,0,a),q(w*.5,0,a),q(.05*w,0,.05*a),q(-.05*w,0,.05*a)]
        const hi=lo.map(v=>lift(v,fh+.001))
        bridge(lo,hi,tint(col,rand(.93,1.05)))
        lid(lo,col);lid(hi,stone)
        if((top||style||j%2===0)&&fh>.77){
          const ww=min(fh*.24,w*(style===2?.28:.42))
          const hwin=min(fh*.7,ww*(style?4.8:3.7))
          const bright=rand()<.22?0:rand(.48,1.55)
          if(style===2&&top){
            for(const s of [-1,1])lancet(q(s*ww*.6,fh*.17,a+.009),t,ww*.79,hwin,bright,1)
          }else lancet(q(0,fh*.57-hwin*.5,a+.012),t,ww,hwin,bright,r>.74)
        }
        if(style||r>1){
          const tt=t+PI/n
          box(add(base,polar(tt,r,.51*fh)),.146*w,fh,.155*w,trim,tt)
          box(add(base,polar(tt,r,.08*fh)),.21*w,.145*fh,.244*w,stone,tt)
          if(style&&top){
            piece()
            finial(add(base,polar(tt,1.01*r,.87*fh)),w*.164,r*(j%2?1:1.7))
          }
        }
      }
      piece()
      drum(base,.068*fh,r*1.088,r*1.033,trim,n)
      drum(lift(base,fh*.92),fh*.073,r*1.02,r*1.14,stone,n)
      drum(lift(base,fh*.984),fh*.039,r*1.153,r*1.153,trim,n)
      if(style)drum(lift(base,fh*.88),fh*.023,r*1.04,r*1.04,gold,n)
    }
    const top=lift(p,h)
    if(cap)crown(top,r,cap,n,banner,style)
    else{
      piece()
      drum(top,.32,r*1.142,r*1.142,stone,n)
      for(let i=0;i<n;i++){
        piece()
        box(add(top,polar(i*TAU/n,a*1.09,.42)),w*.62,.35,r*.354,trim,i*TAU/n)
      }
      if(banner)flag(lift(top,.46),banner)
    }
  }
  function gable(p,w,h,d,t=0,grand=false){
    group()
    const q=(x,y,z)=>local(p,t,x,y,z), rw=w*.55, rise=w*.83
    const bays=Math.ceil(d/1.06)
    for(let i=0;i<bays;i++){
      const z=d*((i+.5)/bays-.5)
      for(const dx of [-.25,.25]){
        for(let j=0;j<3;j++){
          piece()
          box(q(dx*w,h*(j+.5)/3,z),w*.5,h/3,d/bays+.003,stone,t)
        }
      }
      piece()
      box(q(0,h,z),w*1.08,w*.065,d/bays+.01,trim,t)
      for(const s of [-1,1]){
        piece()
        lancet(q(s*(w*.5+.01),h*.4,z),t+s*PI/2,.34,h*.48,rand(.35,1))
        box(q(s*w*.5,h*.48,z-d/bays*.5),.38,h,.18,trim,t)
        if(grand)finial(q(s*w*.53,h*.92,z-d/bays*.5),.15,1.16)
      }
      piece()
      const face=z=>[q(-rw,h,z),q(rw,h,z),q(0,h+rise,z)]
      const a=face(z-d/bays*.51),b=face(z+d/bays*.51)
      for(let j=0;j<2;j++){
        const baseA=mix(a[0],a[1],.5),baseB=mix(b[0],b[1],.5)
        if(j)piece()
        const midA=mix(a[j],a[2],.53),midB=mix(b[j],b[2],.53)
        const lowerA=mix(baseA,a[2],.53),lowerB=mix(baseB,b[2],.53)
        const section=[a[j],midA,lowerA,baseA],end=[b[j],midB,lowerB,baseB]
        bridge(section,end,roof);lid(section,stone);lid(end,stone)
        piece()
        const peak=[midA,a[2],lowerA],farPeak=[midB,b[2],lowerB]
        bridge(peak,farPeak,roof);lid(peak,stone);lid(farPeak,stone)
      }
      bar(q(0,h+rise,z-d/bays*.5),q(0,h+rise,z+d/bays*.5),.059,.059,gold)
    }
    if(!grand)return
    const z=d*.5+.044
    for(const s of [-1,1]){
      for(let j=0;j<3;j++){
        piece()
        const a=q(s*rw*j/3,h+rise*(1-j/3),z)
        const b=q(s*rw*(j+1)/3,h+rise*(1-(j+1)/3),z)
        bar(a,b,.094,.108,trim)
        bar(local(a,t,0,.05,.07),local(b,t,0,.05,.07),.038,.054,gold)
      }
    }
    for(let i=-1;i<=1;i++){
      piece()
      lancet(q(i*w*.25,h*.22,z),t,w*.175,h*(i===0?.8:.65),1.25)
    }
    piece()
    const rose=(a,k,d=0)=>q(sin(a)*w*k,h+rise*.29+cos(a)*w*k,z+d)
    for(let i=0;i<16;i++){
      const u=i*TAU/16,v=u+TAU/16
      tri(rose(u,.193),rose(v,.193),rose(0,0),i%2?tint(lamp,.51):tint(lamp,.24))
      bar(rose(u,.2),rose(v,.2),.067,.067,trim,5)
      bar(rose(u,.183,.016),rose(0,.03,.016),.042,.046,dark,4)
    }
    finial(q(0,h+rise,z),.094,.89,false)
  }

  // Coursed walls with individually breakable merlons and projecting corbels.
  function rampart(A,B,high,depth=.6){
    group()
    const l=hypot(...sub(B,A)),n=Math.ceil(l/.88),t=Math.atan2(A[2]-B[2],B[0]-A[0])
    for(let j=0;j<n;j++){
      const p=mix(A,B,(j+.5)/n)
      piece()
      box(lift(p,high*.5),l/n+.008,high,depth,stone,t)
      box(lift(p,high-.23),l/n+.013,.24,depth+.26,trim,t)
      box(lift(p,high-.48),.13,.3,depth+.184,dark,t)
      if(j%2===1)lancet(local(p,t,0,high*.33,depth*.51+.01),t,.17,min(.72,high*.4),rand()<.66?.8:0,0)
      piece()
      box(lift(p,high+.154),l/n*.55,.34,depth*1.08,stone,t)
      box(lift(p,high+.336),l/n*.62,.083,depth*1.19,trim,t)
    }
  }

  function viaduct(A,B,n,wide,drop=0){
    const l=hypot(...sub(B,A)),t=Math.atan2(A[2]-B[2],B[0]-A[0]),span=l/n, radius=span*.413
    for(let i=0;i<=n;i++){
      group()
      const mid=mix(A,B,i/n)
      const q=(x,y,z)=>local(mid,t,x,y,z),height=rand(.4,1.56)+drop
      const deep=radius+1.15
      piece()
      box(q(0,-deep*.5,0),span*.18,deep,wide,stone,t)
      box(q(0,-deep-height*.5,0),span*.217,height+.16,wide*1.08,stone,t)
      box(q(0,-deep,0),span*.255,.23,wide*1.29,trim,t)
      box(q(0,-deep-height,0),span*.28,.26,wide*1.26,trim,t)
      drum(q(0,-deep-height-.95,0),1,.018,wide*.6,dark,6)
      for(const s of [-1,1]){
        box(q(0,-deep*.55,s*wide*.5),span*.096,deep*.91,.28,trim,t)
        finial(q(0,.11,s*wide*.48),.15,rand(.64,1.05))
      }
      if(i===n)break
      for(let j=0;j<12;j++){
        const u=PI*j/12,v=PI*(j+1)/12
        function arc(a,z,r=radius,flat=false){
          return q(span*.5-cos(a)*r,flat?0:-deep+sin(a)*r*1.21,z)
        }
        piece()
        const block=s=>[arc(u,s),arc(v,s),arc(v,s,radius,true),arc(u,s,radius,true)]
        const f=block(wide*.5),b=block(-wide*.5)
        bridge(f,b,stone);lid(f,stone);lid(b,stone)
        for(const side of [-1,1]){
          const z=side*(wide*.5+.048)
          const a=arc(u,z),c=arc(v,z)
          quad(a,c,arc(v,z,radius+.22),arc(u,z,radius+.22),tint(trim,rand(.7,1.11)))
          bar(a,c,.063,.063,dark,4)
        }
        if(j%2===0){
          piece()
          const x=span*(j+1)/12
          box(q(x,-.175,0),span/6+.005,.23,wide+.25,trim,t)
          for(const s of [-1,1]){
            box(q(x,.14,s*wide*.5),span/6+.006,.29,.16,stone,t)
            box(q(x,.297,s*wide*.5),span/6+.011,.064,.23,trim,t)
          }
        }
      }
    }
  }

  // Cathedral and inner bailey
  tower(-.52,-1.38,.15,2.18,7.68)
  tower(-.59,-1.46,7.69,1.48,6.51,5.46,1.27,2)
  for(let i=0;i<6;i++){
    const a=i*TAU/6+.27
    tower(-.59+sin(a)*1.8,-1.46+cos(a)*1.8,6.5,.417,rand(3.54,5.3),rand(1.74,3),0,1)
  }
  gable([.02,1.76,.67],3.94,4.98,4.22,-.018,true)
  tower(-2.07,2.42,1.2,.68,6.24,2.79,0,1)
  tower(2.18,2.32,1.3,.55,6.3,3.03,0,1)
  tower(-4.08,-.04,1,1.04,8.45,4.61,.91,1)
  tower(-4.19,-2.69,1,.71,6.9,3.05)
  tower(3.53,-2.7,1,1.03,8.19,4.43,1.04,2)
  tower(4.84,-1.65,.36,.63,7.65,2.3)
  tower(5.45,.53,.25,1.02,5.64,3.62,0,1)
  tower(-5.29,.66,.75,.455,6.22,2.55,0,1)
  tower(2.29,-1.56,2.3,.49,8.22,3.13,0,1)
  tower(6.25,1.2,.05,.41,4.85,2.38)
  tower(-6.8,-.68,-.26,.79,6.89,3.74)
  for(const [x,z,w,h,d,t] of [[-3.51,1.9,1.74,3.79,3,-.46],[3.65,1.41,1.9,3.95,2.6,.41],[-5.85,-1.7,1.77,3.2,3.3,1.25],[5.98,-2.6,1.97,3.52,3.49,.82],[-.33,-4.3,2.21,4.63,4.28,1.35]]){
    gable([x,.43,z],w,h,d,t)
  }

  const path=[[-8.35,.29],[-6.46,3.17],[-3.79,4.49],[-1.39,5.16],[1.38,5.16],[4.42,4.1],[7.27,2.28],[8,-1.75],[4,-4.67],[0,-5.57],[-4.75,-4.28],[-7.8,-2.53]]
  for(let i=0;i<path.length;i++){
    const [x,z]=path[i],[a,b]=path[(i+1)%path.length]
    rampart([x,-.49,z],[a,-.49,b],i===3?3.23:2.54,.73)
    const gate=i===3||i===4
    const cap=[2.55,0,1.74,2.51,2.51,0,2.93,0,1.46,1.8,0,2.29][i]
    tower(x,z,-.62,gate?.72:.81,gate?4.86:rand(3.17,4.35),cap,i===0||i===5||i===6?.74:0,gate?1:0)
  }
  piece()
  lancet([0,.01,5.71],0,1.39,2.65,.11)
  for(let i=0;i<9;i++)box([0,.31-i*.08,5.89+.228*i],1.97,.18,.23,trim)
  viaduct([-23.8,.54,-2.5],[-8.22,.54,.27],4,1.08)
  viaduct([7.89,.88,-1.64],[23.42,.88,-5.36],3,1.24,.51)
  tower(-23.82,-2.51,-.46,.94,4.49,2.63,.73,1)
  tower(-25.37,-3.47,-.48,.44,2.65,1.56)
  tower(23.61,-5.36,-.6,1.12,5.58,2.81,.93,1)
  tower(25,-6,-.5,.6,3.56,2.05)
  fixed()
}
