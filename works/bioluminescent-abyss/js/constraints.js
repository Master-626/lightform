// The first triplet is a kinematic root. Remaining triplets have equal mass.
export function relax(q,prev,n,len,reset){
  // Equal masses exchange opposite corrections. Only the root is fixed.
  for(let pass=0;pass<3;pass++){
    for(let i=3;i<=3*n;i+=3){
      const x=q[i]-q[i-3],y=q[i+1]-q[i-2],z=q[i+2]-q[i-1]
      const factor=1-len/Math.sqrt(x*x+y*y+z*z+1e-10)
      const b=i===3?0:.5*factor
      const f=factor-b
      q[i]-=x*f;q[i+1]-=y*f;q[i+2]-=z*f
      q[i-3]+=x*b;q[i-2]+=y*b;q[i-1]+=z*b
    }
  }
  // Limit extreme stretch along long chains without adding velocity.
  for(let i=3;i<=3*n;i+=3){
    const x=q[i]-q[i-3],y=q[i+1]-q[i-2],z=q[i+2]-q[i-1]
    const l2=x*x+y*y+z*z
    if(l2>len*len*1.69){
      const f=1.-1.3*len/Math.sqrt(l2)
      q[i]-=f*x;q[i+1]-=f*y;q[i+2]-=f*z
      prev[i]-=f*x;prev[i+1]-=f*y;prev[i+2]-=f*z
    }
  }
  if(reset)prev.set(q)
}
