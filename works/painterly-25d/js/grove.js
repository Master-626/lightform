import {TAU,sin,cos,abs,sqrt,max,min,floor,clamp,mix,mod,random,crag,noise,tint,alpha,grad,box,oval,halo,brush,slash,line,poly,path} from './paint.js'

const leaf=new Path2D('M0 4L-6 5 -5 3 -10 -1 -4 0 -6 -6 -2 -3 0 -10 2 -3 6 -6 5 0 10 -1 5 2 6 5 1 4 0 9Z')
export function maple(c,r,x,y,size,color,angle=0){
  c.save()
  c.translate(x,y);c.rotate(angle);c.scale(size/9,size/9)
  path(c,leaf,color)
  c.restore()
}

// Leaves close to the lens turn edge-on as they fall past the lower rim.
// Their velocity includes the faster parallax of the nearest grasses.
export function leafFall(c,p,t,dx,W,H){
  const width=W+96
  for(let i=0;i<6;i++){
    const phase=t*.076+i*.365,age=mod(phase,1)
    const spin=t*(.98+.23*sin(i*21))+i*9.13
    const z=.91+.45*cos(i*7.3)
    const x=mod(520+i*639.1-43*t*z-dx*(1.57+z*.25)+sin(spin)*52,width)-48
    const y=H*(.761+.33*age)+cos(spin*1.56)*22
    const scale=z*(1+.66*age)
    if(x<-35||x>W+35||y>H+32)continue
    c.save()
    c.globalAlpha=.88*clamp(age*5)*clamp((1-age)*6)*clamp(W/840)
    c.translate(x,y)
    c.rotate(spin*1.27+sin(spin))
    c.scale(scale*(.12+.88*abs(sin(spin*.86))),scale)
    const color=grad(c,-6,4,4,-8,p.leaves[1],p.leaves[2],p.leaves[3],p.leaves[4])
    path(c,leaf,color)
    path(c,'M0 8L0 -7 M0 3L-8 0 M0 1L5 -5 M0 2L9 -1',null,alpha(p.leaves[5],.63),.48)
    path(c,'M-5 -5L-2 -3 0 -10 2 -3 6 -6',null,alpha(p.leaves[5],.83),.53)
    c.restore()
  }
}

// Clusters have a dark underpainting, intermediate opaque marks and small backlit tips.
function canopy(c,r,p,x,y,w,h,light){
  const colors=p.leaves
  let tilt=r(-.3,.15)*w
  brush(c,r,x,y,w,h,colors[clamp(floor(light)-2,0,2)],tilt)
  for(let j=0;j<28;j++){
    const a=r(0,TAU), rad=sqrt(r()),u=cos(a)*rad,v=sin(a)*rad
    const px=x+w*u,py=y+h*v+u*tilt,size=r(.13,.44)*w
    let k=clamp(floor(light+r(-1.7,.85)-v*.72+u*.56),0,4)
    brush(c,r,px,py,size,size*r(.28,.67),colors[k],r(-.29,.31)*size)
    for(let i=0;i<18;i++){
      const tx=r(-1.3,1.3),ty=r(-1,1)*(1.21-abs(tx)*.43)
      let x1=px+tx*size,y1=py+ty*size*.8,sw=r(.04,.38)*size+.72
      let col=colors[clamp(k+(ty+r(-.85,.93)<-.45?1:0),0,5)]
      if(i%5===1){
        const angle=r(0,6.2)
        if(sw>1.84)maple(c,r,x1,y1,sw*.82,col,angle)
      }else{
        const paint=sw>1.42&&(i>=9||abs(tx)>.8||abs(ty)>.7)
        brush(paint?c:null,r,x1,y1,sw,sw*r(.24,.7),col,r(-.65,.5)*sw)
      }
    }
  }
}

function fork(c,r,p,x,y,ang,len,girth,n,bunches,lit){
  let a=ang+r(-.38,.31)
  let x1=x+cos(a)*len,y1=y+sin(a)*len,mid=x+len*.45*cos(ang),v=y+len*.45*sin(ang)
  line(c,[x,y,mid,v,x1,y1],p.ink,girth)
  line(c,[x,y-girth*.4,mid,v-girth*.41,x1,y1-girth*.34],p.limb,girth*.32)
  if(n<=0){
    if(r()<.67)bunches.push([x1,y1,r(18,48),r(12,22),lit+r(-1,1)])
    return
  }
  fork(c,r,p,x1,y1,a+r(-.52,.45),len*r(.52,.83),girth*.57,n-1,bunches,lit+.23)
  fork(c,r,p,x1,y1,a+(r()<.5?-1:1)*r(.45,1),len*r(.38,.71),girth*.46,n-1,bunches,lit+.11)
}

