// Coordinates in a 1,800 × 1,000 landscape. The paper is always the height of
// the viewport. Reframe for tall sheets before constructing the brush marks.
export const TAU = Math.PI * 2;
export const mix = (a,b,k) => a+(b-a)*k;
export const clamp = (x,l=0,h=1) => Math.max(l,Math.min(h,x));
export function random(seed) {
  let n = seed >>> 0;
  return (min=0,max=1) => {
    n = (Math.imul(n,1664525) + 1013904223) >>> 0;
    return mix(min,max,n/4294967296);
  };
}

export function sheet(w,h,seed,aspect=w/h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d',{willReadFrequently:true});
  const span = clamp(aspect*1000,1200,2240);
  const offset = (1800-span)*.5;
  const squeeze = span/(1000*aspect);
  ctx.setTransform(w/span,0,0,h/1000,-offset*w/span,0);
  const r = random(seed);
  const table = Float32Array.from({length: 4096},()=>r(-1,1));
  function noise(t) {
    const i = Math.floor(t), a=t-i;
    return mix(table[i&4095],table[(i+1)&4095],a*a*(3-2*a));
  }
  function f(t) {
    return noise(t)*.56 + noise(t*2.2+323)*.31 + noise(t*5.4)*.17 +
      noise(t*11.2+625)*.097 + noise(t*27.6)*.058;
  }
  function set(color,a) {
    ctx.fillStyle = color;
    ctx.globalAlpha = clamp(a);
  }
  function shape(d,c,a=1) {
    set(c,a);
    ctx.fill(new Path2D(d));
  }
  function poly(points,c,a=1) {
    set(c,a);
    ctx.beginPath();
    for (const v of points) ctx.lineTo(v[0],v[1]);
    ctx.closePath();
    ctx.fill();
  }
  function drop(x,y,rx,ry,col,a=1,rot=0) {
    set(col,a);
    ctx.beginPath();
    ctx.ellipse(x,y,rx,ry,rot,0,TAU);
    ctx.fill();
  }
  function line(points,c,size=1,a=1) {
    ctx.strokeStyle=c;
    ctx.globalAlpha=clamp(a);
    ctx.lineWidth=size;
    ctx.beginPath();
    for(const v of points) ctx.lineTo(v[0],v[1]);
    ctx.stroke();
  }
  // Both edges follow the local normal. The third coordinate sets diameter.
  function mark(path,c,a=1) {
    const pts = [];
    for(let i=0;i<path.length;i++){
      const [x,y,w]=path[i], p=path[Math.max(0,i-1)], q=path[Math.min(i+1,path.length-1)];
      const dx=q[0]-p[0],dy=q[1]-p[1], s=w*.5/(Math.hypot(dx,dy)||1);
      pts.push([x-dy*s,y+dx*s]);
      pts.unshift([x+dy*s,y-dx*s]);
    }
    poly(pts,c,a);
  }
  // A bending, pressure-shaped stroke from p to q, with a quadratic control.
  function stroke(p,m,q,width,c,a=1,root=0,tip=0) {
    const list=[];
    for(let i=0;i<=12;i++){
      const t=i/12, u=1-t;
      list.push([u*u*p[0]+2*u*t*m[0]+t*t*q[0],u*u*p[1]+2*u*t*m[1]+t*t*q[1],
        mix(root,tip,t)+width*4*t*u]);
    }
    mark(list,c,a);
  }
  function grad(x,y,x1,y1,stops) {
    const g=ctx.createLinearGradient(x,y,x1,y1);
    for(const [k,c] of stops) g.addColorStop(k,c);
    return g;
  }
  function at(x,y,sx,sy,rot,paint) {
    ctx.save();
    ctx.translate(x,y);
    ctx.scale(sx,sy);
    if(rot) ctx.rotate(rot);
    paint();
    ctx.restore();
  }
  function fill(col) {
    set(col,1);
    ctx.fillRect(-500,-200,2900,1400);
  }
  return {canvas,ctx,r,noise,f,shape,poly,line,mark,drop,stroke,grad,at,fill,span,offset,squeeze};
}

// A thin aureole, two loads of cinnabar, then the paler wash that collects
// near the lower edge. Keep this on the back sheet, behind rock and cane.
export function sunWash(b,x,y,radius) {
  b.sun=[.5+(x-900)/b.span,y/1000,radius/1000];
  b.at(x,y,radius*b.squeeze,radius,0,()=>{
    function glaze(cx,cy,r,stops) {
      const color=b.ctx.createRadialGradient(cx,cy,0,cx,cy,r);
      for(const [t,ink] of stops)color.addColorStop(t,ink);
      b.drop(cx,cy,r,r,color);
    }
    glaze(0,0,3.4,[[0,'#ff923880'],[.29,'#ffb36554'],[.5,'#ffcd8337'],[1,'#ffda9900']]);
    glaze(0,0,1.19,[[0,'#e54623'],[.73,'#d93819'],[.81,'#dc3919f8'],
      [.835,'#e84822df'],[.86,'#ed572947'],[.89,'#ff8f3e14'],[1,'#ffad6500']]);
    glaze(.06,.91,1.77,[[0,'#ffcd7da6'],[.39,'#ff82365f'],[.74,'#ff753802'],[1,'#ff753800']]);
  });
}
