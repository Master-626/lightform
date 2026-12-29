import {TAU,sin,cos,abs,sqrt,max,min,floor,clamp,mix,random,crag,noise,mod,tint,alpha,grad,box,oval,halo,brush,slash,line,poly,path,plate} from './paint.js'

// Build the sky like a watercolor wash, alternating banks of pigment and dry scumbles.
function clouds(c,r,p,x,y,w,h,cold,light,opacity) {
  const key=r(10,600), rise=r(-.12,.09)
  const edge=t=>{
    let envelope=(1-t*t)
    return y+rise*t*w-h*envelope*(.6+crag(key+t*3)*.55)
  }
  c.save()
  c.globalAlpha=opacity
  let ridge=[]
  for(let t=-1;t<=1;t+=.006)ridge.push(x+w*t,edge(t))
  ridge.push(x+w,y+rise*w,x,y+h*.39,x-w,y-rise*w)
  poly(c,ridge,grad(c,x,y-h,x,y+h*.32,alpha(light,.87),alpha(cold,.48),cold+'00'))
  for(let i=0;i<270;i++){
    const t=r(-1,1), u=x+w*t,v=edge(t), f=h*(1-t*t)
    const px=r(.012,.2)*w
    brush(c,r,u,v+r(-.12,.32)*f,px,r(1,6),alpha(light,r(.03,.38)),rise*px+r(-3,3))
    if(i%3===0)slash(c,r,u,v+r(.24,1.04)*f,w*r(.02,.29),r(-3,4),r(1,10),alpha(cold,r(.035,.22)))
  }
  c.restore()
}

// Irregular, overlapping washes inside the moon. Keep the stream local so
// changing the amount of pigment never moves a summit or a temple.
function moonWash(c,p,x,y,radius){
  const r=random(80313)
  c.save()
  c.translate(x,y)
  c.scale(radius,radius)
  c.beginPath()
  c.arc(0,0,.991,0,TAU)
  c.clip()
  for(const [u,v,w,h] of [[-.73,-.36,.37,.31],[-.38,-.56,.32,.24],[-.46,-.04,.26,.23],[-.73,.23,.37,.24],[.12,-.45,.23,.28],[.43,-.26,.24,.23],[.74,-.04,.17,.13],[.36,.29,.22,.12]]){
    for(let i=0;i<52;i++){
      const a=r(0,TAU),d=r(.16,1.14)
      brush(c,r,u+w*d*cos(a),v+h*d*sin(a),r(.036,.19),r(.02,.13),alpha('#3b69ad',r(.008,.065)),r(-.04,.05))
    }
  }
  for(let i=0;i<43;i++){
    const a=r(0,TAU),d=sqrt(r()),s=r(.01,.065)
    oval(c,d*cos(a),d*sin(a),s,s,'#6587b21a')
    oval(c,d*cos(a),d*sin(a)+.009,s*.94,s*.88,'#f8fbff68')
  }
  c.restore()
}