export function vine(c,r,p,x,y,len,lit){
  let px=x,py=y,t=r(0,50)
  for(let v=2;v<len;v+=r(4,9)){
    let u=x+sin(v*.057+t)*5+7*noise(t+v/36)
    line(c,[px,py,u,y+v],p.ink,1.3)
    if(r()<.63){
      let s=(r()<.5?-1:1)*r(4,11)*(1-v/len*.58)
      slash(c,r,u,v+y,s,r(3,15),abs(s)*.8,lit?r()<.4?p.grass[1]:p.grass[0]:p.ink)
    }
    px=u;py=y+v
  }
}

// Round the bends while letting the grain split off the outer edges.
function growth(points){
  const curve=new Path2D()
  curve.moveTo(points[0],points[1])
  for(let i=2;i<points.length-2;i+=2){
    curve.quadraticCurveTo(points[i],points[i+1],(points[i]+points[i+2])*.5,(points[i+1]+points[i+3])*.5)
  }
  curve.lineTo(points.at(-2),points.at(-1))
  return curve
}

function bough(c,r,p,points,widths){
  let a=[],b=[]
  for(let i=0;i<widths.length;i++){
    let l=max(0,i-1),v=min(i+1,widths.length-1)
    let d=Math.atan2(points[v*2+1]-points[l*2+1],points[v*2]-points[l*2])
    let x=points[2*i],y=points[2*i+1],u=sin(d)*widths[i],w=cos(d)*widths[i]
    a.push(x+u,y-w)
    b.push(x-u,y+w)
  }
  let shape=[...a]
  for(let i=b.length-2;i>=0;i-=2)shape.push(b[i],b[i+1])
  const large=widths[0]>18
  if(large){
    const trunk=growth(shape)
    path(c,trunk,grad(c,a[0],a[1],b[0],b[1],p.ink,p.black,p.limb))
    c.save();c.clip(trunk)
  }else poly(c,shape,p.ink)
  for(let j=0;j<42;j++){
    let t=r(.04,.98),lh=r(1.5,9)
    let arr=[]
    for(let i=0;i<a.length;i+=2){
      let k=t+noise(j*5+i*.51)*.077
      arr.push(mix(a[i],b[i],k),mix(a[i+1],b[i+1],k))
    }
    const ink=t>.92?p.bark:t>.66?p.limb:r()<.46?p.shade:p.black
    if(large&&j%2===0)path(c,growth(arr),null,alpha(ink,.54),lh*.62)
    for(let k=2;k<arr.length;k+=2){
      let x=arr[k-2],y=arr[k-1]
      slash(c,r,x,y,(arr[k]-x)*r(1,1.24),(arr[k+1]-y)*1.07,min(widths[k>>1]*.32,lh),alpha(ink,r(.26,.71)))
    }
  }
  if(large){
    const grain=random(122+floor(a[0]*713))
    for(let j=0;j<23;j++){
      const f=1-(j/23)**1.7*.93,arr=[]
      for(let i=0;i<a.length;i+=2){
        const t=f+.072*noise(i*.61+j*.12)
        arr.push(mix(a[i],b[i],t),mix(a[i+1],b[i+1],t))
      }
      const ink=j===0?p.grass[3]:j<5?p.bark:j%3===0?p.ink:p.black
      c.setLineDash([grain(19,125),grain(5,114)])
      path(c,growth(arr),null,alpha(ink,j<5?.65:.57),grain(1.3,4.6))
    }
    c.restore()
    path(c,growth(b),null,alpha(p.bark,.86),1.8)
  }
}
export function* mapleTree(c,r,p,x,y,scale=1,dir=1,bank){
  c.save()
  c.translate(x,y);c.scale(dir*scale,scale);c.translate(0,-540)
  let bunches=[]
  for(let k=0;k<13;k++){
    let px=r(88,403),py=115-(px-128)*.23
    if(k%4===0)yield
    fork(c,r,p,px,py,r(-1.32,.25),r(66,145),r(7,17),3,bunches,px/219+.68)
  }
  // Keep the canopy's silhouette, but plant the foot within the available rock.
  const lo=bank?((dir>0?bank.x:bank.end)-x)/(scale*dir):-165
  const hi=bank?((dir>0?bank.end:bank.x)-x)/(scale*dir):335
  const flare=clamp((hi-lo)*.38,58,105)
  const foot=clamp(42,lo+flare+6,hi-flare-6)
  bough(c,r,p,[foot,559,foot,484,73,396,46,298,64,222,143,120,209,66,225,-64],[flare,flare*.8,94,96,91,71,59,23])
  yield
  bough(c,r,p,[67,214,172,117,297,72,382,86,481,29,568,20,641,-14],[55,51,36,22,14,8,1])
  bough(c,r,p,[41,360,-9,226,6,167,92,94,115,10,68,-100],[43,28,29,34,30,19])
  const root=min(hi-5,330)
  bough(c,r,p,[48,423,foot+34,474,mix(foot,root,.56),510,root-19,524,root,546],[37,33,21,10,1])
  // A separate generator prevents changing the leaves when the rock width changes.
  const roots=random(5639+floor(x))
  for(let side of [-1,1]){
    yield
    let limit=side<0?max(lo+5,-174):root
    for(let k=0;k<4;k++){
      let a=foot+side*roots(0,45),b=mix(foot,limit,roots(.7,1))
      bough(c,roots,p,[a,roots(430,496),a+side*15,508,b-side*18,523,b,537,b-side*6,563],[16,12,8,5,1])
    }
  }
  bough(c,r,p,[62,313,120,234,227,206,313,171,380,161],[23,17,9,5,1])
  for(let i=0;i<23;i++)vine(c,r,p,r(49,538),r(-46,61),r(110,318),r()<.47)
  for(let i=0;i<14;i++){
    let xx=r(-34,492)
    yield
    canopy(c,r,p,xx,r(-28,99),r(44,115),r(30,94),xx/400+1.55)
  }
  for(let b of bunches){yield;canopy(c,r,p,...b)}
  for(let i=0;i<18;i++){
    let u=r(86,298)
    yield
    canopy(c,r,p,u,247-u*.29+r(-22,24),r(17,48),r(8,27),r(.25,2.6))
  }
  yield
  // Dapple only the painted silhouette. The gaps must stay transparent.
  c.globalCompositeOperation='source-atop'
  const light=p.id==='moon'?'#ffb1bf':'#ffac38'
  halo(c,502,79,269,186,light,.23,'source-atop')
  halo(c,161,371,53,196,light,.22,'source-atop')
  const rng=random(floor(x)+107)
  for(let j=0;j<270;j++){
    const u=rng(112,608),v=rng(-80,228)
    const sun=clamp(noise(u/41+v/76)+u/458-.35)
    if(sun>.16)slash(c,rng,u,v,rng(-16,5),rng(2,10),rng(.7,4.6),alpha(p.leaves[5],sun*rng(.19,.88)))
  }
  c.restore()
}

