// Deterministic geometry. Distances are scene units and sea level is y = 0.
const World = (() => {
  const {sin,cos,abs,pow,floor,hypot,min,max,PI} = Math;
  const tau = 2 * PI;
  const clamp = x => min(1,max(0,x));
  const mix = (a,b,f) => a + (b-a)*f;
  const hermite = t => t*t*(3-2*t);
  const smooth = (a,b,x) => hermite(clamp((x-a)/(b-a)));

  let seed = 2351;
  function rand() {
    seed = (Math.imul(1664525,seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const cells = Float32Array.from({length:65536},rand);
  const worldSeed=seed;
  function noise(x,y) {
    const i = floor(x), j = floor(y), b = (j&255)<<8, c = ((j+1)&255)<<8;
    const l = i&255, r = (i+1)&255, a = hermite(x-i);
    return mix(mix(cells[b+l],cells[b+r],a),mix(cells[c+l],cells[c+r],a),hermite(y-j));
  }
  function rough(x,z,n) {
    let a=.54,h=0;
    for(let k=0;k<n;k++){
      h += (noise(x,z)-.5)*a;
      const r = x*1.63 + z*1.27;
      z = z*1.63-x*1.27+38.4;
      x = r+23.9;
      a *= .526;
    }
    return h;
  }
  function curve(arr,x) {
    for(let i=1; i<arr.length; i++) {
      const [a,y]=arr[i-1], [b,z]=arr[i];
      if(x<=b) return mix(y,z,clamp((x-a)/(b-a)));
    }
    return arr[arr.length-1][1];
  }

  // Each grid stores position, smooth normal, cavity, material scale, motion seed.
  function grid(batch,w,h,point,scale=0,motion=0,flip=1,wrap=false) {
    const stride=9, cols=w+1, start=batch.v.length/stride;
    const v=new Float32Array(cols*(h+1)*stride);
    for(let i=0;i<=h;i++) for(let j=0;j<=w;j++) {
      const p = (i*cols+j)*stride;
      const q = point(j/w,i/h);
      v[p]=q[0]; v[p+1]=q[1]; v[p+2]=q[2];
      v[p+6]=q[3]??1; v[p+7]=scale; v[p+8]=motion;
    }
    // Keep ranges of adjacent columns together for coarse frustum rejection.
    const block=motion>0?w:Math.ceil(w/(scale?5:24));
    for(let x0=0;x0<w;x0+=block){
      const first=batch.i.length;
      const x1=min(w,x0+block);
      let left=Infinity,right=-Infinity,back=Infinity,front=-Infinity;
      for(let i=0;i<=h;i++) for(let j=x0;j<=x1;j++){
        const idx=i*cols+j, a=start+idx, p=idx*stride;
        left=min(left,v[p]);right=max(right,v[p]);
        back=min(back,v[p+2]);front=max(front,v[p+2]);
        if(i===h||j===x1)continue;
        if(motion<=0 && max(v[p+1],v[p+stride+1],v[p+cols*stride+1],v[p+(cols+1)*stride+1])<0)continue;
        batch.i.push(a,a+cols,a+1, a+1,a+cols,a+cols+1);
      }
      const count=batch.i.length-first;
      if(count)batch.ranges.push({first,count,x:(left+right)/2,z:(back+front)/2,
        radius:hypot(right-left,front-back)/2+(motion>0?1.6:0)});
    }
    for(let i=0;i<=h;i++) for(let j=0;j<=w;j++) {
      const p=(i*cols+j)*stride;
      const l=p-(j?1:wrap?1-w:0)*stride, r=p+(j<w?1:wrap?1-w:0)*stride;
      const b=p-(i?cols*stride:0),t=p+(i<h?cols*stride:0);
      const x=v[r]-v[l],y=v[r+1]-v[l+1],z=v[r+2]-v[l+2];
      const u=v[t]-v[b],s=v[t+1]-v[b+1],d=v[t+2]-v[b+2];
      const a=y*d-z*s,c=z*u-x*d,e=x*s-y*u;
      const k=flip/(hypot(a,c,e)||1);
      v[p+3]=a*k;v[p+4]=c*k;v[p+5]=e*k;
      // Curvature proxy for sky visibility in narrow ravines.
      const dip = (4*v[p+1]-v[l+1]-v[r+1]-v[b+1]-v[t+1])/(.0001+hypot(x,z)+hypot(u,d));
      if(scale===0) v[p+6]*=clamp(.88+.44*dip);
    }
    for(let i=0;i<v.length;i++) batch.v.push(v[i]);
  }
  function landscape() {
    seed=worldSeed;
    const land={v:[],i:[],ranges:[]}, ice={v:[],i:[],ranges:[]};
    // Elevation profiles over bearing. The rings overlap in depth to form side valleys.
    function massif(profile,radius,width,nx,nz,key) {
      grid(land,nx,nz,(u,t)=>{
        const a=(u-.5)*tau, sa=sin(a),ca=cos(a);
        const v=t-.6;
        const x=sa*(1+v*width), z=ca*(1+v*width);
        const s=rough(x*5+key,z*5,5);
        const bend = .072*s+.026*(noise(x*14,z*14+key)-.5);
        let peak=curve(profile, a+bend);
        let face=.60+.18*rough(x*3,z*3+key,4)+.06*sin(a*17+key);
        let f = 1 - abs(t-face)*(t<face?1.68:1.98);
        const px = a + .12*s + .024*abs(t-face);
        let cut=0, amp=.148, freq=15;
        for(let k=0;k<6;k++){
          const n=noise(px*freq+key,t*freq*.165+key);
          cut += (abs(n-.46)-.205)*amp;
          amp*=.51;
          freq*=2.06;
        }
        const gullies = (cut+.103*s+.061*rough(x*48,z*48+key,3));
        const trough=.60+.40*smooth(.04,.57,abs(a));
        const y = peak*trough*(f + min(0,f)*.5) + gullies*(.39+.83*peak)*trough - .022;
        const r = radius*(1+width*v+.085*(noise(sa*5+key,ca*5)-.5)+.074*s);
        return [sa*r,y*radius,ca*r,.94+cut];
      },0,0,-1,true);
    }
    const rims=[
      [[-3.2,.24],[-2,.22],[-1,.28],[-.35,.17],[-.21,.227],[-.16,.156],[-.08,.174],[-.056,.132],[.005,.16],[.031,.138],[.074,.188],[.10,.152],[.162,.241],[.30,.18],[.70,.32],[1.2,.16],[2.2,.29],[3.2,.24]],
      [[-3.2,.17],[-2.5,.36],[-2,.15],[-1.55,.32],[-.9,.25],[-.66,.42],[-.57,.31],[-.45,.34],[-.41,.26],[-.35,.288],[-.26,.168],[-.23,.20],[-.17,.141],[-.136,.157],[-.036,.068],[.028,.06],[.132,.147],[.215,.26],[.25,.20],[.29,.25],[.34,.19],[.52,.383],[.70,.30],[1.6,.21],[2,.38],[2.45,.15],[3.2,.17]],
      [[-3.2,.18],[-2.6,.08],[-1.88,.41],[-1.46,.18],[-1.05,.30],[-.85,.37],[-.726,.426],[-.69,.362],[-.66,.394],[-.60,.293],[-.55,.30],[-.48,.161],[-.42,.185],[-.26,.083],[-.17,-.04],[-.088,-.067],[.08,-.055],[.23,.093],[.30,.125],[.414,.215],[.464,.29],[.52,.235],[.62,.36],[.67,.318],[.73,.36],[.84,.238],[1.4,.18],[1.97,.28],[2.54,.11],[3.2,.18]],
      [[-3.2,-.02],[-2.55,.12],[-1.75,.26],[-1.2,.178],[-.94,.3],[-.81,.26],[-.63,.139],[-.54,.153],[-.45,-.005],[-.35,-.06],[-.20,-.065],[.4,-.088],[.74,-.028],[.85,.055],[1.3,.27],[1.65,.145],[1.93,.22],[2.54,.08],[3.2,-.02]]
    ];
    massif(rims[0],447,.52,630,34,43);
    massif(rims[1],238,.59,906,55,15);
    massif(rims[2],118,.68,1250,69,84);
    massif(rims[3],66,.69,685,35,63);

    // A crevassed glacier front flowing out from the right bank.
    function terminus(x0,z0,x1,z1,h,key) {
      grid(land,410,48,(u,t)=>{
        const x=mix(x0,x1,u);
        const id = u*48+key+.14*t+.13*rough(u*66,t*5,3);
        const r = rough(id*.28,key,4), s=rough(id*1.8,key+5,3);
        const split = pow(abs(2*noise(id,key)-1),3);
        const edge = max(.41,.712 + .29*r+.16*s-.13*split);
        const height=h*(.41+.54*u+.39*noise(id*.12,key));
        const cut=rough(id*1.6+1.3*t,t*4,3)+.45*rough(id*4,10*t,2);
        const brow=smooth(.09,.55,t)*(1.-smooth(.79,1.,t)*.72);
        const y = height*(min(t/edge,1)-.18 + brow*(r*.76+.37*s-.44*split)+.19*cut+.51*max(0,t-edge)+smooth(.76,1.,t)*(.84*rough(u*37,11*t,3)-.28));
        const z=mix(z0,z1,u)+h*(r+.49*s+.51*split+.29*cut+.16*t+3.15*max(0,t-edge));
        return [x+h*(.132*cut+.19*r*t+2.34*max(0,t-edge)),y,z,clamp(.88+r*.73+s*.56-.62*split+.41*cut)];
      },h,-key,-1);
    }
    terminus(-18,130,52,31,10.65,8);
    terminus(-67,55,-3,144,5.7,34);
    terminus(65,-65,-66,-88,8,21);

    // Rounded polygon cross sections collapse into weathered, offset summits.
    function berg(x,z,w,h,d,key,angle=0,detail=1) {
      const small=w<.8, floe=h<w*.26, steep=rand()*.48+.25;
      const yaw=rand()*tau, k1=rand()*5+2, k2=rand()*4+1;
      const lean=(rand()-.5)*.72, leanZ=(rand()-.5)*.49;
      const cx=cos(angle),sz=sin(angle);
      grid(ice, small?8:floor(42*detail),small?4:floor(17*detail),(u,t)=>{
        const a=u*tau,sa=sin(a),ca=cos(a);
        let ax=Math.sign(ca)*pow(abs(ca),.65),az=Math.sign(sa)*pow(abs(sa),.65);
        const f = rough(ax*k1+key,az*k2+.3,3);
        const g = rough(ax*1.78+key,az*2.26,4);
        const l = noise(ca*3+key,sa*3);
        const split = pow(abs(l-.51)*2,5);
        const rim = (floe?.57:.39)+.3*g+.18*f;
        const top=smooth(rim-.07,rim+.28,t);
        let radius = 1 + .54*g+.24*f - .19*split;
        const taper = min(1,(1-t)*1.62);
        let q = radius * taper * (1 - (floe?.06:steep)*t);
        let s = q*ax + lean*t, v=q*az+leanZ*t;
        const r = rough(4*s+.68*t,4*v+key,3);
        const ridge = rough(s*1.8+key+9,v*1.86,4);
        const cracks = rough(12*s+key,10*v+.5*t,3);
        const broken = .07*r+.08*cracks;
        s += broken*ca*taper; v += broken*sa*taper;
        let cap = .64+.39*ridge+.22*r+.11*cracks+.14*f*taper;
        if(!floe) cap += (.31*sin(2.7*s+1.4*v+yaw)+.27*ridge+.13*r)*(1-.24*t);
        if(key===17){
          cap+=.26*max(0,1-abs(s-.24)*1.7-abs(v+.18)*.64)-.19*max(0,.68-abs(s+.34)*2.7);
          s+=.135*t;
        }
        let y = h*((mix(t/(rim+.04),1,top)*.84-.14)*max(.15,cap)-.12*split*taper);
        if(t===0) y=-h*.17;
        return [x+cx*w*s-sz*d*v,y,z+sz*w*s+cx*d*v,clamp(.91+.38*r+.48*ridge-.17*split*taper)];
      },h,key,-1,true);
    }
    berg(-10.65,19.5,4.3,5.26,2.7,17,.19,2.9);
    berg(-7.6,18.4,2.31,2.36,1.23,77,.3,1.7);
    berg(12.65,25.4,3.85,3.95,2.45,25,-.18,2.3);
    berg(15.8,25.6,3.74,2.21,2.56,8,-.3,2);
    berg(-9.65,44,3.11,2.61,2.1,26,0,2);
    berg(8.7,53,3.1,1.80,2.23,95,.16,2);
    berg(-21.7,36.2,6.85,6,4.7,66,.2,1.45);
    berg(25.7,39.4,7.53,4.6,5.7,31,-.3,1.6);
    berg(7,12,2.06,.64,1.14,30,-.42,1.7);
    berg(-4,11.5,1.13,.44,.76,44,.34,1.1);
    berg(-11,-21,5.2,4.43,3.1,87,0,1.7);
    for(let i=0;i<54;i++){
      const a=rand()*tau,d=29+rand()*47,w=.65+rand()*3.7;
      const x=d*sin(a),z=d*cos(a);
      if(z>0&&abs(x)<12) continue;
      berg(x,z,w,w*(.33+rand()*1.19),w*.7,1+i*.51,a,.75);
    }
    for(let i=0;i<397;i++){
      const a=i<194?(rand()-.5)*2:rand()*tau, d=8.3+pow(rand(),1.27)*54;
      const x=sin(a)*d,z=cos(a)*d;
      if(z>0&&abs(x)<4.5&&rand()<.88)continue;
      const w=(.058+pow(rand(),3)*.75)*min(1,d/18);
      berg(x,z,w,w*(.12+pow(rand(),2)*.56),w*(.4+rand()*.56),128+i*.37,a*.55,.46);
    }
    // Broken seracs where the glacier meets the channel.
    const finalSeed=seed;
    for(let j=0;j<21;j++){
      const u=(j+rand()*.68)/21;
      const w=1.13+rand()*2.85;
      berg(mix(-18,52,u)-3,mix(125,29,u)-4,w,w*(.74+rand()*1.19),w*.74,342+j,rand()*.38,.72);
    }
    seed=finalSeed;
    return [land,ice];
  }
  return {landscape,noise,rough,rand};
})();