function* paintSky(c,r,p,level,sun){
  const [sx,sy,radius]=sun
  box(c,-320,-146,2080,1100,grad(c,0,-90,0,628,...p.sky))
  if(level===1){
    for(let i=0;i<510;i++){
      let x=r(-160,1500),y=r(-80,316)
      oval(c,x,y,r(.16,1.15),.68,alpha(p.sun,r(.25,.95)))
      if(i%17===0)halo(c,x,y,7,7,p.foam,.33,'screen')
    }
  }
  for(let i=0;i<29;i++){
    const y=r(-10,450), x=r(-250,1550)
    yield
    clouds(c,r,p,x,y,r(124,550),r(14,72),p.cloud[0],p.cloud[1],r(.15,.64))
  }
  const night=level===1
  const haze=random(6002)
  for(let i=0;i<105;i++){
    const a=haze(0,TAU),len=haze(1.2,3.75)*radius
    slash(c,haze,sx,sy,cos(a)*len,sin(a)*len,haze(2,32),alpha(p.sun,haze(.015,.088)))
  }
  if(night){
    for(let i=0;i<37;i++){
      const u=haze(120,1370),v=haze(0,217),s=haze(1,4)
      halo(c,u,v,s*3,s*3,p.beam,.42,'screen')
      slash(c,haze,u,v-s,0,2*s,1.2,p.sun)
      slash(c,haze,u-s*.7,v,1.4*s,0,1,p.sun)
    }
  }
  halo(c,sx,sy,radius*4.8,radius*4,p.beam,.41,'screen')
  halo(c,sx,sy,radius*2.3,radius*2.3,p.sun,.32,'screen')
  const rim=c.createRadialGradient(sx,sy,radius*.98,sx,sy,radius*1.62)
  rim.addColorStop(0,alpha(p.sun,.74))
  rim.addColorStop(.16,alpha(p.beam,.39))
  rim.addColorStop(.55,alpha(p.beam,.12))
  rim.addColorStop(1,p.beam+'00')
  oval(c,sx,sy,radius*1.62,radius*1.62,rim)
  oval(c,sx,sy,radius,radius,grad(c,sx,sy-radius,sx,sy+radius,p.sun,night?'#d5edff':'#fffde2',night?'#f7cbdc':'#ffe598'))
  if(night)moonWash(c,p,sx,sy,radius)
  yield
  for(let i=0;i<960;i++){
    if(i%240===0)yield
    const a=r(0,TAU),d=sqrt(r())*radius*.987
    brush(c,r,sx+cos(a)*d,sy+sin(a)*d,r(1,6),r(.3,3),alpha(p.beam,r(0,level===1?.115:.048)))
  }
  for(let i=0;i<16;i++){
    const x=r(0,1440), y=r(sy-35,sy+189)
    yield
    clouds(c,r,p,x,y,r(110,390),r(5,29),p.cloud[0],p.cloud[1],r(.2,.75))
  }
  for(let i=0;i<560;i++){
    const x=r(-100,1500),y=r(32,441)
    let d=r(13,219)
    slash(c,r,x,y,d,noise(y/32)*d*.056,r(.35,3),alpha(r()<.6?p.mist:p.sun,r(.02,.34)))
  }
  // A low bank of long, broken cloud streaks cuts across the lower limb.
  for(let j=0;j<4;j++){
    const x=sx+haze(-105,63),y=sy+radius*[.44,.52,.77,.94][j]
    for(let i=0;i<44;i++){
      const d=haze(-1,1)
      slash(c,haze,x+169*d-70,y+d*3+haze(-4,3),haze(60,248),haze(-6,3),haze(.4,4),
        alpha(i%4?p.sun:p.cloud[0],haze(.038,.16)*(1-d*d)))
    }
  }
}

// Brushy fans of needles along the branches of a wind-bent pine.
export function pine(c,r,x,y,size,color,warm,dir=1){
  c.save()
  c.translate(x,y)
  c.scale(size*.0063*dir,size*.01)
  let dx=r(-15,15)
  if(size>38){
    path(c,`M-6 3 Q8 -17 0 -35 Q${dx-7} -59 ${dx} -74 L${dx+7} -98 Q${dx-1} -63 4 -39 Q13 -20 5 3Z`,color)
  }else line(c,[0,0,dx,-99],color,5)
  for(let i=0;i<8;i++){
    const a=i/8,sign=i%2?-1:1,pos=dx*(a+.15)
    const py=-34-a*64,px=pos+(1-a*.7)*sign*r(16,45)
    line(c,[pos,py+9,px,py-2],color,2.5)
    brush(c,r,px,py-4,28-a*12,9,color,r(-5,5))
    for(let m=0;m<(size<24?3:12);m++){
      const tx=r(-1,1)
      let vx=px+(24-a*10)*tx,vy=py-6+r(-7,3)+tx*tx*8
      brush(c,r,vx,vy,r(5,11),r(3,8),m===0&&warm?warm:color)
    }
  }
  brush(c,r,dx+6,-97,15,8,color)
  if(warm)brush(c,r,dx+8,-102,13,4,warm)
  c.restore()
}