// The lantern pivots from the eave. The lighter silk tassel lags the body.
function lantern(c,p,t){
  const flicker=.93+.055*sin(t*4.1)+.015*cos(t*11.6)
  c.rotate(.059*sin(t*1.37)+.015*cos(t*2.63))
  line(c,[0,0,0,79],p.black,1.6)
  line(c,[.7,1,.7,48],'#aa593b',.52)
  for(let h of [5,55,62]){
    oval(c,0,h,2.15,3,p.limb)
    oval(c,.2,h-1,1.6,1.5,'#edb052')
  }
  c.translate(0,90)
  halo(c,0,0,96,111,'#ff6020',.65*flicker,'screen')
  halo(c,0,0,48,52,'#ff561f',.81*flicker,'screen')
  const frame='M-10 -18 Q-22 -1 -10 17 Q0 20 10 17 Q22 -2 10 -18 Q0 -21 -10 -18Z'
  path(c,frame,grad(c,0,-18,0,18,'#a6171a','#ff5b10','#ffde59','#ff7d13','#ab1510'),'#892620',.9)
  path(c,frame,grad(c,-16,0,16,0,'#ac1416a3','#fff68b48','#fff7acaf','#ffe46348','#a90b20a3'))
  for(let i=-13;i<=13;i+=3.65){
    const w=15.6-i*i*.017
    path(c,`M${-w} ${i}q${w} 2.6 ${w*2} 0`,null,'#912319ac',.87)
  }
  halo(c,0,1,25,21,'#ffce57',.93*flicker,'screen')
  for(let s of [-1,1]){
    c.save();c.scale(1,s)
    path(c,'M-11 16 Q0 18 11 16 L9 21 Q0 23 -9 21Z',p.black)
    path(c,'M-11 16 Q0 18 11 16 M-8 20 Q0 21 8 20',null,'#f4b857',.83)
    c.restore()
  }
  c.translate(0,21);c.rotate(.23*sin(t*1.37-.84)+.11*sin(t*2.34))
  line(c,[0,0,0,15],p.roof,1.3)
  path(c,'M0 8L3 12 0 16 -3 12Z','#de2620','#ffc147',.8)
  path(c,'M0 15 Q-5 23 -4 33 L-1 30 0 35 2 30 4 32 Q5 24 0 15Z','#cc2216')
  path(c,'M0 16 Q-2 23 -1 30 L.6 18 3 28Z','#ff8023')
  box(c,-2,17,4,1.5,'#ffcf63')
}

