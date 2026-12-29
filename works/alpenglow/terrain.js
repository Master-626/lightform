// A dyadic grid has two kinds of split points. Each point stores the worst
// elevation error in its diamond, shared by both incident triangles.
function errors(size, height, outer) {
  const n = size + 1, e = new Float32Array(n*n);
  const residual = (i,s) => {
    const r=Math.max(Math.abs((i%n)-size/2),Math.abs(Math.floor(i/n)-size/2));
    if (!outer && r>size/2-8) return 0; // Final band follows the coarser grid.
    const scale=outer ? .76+r*.002 : Math.max(.68,1.24-(height[i]-2900)*.00033)+r*.00026;
    return Math.abs(height[i] - (height[i+s]+height[i-s])*.5)/scale;
  };
  const border = (x,y) => Math.max(Math.abs(x-size/2), Math.abs(y-size/2)) === size/8;
  for (let k=1; k<size; k*=2) {
    const l=k*n, d=k*2;
    for (let y=0; y<=size; y+=d) {
      for (let x=k; x<size; x+=d) {
        const a=y*n+x, b=x*n+y;
        const edge = y===0 || y===size;
        if (!outer && edge) {
          e[a]=e[b]=k<8 ? 0 : 1e5;
        } else if (outer && border(x,y)) {
          e[a]=e[b]=1e5;
        } else {
          e[a]=residual(a,k);
          e[b]=residual(b,l);
          if (k>1) {
            const p=(l+k)/2, q=(l-k)/2;
            if (y>0) {
              e[a]=Math.max(e[a],e[a-p],e[a-q]);
              e[b]=Math.max(e[b],e[b-p],e[b+q]);
            }
            if (y<size) {
              e[a]=Math.max(e[a],e[a+p],e[a+q]);
              e[b]=Math.max(e[b],e[b+p],e[b-q]);
            }
          }
        }
      }
    }
    for (let y=k; y<size; y+=d) for (let x=k; x<size; x+=d) {
      const a=y*n+x;
      e[a]=Math.max(e[a+k],e[a-k],e[a+l],e[a-l],residual(a,l+k),residual(a,l-k));
    }
  }
  return e;
}

export class Terrain {
  constructor(data, offset, outer) {
    this.outer=outer;
    const size=outer?1024:2048, n=size+1, count=n*n;
    this.n=n;
    const step=outer?48:6;
    this.step=step;
    const delta=new Int16Array(data.slice(offset,offset+2*count));
    const openness=new Uint8Array(data,offset+2*count,count);
    this.end=offset+3*count;
    const h=this.height=new Float32Array(count);
    for (let row=0;row<count;row+=n) {
      let elevation=0;
      for(let i=row;i<row+n;i++) {
        elevation=(elevation+delta[i])&65535;
        h[i]=elevation*.125-2048;
      }
    }
    const mat=this.surface=new Uint8Array(4*count);
    for (let z=0;z<n;z++) for(let x=0;x<n;x++) {
      const i=z*n+x;
      const left=h[x>0?i-1:i], right=h[x<size?i+1:i];
      const back=h[z>0?i-n:i], front=h[z<size?i+n:i];
      const dx=left-right, dz=back-front;
      const strength=127/Math.sqrt(4*step*step+dx*dx+dz*dz);
      const convex=(4*h[i]-left-right-back-front)/step;
      mat[4*i]=Math.round(127.5+dx*strength);
      mat[4*i+1]=Math.round(127.5+dz*strength);
      mat[4*i+2]=openness[i];
      mat[4*i+3]=Math.min(255,Math.max(0,128+convex*80));
    }
    this.light=new Uint8Array(count);
    this.ceiling=new Float32Array(count);
    this.error=errors(size,h,outer);
  }

  // Scan away from the sun. A crest writes the shadow height at every
  // subsequent column, until a higher crest takes over. Penumbra width
  // depends on the separation between blocker and receiver.
  sunlight(slope, far) {
    const {n,step,height,light,ceiling}=this;
    const fall=step*slope;
    for (let z=0;z<n;z++) {
      let cap=-4096, start=0;
      if (far) {
        const v=z/8+384, a=(v|0)*far.n+384;
        cap=(far.ceiling[a]+(v%1)*(far.ceiling[a+far.n]-far.ceiling[a]));
        start=-400;
      }
      for (let x=0;x<n;x++) {
        const i=z*n+x, y=height[i];
        cap-=fall;
        const w=.56+(x-start)*.007;
        light[i]=Math.max(0,Math.min(255,153+(y-cap)*200/(w*step)));
        if (y>cap) {cap=y;start=x;}
        ceiling[i]=cap;
      }
    }
  }