function* mountain(c,r,p,level,band,width,base,amp,freq){
  const col=p.hills[band],mist=band>1?p.air:p.mist,k=r(1,800)
  const height=x=>{
    const wave=crag(k+x/freq)
    let top=base+amp*(wave*.61+noise(k+x/freq*.54)*.45)
    if(band<2)top=max(top,130+133*Math.exp(-(((x-802)/174)**2)))
    if(band>=2)top+=91*Math.exp(-(((x-837)/345)**2))
    return top
  }
  const list=[]
  for(let x=-200;x<width+210;x+=1.8)list.push(x,height(x))
  list.push(width+220,945,-200,945)
  poly(c,list,grad(c,0,base-amp*.6,0,base+amp+85,col,tint(col,mist,.26),tint(col,mist,.79)))
  // Shattered faces, vertical washes and small broken highlights on ridgelines.
  let batch=0
  for(let x=-170;x<width+185;x+=r(2,6)){
    if(batch++%36===0)yield
    const y=height(x)+1, fall=r(20,130)
    let light=height(x-7)>y
    let ink=light?p.mist:p.roof
    let tilt=noise((x+k)/63)*fall*.47
    slash(c,r,x,y,tilt,fall,r(2,19),alpha(ink,r(.035,.12)))
    for(let j=0;j<4;j++){
      let a=r(0,1)
      brush(c,r,x+tilt*a,y+a*fall,r(1,9),r(2,10),alpha(ink,r(.035,.1)),r(-7,3))
    }
    if(band>0&&r()<.46){
      const h=(band+.45)*r(3,9)
      let tree=tint(col,mist,clamp((y-base+amp*.6)/(amp*2+85))*.44)
      if(h>19&&r()<.35)pine(c,r,x,y+3,h,tree)
      else poly(c,[x-h*.21,y+5,x,y-h,x+h*.17,y+3],tree)
    }
  }
  for(let i=0;i<width/54;i++){
    if(i%16===0)yield
    let x=r(-150,width+150),y=r(base+2,base+amp*.95+60)
    halo(c,x,y,r(132,400),r(8,40),mist,r(.1,.35))
    for(let j=0;j<16;j++){
      brush(c,r,x+r(-111,111),y+r(-16,16),r(15,143),r(.4,6),alpha(mist,r(.04,.16)),r(-4,3))
    }
  }
}

function pagoda(c,r,p,x,y,scale,tiers=5){
  const dark=p.roof,wall=p.tower, edge=tint(p.tower,p.mist,.63)
  c.save()
  c.translate(x,y);c.scale(scale,scale)
  box(c,-49,-9,98,10,dark)
  box(c,-40,-15,80,8,wall)
  for(let i=0;i<tiers;i++){
    let w=62-i*6, b=-i*28-9,h=b-23
    box(c,-w*.53,h,w*1.06,24,dark)
    box(c,-w*.5,h,w*.9,20,wall)
    for(let j=-4;j<=4;j++){
      let a=j*w/10
      box(c,a-2,h+5,3.2,9,r()<.53?edge:'#ffe381')
      if((j+i)%3===0)halo(c,a,h+10,12,10,'#ff9133',p.id==='moon'?.88:.5,'screen')
      box(c,a-3,h+4,.9,14,dark)
      line(c,[a*1.54,b,a*1.54,b-10],dark,1.4)
    }
    box(c,-.71*w,b-1,w*1.42,3,dark)
    box(c,-.71*w,b-10,w*1.42,1.8,dark)
    box(c,-.7*w,b-6,w*1.4,.84,dark)
    for(let s of [-1,1]){
      c.save();c.scale(s,1);c.translate(0,h)
      const tip=i===tiers-1?-26:-18
      // Swept eaves and hanging corner bells
      path(c,`M-.5 ${tip} L${w*.25} ${tip+5} Q${w*.82} 3 ${w} -9 Q${w*.95} 3 ${w*.61} 5 L-.5 5Z`,dark)
      path(c,`M0 ${tip} Q${w*.75} 4 ${w} -9 Q${w*.81} 1 0 0Z`,wall)
      path(c,`M0 ${tip} Q${w*.8} 4 ${w} -9`,null,edge,.86)
      for(let n=0;n<13;n++)line(c,[n*w*.05,-5,n*w*.061,4],alpha(dark,.69),.8)
      line(c,[w*.88,-1,w*.88,5],dark,.76)
      oval(c,w*.88,5.5,1.42,1.4,dark)
      line(c,[w*.99,-8,w*1.027,-13],dark,1.6)
      c.restore()
    }
  }
  const b=-tiers*28-29
  poly(c,[-3,b+10,0,b-38,3,b+10],dark)
  for(let i=0;i<8;i++)oval(c,0,b-i*3,5-i*.35,1.16,dark)
  oval(c,0,b-29,2.2,3.2,wall)
  c.restore()
}