export function gateLights(c,{x,y,scale},p,t,dx,W){
  c.save()
  c.translate(x,y);c.scale(scale,scale)
  for(let u of [-115,115]){
    if(abs(x+u*scale-dx-W*.5)>W*.5+107*scale)continue
    c.save();c.translate(u,-243)
    lantern(c,p,t+u*.003)
    c.restore()
  }
  c.restore()
}

// Bounds in gate space. The feet must fit on stone, while the eaves and
// lantern light may overhang it. Keep the offset of the opening vista.
export function gateLayout(bank,goalX){
  const goal=goalX!==undefined
  const inset=8,foot=103
  const scale=goal?1.46:min(1.5,((bank.end-bank.x)/2-inset)/foot)
  const margin=scale*foot+inset
  const x=goal?goalX:clamp(1224,bank.x+margin,bank.end-margin)
  const y=bank.y+(goal?7:4)
  const eave=157*scale,tip=y-279.25*scale
  const half=eave+4
  const top=tip-3,bottom=y+5*scale+3
  return {x,y,scale,goal,eave,tip,rect:[x-half,top,2*half,bottom-top]}
}

export function gate(c,r,p,{x,y,scale,goal}){
  c.save()
  c.translate(x,y);c.scale(scale,scale)
  let black=p.black,red='#a6231c',dark='#421527',bright='#ff7731',gold='#e9a34e'
  if(goal)halo(c,0,-85,138,191,'#ffbc57',.93,'screen')
  for(let s of [-1,1]){
    c.save();c.scale(s,1)
    const lacquer=grad(c,60,-90,89,-91,dark,'#fa5121','#c42d1d','#681424',dark,black)
    poly(c,[63,1,58,-256,80,-256,91,1],lacquer)
    poly(c,[63,0,58,-251,60,-251,66,0],bright)
    poly(c,[85,0,76,-239,79,-239,90,0],grad(c,0,-225,0,-54,dark,'#c23921',dark))
    poly(c,[60,-188,83,-188,84,-177,61,-168],alpha(black,.56))
    poly(c,[58,-241,81,-240,82,-221,59,-208],alpha(black,.7))
    path(c,'M44 -233H96V-226H88Q84 -217 79 -216H59L53 -226H44Z',dark)
    path(c,'M44 -232H96 M51 -226H89L86 -223H54Z',null,gold,1)
    box(c,59,-52,36,53,grad(c,60,0,93,0,p.limb,p.ink,black))
    for(let i of [-217,-200,-163,-59,-48,-18]){
      const u=i<-100?54:58
      box(c,u,i,36,7,black)
      box(c,u,i,36,1.7,grad(c,u,0,u+36,0,gold,'#fff1ad','#c27b32','#8c4627'))
      box(c,u+2,i+5.7,32,.8,'#ba7434')
      for(let n of [4,18,32])oval(c,u+n,i+3.6,1.1,1.1,gold)
    }
    box(c,54,-15,46,20,p.ink)
    box(c,51,-18,52,6,p.limb)
    box(c,53,-246,34,11,black)
    path(c,'M94 -200 H115 L115 -187 H104 L100 -182 H93Z',black)
    path(c,'M97 -199 V-189 H111 V-199Z',null,gold,1.4)
    c.restore()
  }
  box(c,-113,-201,226,13,grad(c,0,-201,0,-188,red,'#891d20',dark))
  box(c,-115,-201,230,1.3,bright)
  path(c,'M-144 -263 Q-87 -242 0 -245 Q87 -242 144 -263 L136 -242 Q38 -219 -136 -242Z',dark)
  path(c,'M-139 -250 Q0 -221 139 -250 L136 -241 Q0 -217 -136 -241Z',red)
  path(c,'M-157 -278 Q-96 -250 0 -256 Q96 -250 157 -278 L144 -258 Q90 -237 0 -240 Q-90 -237 -144 -258Z',black)
  path(c,'M-157 -278 Q-96 -250 0 -256 Q96 -250 157 -278',null,gold,2.5)
  for(let sign of [-1,1]){
    c.save();c.scale(sign,1)
    path(c,'M0 -252Q90 -247 151 -272L144 -263Q67 -245 0 -248Z',p.limb)
    // Raised tiles, copper ridge cap and the shadowed row of rafters.
    for(let j=0;j<27;j++){
      const f=(j+.3)/27,u=192*f-35*f*f,v=-256+12*f-34*f*f
      line(c,[u,v+1,u-4*f,v+7],j%3?'#803837':'#ad5533',1.22)
      line(c,[u+2,v+1,u+2-4*f,v+6],p.ink,1.4)
      const a=180*f-36*f*f,b=-240+6*f-24*f*f
      line(c,[a,b+1,a-f,b+7],'#450e22',2.9)
      oval(c,a-f,b+7,1.27,1,gold)
    }
    path(c,'M0 -256Q96 -250 157 -278L152 -275 Q91 -249 0 -255Z','#ffe6a3')
    path(c,'M155 -276L144 -258 126 -253 137 -269Z',dark,gold,1.2)
    path(c,'M151 -273L143 -263 134 -260 139 -267Z',gold)
    path(c,'M111 -247L130 -251 127 -239 115 -237Z',black,gold,1)
    path(c,'M3 -240 Q85 -237 144 -258',null,'#c77a38',1.25)
    path(c,'M59 -47L65 -41V-24L59 -19Z M94 -47L88 -41V-24L94 -19Z',p.limb)
    path(c,'M76 -43L82 -34 76 -24 70 -34Z',null,'#bd7536',1.1)
    path(c,'M76 -39L79 -34 76 -29 73 -34Z',gold)
    for(let u of [56,70,85,98])oval(c,u,-15,1.35,1.3,gold)
    for(let u of [23,48,62,76,91,106])oval(c,u,-194,1.35,1.38,gold)
    box(c,13,-190,99,.8,'#ce8146')
    path(c,'M95 -201H113V-189H95Z M99 -200L104 -195 109 -200 M99 -190L104 -195 109 -190',null,gold,1.3)
    c.restore()
  }
  // The crest on the lintel echoes the traveler's mask.
  path(c,'M-18 -232L0 -236 18 -232 16 -194 0 -185 -16 -194Z',black,gold,2.1)
  path(c,'M-15 -230L0 -233 15 -230 13 -196 0 -189 -13 -196Z',null,'#ac6333',.9)
  path(c,'M-12 -224L-4 -218 0 -220 4 -218 12 -224 10 -211Q12 -206 0 -199Q-12 -206 -10 -211Z',grad(c,0,-220,0,-199,'#fff1a1',gold,'#c57928'))
  path(c,'M-9 -213Q-2 -212 -2 -208Q-6 -208 -9 -213 M9 -213Q2 -212 2 -208Q6 -208 9 -213 M0 -218L2 -214 0 -211 -2 -214Z M-2 -204H2L0 -202Z',black)
  oval(c,0,-194,1.6,1.6,gold)
  path(c,'M-67 -174 Q0 -137 67 -174',null,p.limb,5)
  path(c,'M-67 -176 Q0 -139 67 -176',null,gold,1.3)
  for(let u=-64;u<65;u+=4){
    const v=-155.5-u*u*.00412
    line(c,[u-1,v-1.8,u+1.2,v+1.7],'#b0733f',1.4)
  }
  for(let i=-4;i<=4;i++){
    let u=i*13,v=-155-i*i*.073*10
    if(i%2===0){
      line(c,[u,v,u,v+9],red,2.3)
      poly(c,[u,v+6,u+3,v+16,u,v+19,u-3,v+15],red)
      oval(c,u,v+5,2.4,2.4,gold)
    }else{
      c.save();c.translate(u,v);c.rotate(i*.071)
      path(c,'M-2 -1H3L1 6H6L3 18L-1 16L1 10H-5Z','#ffefc4','#b66839',.8)
      c.restore()
    }
  }
  for(let j=0;j<90;j++){
    let u=(r()<.5?-1:1)*r(62,78)
    slash(c,r,u,r(-178,-68),r(-2,2),r(6,28),r(.3,2),alpha(r()<.72?black:bright,.23))
  }
  c.restore()
}