  mesh(tolerance) {
    const {n,error,outer}=this;
    const s=n-1, end=n*n-1;
    const out=[];
    function split(a,b,c) {
      const ax=a%n, bx=b%n, cx=c%n;
      const az=(a/n)|0,bz=(b/n)|0,cz=(c/n)|0;
      if (outer && Math.max(Math.abs(ax-s/2),Math.abs(bx-s/2),Math.abs(cx-s/2),
                           Math.abs(az-s/2),Math.abs(bz-s/2),Math.abs(cz-s/2))<=s/8) return;
      const m=(a+b)/2;
      if (Math.abs(ax-cx)+Math.abs(az-cz)>1 &&
          (error[m]>tolerance || (outer && Math.abs(ax-cx)+Math.abs(az-cz)>=128))) {
        split(c,a,m);
        split(b,c,m);
      } else {
        out.push(a,b,c);
      }
    }
    split(0,end,s);
    split(end,0,end-s);
    return new Uint32Array(out);
  }

  sample(x,z) {
    const {n,step,height}=this;
    const u=Math.max(0,Math.min(n-1,x/step+(n-1)/2));
    const v=Math.max(0,Math.min(n-1,z/step+(n-1)/2));
    const col=Math.min(n-2,Math.floor(u)),row=Math.min(n-2,Math.floor(v));
    const i=row*n+col;
    const f=u-col,g=v-row;
    return (height[i]*(1-f)+height[i+1]*f)*(1-g)+(height[i+n]*(1-f)+height[i+n+1]*f)*g;
  }
}

// Choose local summits as wind sources. Each crest contributes a cluster
// of parcels with staggered emission times. The seed is stable across views.
export function snowSources(field) {
  let seed=73681;
  function rand(){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    return seed/4294967296;
  }
  const data=[];
  for(let z=-4900;z<4900;z+=192) for(let x=-4900;x<4900;x+=192) {
    let y=3420, px=x,pz=z;
    for(let j=0;j<192;j+=12) for(let i=0;i<192;i+=12) {
      const v=field.sample(x+i,z+j);
      if(v>y){y=v;px=x+i;pz=z+j;}
    }
    const local=field.sample(px+108,pz);
    if(y<3450 || local>y-22) continue;
    const strength=Math.max(.15,Math.min(.65,(y-3130)/2300));
    for(let k=0;k<18;k++) {
      const u=px+(rand()-.5)*35, v=pz+(rand()-.5)*35;
      data.push(u,field.sample(u,v),v,strength*.38,k/18,rand(),rand(),rand());
    }
  }
  return new Float32Array(data);
}

// Adjacent triangle-tree leaves share a footprint. Bound short contiguous
// index ranges so the driver never sees large parts of the distant massif.
export function boundRanges(indices,field) {
  const {height,n,step}=field;
  const ranges=[];
  for(let from=0;from<indices.length;from+=3072) {
    const to=Math.min(from+3072,indices.length);
    let xmin=n,xmax=0,zmin=n,zmax=0,ymin=1e5,ymax=-1e5;
    for(let j=from;j<to;j++) {
      const i=indices[j],x=i%n,z=Math.floor(i/n),y=height[i];
      xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);
      zmin=Math.min(zmin,z);zmax=Math.max(zmax,z);
      ymin=Math.min(ymin,y);ymax=Math.max(ymax,y);
    }
    ranges.push({from,count:to-from,x:(xmin+xmax-n+1)*.5*step,y:(ymin+ymax)*.5,
      z:(zmin+zmax-n+1)*.5*step,r:.5*Math.hypot((xmax-xmin)*step,ymax-ymin,(zmax-zmin)*step)});
  }
  return ranges;
}
export function drawRanges(gl,ranges,camera) {
  const {eye,basis:b,lens:[sx,sy]}=camera;
  const dx=Math.hypot(1,sx),dy=Math.hypot(1,sy);
  let from=0,count=0;
  for(const c of ranges) {
    const x=c.x-eye[0],y=c.y-eye[1],z=c.z-eye[2];
    const d=x*b[6]+y*b[7]+z*b[8];
    const visible=d+c.r>0 && Math.abs(x*b[0]+z*b[2])<=d*sx+c.r*dx+60 &&
      Math.abs(x*b[3]+y*b[4]+z*b[5])<=d*sy+c.r*dy+60;
    if(visible) {
      if(!count) from=c.from;
      count+=c.count;
    } else if(count) {
      gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_INT,from*4);
      count=0;
    }
  }
  if(count) gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_INT,from*4);
}