function viaduct(c,r,x,y,w,h,p,col){
  c.save()
  c.translate(x,y)
  const count=Math.round(w/81), d=w/count
  c.beginPath()
  c.moveTo(0,h)
  for(let i=0;i<count;i++){
    let u=i*d
    c.lineTo(u+6,h)
    c.lineTo(u+6,63)
    c.bezierCurveTo(u+9,6,u+d-10,7,u+d-6,63)
    c.lineTo(u+d-6,h)
  }
  c.lineTo(w,h);c.lineTo(w,0);c.lineTo(0,0)
  c.fillStyle=grad(c,0,0,0,h,col,alpha(p.air,.3))
  c.fill()
  box(c,0,-3,w,6,col)
  box(c,0,-9,w,1.8,col)
  for(let i=0;i<w;i+=9)box(c,i,-11,1.8,10,col)
  for(let i=0;i<w;i+=d){
    box(c,i-2,-22,4,21,col)
    box(c,i-5,-21,10,2,col)
    box(c,i-1,-19,2,3,p.sun)
    for(let j=0;j<17;j++){
      let u=i+r(-13,15)
      slash(c,r,u,4,r(-3,3),r(6,49),r(.8,3.5),alpha(col,.55))
    }
  }
  c.restore()
}

function* spire(c,r,p,x,y,w,h,col,lit){
  let base=y+h,left=x-w*.49,right=x+w*.51
  let key=r(1,400)
  const top=u=>y+crag(u/40+key)*w*.052+(abs(u-x)/w)**4*w*.95
  let outline=[left-w*.43,base]
  for(let t=1;t>0;t-=.008){
    outline.push(left+crag(key+t*5)*w*.085-w*.36*t*t,mix(top(left),base,t))
  }
  for(let i=left;i<right;i+=2)outline.push(i,top(i))
  for(let t=0;t<=1;t+=.008){
    outline.push(right+crag(key-t*4)*w*.09+w*.6*t*t,mix(top(right),base,t))
  }
  outline.push(right+w*.63,base)
  const bright=tint(col,lit,.38)
  poly(c,outline,grad(c,0,y,0,base,col,[.38,tint(col,p.hills[3],.58)],tint(p.hills[3],p.air,.48)))
  let batch=0
  for(let u=left;u<right;u+=r(1.5,4)){
    if(batch++%22===0)yield
    const v=top(u), a=(u-x)/w, size=r(.12,.8)*h
    let dir=noise(u/28)*21+a*25
    let color=noise(u/16)+a*.65<0?bright:p.roof
    slash(c,r,u,v,dir,size,r(2,24),alpha(color,r(.12,.4)))
    for(let i=0;i<7;i++){
      let d=r()
      brush(c,r,u+d*dir+r(-8,8),v+size*d,r(2,13),r(3,13),alpha(color,r(.05,.18)),r(-6,7))
    }
    if(r()<.32)pine(c,r,u,v+3,r(9,27),col,bright)
  }
  for(let t=0;t<.95;t+=r(.018,.085)){
    let u=left+crag(key+t*5)*w*.085-w*.36*t*t,v=mix(top(left),base,t)
    for(let j=0;j<8;j++){
      brush(c,r,u+r(-10,17),v+r(0,15),r(4,19),r(2,11),alpha(col,r(.38,.8)),r(-7,7))
    }
    if(r()<.47)pine(c,r,u,v+5,r(14,43),col,bright,-1)
  }
}