export function shrine(c,p,x,y,s=1){
  c.save()
  c.translate(x,y);c.scale(s,s)
  const ink=p.ink,side=p.rock[2]
  poly(c,[-22,0,-22,-7,-9,-13,-6,-38,7,-38,10,-14,21,-9,22,0],ink)
  poly(c,[6,-38,8,-19,18,-8,4,-12,2,-37],side)
  box(c,-18,-42,36,7,ink)
  box(c,-14,-65,28,24,ink)
  box(c,-10,-62,20,17,'#ffbe56')
  box(c,-1,-63,2,20,ink)
  box(c,-12,-56,23,2,ink)
  path(c,'M-28 -62 Q-11 -69 0 -83 Q11 -69 28 -62Z',ink)
  path(c,'M0 -83 L28 -62 L6 -66Z',side)
  oval(c,0,-86,5,8,ink)
  halo(c,0,-54,66,63,'#ff7624',.7,'screen')
  halo(c,0,-54,24,21,'#ffe578',.91,'screen')
  c.restore()
}

export function grass(c,r,x,y,h,sun,p,n=12){
  for(let j=0;j<n;j++){
    let dx=r(-.71,1.12)*h,dy=-r(.31,1.16)*h
    let k=clamp(floor(sun+r(-1.16,1.02)),0,3), q=x+r(-h*.4,h*.4)
    let col=k===0&&sun<.7?p.black:p.grass[k]
    let w=r(.025,.09)*h
    poly(c,[q,y,q+dx*.38,y+dy*.63,q+dx,y+dy,q+dx*.49+w,y+dy*.57,q+w,y],col)
  }
}

