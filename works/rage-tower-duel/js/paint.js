// Small shared drawing vocabulary. Scene coordinates are logical pixels.
export let c
export const ink = '#101339', white = '#fff'
export function use(ctx){
  c = ctx
  c.lineCap='round'
  c.lineJoin='round'
}
export function at(x,y,scale=1,angle=0){
  c.save()
  c.translate(x,y)
  if(angle) c.rotate(angle)
  if(scale!==1) c.scale(scale,scale)
}
export function end(){c.restore()}
export function fade(f){c.globalAlpha*=Math.max(0,Math.min(1,f))}
export function gradient(y1,y2,...colors){
  const g=c.createLinearGradient(0,y1,0,y2)
  colors.forEach((s,i)=>g.addColorStop(i/(colors.length-1),s))
  return g
}
export function glow(x,y,r,color){
  const g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,color)
  g.addColorStop(1,color.slice(0,7)+'00')
  c.fillStyle=g
  c.fillRect(x-r,y-r,r*2,r*2)
}
function draw(fill,edge,width){
  if(fill){c.fillStyle=fill;c.fill()}
  if(edge && width){c.strokeStyle=edge;c.lineWidth=width;c.stroke()}
}
export function box(x,y,w,h,r,fill,edge,width=2){
  c.beginPath()
  c.roundRect(x,y,w,h,r)
  draw(fill,edge,width)
}
export function oval(x,y,rx,ry,fill,edge,width=2){
  c.beginPath()
  c.ellipse(x,y,rx,ry,0,0,Math.PI*2)
  draw(fill,edge,width)
}
export function poly(points,fill,edge,width=2){
  c.beginPath()
  c.moveTo(points[0],points[1])
  for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
  c.closePath()
  draw(fill,edge,width)
}
export function line(points,color,width=2){
  c.beginPath()
  c.moveTo(points[0],points[1])
  for(let i=2;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
  draw(null,color,width)
}
export function text(str,x,y,size,fill=white,weight=900,align='center',stroke=null,sw=2,tracking=0){
  c.font=weight+' '+size+'px "Arial","PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif'
  c.letterSpacing=tracking+'px'
  c.textAlign=align
  c.textBaseline='middle'
  if(stroke){c.strokeStyle=stroke;c.lineWidth=sw;c.strokeText(str,x,y)}
  c.fillStyle=fill
  c.fillText(str,x,y)
}
export function spark(x,y,r,col=white,rotation=0){
  at(x,y,r,rotation)
  c.beginPath()
  c.moveTo(0,-1.28)
  for(let i=0;i<4;i++){
    c.quadraticCurveTo(0.112,-0.13,0.94,0)
    c.rotate(Math.PI/2)
  }
  c.closePath()
  draw(col)
  end()
}
export function star(x,y,r,fill,stroke,w=2){
  const pts=[]
  for(let i=0;i<10;i++){
    const a = i*Math.PI/5, l=i%2?r*0.55:r
    pts.push(l*Math.sin(a)+x,y-l*Math.cos(a))
  }
  poly(pts,fill,stroke,w)
}
export function paw(x,y,r,col){
  at(x,y,r)
  oval(0,0.32,0.61,0.44,col)
  oval(0,0.12,0.44,0.43,col)
  for(const [u,v] of [[-0.76,-0.18],[-0.28,-0.64],[0.28,-0.64],[0.76,-0.18]]) oval(u,v,0.21,0.28,col)
  end()
}
export function bolt(x,y,r,col,edge,w){
  at(x,y,r)
  poly([0.04,-1,-0.72,0.17,-0.18,0.17,-0.39,1,0.75,-0.26,0.16,-0.26,0.52,-1],col,edge,w)
  end()
}
export function icon(name,x,y,size,color=white){
  at(x,y,size/32)
  switch(name){
    case 'mute': case 'sound':
      poly([-14,-5,-8,-5,0,-12,0,12,-8,5,-14,5],color,color,2.5)
      if(name==='mute'){
        line([6,-4,14,4],color,3.6)
        line([14,-4,6,4],color,3.6)
      }else{
        for(const r of [7,13]){
          c.beginPath()
          c.arc(1,0,r,-0.79,0.79)
          draw(null,color,3.3)
        }
      }
      break
    case 'help': text('?',0,2,33,color,900,'center',color,1.1); break
    case 'pause':
      for(const d of [-6,6])box(d-3.5,-11,7,22,2,color)
      break
    case 'close':
      line([-8,-8,8,8],color,4)
      line([-8,8,8,-8],color,4)
      break
    case 'cup':
      box(-15,-11,30,13,5,null,'#fe9b21',3)
      box(-14,-11,28,12,5,null,'#ffeb5c',2.5)
      box(-2,2,4,10,1,'#ffa71d')
      box(-9,10,18,4,2,'#ffda3c')
      box(-10,-14,20,20,[1,1,10,10],gradient(-14,6,'#ffff99','#ffcc21','#f8870e'))
      box(-12,-15,24,4,1.5,'#fff26c')
      star(0,-5,5,'#fffde5')
      break
    case 'play': poly([-8,-12,12,0,-8,12],color,color,4); break
    case 'duel':
      for(const d of [-1,1]){
        oval(d*9,-7,5.8,6.3,color)
        box(d*9-8,1,16,11,[8,8,2,2],color)
      }
      bolt(0,0,12,'#fff',color,0.16)
      break
    case 'home':
      line([-14,0,0,-12,14,0],color,4)
      poly([-10,-1,0,-9,10,-1,10,12,3,12,3,3,-3,3,-3,12,-10,12],color,color,2)
      break
    case 'again':
      c.beginPath()
      c.arc(0,1,11,-1.05,Math.PI*1.25)
      draw(null,color,4)
      poly([-14,-13,-14,-1,-3,-3],color,color,2)
      break
    case 'hand':
      box(-6,-15,6,22,4,color)
      poly([-5,5,-11,0,-13,2,-9,11,-4,15,9,15,13,5,13,-1,0,-5,-5,-4],color,color,2)
      for(let i=0;i<3;i++) box(-0.5+i*4.6,-6+i*1.6,4.5,10,2,color)
      break
    case 'wind':
      for(const [w,v] of [[6,-6],[14,0],[9,7]]){
        const d=v>0?1:-1
        c.beginPath();c.moveTo(-14+Math.abs(v),v);c.lineTo(w-4,v)
        c.arc(w-4,v+4*d,4,-d*Math.PI/2,Math.PI,d<0)
        draw(null,color,2.8)
      }
      break
    case 'rage':
      c.beginPath()
      c.moveTo(0,15)
      c.bezierCurveTo(-17,15,-16,0,-8,-6)
      c.quadraticCurveTo(-8,-2,-5,-1)
      c.quadraticCurveTo(2,-8,-3,-16)
      c.quadraticCurveTo(9,-13,8,-2)
      c.lineTo(12,-7)
      c.bezierCurveTo(17,4,12,15,0,15)
      draw('#ff4958','#ffb649',1.5)
      oval(0,8,6,6,'#ffed79')
      poly([-6,8,0,-2,6,8],'#ffed79')
      break
    case 'player':
      oval(0,-7,7,7,color)
      box(-12,2,24,12,[9,9,2,2],color)
      break
  }
  end()
}