function* templeLayer(c,r,p,level,width,falls){
  const centers=[[953,347,1],[697,382,.87],[1031,318,1.12]]
  let [x,y,s]=centers[level]
  const rock=tint(p.tower,p.hills[2],.65)
  function* peak(x,y,scale,flip){
    c.save()
    c.translate(x,y);c.scale(scale*flip,scale)
    yield* spire(c,r,p,324,57,185,478,rock,p.air)
    viaduct(c,r,22,90,304,269,p,rock)
    pagoda(c,r,p,308,51,.56,3)
    pagoda(c,r,p,357,47,.28,2)
    yield* spire(c,r,p,0,-2,190,473,rock,p.mist)
    yield
    pagoda(c,r,p,68,-6,.47,2)
    pagoda(c,r,p,-49,-4,.53,3)
    pagoda(c,r,p,2,-7,.83,5)
    box(c,-79,-8,168,9,rock)
    for(let j=0;j<24;j++){
      if(j%8===0)yield
      let u=r(-92,90)
      let size=r(12,36)+abs(u)*r(.05,.27)
      pine(c,r,u,7,size,rock,tint(rock,p.mist,.32),Math.sign(u)||1)
    }
    for(let j=0;j<3;j++) {
      let xx=-57+j*13,yy=8+r(-3,4)
      falls.push({x:x+xx*scale*flip,y:y+yy*scale,w:r(3,12)*scale*[.65,1.34,.42][j],h:[259,354,195][j]*scale,bend:flip*[-9,1,6][j]})
      brush(c,r,xx,yy,14,4,tint(p.air,p.mist,.49))
    }
    c.restore()
  }
  yield* peak(x,y,s,1)
  if(width>x+450)yield* peak(x+909,y+22,.79,-1)
  yield* spire(c,r,p,151,337,270,479,p.hills[3],p.mist)
  pagoda(c,r,p,198,327,.61,3)
  box(c,-210,263,width+470,458,grad(c,0,263,0,610,p.mist+'00',alpha(p.mist,.2),alpha(p.air,.82)))
  halo(c,x-163,y+46,251,214,p.mist,.39,'screen')
  for(let i=0;i<58;i++)halo(c,r(-168,width+146),r(424,675),r(60,391),r(4,39),p.air,r(.16,.63))
}

function birds(c,t,p,x,y){
  for(let i=0;i<9;i++){
    let xx=x+noise(i*8)*96+sin(t*.2+i*.2)*48, yy=y+i*4+noise(i+2)*12+cos(t*.55+i)*5
    let s=2.2+i*.53,h=sin(i*18+t*4.6)*s*.65
    poly(c,[xx-s,yy-h,xx-s*.45,yy-1-h*.7,xx,yy,xx+s*.4,yy-1-h*.72,xx+s,yy-h,xx,yy+1.8],alpha(p.roof,.86))
  }
}

// A separate distance plane for lanterns rising out of the moonlit valley.
function skyLanterns(c,t,W,dx,dy,seed){
  const r=random(seed+239)
  // A nearby group lifts off in succession from the small shrine. It
  // separates from the much slower, distant procession as the camera pans.
  const near=[[286,.39,.62],[323,.56,.52],[411,.44,.91],[454,.20,.36],[501,.47,.43],[550,.32,1.22],[569,.05,.56]]
  for(let i=-near.length;i<52;i++){
    const source=near[-i-1]
    const size=source?source[2]:r(.21,1)**2
    const age=mod((source?source[1]:r())+t*(.015+.009*size),1)
    const x=(source?source[0]+dx+age*38:mod(r(0,2030)+dx+t*6,2030)-160)+sin(t*.52+i)*6
    if(x < -35||x > W+35)continue
    const y=533-age*503+dy
    c.save()
    c.globalAlpha=clamp(4*age)*clamp(6-6*age)*min(1,.51+.45*size)
    c.translate(x,y);c.rotate(.12*cos(t+i)+.08);c.scale(size,size)
    halo(c,0,0,37,35,'#ff6946',.78,'screen')
    if(size>.31){
      path(c,'M-7 -9 Q-1 -12 7 -9 Q9 3 4 9 L-4 9 Q-8 4 -7 -9',grad(c,0,-10,0,8,'#a81944','#ff4b28','#ffd072','#fffbc1'),'#ff7e4785',.7)
      path(c,'M-4 -9Q-1 -10 4 -9L2 9H-2Z','#ffd47348')
      oval(c,0,9,4.3,1.12,'#751e34')
    }
    halo(c,0,5,10,10,'#ffc85b',.85,'screen')
    oval(c,0,6,1.7,2.7,'#fffdd5')
    c.restore()
  }
}

