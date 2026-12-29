import {TAU,sin,cos,abs,min,max,hypot,add,sub,mul,cross,norm,mix,up,polar,random} from './math.js'

// Interleaved vertices in rest coordinates. A shared transform index binds each
// block and its attached decoration to a physics body after a hit.
export function builder(seed){
  const rand=random(seed), bodies=[null], falls=[]
  let data=new Float32Array(11*3*150000), cursor=0, id=0, cluster=0
  function piece(){
    id=bodies.length
    bodies.push({id,cluster,lo:[1e3,1e3,1e3],hi:[-1e3,-1e3,-1e3],active:false})
  }
  function fixed(){id=0}
  function group(){cluster++}
  function vertex(v,n,c,k){
    if(cursor+11>=data.length){
      const more=new Float32Array(data.length*2);more.set(data);data=more
    }
    for(let i=0;i<3;i++){
      data[cursor+i]=v[i]
      data[cursor+i+3]=n[i]
      data[cursor+i+6]=c[i]
      if(id){
        const b=bodies[id]
        b.lo[i]=min(b.lo[i],v[i]);b.hi[i]=max(b.hi[i],v[i])
      }
    }
    data[cursor+9]=c[3]??0;data[cursor+10]=id+k
    cursor+=11
  }
  function tri(a,b,c,col,ka=0,kb=0,kc=0){
    const n=norm(cross(sub(b,a),sub(c,a)))
    vertex(a,n,col,ka);vertex(b,n,col,kb);vertex(c,n,col,kc)
  }
  function quad(a,b,c,d,col,k=0,l=0){
    tri(a,b,c,col,k,l,l);tri(a,c,d,col,k,l,k)
  }
  function bridge(a,b,c,variation=0){
    for(let i=0;i<a.length;i++){
      const j=(i+1)%a.length
      quad(a[i],a[j],b[j],b[i],variation?tint(c,rand(1-variation,1+variation)):c)
    }
  }
  function lid(a,c){
    for(let i=2;i<a.length;i++)tri(a[0],a[i-1],a[i],c)
  }
  function ring(p,r,n,t=0){
    return Array.from({length:n},(_,i)=>add(p,polar(t+(i-.5)*TAU/n,r)))
  }
  function drum(p,h,r,s,c,n=10,t=0,variation=0){
    const a=ring(p,r,n,t), b=ring(add(p,[0,h,0]),s,n,t)
    bridge(a,b,c,variation)
    lid(a,c);if(s>.002)lid(b,c)
  }
  function bar(p,q,r,s,c,n=5){
    const d=norm(sub(q,p)),u=norm(cross(d,abs(d[1])<.99?up:[1,0,0])),v=cross(d,u)
    const a=[],b=[]
    for(let i=0;i<n;i++){
      const w=add(mul(u,cos(i*TAU/n)),mul(v,sin(i*TAU/n)))
      a.push(add(p,mul(w,r)));b.push(add(q,mul(w,s)))
    }
    bridge(a,b,c);if(s>.01)lid(b,c)
  }
  // The local x axis follows the tangent of a tower. Local z points outwards.
  function local(p,t,x,y,z){
    return [p[0]+x*cos(t)+z*sin(t),p[1]+y,p[2]+z*cos(t)-x*sin(t)]
  }
  function box(p,w,h,d,c,t=0){
    const a=[],b=[]
    for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      a.push(local(p,t,i*w/2,-h/2,j*d/2)); b.push(local(p,t,i*w/2,h/2,j*d/2))
    }
    bridge(a,b,c);lid(a,c);lid(b,c)
  }
  function finish(){
    for(let i=1;i<bodies.length;i++){
      const b=bodies[i]
      if(b.hi[0]<b.lo[0])throw Error('Empty fracture body '+i)
      b.p=mix(b.hi,b.lo,.5)
      b.radius=hypot(...sub(b.p,b.lo))
      b.size=max(.035,min(...sub(b.hi,b.lo))*.43)
    }
    return {data:data.subarray(0,cursor),bodies,falls}
  }
  return {piece,fixed,group,rand,tri,quad,bridge,lid,ring,drum,bar,local,box,finish,falls}
}
export const tint=(c,t)=>[c[0]*t,c[1]*t,c[2]*t,c[3]||0]
export const stone=[.65,.546,.435],trim=[.86,.76,.594],dark=[.26,.22,.215],
  roof=[.16,.235,.272,2],gold=[.96,.594,.175,3],lamp=[1,.317,.058,4],
  rune=[.025,.91,1,5],wood=[.20,.105,.065,8]
