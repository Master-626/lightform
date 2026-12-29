// All painting coordinates are in a 720-unit high camera.
export const TAU = Math.PI * 2
export const {sin,cos,abs,sqrt,pow,max,min,floor,round} = Math
export const clamp = (x,a=0,b=1) => min(b,max(a,x))
export const mix = (a,b,t) => a+(b-a)*t
export const mod = (x,d) => ((x%d)+d)%d
export function random(seed){
  let s=seed|0 || 71
  return (a=0,b=1)=>{
    s^=s<<13; s^=s>>>17; s^=s<<5
    return a+(b-a)*((s>>>0)/4294967296)
  }
}
const rng=random(5184619)
const values=Float32Array.from({length:8192},()=>rng(-1,1))
export function noise(x){
  let i=floor(x),f=x-i
  return mix(values[i&8191],values[i+1&8191],f*f*(3-2*f))
}
export function crag(x){
  return noise(x)+.43*noise(x*2.76)+.21*noise(x*6.83)+.095*noise(x*15.72)+.045*noise(x*36.4)+.024*noise(x*88.3)
}
export function tint(a,b,t){
  let av=parseInt(a.slice(1),16),bv=parseInt(b.slice(1),16)
  const ch=s=>round(mix((av>>s)&255,(bv>>s)&255,clamp(t)))
  return '#'+(0x1000000+ch(16)*65536+ch(8)*256+ch(0)).toString(16).slice(1)
}
export function alpha(color,a){
  return color+round(clamp(a)*255).toString(16).padStart(2,'0')
}
export function stops(g,list){
  list.forEach((v,i)=>Array.isArray(v)?g.addColorStop(v[0],v[1]):g.addColorStop(i/(list.length-1),v))
  return g
}
export function grad(c,x,y,u,v,...list){return stops(c.createLinearGradient(x,y,u,v),list)}
export function box(c,x,y,w,h,col){
  c.fillStyle=col
  c.fillRect(x,y,w,h)
}
export function oval(c,x,y,w,h,col,angle=0){
  c.fillStyle=col
  c.beginPath()
  c.ellipse(x,y,abs(w),abs(h),angle,0,TAU)
  c.fill()
}
export function halo(c,x,y,w,h,color,power=1,blend='source-over'){
  c.save()
  c.translate(x,y)
  c.scale(w,h)
  c.globalCompositeOperation=blend
  c.globalAlpha*=clamp(power)
  const g=stops(c.createRadialGradient(0,0,0,0,0,1),[color,[.26,alpha(color,.59)],[.61,alpha(color,.18)],color+'00'])
  box(c,-1,-1,2,2,g)
  c.restore()
}
export function path(c,d,fill,line,w=1){
  const p=typeof d==='string'?new Path2D(d):d
  if(fill){c.fillStyle=fill;c.fill(p)}
  if(line){c.strokeStyle=line;c.lineWidth=w;c.stroke(p)}
}
export function line(c,list,color,w=1,fill){
  c.beginPath()
  c.moveTo(list[0],list[1])
  for(let i=2;i<list.length;i+=2)c.lineTo(list[i],list[i+1])
  if(fill){c.closePath();c.fillStyle=fill;c.fill()}
  if(color){c.strokeStyle=color;c.lineWidth=w;c.stroke()}
}
export function poly(c,list,col){line(c,list,null,0,col)}
export function brush(c,r,x,y,w,h,col,tilt=0){
  let a=r(.3,.9), b=r(.35,.8)
  // Advance the same stream for subpixel marks we choose not to paint.
  const u=r(.05,.45),v=r(.4,1),l=r(.3,.89),m=r(.15,.75),n=r(.45,1)
  if(c)poly(c,[x-w,y-tilt,x-w*a,y-h*.72-tilt*a,x-w*u,y-h,
    x+w*b,y-h*v+tilt*b,x+w,y+tilt,x+w*l,y+h*m+tilt*b,
    x-w*.2,y+h*n,x-w*a,y+h*.5-tilt*a],col)
}
// A pointed, uneven mark with broken edges.
export function slash(c,r,x,y,dx,dy,width,col){
  let len=sqrt(dx*dx+dy*dy)||1,nx=-dy*width/len,ny=dx*width/len,k=r(.2,.8)
  poly(c,[x,y,x+dx*.15+nx*.4,y+dy*.15+ny*.4,x+dx*k+nx*.5,y+dy*k+ny*.5,
    x+dx,y+dy,x+dx*.6-nx*.6,y+dy*.6-ny*.6,x+dx*.2-nx*.3,y+dy*.2-ny*.3],col)
}
export function surface(width,height,scale=1){
  const el=document.createElement('canvas')
  el.width=Math.ceil(width*scale)
  el.height=Math.ceil(height*scale)
  const c=el.getContext('2d',{willReadFrequently:true})
  c.scale(scale,scale)
  c.lineCap='round';c.lineJoin='round'
  return c
}
// Origin can be outside the viewport, allowing overhang for camera tracking.
export function* plate(x,y,w,h,ratio,paint){
  let c=surface(w,h,ratio)
  c.translate(-x,-y)
  // A sheet is published only after its final brush batch has completed.
  // Ordinary small painters can still be used without a generator.
  let done=false
  const a=c.canvas
  try{
    yield
    const batches=paint(c)
    if(batches?.next)yield* batches
    done=true
  }finally{
    if(!done)a.width=a.height=1
  }
  return {
    x,y,w:a.width/ratio,h:a.height/ratio,
    draw(ctx,tx=0,ty=0){
      ctx.drawImage(a,this.x+tx,this.y+ty,this.w,this.h)
    },
    release(){a.width=a.height=1}
  }
}