function flower(c,r,p,x,y,h){
  let col=r()<.15?p.petal2:p.petal
  let dx=r(-.4,.64)*h
  line(c,[x,y,x+dx*.31,y-h*.5,x+dx,y-h],p.grass[1],.95)
  for(let i=0;i<5;i++){
    let vx=x+dx+r(-3,4),vy=y-h+r(-3,2)
    slash(c,r,vx,vy,r(-5,5),r(-7,0),r(1,3),col)
  }
  oval(c,x+dx,y-h-3,1.2,1,'#ffe684')
}

// Moss slips down the cracks in the rock. Small leaves pick up light
// from the turf above, grading into the color of the cliff below.
function creepers(c,r,p,x,y,h){
  for(let i=0;i<6;i++){
    let u=x+r(-22,22),v=y+8
    const len=i?h*r(.17,.83):h
    const slope=r(-.24,.17)
    for(let j=0;j<len;j+=6){
      const a=u+sin(.089*j+i)*2+slope*6,b=v+6
      line(c,[u,v,a,b],p.ink,1.6)
      if(r()<.77){
        const sign=r()>.5?1:-1,w=sign*r(3.6,9)*(1-j/(len*2)),d=r(4,11)
        const leaf=tint(p.grass[1],r()<.42?p.leaves[3]:p.grass[2],r(.12,.72))
        const tone=tint(leaf,p.ink,r(.06,.53)+j/len*.41)
        poly(c,[a,b,a+w*.74,b+1,a+w,b+d,a+w*.13,b+d*.69],tone)
        if(r()<.48)line(c,[a,b,a+w*.74,b+1],alpha(p.grass[3],.6-j*.004),.97)
      }
      u=a;v=b
    }
  }
}