// Distant cranes take the same wind at slightly different heights.
function cranes(c,t,W,dx,dy,p,pair=false){
  // Let two silhouetted birds circle the light in the opening vista.
  const lead=pair?dx+788+sin(t*.26)*58:mod(815+dx+32*t,2180)-120
  const flight=pair?[[0,0,.83],[-62,19,.59]]:[[0,0,1],[-89,21,.83],[-188,9,.95],[-242,36,.62],[-358,67,.64]]
  for(let [i,[x,y,s]] of flight.entries()){
    const u=lead+x
    if(u < -65||u > W+60)continue
    const h=sin(t*2.9+i*1.86),v=(pair?200:152)+y+dy+6*cos(t+i)
    c.save()
    c.translate(u,v);c.scale(s,s);c.globalAlpha=.86
    const ink=tint(p.roof,p.mist,pair?.095:.18)
    for(let sign of [-1,1]){
      c.save()
      c.transform(1,0,sign*.47,.26+h*.82+sign*.14,0,0)
      path(c,'M-5 1 Q-9 -13 -27 -29 L-18 -26 -22 -31 -14 -25 Q-5 -23 0 -12 L4 0Z',ink)
      path(c,'M-4 0 L-13 -12 L-10 -12 L-14 -17 L-11 -17 L-14 -22 Q-5 -23 0 -12 L4 0Z',pair?tint(ink,p.mist,sign===1?.42:.13):sign===1?p.sun:p.cloud[1])
      c.restore()
    }
    line(c,[-28,4,-8,1,0,0,9,-1,15,-6,21,-6,29,-5],ink,1.2)
    line(c,[-23,6,-7,1,8,-1,15,-5,21,-6],ink,1.8)
    path(c,'M-14 2 Q-9 -5 8 -1 Q2 5 -14 2Z',pair?ink:p.sun)
    oval(c,21,-6,2.8,1.55,ink)
    oval(c,21,-7,1.85,.97,'#c43526')
    c.restore()
  }
}
function waterfall(c,t,p,f){
  const {x,y,w,h,bend}=f
  if(w>5){
    halo(c,x,y+9,w*3.1,33,p.foam,.27,'screen')
    for(let i=0;i<12;i++){
      const a=mod(i*.329+t*.51,1),k=sin(x+i*19)
      const radius=(2+a*4)*sin(Math.PI*a)
      oval(c,x+w*.5+k*(w+15*a),y+h*(.31+a*.32)+9*k,radius*2.4,radius*2,alpha(p.foam,.12*(1-a)))
    }
  }
  const stream=(u,v)=>x+w*u+bend*v+sin(5*v+x)*v*3
  const wash=grad(c,x,y,x,y+h,alpha(p.foam,.65),alpha(p.air,.21),p.air+'00')
  poly(c,[x,y,x+w,y,stream(1.16,.36),y+h*.36,stream(1.96,1),y+h,stream(-.72,1),y+h,stream(-.17,.35),y+h*.35],wash)
  halo(c,x,y+h*.5,w*4,99,p.foam,.13,'screen')
  for(let j=0;j<5;j++){
    const u=.04+j*.21,d=.32+.18*sin(j+3*x)+.08*sin(t*2+j)
    poly(c,[x+u*w,y-1,x+u*w+1.12,y,stream(u,d),y+h*d],alpha(p.foam,.49))
  }
  for(let j=0;j<9;j++){
    const u=mod(j*.217+t*.49+sin(x),1),d=u*u,k=sin(j*26)*.56+.48
    line(c,[stream(k,d),y+d*h,stream(k,d+.04),y+d*h+6+24*d],alpha(p.foam,.71*(1-u)),1.18)
  }
  halo(c,stream(.5,.55),y+h*.55,48,23,p.foam,.12,'screen')
}

