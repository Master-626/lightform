// All coordinates are in a common world space. The lake's rest height is zero.
const {sin, cos, abs, max, min, hypot, exp, floor, PI} = Math;
const tau = PI * 2;
export const crater = [11, 22.4, -60];
export const vents = [[-3, -10, 1], [8, -18, .58], [-11, 3, .32], [19, 6, .5]];
export const falls = [
  [-14.6, -8.4, 7.5, 2.9, .46],
  [-17.0, -7.2, 6.4, .69, .46],
  [16.4, -13, 4.9, 1.35, -.46],
];
let seed;
function random() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return seed / 4294967296;
}
function noise(x, z) {
  const ix = floor(x), iz = floor(z);
  x -= ix; z -= iz;
  x = x*x*(3-2*x); z = z*z*(3-2*z);
  const hash = (a,b) => {
    let h = Math.imul(a,372251) + Math.imul(b,443857);
    h = Math.imul(h ^ (h >>> 13), 103478749);
    return ((h ^ (h >>> 16)) >>> 0)/2147483648 - 1;
  };
  return (hash(ix,iz)*(1-x)+hash(ix+1,iz)*x)*(1-z)
       + (hash(ix,iz+1)*(1-x)+hash(ix+1,iz+1)*x)*z;
}
function ridge(x, z) {
  return noise(x,z) + .52*noise(x*2.15+17,z*2.15)
    + .26*noise(x*4.73,z*4.73) + .16*noise(x*9.5,z*9.5)
    + .075*noise(x*19,z*19);
}

