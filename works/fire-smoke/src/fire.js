import {randomSource} from './world.js';
const {sin,cos,min,max,floor,ceil}=Math;
export const grid=[96,104,48], size=[4.8,4.16,2.4];
const [nx,ny,nz]=grid, layer=nx*ny, cells=layer*nz;
const sx=nx/size[0],sy=ny/size[1],sz=nz/size[2];
// Maximal warp in metres. These limits are shared with the volume shader.
export const warpLimit=[.45,.33,.173];
export const spanGrid=[nx/2,ny/2];

// Average the breeze over a particle's recent flight. Sample the scripted
// gust beyond the loop boundary too, so high smoke crosses the join intact.
export function airflow(time,wind,wake,loop){
  const flow=new Float32Array(49);
  let total=0;
  for(let i=0;i<flow.length;i++){
    const age=i/24,t=time-age;
    const force=wind+(wake-wind)*(1-Math.exp(-age*3.2));
    let speed;
    if(loop){
      const u=(t%4+4)%4;
      const gust=sin(Math.PI*min(1,max(0,(u-1.48)/2.42)));
      speed=force+.061*sin(u*Math.PI)+.79*gust*gust;
    }else{
      speed=force*(.93+.13*cos(t*2.3))+.073*sin(t*1.44);
    }
    total+=speed;
    flow[i]=total/(i+1);
  }
  return age=>{
    const pos=min(48,max(0,age*24)),lo=pos|0;
    return flow[lo]+(pos-lo)*(flow[min(48,lo+1)]-flow[lo]);
  };
}

// Sample a Lagrangian plume on a regular 3D grid. Particle trajectories are
// evaluated from birth times so a capture doesn't have to run a warm-up loop.
export function makePlume(seed) {
  const rnd=randomSource(seed*9+81), profile=new Float32Array(512);
  for(let i=0;i<profile.length;i++)profile[i]=(1-i/512)**2;
  const mix=new Float32Array(cells*2), field=new Uint8Array(cells*2);
  const spans=new Uint8Array(nx*ny/2);
  // One conservative depth interval per 2 x 2 columns. Store the near
  // bound inverted so two max operations accumulate the union. Include
  // the displacement field and one cell of trilinear filter support.
  function cover(x,y,z,r,h){
    const dx=r+warpLimit[0]+1/sx,dy=h+warpLimit[1]+1/sy,dz=r+warpLimit[2]+1/sz;
    const x0=max(0,floor((x-dx)*sx/2+nx/4)),x1=min(nx/2-1,floor((x+dx)*sx/2+nx/4));
    const y0=max(0,floor((y-dy)*sy/2)),y1=min(ny/2-1,floor((y+dy)*sy/2));
    const lo=min(255,ceil(255*(.5+(dz-z)/size[2]))),hi=min(255,ceil(255*(.5+(dz+z)/size[2])));
    for(let j=y0;j<=y1;j++){
      for(let k=j*nx+2*x0;k<=j*nx+2*x1;k+=2){
        spans[k]=max(spans[k],lo);
        spans[k+1]=max(spans[k+1],hi);
      }
    }
  }
  const jets=[
    [-.48,.27,.21,.7],[-.3,.39,-.18,1.04],[-.21,.3,.22,.84],
    [-.1,.44,-.05,1],[.11,.41,.1,1.12],[.28,.31,-.15,.88],
    [.43,.28,.23,.68],[.54,.23,-.2,.53],[.05,.24,.38,.45],
    [-.24,.17,.39,.36],[-.57,.22,-.13,.46],[.26,.43,-.33,.8]
  ].map(j=>[...j,rnd()*22]);
  function splat(x,y,z,r,h,fuel,ash){
    cover(x,y,z,r,h);
    x=x*sx+nx/2-.5;y=y*sy-.5;z=z*sz+nz/2-.5;
    r*=sx;h*=sy;
    const x0=max(0,ceil(x-r)),x1=min(nx-1,floor(x+r)),y0=max(0,ceil(y-h)),y1=min(ny-1,floor(y+h));
    const z0=max(0,ceil(z-r)),z1=min(nz-1,floor(z+r)),a=512/(r*r),b=512/(h*h);
    for(let k=z0;k<=z1;k++){
      const dk=(k-z)**2*a;
      for(let j=y0;j<=y1;j++){
        const d=dk+(j-y)**2*b;
        if(d>=512)continue;
        let index=2*(k*layer+j*nx+x0);
        for(let i=x0;i<=x1;i++,index+=2){
          const q=d+(i-x)**2*a;
          if(q<512){const value=profile[q|0];mix[index]+=value*fuel;mix[index+1]+=value*ash;}
        }
      }
    }
  }
  return function update(time,windAt,power,loop){
    mix.fill(0);
    spans.fill(0);
    const t=time+(seed%64)*.47;
    // Wrap the birth phase, never the age of a particle in flight.
    const birth=s=>loop?s-4*floor((s-4.2-(seed%64)*.47)/4):s;
    let heat=0,center=0;
    for(const [x0,y0,z0,energy,id] of jets){
      const life=.38+.56*energy;
      const cadence=21;
      for(let j=0;j<=22;j++){
        const stamp=(floor(t*cadence+id)-j-id)/cadence;
        const age=(t-stamp)/life,start=birth(stamp);
        if(age>1)continue;
        const eddy=start*7.6+id;
        const pulse=1+.18*sin(eddy)+.14*cos(4.4*start+id*5)+.1*sin(11*start+id*.7);
        // Entrained cold air slows the tallest jets. Preserve a generous
        // flare without stretching the entire flame past the canopy.
        const travel=age*energy*1.57*power*pulse;
        const tip=max(0,travel-1.24);
        const rise=travel-tip+tip/Math.sqrt(1+1.23*tip*tip);
        const lean=windAt(t-stamp)*rise*(.28+age*.45);
        const x=x0*(1-age*.45)+lean+(.051+.105*age)*sin(eddy+.7*age)+rise*(.1*cos(5*start)+.06*sin(9*start));
        const z=z0*(1-age*.52)-.068+(.06+.105*age)*cos(eddy*1.23);
        const w=(.195+.039*cos(eddy*1.64))*(1-.43*age)*(.65+.35*energy)*min(1,.52+.52*power);
        const f=(1-age*age)*(.51+.17*cos(eddy*1.73))*min(1,power**1.3)/(1+.39*tip*tip);
        // Weight the light by the rising portion of each jet. Its horizontal
        // centroid drives the balance of firelight across the clearing.
        const flux=f*age*(1-age)*pulse*energy;
        heat+=flux;
        center+=x*flux;
        splat(x,y0*.91+rise,z,w,w*1.7,f,0);
      }
    }
    for(let i=0;i<4;i++)for(let j=0;j<=28;j++){
      const stamp=(floor(9*t+i*.25)-j-i*.25)/9,age=t-stamp;
      const s=birth(stamp),a=s*3.31+i*1.34;
      const y=.31+(age*1.22+.31*age*age)*(.88+.14*power)+.12*sin(a);
      if(y>4.8)continue;
      const wind=windAt(age);
      const drift=max(y-1,0)*.31*max(0,1-.78*Math.abs(wind));
      const x=(i-1.5)*.218*cos(1.3*s)+.19*sin(a)+.13*y*sin(2.4*s)+drift+wind*y*(.25+.178*age);
      const z=.19*cos(2*a)+.104*y*sin(1.9*s);
      const w=.24+.091*y+.08*sin(1.6*a);
      const density=(.21+.157*cos(a*1.7))*(1.8-min(1,power))*(1-.16*min(4,y));
      splat(x,y,z,w,w*1.18,0,density);
    }
    for(let i=0;i<field.length;i+=2){
      field[i]=min(255,135*mix[i]);
      const d=mix[i+1];
      field[i+1]=min(255,341*d/(1+.83*d));
    }
    return {field,spans,heat,center:center/Math.max(heat,.001)};
  };
}