export function* ledge(c,r,p,platform){
  const {x,end,y}=platform
  let seed=r(7,200)
  let ground=u=>y+3*noise(u/17)+noise(u/4)*1.7+2
  let top=[]
  for(let u=x;u<=end;u+=2)top.push(u,ground(u))
  let outline=[...top]
  for(let i=5;i<525;i+=4)outline.push(end+noise(seed+i/39)*13-i*.15+crag(seed+i/17)*7,y+i)
  for(let i=520;i>1;i-=4)outline.push(x+noise(seed+i/31)*13+i*.14+crag(seed+i/15)*8,y+i)
  c.save()
  poly(c,outline,grad(c,0,y,0,y+243,p.rock[1],p.rock[0],p.black))
  c.clip()
  const fissure=random(713+floor(seed*521)),wear=random(44181+floor(seed*7))
  // Fractured shale. Each block has a lighter top facet and weathering.
  for(let j=0;j<5;j++){
    yield
    for(let u=x+r(-8,8)+j*8;u<end-j*8;){
      let w=min(end-u+8,r(30,126)),h=r(40,124),v=ground(u)+j*48+r(0,8)
      const a=r(.11,.38)*w,b=r(.07,.3)*w
      let k=r(0,1),col=tint(p.rock[0],p.rock[2],k*.67)
      v+=j?noise(u/83+j*10)*27:0
      const tip=fissure(.15,.87),lip=fissure(.055,.29),slant=fissure(-.33,.35),dx=fissure(-12,5)
      poly(c,[u,v+9,u+w*.59,v,u+w,v+4,u+w-b,v+h*.61,u+w*.51,v+h,u-a*.6,v+h*.84],grad(c,0,v,0,v+h,col,p.ink,p.black))
      poly(c,[u,v+9,u+w*tip,v+dx,u+w,v+4,u+w*tip,v+h*lip,u+a*.37,v+h*fissure(.15,.54)],alpha(p.rock[2],k*.52))
      poly(c,[u+w*tip,v+h*lip,u+w,v+6,u+w-b,v+h*.57,u+w*(tip+slant),v+h*.9],alpha(p.black,r(.26,.78)))
      for(let l=0;l<30;l++){
        let tx=u+r(0,w),ty=v+r(6,h*.72)
        let tone=l%3?p.black:p.rock[2]
        slash(c,r,tx,ty,r(-12,9)+slant*39,r(3,39),r(1,9),alpha(tone,r(.06,.33)))
      }
      // Jagged slivers catch the grazing light. Break the horizontal courses
      // with darker mineral seams that run across adjoining blocks.
      const stone=tint(p.rock[2],p.rock[3],wear(.05,.68))
      for(let l=0;l<8;l++){
        const f=wear(.05,.95),d=wear(4,31)
        const off=f<tip?mix(9,dx,f/tip):mix(dx,4,(f-tip)/(1-tip))
        slash(c,wear,u+f*w,v+off,d,wear(-5,3),wear(.7,4),alpha(stone,wear(.09,.55)))
      }
      if(wear()>.46){
        const m=u+w*tip,n=v+h*lip
        poly(c,[m-7,n,m+3,n-8,m+11,n+h*.18,m+4,n+h*.31,m+slant*29,n+h*.6],alpha(p.black,.64))
        slash(c,wear,m-7,n,8,h*.31,3,alpha(stone,.37))
      }
      u+=max(12,w-r(2,13))
    }
  }
  yield
  for(let u=x+19;u<end;u+=wear(56,171)){
    const k=wear(1,237),lean=wear(-.26,.23)
    for(let h=0;h<258;h+=13){
      const a=u+noise(k+h/39)*15+lean*h,b=u+noise(k+(h+13)/39)*15+lean*(h+13)
      const gap=3+noise(k+h/61)*11
      poly(c,[a,y+h,b,y+h+14,b+gap,y+h+13,a+gap+4,y+h],alpha(p.black,wear(.52,.94)))
      slash(c,wear,a-1,y+h,b-a,16,wear(1,6),alpha(p.rock[2],wear(.08,.29)))
    }
  }
  box(c,x-30,y,end-x+60,115,grad(c,0,y,0,y+115,p.black,alpha(p.ink,.62),p.black+'00'))
  box(c,x-30,y+115,end-x+60,300,grad(c,0,y+115,0,y+392,p.black+'00',alpha(p.black,.78),p.black))
  c.restore()
  for(let u=x+wear(15,75);u<end-9;u+=wear(84,237)){
    yield
    creepers(c,wear,p,u,ground(u),wear(32,148))
  }
  for(let u=x;u<end;u+=3){
    if((u-x)%36===0)yield
    let light=1.42+.9*noise(u/83+seed),v=ground(u)
    let k=clamp(floor(light+r(-.5,1)),0,3)
    brush(c,r,u,v+r(2,21),r(4,21),r(2,11),p.grass[0],r(-5,4))
    brush(c,r,u,v+r(0,8),r(6,22),r(2,9),p.grass[k],r(-3,2))
    if(r()<.044)vine(c,r,p,u,v+6,r(24,148),true)
    if(r()<.69)grass(c,r,u,v+3,r(3,13)+max(0,noise(u/56))*22,light+.4,p,7)
    for(let j=0;j<6;j++){
      let tone=r()<.29?p.leaves[3]:p.grass[clamp(k+(r()<.59?1:0),0,3)]
      brush(c,r,u+r(-8,7),v+r(-1,14),r(.5,6),r(.32,2.3),tone,r(-3,1))
    }
    if(r()<.075){
      for(let n=0;n<r(4,11);n++)flower(c,r,p,u+r(-21,16),v+2,r(11,42))
    }
  }
  for(let i=0;i<120;i++){
    let u=r(x,end),v=ground(u)
    brush(c,r,u,v+r(-4,6),r(1,9),r(.5,2),alpha(p.grass[3],r(.2,.86)),r(-2,1))
  }
  yield
  for(let u=x;u<end;u+=wear(24,68)){
    const size=wear(9,38),w=wear(5,19)
    for(let i=0;i<16;i++){
      let f=wear(-1,1),a=u+w*f,v=ground(a)+wear(7,13)+size*(1-abs(f))*wear(.1,.75)
      brush(c,wear,a,v,wear(2,9),wear(1,4),alpha(i%4?p.grass[0]:p.grass[1],wear(.54,1)),wear(-2,3))
    }
  }
  // A narrow sunlit lip indicates the exact jumpable width of the stone.
  for(let u=x;u<end;u+=wear(3,9)){
    const v=ground(u)
    slash(c,wear,u,v,wear(5,18),wear(-4,2),wear(1,3.3),alpha(p.grass[3],wear(.29,.78)))
  }
}

