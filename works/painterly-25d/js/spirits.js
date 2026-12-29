import {TAU,cos,sin,abs,max,min,clamp,mod,alpha,oval,halo,poly,path,line,grad} from './paint.js'

// Tapered arcs double back to a fine point, like a loaded brush leaving the paper.
function sweep(c,r,angle,len,w,color){
  const outer=[],inner=[]
  for(let i=0;i<=40;i++){
    const f=i/40,a=angle+len*f
    const radius=r+sin(4*a)*.78+cos(13*a)*.36
    const spread=w*Math.pow(max(0,sin(Math.PI*f)),.62)*(.9+.1*cos(a*31))
    outer.push(cos(a)*(radius+spread),sin(a)*(radius+spread))
    inner.unshift(cos(a)*(radius-spread),sin(a)*(radius-spread))
  }
  poly(c,outer.concat(inner),color)
}
function glint(c,x,y,r,color){
  poly(c,[x,y-r*1.6,x+r*.29,y-r*.27,x+r,y,x+r*.28,y+r*.23,x,y+r*1.6,x-r*.23,y+r*.25,x-r,y,x-r*.28,y-r*.2],color)
}
export function crossing(c,x,y,t,p,progress){
  const breath=sin(2.65*t)
  c.save()
  c.translate(x,y-89)
  const gold='#ffb846',light='#fff9cd',radius=58+breath*1.8+progress*60
  halo(c,0,7,142,172,gold,.54+breath*.08,'screen')
  halo(c,0,74,111,24,p.sun,.65,'screen')
  for(let i=0;i<30;i++){
    const u=mod(t*(.20+.048*sin(i*9))+i*.617,1)
    const x=sin(i*19+u*1.1)*68,y=88-u*203
    const h=sin(Math.PI*u)
    if(i%4===0)glint(c,x,y,4*h,light)
    else oval(c,x,y,1.2*h,4*h,alpha(light,h))
  }
  // A sun seal at the center of the gate. The ember-shaped negative space stays open.
  c.translate(0,breath*3)
  c.scale(1+progress*.6,1+progress*.6)
  halo(c,0,0,106,112,'#a63127',.64)
  halo(c,0,0,79,79,'#fe6c16',.71)
  halo(c,0,0,47,47,gold,.5,'screen')
  // Fine outer filaments and sparks orbit in the opposite direction.
  for(let j=0;j<12;j++){
    const a=TAU*j/12-t*.14,d=j%3?2.2:5.3
    sweep(c,radius+9,a+.04,.39,.9,'#c0532a')
    sweep(c,radius+9,a+.04,.4,.68,light)
    const u=cos(a)*(radius+9),v=sin(a)*(radius+9)
    halo(c,u,v,d*3,d*3,'#ffab30',.7,'screen')
    glint(c,u,v,d,light)
  }
  for(let i=0;i<3;i++){
    const a=TAU*i/3+t*.49
    sweep(c,radius,a,1.98,4.3,'#cb4a13b8')
    sweep(c,radius,a,2,2.6,light)
    sweep(c,radius-6,a+.1,1.56,.77,light)
    sweep(c,radius+7,-a,1.12,.8,'#ffdd8a')
    glint(c,cos(a)*radius,sin(a)*radius,5.5,light)
  }
  for(let s of [-1,1]){
    glint(c,s*29,0,4.5,light)
    glint(c,0,s*39,3.7,light)
  }
  path(c,'M0 -31 C-4 -12 -22 -6 -18 9 Q-14 24 0 29 Q22 19 18 3 C16 -9 10 -5 8 -17 L5 -8 Q3 -23 0 -31Z',grad(c,0,-26,0,27,light,'#ff9418','#d62a0d'),light,2.6)
  path(c,'M0 -7 Q-17 12 0 23 Q13 14 0 -7Z',light)
  c.restore()
}

export function pulse(c,q){
  c.save()
  c.translate(q.x,q.y)
  const f=1-q.life/.48
  c.globalAlpha=(1-f)**1.5
  if(q.flat)c.scale(1,.32)
  let radius=16+Math.sqrt(f)*87
  halo(c,0,0,radius*1.2,radius,q.color,.64,'screen')
  for(let i=0;i<3;i++){
    let a=i*TAU/3+f*1.77
    sweep(c,radius,a,1.81,4*(1-f),q.color)
    sweep(c,radius*.82,a-.3,1.5,1.45,'#fff9ca')
    glint(c,radius*cos(a),radius*sin(a),4.5,'#ffffda')
  }
  c.restore()
}

// A dark flame with ink wisps flowing against the patrol direction.
export function spirit(c,x,y,t,p,drift){
  c.save()
  c.translate(x,y+sin(t*4)*4)
  c.scale(1+.04*cos(t*5),1+.08*sin(t*5))
  halo(c,0,1,53,53,'#8c1340',.68)
  for(let i=0;i<11;i++){
    const k=mod(t*.65+i*.439,1),px=sin(i*8+k*3)*17-drift*35*k
    oval(c,px,3-k*49,3*(1-k),4*(1-k),alpha(i%3?p.black:'#ff3a47',(1-k)*.86))
  }
  // Outline the union once so no seams appear between the moving wisps.
  const silhouette=new Path2D()
  for(let i=0;i<9;i++){
    const x=cos(i*4.2)*19,h=27+8*sin(i*6.63+t*4)
    const a=sin(t*3.2+i)*11-drift*13,b=cos(t*3+i)*8
    silhouette.moveTo(x-6,0)
    silhouette.quadraticCurveTo(x+b-11,-12,x+a,-h)
    silhouette.quadraticCurveTo(x+b-1,-15,x+7,6)
    silhouette.closePath()
  }
  silhouette.moveTo(23,2)
  silhouette.ellipse(0,2,23,22,0,0,TAU)
  c.lineJoin='round'
  path(c,silhouette,null,grad(c,0,-32,0,24,'#ffb071','#ff6056','#ff884fb5'),2.8)
  path(c,silhouette,p.black)
  oval(c,0,2,23,22,grad(c,0,-18,0,23,p.black,p.black,'#4e173e'))
  path(c,'M-20 4 Q-18 17 -6 21 Q-16 15 -20 4 M20 3 Q18 17 6 21Q16 14 20 3','#c7384d')
  halo(c,0,0,28,17,'#ff143b',.86,'screen')
  for(let i of [-1,1]){
    oval(c,8*i,0,5,2.45,'#fff2a5',-i*.42)
    oval(c,7*i,7,1,1.8,'#ff6256',-i*.2)
  }
  c.restore()
}