// The vector channels carry a periodic, quantized curl displacement field.
// Alpha is independent noise used for detail and for texturing solid surfaces.
export function makeNoise(seed){
  const rand=randomSource(seed+9876), n=64, grid=new Uint8Array(n*n*n*4);
  for(let i=0;i<grid.length;i++)grid[i]=256*rand();
  const out=new Uint8Array(grid.length);
  const key=(x,y,z)=>4*((x&63)+64*(y&63)+4096*(z&63));
  const pack=v=>max(0,min(255,128+v*.37));
  for(let z=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const p=key(x,y,z),u=key(x+1,y,z),d=key(x-1,y,z),l=key(x,y-1,z),r=key(x,y+1,z),b=key(x,y,z-1),f=key(x,y,z+1);
    out[p]=pack(grid[r+2]-grid[l+2]+grid[b+1]-grid[f+1]);
    out[p+1]=pack(grid[f]-grid[b]+grid[d+2]-grid[u+2]);
    out[p+2]=pack(grid[u+1]-grid[d+1]+grid[l]-grid[r]);
    out[p+3]=grid[p+3];
  }
  return out;
}

// Three narrow-band samples of blackbody radiance, white-balanced and normalized
// to the red channel. An artistic exposure response sets radiance in the march.
export function makeSpectrum() {
  const lut=new Float32Array(256*4);
  for(let i=0;i<256;i++){
    const T=850+1900*i/255, planck=w=>1/(w**5*Math.expm1(1.43878e7/(w*T)));
    lut[4*i]=1;
    lut[4*i+1]=planck(545)/planck(650)*.84;
    lut[4*i+2]=planck(450)/planck(650)*.82;
    lut[4*i+3]=T;
  }
  return lut;
}