export function* landscape(p,level,seed,length,scale,layers){
  const r=random(seed),sun=[[808,200,98],[694,168,108],[738,229,140]][level],falls=[]
  function* layer(speed,y,detail,paint){
    let w=1550+length*speed
    let sheet=yield* plate(-198,y,w+216,785-y,detail*scale,c=>paint(c,w))
    layers.push({speed,sheet})
  }
  yield* layer(0,-120,.75,c=>paintSky(c,r,p,level,sun))
  yield* layer(.062,100,.72,function*(c,w){
    yield* mountain(c,r,p,level,0,w,299,127,113)
    yield* mountain(c,r,p,level,1,w,370,154,139)
  })
  yield* layer(.128,91,.81,(c,w)=>mountain(c,r,p,level,2,w,387,112,95))
  yield* layer(.205,72,1,(c,w)=>templeLayer(c,r,p,level,w,falls))
  yield* layer(.345,147,.81,function*(c,w){
    yield* mountain(c,r,p,level,3,w,479,88,147)
    for(let x=168;x<w+300;x+=r(965,1320)){
      yield* spire(c,r,p,x,334,272,583,p.hills[3],p.mist)
      for(let j=0;j<16;j++){
        if(j%6===0)yield
        pine(c,r,x+r(-133,116),368,r(34,129),p.hills[3],tint(p.air,p.hills[3],.54),r()<.5?-1:1)
      }
    }
    box(c,-200,415,w+460,430,grad(c,0,415,0,771,p.air+'00',alpha(p.air,.77),p.lake))
  })
  yield* layer(.56,238,.77,function*(c,w){
    for(let x=66;x<w+200;x+=r(1112,1282)){
      let y=r(445,623)
      yield* spire(c,r,p,x,y,310,487,p.hills[4],p.lake)
      for(let i=0;i<10;i++)pine(c,r,x+r(-138,137),y+24,r(22,99),p.hills[4],p.hills[3])
    }
    box(c,-190,470,w+400,420,grad(c,0,501,0,808,p.shade+'00',alpha(p.shade,.13),p.shade))
  })
  return {layers,draw(c,t,cam,cy,W,H){
    // Recompose the distant planes for short or very narrow viewports.
    const shift=(W-1280)*(W<1280?.565:.445)
    const lift=max(0,H-720)*.58
    let [x,y]=sun
    const zoom=max(1,H/720)
    x=x+shift
    y=y*zoom
    for(let [i,{speed,sheet}] of layers.entries()){
      if(i===0){
        c.save()
        c.translate(x,y);c.scale(zoom,zoom)
        sheet.draw(c,-sun[0],-sun[1])
        c.restore()
        continue
      }
      const dx=-cam*speed+shift*(1-speed*.76),dy=lift-(cy+lift)*speed
      sheet.draw(c,dx,dy)
      if(i===2){
        if(level===2)cranes(c,t,W,dx,dy,p)
        else if(W>880||H>720)birds(c,t,p,(level===0?683:729)+dx,237+dy)
        if(level===0&&(W>580||H>720))cranes(c,t,W,dx,dy-86*clamp((952-W)/165),p,true)
      }
      if(i===3){
        c.save();c.translate(dx,dy)
        falls.forEach(f=>waterfall(c,t,p,f))
        c.restore()
        if(level===1)skyLanterns(c,t,W,dx-.067*cam,dy,seed)
      }
      if(i===4||i===5){
        for(let j=0;j<7;j++){
          let u=((j*331+dx+t*8+8000)%2000)-300
          halo(c,u,452+(i-4)*140+sin(j*12+t*.19)*54+dy,267,23+j*4,p.air,.21,'screen')
        }
      }
    }
    c.save()
    c.globalCompositeOperation='screen'
    let rng=random(453616)
    for(let i=0;i<31;i++){
      let s=rng(-1.85,1.22)+sin(t*.19+i)*.04,w=rng(.012,.23)
      let len=rng(310,660),u=x+s*len,v=y+len
      let g
      // A perpendicular gradient feathers both sides of a shaft.
      g=grad(c,u-w*len/(1+s*s),v+s*w*len/(1+s*s),u+w*len/(1+s*s),v-s*w*len/(1+s*s),
        p.beam+'00',alpha(p.beam,rng(.031,.168)),p.beam+'00')
      poly(c,[x-14,y,x+14,y,u+len*w,v,u-len*w,v],g)
    }
    // Concentrate the light through gaps in the high canopy. Fanning the
    // shaft edges from one source avoids hard rectangular ends in the fog.
    if(c.createConicGradient){
      const g=c.createConicGradient(0,x,y)
      for(const [a,w,strength] of [[1.19,.16,.14],[1.47,.035,.12],[1.71,.039,.2],[1.91,.127,.27],[2.083,.033,.19],[2.24,.118,.12],[2.54,.036,.11]]){
        const u=a+.022*sin(a*20+t*.31)
        g.addColorStop((u-w)/TAU,p.beam+'00')
        g.addColorStop(u/TAU,alpha(p.beam,strength))
        g.addColorStop((u+w)/TAU,p.beam+'00')
      }
      box(c,0,y,W,H,g)
    }
    halo(c,x,y+75,366,290,p.beam,.18,'screen')
    c.restore()
  }}
}