export function landscape() {
  seed = 86546;
  const rocks = [], streams = [];
  // A coarse, padded field for camera clearance. It follows leaning columns
  // and their bases, and has no dependency on GPU readback.
  const clearances = new Float32Array(192*192);
  function reserve(x,z,height,r) {
    const cx=x*2+96, cz=z*2+96;
    r=r*2+1.4;
    for(let j=max(0,floor(cz-r)); j<=min(191,cz+r); j++)
      for(let i=max(0,floor(cx-r)); i<=min(191,cx+r); i++)
        if((i-cx)**2+(j-cz)**2 < r*r)
          clearances[j*192+i]=max(clearances[j*192+i],height+.28);
  }
  function clearance(x,z) {
    const cx=x*2+96, cz=z*2+96;
    const k=floor(cx)+192*floor(cz), a=cx%1, b=cz%1;
    return (1-b)*((1-a)*clearances[k]+a*clearances[k+1])+
               b*((1-a)*clearances[k+192]+a*clearances[k+193]);
  }
  const vertex = (p,v,type) => rocks.push(...p,v,type);
  function tri(a,b,c,tint,kind) {
    vertex(a,tint,kind); vertex(b,tint,kind); vertex(c,tint,kind);
  }
  function quad(a,b,c,d,tint,kind) {
    tri(a,b,c,tint,kind); tri(a,c,d,tint,kind);
  }
  // Several separate ridgelines give parallax through the breach in the rim.
  for (let i=0; i<4; i++) {
    const radius = [176,126,82,49][i];
    let last;
    for (let k=0; k<=1440; k++) {
      const a = tau*k/1440, x=sin(a), z=-cos(a);
      const n = ridge(x*9+11*i,z*9+15)+.17*noise(x*140,z*140)+.065*noise(x*392,z*392);
      const h = [17,10,5.5,2][i]+[7.8,7,4,2.5][i]*n+abs(x)*[20,17,21,22][i];
      const r = radius+ridge(3*x,5*z)*radius*.1;
      const row = [];
      for (let j=0; j<=5; j++) {
        const f=j/5, d=r*(1-.25*f);
        const y = (h+f*ridge(d*x*.23,d*z*.23)*11)*(1-f**1.15)-2*f;
        row.push([d*x,y,d*z]);
        if (j && last) quad(row[j-1],row[j],last[j],last[j-1],.6+random()*.25,1);
      }
      last=row;
    }
  }

  // Striated cone. The scallops retain their angular phase down the slope.
  let last;
  for(let i=0;i<=352;i++) {
    const a=tau*i/352, x=sin(a), z=cos(a);
    const channel = ridge(x*9,z*9)+.42*ridge(26*x,26*z);
    const row=[];
    for(let j=0;j<=56;j++) {
      const f=j/56, u=4.2+f**1.31*36;
      const r=u*(1+.114*ridge(x*6,z*6)+.086*channel);
      const detail=channel*(.53+f*1.09)+ridge(r*x*.41,r*z*.41)*(.43+f*.97)
                  + .19*ridge(r*x*1.74,r*z*1.74);
      const y=crater[1]*(1-f**1.02)**1.98+detail*(1-f**3) - 2.1*f;
      const p=[crater[0]+r*x,y,crater[2]+r*z];
      if (j===0) row.push([crater[0]+2.6*x,15,crater[2]+2.6*z]);
      row.push(p);
    }
    if(last) for(let j=1;j<row.length;j++) quad(row[j-1],row[j],last[j],last[j-1],1,2);
    last=row;
  }

  seed = 355152066; // Keep the rock layout independent of the ridge resolution.
  // Split and bevel the top of every column. Rock piles use the same generator
  // with a wider foot and asymmetric, steeply pitched facets.
  function column(x, z, r, h, rubble=false, tiltX=0, tiltZ=0) {
    const sides = rubble ? 5 : 6;
    const tint = .69+random()*.54, angle=rubble ? random()*tau : random()*.18;
    const leanX = tiltX*h + r*(random()-.5)*.59;
    const leanZ = tiltZ*h + r*(random()-.5)*.59;
    const sx=(random()-.5)*(rubble?1.19:.91), sz=(random()-.5)*(rubble?1.19:.91);
    const rx=r*(rubble ? .68+.92*random():1), rz=r*(rubble ? .65+.7*random():1);
    reserve(x+leanX,z+leanZ,h+.25*r,max(rx,rz));
    if(!rubble) reserve(x,z,h,r*1.18);
    const ring = [];
    for (let i=0;i<sides;i++) {
      const a=angle+i*tau/sides, scale = .86+random()*.26;
      const dx=rx*sin(a)*scale, dz=rz*cos(a)*scale;
      const dh=dx*sx+dz*sz+(random()-.5)*r*.16;
      const k = rubble ? .21+random()*.59 : .54+.4*random();
      ring.push([
        [x+dx*1.24, -.85, z+dz*1.24],
        [x+leanX+dx,h+dh-(rubble ? .58*h : r*.48)*(.29+random()),z+leanZ+dz],
        [x+leanX+dx*k,h+dh,z+leanZ+dz*k],
      ]);
    }
    // Cooling joints shear the taller shafts. Each seam wraps around the
    // column and cuts in to a shallow shelf, leaving the original cap intact.
    const joints=rubble?0:min(3,floor(h/(r*2.7)));
    const peak=[x+leanX,h+r*(rubble?.26:.08),z+leanZ];
    const contours=ring.map(([base,lip],i)=>{
      const pts=[base];
      for(let j=1;j<=joints;j++){
        const t=(j+.18*noise(x+j,z)+.06*sin(i*2+j))/(joints+1);
        const q=base.map((v,k)=>v+(lip[k]-v)*t);
        const dx=q[0]-x-leanX*t, dz=q[2]-z-leanZ*t;
        const s=.12*noise(x+i*1.7,z+j);
        pts.push([q[0]+s*dx,q[1]-.14*r,q[2]+s*dz],
                 [q[0]-.153*dx,q[1],q[2]-.153*dz],
                 [q[0]-s*dx,q[1]+.11*r,q[2]-s*dz]);
      }
      pts.push(lip);
      return pts;
    });
    for (let i=0;i<sides;i++) {
      const [a,b,c]=ring[i], [d,e,f]=ring[(i+1)%sides];
      const t=tint*(.79+random()*.33);
      const l=contours[i], right=contours[(i+1)%sides];
      for(let j=1;j<l.length;j++)
        quad(l[j-1],l[j],right[j],right[j-1],t*(j%3===2?.54:1),0);
      quad(b,c,f,e,t,0);
      tri(c,f,peak,tint,0);
    }
  }
  function massif(cx,cz,w,d,height,r,tx=0,tz=0) {
    for(let j=-floor(d/(r*1.5));j<=d/(r*1.5);j++) {
      for(let i=-floor(w/(1.73*r))-1;i<=w/(1.73*r);i++) {
        let x=(i+.5*(j&1))*1.73*r, z=j*1.50*r;
        const f=hypot(x/w,z/d);
        if (f>1.06+.09*noise(x,z)) continue;
        x+=cx; z+=cz;
        const h=height*max(.035, (.97-f**3*.84+.19*ridge(x*.36,z*.36))*(.80+.31*random()));
        column(x,z,r*1.12,h,false,tx,tz);
      }
    }
    for(let i=0;i<w*d*.59;i++) {
      const a=random()*tau, f=.93+random()*.29;
      const s=.24+r*random()**2;
      column(cx+cos(a)*f*w,cz+sin(a)*f*d,s,s*(.37+random()),true);
    }
  }
  // Leave an open wedge across the far shoreline, low ledges behind the falls
  // and a stepped skirt of weathered columns descending toward the water.
  for(const group of [
    [-31,-28,14,12,15,1.26],[-21,-27,10,8,8,.87],[-13,-26,8,8,4,.84],
    [-26,-9,11,14,19,1.08,.08,.018],[-23,-4,7,8,12,.78,.055,0],
    [-19,-11.6,7,4.2,9,.84],[-14.9,-12.6,5,4,7,.72],
    [-25,7,10,11,12,1.12],[-17,4,6,6,4,.66],[-13,5,4,3,1.7,.59],
    [32,-29,13,13,16,1.2],[21,-24,12,9,9,.85],[16,-19,7,6,4.2,.73],
    [29,-7,11,15,18,1.12,-.06,0],[22,-2,8,8,13,.85,-.075,0],
    [15,-2,6,5,4.6,.69],[16,5,7,6,2.5,.66],[24,12,8,12,9,.91],
    [-25,29,11,13,10,1.18],[24,31,12,11,17,1.1],[2,38,19,9,9,1.05],
  ]) massif(...group);
  function scatter(cx,cz,w,d,r,n) {
    for(let j=0;j<n;j++) {
      const a=random()*tau, f=random()**.64;
      const s=r*(.085+random()**2*(1-.72*f));
      column(cx+w*cos(a)*f,cz+d*sin(a)*f,s,s*(.31+random()*.93),true);
    }
  }
  for(const group of [
    [-11.5,11,7,5,2.5,168],[12.4,13,7.6,5.6,2.9,159],[-4.6,14,4,3,1.8,86],
    [4,16,6,3,1.75,118],[-8,-1,4,2.1,1.08,59],[9.4,-6,5,3.5,1.1,62],
    [4,-15,4.4,1.5,.85,44],[-11,-20,6,4,1.6,95],[-5,-30,10,3,1.6,87],
    [11,-27,7,4,1.3,71],[9,7.3,5,2,.9,69],[-6,6.6,3,1,.73,37],
    [-4.2,-11.9,3.8,1.2,1.05,67],[-.4,-9.5,1.37,2.1,.88,43],
    [-5.3,-8.56,1.86,.77,1.1,45],[-2.9,-8.7,1.75,.66,.47,23],
  ]) scatter(...group);
  for(let i=0;i<174;i++) {
    const a=random()*tau, d=4+random()*27;
    const s=.085+random()**4*.56;
    column(d*sin(a),d*cos(a),s,s*(.22+random()*.4),true);
  }

  // Sheets run over the lip and accelerate in the free-fall part of the arc.
  for(const [cx,cz,h,width,yaw] of falls) {
    const pt=(u,f) => {
      const speed=f*1.8-.33;
      const x=u*width*(1+.28*speed)+.52*f*noise(u*5.,f*1.61)+.15*sin(f*3.+u*10.);
      const z=speed*1.23+.33*noise(7*u,4*f)+.335*sin(u*16.)+.48*f*f*noise(u*11.,f*.54);
      const y=h*(1-max(0,speed/1.38)**2)+.14*noise(11*u,6*f);
      return [cx+cos(yaw)*x+sin(yaw)*z,y,cz-sin(yaw)*x+cos(yaw)*z,u+.5,f];
    };
    for(let i=0;i<20;i++) {
      const u=i/20-.5;
      for(let j=0;j<27;j++) {
        const f=j/27, a=pt(u,f),b=pt(u+.05,f),c=pt(u+.05,f+1/27),d=pt(u,f+1/27);
        streams.push(...a,...b,...c,...c,...d,...a);
      }
      if(i%4===0) {
        const p=pt(u,0);
        column(p[0]-.55*sin(yaw),p[2]-.55*cos(yaw),.65,h-.3);
      }
    }
    scatter(cx,cz+.34,width*1.35,1.6,1.3,39);
  }
  return {rocks:new Float32Array(rocks), streams:new Float32Array(streams),clearance};
}

export function lake() {
  // Dense in the channel and close to the default camera.
  const points=[], indices=[];
  const cols=198, rows=225;
  for(let j=0;j<=rows;j++) {
    const v=j/rows, z=45-96*v;
    for(let i=0;i<=cols;i++) {
      const x=i/cols*2-1;
      points.push(x*(29+x*x*15),z);
      if(i*j>0) {
        const k=j*(cols+1)+i;
        indices.push(k-1,k,k-cols-1,k-1,k-cols-1,k-cols-2);
      }
    }
  }
  return {points:new Float32Array(points),indices:new Uint16Array(indices)};
}
