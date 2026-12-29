// The geometry is generated once in metres. +Y is up, +Z is toward the main camera.
export function randomSource(seed) {
  let n = (seed | 0) || 37;
  return () => {
    n ^= n << 13;
    n ^= n >>> 17;
    n ^= n << 5;
    return (n >>> 0) / 4294967296;
  };
}
const {sin,cos,PI,sqrt,hypot,abs,max,min,pow} = Math;
const tau = 2 * PI, up = [0,1,0];
export const add = (a,b,k=1) => [a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
export const unit = a => {
  const s=1/(hypot(...a)||1);
  return [a[0]*s,a[1]*s,a[2]*s];
};
export const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const polar=(a,r,h=0)=>[r*cos(a),h,r*sin(a)];
export function terrain(x,z){
  const d=hypot(x,z);
  const hills = .15*sin(1.8*x+z*.72)+.11*sin(2.25*z-.3*x)+.22*cos(.93*x+z*1.1);
  return -.026 + max(0,-z-1.8)*.115 + hills*min(1,max(0,(d-1.45)*.29))
    +.013*sin(x*10+sin(z*3)+z*7)*cos(z*9-x*4)+.009*cos(24*z-x*22);
}
export function makeWorld(seed) {
  const rand=randomSource(seed+138);
  const r=(a,b)=>a+(b-a)*rand();
  let v=new Float32Array(13*460000), ind=new Uint32Array(1200000);
  let count=0, idx=0;
  let kind=0, shade=0, col=[1,1,1];
  function material(m,c,s=rand()*61){ kind=m;col=c;shade=s; }
  function vert(p,n,u=0,w=0,f=1) {
    let k=count*13;
    if(k===v.length){const vb=new Float32Array(v.length*2);vb.set(v);v=vb;}
    v[k++]=p[0];v[k++]=p[1];v[k++]=p[2];
    v[k++]=n[0];v[k++]=n[1];v[k++]=n[2];
    v[k++]=u;v[k++]=w;v[k++]=shade;v[k++]=kind;
    v[k++]=col[0]*f;v[k++]=col[1]*f;v[k]=col[2]*f;
    return count++;
  }
  function tri(a,b,c){
    if(idx+3>ind.length){const ib=new Uint32Array(ind.length*2);ib.set(ind);ind=ib;}
    ind[idx++]=a;ind[idx++]=b;ind[idx++]=c;
  }
  function quad(a,b,c,d){tri(a,b,c);tri(c,d,a);}
  function grid(nx,ny,fn) {
    for(let j=0;j<=ny;j++) for(let i=0;i<=nx;i++){
      const k=fn(i/nx,j/ny,i,j);
      if(i*j)quad(k-nx-2,k-nx-1,k,k-1);
    }
  }
  function tube(a,b,ra,rb,n=6,steps=1,rough=.0,logs=false){
    const axis=add(b,a,-1),len=hypot(...axis),dir=unit(axis);
    const ex=unit(cross(dir,abs(dir[1])>.9?[1,0,0]:up)),ey=cross(dir,ex);
    const offsets=Array.from({length:n},()=>r(-1,1)),ends=[];
    grid(n,steps,(t,h,i,j)=>{
      const angle=t*tau,normal=add(add([0,0,0],ex,cos(angle)),ey,sin(angle));
      let radius=(ra+h*(rb-ra))*(1+rough*(offsets[i%n]+.48*sin(4*angle+shade+2*h)+.3*cos(angle*3-h*14)));
      const isEnd=logs && (j===0||j===steps);
      const mid=add(a,axis,h+(isEnd?rough*(.055*offsets[i%n]+.05*cos(3*angle+shade)):0));
      let p=add(mid,normal,radius);
      if(isEnd)ends.push({p,q:[cos(angle)*radius,sin(angle)*radius]});
      return vert(p,normal,t,h*len,logs?1:.62+.38*min(1,h*4));
    });
    if(logs){
      const m=kind;
      kind=4;
      for(let side=0;side<2;side++){
        const norm=side?dir:dir.map(k=>-k);
        const center=vert(side?b:a,norm);
        for(let i=0;i<=n;i++){
          const {p,q}=ends[side*(n+1)+i];
          const k=vert(p,norm,q[0]/(side?rb:ra),q[1]/(side?rb:ra));
          if(i)tri(center,k-1,k);
        }
      }
      kind=m;
    }
  }
  function stone(center,sizes,detail=6) {
    const [x,y,z]=center, [w,h,d]=sizes;
    const power=r(.53,.86), turn=r(0,tau),lean=r(-.32,.32);
    const cr=cos(turn),sr=sin(turn), out=t=>Math.sign(t)*pow(abs(t),power);
    const edge=Array.from({length:detail},()=>r(-.15,.14));
    const sides=detail===12?detail*2:detail;
    grid(sides,Math.floor(sides*.6),(u,v,i)=>{
      let ang=u*tau;
      const lat=(v-.5)*PI;
      const j=i*detail/sides;
      const dent=(edge[Math.floor(j)%detail]+edge[Math.ceil(j)%detail])*.5;
      const bump=1+dent+.09*sin(ang*3+v*9+shade)+.065*cos(ang*5-v*15);
      const ax=cos(ang)*cos(lat),az=sin(ang)*cos(lat),ay=sin(lat);
      const px=out(ax)*w*bump, pz=out(az)*d*bump;
      const py=out(ay)*h*(1+.145*cos(4*ang+3*v)*cos(lat)) + px*lean;
      const n=unit([ax/w*cr-az/d*sr-lean*ay/h,ay/h,ax/w*sr+az/d*cr]);
      return vert([x+px*cr-pz*sr,y+py,z+px*sr+pz*cr],n,u,v,.32+.68*Math.min(1,v*1.6));
    });
  }
  // Ground, an irregular raised stone ring, the coal bed and charred timber.
  material(0,[.24,.16,.10]);
  grid(192,180,(u,v)=>{
    const x=(u-.5)*17,z=v*17-13.5,e=.025;
    const p=[x,terrain(x,z),z];
    return vert(p,unit([terrain(x-e,z)-terrain(x+e,z),2*e,terrain(x,z-e)-terrain(x,z+e)]));
  });
  for(let i=0;i<17;i++){
    const a=(i+.12)*tau/17+r(-.056,.056),rad=r(1.00,1.11);
    const x=cos(a)*rad,z=sin(a)*rad;
    const s=r(.165,.24),t=r(.55,1.28);
    material(1,[.24*t,.235*t,.22*t]);
    stone([x,terrain(x,z)+r(.005,.046),z],[s,r(.095,.225)*(z>.65?.79:1),r(.16,.215)],12);
  }
  for(let i=0;i<330;i++){
    const d=sqrt(rand())*.82, a=rand()*tau;
    const h=r(.015,.087),w=r(.025,.089);
    material(2,[.11,.072,.050]);
    stone(polar(a,d,h*.56+.068*(1-d)),[w,h,w*r(.5,1.4)],6);
  }
  const stack=[
    [[-.52,.16,.52],[-.26,.17,-.62],.147,.123],
    [[.48,.15,.50],[.45,.175,-.54],.134,.142],
    [[-.7,.30,-.19],[.68,.365,-.37],.135,.15],
    [[-.65,.34,.24],[.69,.28,.40],.145,.105],
    [[.63,.137,.55],[-.25,.625,-.33],.114,.116],
    [[-.492,.182,.67],[.18,.693,-.18],.119,.103],
    [[-.71,.13,-.18],[-.48,.14,.48],.055,.06],
    [[.45,.41,-.46],[.78,.09,.19],.07,.088],
    [[-.29,.103,.62],[.51,.17,.52],.061,.074]
  ];
  for(const [a,b,ra,rb] of stack){
    material(3,[.095,.058,.034]);
    tube(a,b,ra,rb,44,22,.105,true);
  }
  // Rubble, scattered gravel, old branches and leaves.
  for(let i=0;i<2550;i++){
    const d= r(.77,5.4),a=rand()*tau,x=cos(a)*d,z=sin(a)*d;
    let s=.009+.085*pow(rand(),4);
    if(d>2.3 && rand()<.085)s=r(.11,.47);
    const t=r(.32,1);
    material(1,[.26*t,.24*t,.22*t]);
    stone([x,terrain(x,z)+.003,z],[s,s*r(.25,.72),s*r(.53,1.5)],s>.095?8:5);
  }
  for(let i=0;i<3300;i++){
    const d=r(1.12,4.4),a=rand()*tau,x=cos(a)*d,z=sin(a)*d;
    const p=[x,terrain(x,z)+.018,z],rot=tau*rand(), l=.02+.2*rand()**4;
    material(6,rand()<.6?[.18,.087,.036]:[.32,.21,.09]);
    if(rand()<.11) tube(p,add(p,polar(rot,l*2,r(0,.045))),l*.073,l*.043,4);
    else {
      const n=unit(polar(rot+1.57,r(-1,1),1)),w=r(.002,.019);
      const mid=add(p,polar(rot,l*.55,.014));
      const k=vert(p,n,0,0,.36);
      vert(add(mid,polar(rot+1.57,w)),n,.5,1);
      vert(add(p,polar(rot,l,r(-.03,.025))),n,1,0,.72);
      vert(add(mid,polar(rot-1.57,w)),n,.5,-1,.68);
      quad(k,k+1,k+2,k+3);
    }
  }
  // Undergrowth. Each frond carries opposed rows of individual pinnae.
  function fern(x,z,size,amount){
    const root=[x,terrain(x,z)-.02,z];
    for(let j=0;j<amount;j++){
      let a=tau*j/amount+r(-.24,.24),l=r(.64,1.24)*size,h=l*r(.52,1.07);
      const axis=polar(a,1),side=polar(a+PI/2,1),bend=r(.35,.85);
      const point=t=>add(add(root,axis,l*t),up,h*t*(1.68-bend*t*1.83));
      let prev=point(0);
      const green=r(.5,1.22);
      material(6,[.12*green,.218*green,.067*green]);
      for(let i=1;i<=17;i++){
        const t=i/17,c=point(t);
        const base=vert(add(prev,side,.004*size),up);
        vert(add(prev,side,-.004*size),up);vert(add(c,side,-.003*size),up);vert(add(c,side,.003*size),up);
        quad(base,base+1,base+2,base+3);prev=c;
        if(i<3)continue;
        for(const k of [-1,1]){
          const span=l*(.03+.145*pow(sin(t*PI),.8))*r(.74,1.09);
          const n=unit(add(add(up,axis,t-.45),side,r(-.8,.8)));
          const mid=add(add(c,side,k*span*.54),axis,span*.21);
          mid[1]+=r(.08,.24)*span;
          const tip=add(add(c,side,k*span),axis,span*.54);
          tip[1]+=r(-.24,.25)*span;
          // A raised midrib separates the shaded and sun-facing leaf halves.
          const m=vert(c,n,0,0,.48);
          vert(add(mid,axis,-span*.135),unit(add(n,axis,-.34)),.4,-1,.73);
          vert(tip,n,1,0,1.36);
          vert(add(mid,axis,span*.13),unit(add(n,axis,.34)),.4,1,1.1);
          if(z< -2){
            quad(m,m+1,m+2,m+3);
          }else{
            vert(add(mid,up,span*.047),n,.45,0,1.16);
            tri(m,m+1,m+4);tri(m+1,m+2,m+4);
            tri(m+2,m+3,m+4);tri(m+3,m,m+4);
          }
        }
      }
    }
  }
  for(const f of [[-1.91,.68,.65,11],[1.98,.54,.65,12],[-1.75,-1,.74,12],[2.18,-1,.84,11],[-1.31,1.96,.61,9],[1.53,1.75,.52,10]])fern(...f);
  for(let i=0;i<33;i++)fern(r(-5,5),r(-5,-2),r(.3,1.06),9);
  for(let i=0;i<1700;i++){
    let x=r(-5.5,5.5),z=r(-6,2.85);
    if(hypot(x,z)<r(1.48,2.36))continue;
    const h=r(.08,.35),tone=r(.45,1.25);
    material(6,[.105*tone,.17*tone,.054*tone]);
    for(let j=0;j<13;j++){
      const rad=tau*rand(),top=h*r(.24,1),w=r(.004,.016);
      const p=[x+r(-.11,.11),terrain(x,z)-.045,z+r(-.11,.11)];
      const n=polar(rad,1,.5);
      const a=vert(p,n,0,0,.33);
      vert(add(p,polar(rad+1.57,w)),n,0,1,.38);
      vert(add(p,polar(rad,r(.04,.21),top)),n,1,0,1.3);
      tri(a,a+1,a+2);
    }
  }
  // Pines with flared roots and broken side branches.
  const trees=[[-2.85,-.76,.34],[3.49,-1.34,.49],[-2.55,-3.34,.216],[2.62,-4.6,.26],[-4,-2.4,.265],[4.61,-3.35,.35]];
  for(let j=0;j<36;j++)trees.push([r(-9,9),r(-12,-5),r(.084,.37)]);
  const crowns=[];
  for(const [x,z,rad] of trees){
    if(abs(x)<1.55&&z>-7)continue;
    const base=[x,terrain(x,z)-.14,z];
    const end=[x+r(-.54,.54),8+r(0,2),z+r(-.66,.66)];
    crowns.push([base,end,rad]);
    material(5,[.125,.092,.061]);
    tube(base,end,rad,rad*.62,27,11,.087);
    for(let b=0;b<8;b++)tube(add(base,up,rad*1.85),add(base,polar(b*2.38,rad*r(1.4,2.8),.11)),rad*.56,.024,7,4,.195);
    for(let j=0;j<15;j++){
      const p=add(base,add(end,base,-1),r(.14,.84));
      const angle=tau*rand(),len=r(.12,1.26);
      const q=add(p,polar(angle,rad+len,r(-.35,.52)));
      tube(p,q,rad*.18,.011,6,2,.16);
      if(len>.7)tube(add(q,polar(angle,-.33)),add(q,polar(angle+.34,.36,.24)),.018,.003,4);
    }
  }
  // Continue the trunks above the portrait frame. Independent detail here
  // leaves all earlier random choices stable.
  for(const [base,end,rad] of crowns){
    material(5,[.125,.092,.061]);
    tube(add(end,up,-.25),add(end,add(end,base,-1),1.6),rad*.62,rad*.31,14,10,.06);
  }

  // Sweeping boughs frame the opening. Short sprays of needles on drooping
  // secondary branches break the silhouettes against the moonlit mist.
  function bough(index,height,azimuth,length,fall){
    const [base,top]=crowns[index];
    const start=add(base,add(top,base,-1),(height-base[1])/(top[1]-base[1]));
    const along=polar(azimuth,length),side=polar(azimuth+PI*.5,length);
    const branch=t=>add(add(start,along,t),up,-fall*t-.082*length*sin(t*PI));
    for(let j=0;j<10;j++){
      const t=j/10;
      material(5,[.11,.075,.045]);
      tube(branch(t),branch(t+.1),length*(.025-.021*t),length*(.023-.021*t),5);
    }
    for(let j=0;j<29;j++){
      const t=.12+j*.029+r(0,.016);
      const s=(j%2?1:-1)*r(.19,.37)*(1.-t*.62);
      const base=branch(t), tip=add(add(add(base,along,r(.12,.22)),side,s),up,-r(.035,.24)*length);
      const axis=add(tip,base,-1);
      material(5,[.086,.05,.03]);
      tube(base,tip,length*.006,.001,4);
      for(let k=0;k<12;k++){
        const node=add(base,axis,.13+.069*k);
        const twig=add(add(add([0,0,0],along,r(.018,.116)),side,r(-.093,.093)),up,r(-.123,.043)*length);
        const normal=unit(add([.3,1,.37],side,r(-1,1)));
        material(7,[.038,.104,.052]);
        for(let i=0;i<11;i++){
          const a=add(node,twig,i*.085);
          const b=add(add(add(a,twig,.34),side,r(-.027,.027)),up,r(-.029,.032)*length);
          const v=vert(a,normal,0,0,.44);
          vert(add(a,up,.006*length),normal);
          vert(b,normal,1,0,1.52);
          tri(v,v+1,v+2);
        }
      }
    }
  }
  bough(0,2.33,-.23,1.47,.39);
  bough(0,2.93,.48,1.2,.28);
  bough(1,2.61,3.34,1.81,.48);
  bough(2,3.86,-.35,1.88,.33);
  bough(3,3.63,2.9,1.33,.27);
  bough(2,2.06,3.33,1.35,.26);
  bough(3,1.91,.12,1.68,.1);
  // Layer the near edge of the clearing in front of the roots. Keep the
  // open patch between the two clumps clear in all three cameras.
  fern(-1.98,1.92,.88,10);
  fern(2.04,1.98,.93,10);
  fern(-2.56,-1.37,.93,8);
  fern(3.1,-1.72,1.08,8);
  bough(1,2.83,3.01,1.36,.4);
  bough(2,2.45,.41,1.13,.38);

  // Irregular young conifers break the bare ridge against the distant
  // forest. At this depth each spray only needs a folded silhouette.
  for(let i=0;i<145;i++){
    const x=r(-8,8),z=r(-11,-5.1);
    const root=[x,terrain(x,z)-.04,z];
    const h=.25+1.13*rand()**2;
    const axis=[r(-.13,.13)*h,h,r(-.11,.11)*h];
    const spread=h*r(.18,.32);
    material(8,[.034,.077,.041]);
    for(let j=0;j<22;j++){
      const t=(j+.5)/22;
      const a=2.39*j+x;
      const w=spread*(1.09-t)**.69*r(.68,1.3);
      const anchor=add(root,axis,t),tip=add(anchor,polar(a,w,w*r(.08,.88)));
      const k=vert(add(anchor,axis,.077),up,0,0,.57);
      vert(add(anchor,polar(a-1.57,.41*w,-.17*w)),polar(a,1,.45));
      vert(tip,polar(a,1,.31),1,0,1.18);
      vert(add(anchor,polar(a+1.57,.37*w,-.23*w)),polar(a,1,.22));
      quad(k,k+1,k+2,k+3);
    }
  }
  return {vertices:v.subarray(0,count*13),indices:ind.subarray(0,idx)};
}