function silverGrass(c,p,r,x,y){
  const amber=tint(p.ink,p.grass[2],.33)
  for(let i=0;i<13;i++){
    const h=r(52,142),w=r(6,99),u=x+r(-54,49)
    const col=i%3?p.black:p.ink
    const point=f=>[u-w*f*f,y-h*(f+.2*sin(f*3))]
    const stem=[]
    for(let a=0;a<=1;a+=.0625)stem.push(...point(a))
    line(c,stem,col,2.2)
    const tone=i%4?col:amber
    for(let j=0;j<12;j++){
      const a=.76+j*.02,[px,py]=point(a)
      const dx=-r(.08,.22)*w-6,dy=r(-14,1)*(1.36-a)
      slash(c,r,px,py,dx,dy,3.6,tone)
      slash(c,r,px,py,dx,r(3,10),3.3,col)
      if(i%4===0)slash(c,r,px,py-3,dx,dy-1,1.2,alpha(p.grass[3],r(.1,.38)))
    }
  }
}

// Fronds and reeds pass quickly across the bottom of the lens.
export function* understory(c,r,p,x){
  for(let j=0;j<76;j++){
    if(j%14===0)yield
    let u=r(-423,423),y=685+68*sin(u/232)**2
    grass(c,r,x+u,y,r(18,92),-.6,p,11)
    brush(c,r,x+u,y+66,78,107,p.black)
    if(j%3===0){
      let dx=r(-75,95),h=r(42,123)
      let ink=j%2?p.black:tint(p.black,p.ink,.71)
      for(let k=0;k<17;k++){
        let t=k/17,ox=x+u+dx*t*t,oy=y-h*t,sz=(1-t)*35+3
        line(c,[ox,oy,x+u+dx*(t+.06)**2,oy-h*.06],ink,2)
        for(let s of [-1,1])slash(c,r,ox,oy,s*sz*r(.64,1.22)+dx*.09,-sz*r(.12,.72),r(3,11)*(1-t*.77),ink)
      }
    }
  }
  const reeds=random(57+x*13)
  for(let side of [-1,1]){
    yield
    silverGrass(c,p,reeds,x+side*reeds(160,298),reeds(741,774))
  }
}
