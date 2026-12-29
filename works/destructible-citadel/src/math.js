export const PI=Math.PI, TAU=PI*2, {sin,cos,abs,min,max,sqrt,hypot,floor}=Math
export const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]]
export const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
export const mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k]
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
export const norm=a=>mul(a,1/(hypot(...a)||1))
export const mix=(a,b,t)=>add(mul(a,1-t),mul(b,t))
export const clamp=(v,a=0,b=1)=>max(a,min(v,b))
export const up=[0,1,0], polar=(a,r=1,h=0)=>[r*sin(a),h,r*cos(a)]
export function random(seed){
  return (a=0,b=1)=>{ seed=(Math.imul(seed,1664525)+1013904223)>>>0;return a+(b-a)*seed/4294967296 }
}
export function rotate(v,q){
  const t=mul(cross(q,v),2)
  return add(v,add(mul(t,q[3]),cross(q,t)))
}
// Column-major combined view and projection. Camera basis is also used for picking.
export function view(eye,center,fov,aspect,ortho=false){
  const f=norm(sub(center,eye)), r=norm(cross(f,up)), u=cross(r,f)
  const sy=ortho ? 1/fov : 1/Math.tan(fov/2), sx=sy/aspect
  const near=0.45, far=360
  const z=ortho?2/(far-near):(far+near)/(far-near)
  const m=[]
  for(let i=0;i<3;i++)m.push(r[i]*sx,u[i]*sy,f[i]*z,ortho?0:f[i])
  m.push(-dot(r,eye)*sx,-dot(u,eye)*sy,-dot(f,eye)*z-(ortho?(far+near):2*near*far)/(far-near),ortho?1:-dot(f,eye))
  function ray(x,y){return norm(add(f,add(mul(r,x/sx),mul(u,y/sy))))}
  function project(p){
    const d=sub(p,eye),w=dot(d,f)
    return [0.5+dot(d,r)*sx/(2*w),0.5+dot(d,u)*sy/(2*w),w]
  }
  return {eye,r,u,f,sx,sy,m,ray,project}
}
