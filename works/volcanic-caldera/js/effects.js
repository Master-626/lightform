import {vents,falls,crater} from './landscape.js';

export const ashColumn = `
in vec2 uv;
out vec4 color;
uniform sampler3D ash;
uniform float steps;

float density(vec3 p) {
  float h=max(0.,p.y);
  vec2 wind=vec2(.19*h+.018*h*h+.36*sin(h*1.21-time),.12*h);
  float radius=2.83+h*.68+1.02*sin(.77*h-1.17*time);
  vec2 offset=(p.xz-wind)/vec2(1.19,.82);
  float envelope=1.08-length(offset)/radius;
  if (envelope<-.84) return 0.;
  vec3 advect=p-vec3(.81,1.36,-.21)*time;
  // An off-axis basis breaks up alignment with the lattice of the volume.
  vec3 coord=mat3(.80,-.60,.0, .48,.64,-.60, .36,.48,.80)*advect/1.18;
  float large=textureLod(ash,coord*.028,0.).r-.50;
  float small=textureLod(ash,coord*.083+large*.054,0.).r-.50;
  float detail=textureLod(ash,advect*.216+small*.069,0.).r-.50;
  float body=envelope+large*1.81+small*.74+detail*.36;
  // Fade the plume at all four sides of the ray-march bounds.
  vec2 margin=min(p.xz+vec2(14.,18.),vec2(66.,22.)-p.xz);
  float fade=smoothstep(0.,3.,min(margin.x,margin.y));
  return fade*smoothstep(-.10,.58,body)*smoothstep(-1.5,1.,p.y)*(1.-smoothstep(24.,38.,p.y));
}

void main() {
  vec2 q=(uv*2.-1.)*lens;
  vec3 rd=normalize(forward+right*q.x+up*q.y);
  vec3 ro=eye-cone;
  vec3 a=(vec3(-14.,-1.6,-18.)-ro)/rd;
  vec3 b=(vec3(66.,39.,22.)-ro)/rd;
  vec3 lower=min(a,b),upper=max(a,b);
  float entry=max(0.,max(lower.x,max(lower.y,lower.z)));
  float exitAt=min(upper.x,min(upper.y,upper.z));
  if(exitAt<=entry) discard;
  float stride=(exitAt-entry)/steps;
  vec3 jitter=fract(gl_FragCoord.xyx*vec3(.1617,.1189,.5611));
  jitter+=dot(jitter,jitter.zxy+21.44);
  float t=entry+stride*fract((jitter.x+jitter.y)*jitter.z);
  vec4 sum=vec4(0.);
  float depth=exitAt;
  vec3 fire=vec3(4.6,.41,.023)*(1.+.16*sin(4.6*time)+.115*sin(7.*time));
  for(int i=0;i<48;i++) {
    if(t>=exitAt || sum.a>.988) break;
    vec3 p=ro+rd*t;
    float d=density(p);
    if(d>.005) {
      depth=min(depth,t);
      float trans=1.-exp(-d*.98*stride);
      float scatter=sat(.11+.74*(d-density(p+vec3(-1.4,1.43,-.72))));
      vec3 lit=vec3(.014,.012,.027)+mix(vec3(.39,.125,.065),vec3(.066,.085,.206),night)*scatter;
      // Trace a short, second extinction path toward the setting sun.
      float back=density(p+vec3(-2.65,2.8,-2.24));
      lit+=mix(vec3(.64,.253,.082),vec3(.129,.137,.345),night)
           *exp(-back*5.1)*scatter*smoothstep(1.,6.,p.y);
      float h=max(p.y,0.);
      lit+=fire*exp(-.33*h)*(.24+1.25*scatter+.48*d);
      lit+=vec3(.49,.26,1.41)*arcLight()*exp(-.297*length(p-vec3(-2.,10.5,4.)));
      sum+=vec4(lit,1.)*trans*(1.-sum.a);
    }
    t+=stride;
  }
  if(sum.a<.003) discard;
  float z=depth*dot(rd,forward);
  gl_FragDepth=1.000202-.0605/z;
  color=vec4(sum.rgb*scaleHDR,sum.a);
}`;

// Groups are drawn in batches. Only initial conditions go across the bus.
export function particles() {
  let state=17391;
  const rand=()=>((state=Math.imul(state,16807)>>>0)/4294967296);
  const smoke=[],sparks=[];
  function emitter(out,[x,y,z],kind,scale,count) {
    for(let i=0;i<count;i++) {
      const r=rand(),s=rand(),t=rand(),k=rand();
      out.push(x,y,z,kind,scale,r,s,t,k);
    }
  }
  // Dust, cooling cinders and glowing ejecta.
  emitter(sparks,crater,2,1,1050);
  emitter(sparks,[0,0,0],0,1,1680);
  for(const [x,z,s] of vents) {
    emitter(smoke,[x,0,z],4,s*1.45,23);
    emitter(sparks,[x,0,z],1,s,s===1?2100:186);
  }
  for(const [x,z,h,w,yaw] of falls) {
    const foot=[x+Math.sin(yaw)*1.3,.0,z+Math.cos(yaw)*1.3];
    emitter(smoke,foot,4,w*.3,10);
    emitter(sparks,foot,3,w*.62,186);
  }
  for(let i=0;i<25;i++) emitter(smoke,[(rand()-.5)*35,0,rand()*34-25],5,.44+rand(),3);
  return {smoke:new Float32Array(smoke),sparks:new Float32Array(sparks)};
}

export const particleVertex = `
layout(location=0) in vec3 origin;
layout(location=1) in vec2 info;
layout(location=2) in vec4 seed;
out vec2 local;
out vec4 tint;
out vec3 rot;
uniform float viewport;
void main(){
  vec2 corners[6]=vec2[6](vec2(-1,-1),vec2(-1,1),vec2(1,1),vec2(1,1),vec2(1,-1),vec2(-1,-1));
  local=corners[gl_VertexID];
  float kind=info.x;
  float s=info.y;
  float a=seed.x*6.28318;
  vec2 unit=vec2(cos(a),sin(a));
  float t=seed.y;
  vec3 p=origin;
  float size=.1;
  vec3 velocity=vec3(0.);
  vec3 col=vec3(1.,.18,.014);
  float alpha=1.;
  if(kind<.5) {
    float speed=.47+seed.z*1.28;
    t=fract(t+time*speed*.085);
    float y=14.*t;
    p.xz+=unit*(5.+24.*sqrt(seed.w))+vec2(t*4.,0.);
    p.xz+=vec2(sin(y*.63+time*1.27+a*32.),cos(y*.8+a*13.))*1.15;
    p.y=y;
    size=.017+.056*sq(seed.z);
    velocity=vec3(1.7*cos(y*.63+time*1.27+a*32.),speed,0.);
    col=vec3(5.,.84,.038)*(.37+seed.w);
    alpha=(1.-smoothstep(.32,1.,t))*smoothstep(0.,.15,t)*(.6+.4*sin(time*3.+a*5.));
  } else if(kind<3.5) {
    float intensity=kind==2.?1.:kind==3. ? .31:.46+surge;
    float period=(.55+.89*seed.z)*sqrt(intensity*s);
    t=fract(t+time/period);
    float launch=time-period*t;
    float burst=.76+.22*sin(2.*launch+origin.x)+.12*cos(4.7*launch);
    // The vent sends up a tall pulse. Use launch time for the whole
    // trajectory so ejected drops never jump between ballistic arcs.
    if(kind==1.) burst*=1.+1.13*surgeWave(launch,surge);
    float height=(kind==2.? 8.4 : 4.34)*s*intensity;
    float span=s*intensity*(kind==2.?9.5:4.);

    float reach=.12+sq(seed.z)*burst;
    height*=reach;
    float dist=span*(.15+seed.w*.78)*(.36+reach*.76);
    vec2 pos=unit*(dist*t+.32*s);
    if(kind==2.) {
      pos+=unit*2.;
      height*=.82+.22*sin(launch*3.15);
    }
    if(kind==3.) pos.x+=s*(seed.w-.5);
    if(kind==1.) {
      pos.x+=s*(1.03+1.85*intensity)*(seed.w-.5);
      height*=1.2-.42*abs(seed.w-.5);

    }
    p+=vec3(pos.x,4.*height*t*(1.-t),pos.y);
    velocity=vec3(unit.x*dist,4.*height*(1.-2.*t),unit.y*dist);
    float molten=sq(1.-t);
    size=(.012+.077*sq(sq(seed.w)))*(kind==2.?1.35:s)*(.76+.18*intensity);
    if(kind==2.) size*=1.18;
    if(kind==1.) size*=.29+.29*min(1.,surge);
    if(kind==1. && seed.y>.93) size*=1.83;
    col=radiance(.58+molten*.48+seed.w*.25);
    if(kind==1. && seed.y>.93) col*=vec3(.54,.31,.25);
    alpha=(1.-smoothstep(.62,1.,t)*.77)*(.38+.85*seed.z);
    if(kind==1.) alpha*=min(1.,surge*.7+.22);
  } else {
    bool mist=kind==5.;
    t=fract(t+time*(.083+seed.w*.095));
    p.xz+=vec2(1.89*t+.61*sin(t*6.+a),0.)*s+unit*s*(.58+t*1.49);
    p.y=mist?s*t*1.65:s*(t*9.+.15);
    size=s*(mist?1.9:(.64+2.76*t));
    col=mix(vec3(.78,.094,.011),vec3(.062,.046,.057),smoothstep(.0,.43,t));
    alpha=sin(t*3.14159)*(mist ? .13:.47);
  }
  float angle=a+t*1.45;
  rot=vec3(cos(angle),sin(angle),seed.y);
  vec4 clip=project(p);
  vec2 direction=vec2(dot(velocity,right),dot(velocity,up));
  float stretch=length(direction)*(kind==2.? .021 : kind==1. ? .007:.009);
  vec2 axis=(stretch>.001)?normalize(direction):vec2(0.,1.);
  float minimum=max(0.,clip.w)*lens.y/viewport*1.35;
  float h=max(size,minimum);
  alpha*=size/h;
  vec2 corner=axis*local.y*(h+stretch)+vec2(axis.y,-axis.x)*local.x*h;
  clip.xy+=corner/lens;
  gl_Position=clip;
  tint=vec4(col*scaleHDR,alpha*smoothstep(.48,3.,clip.w));
}`;

export const spark = `
in vec2 local;
in vec4 tint;
out vec4 color;
void main(){
  float falloff=1.-smoothstep(.048,.71,dot(local,local));
  color=vec4(tint.rgb*tint.a*falloff*falloff,0.);
}`;
export const steam = `
in vec2 local;
in vec4 tint;
in vec3 rot;
out vec4 color;
void main(){
  vec2 at=mat2(rot.x,rot.y,-rot.y,rot.x)*local*.119+vec2(rot.z,-time*.019);
  vec3 n=field(at);
  float billow=1.-length(local)+.79*n.x+.41*n.b;
  float alpha=smoothstep(.16,.95,billow)*tint.a;
  color=vec4(tint.rgb*(1.+n.y*1.28)*alpha,alpha);
}`;

// Sheets of liquid rock between the vent and the spray. Each filament has
// its own burst period, spread direction and width, with shear near its crest.
export function fountain() {
  const data=[];
  for(let j=0;j<41;j++) {
    const phase=Math.sin((j+2)*1539.45)*.5+.5;
    const direction=j*2.4;
    const height=.28+Math.pow((j*5.7)%1,2)*.72;
    function v(x,f) {
      data.push(x,f,direction,height,phase);
    }
    for(let i=0;i<17;i++) {
      const a=i/17,b=(i+1)/17;
      v(-1,a);v(1,a);v(-1,b);
      v(-1,b);v(1,b);v(1,a);
    }
  }
  return new Float32Array(data);
}
export const jetVertex = `
layout(location=0) in vec2 st;
layout(location=1) in vec3 data;
out vec3 p;
out vec3 vFlow;
void main(){
  float s=st.x;
  float f=st.y;
  float a=data.x;
  vec2 dir=vec2(cos(a),sin(a));
  float r=data.z;
  float pulse=.79+.23*sin(time*3.1+a-f*2.)+.17*cos(time*4.2+a*.43-f);
  float level=surge+surgeWave(time-f*.33,surge)*1.11;
  float flare=mix(.39,1.,level*.63);
  float lengthY=(.71+level*3.15)*data.y*pulse;
  float h=(f*1.24-.24*f*f)*lengthY;
  vec3 warp=textureLod(drift,vec2(a*.73,(f-time*.86)*.44),1.).rgb-.5;
  vec2 pos=vec2(-3.+(r-.5)*(1.82+surge),-10.)+dir*flare*(.29+f*(.18+r)*1.46);
  float width=(.19+.33*r)*(1.-.79*f);
  pos+=s*width*vec2(dir.y,-dir.x)+warp.xy*(.11+.39*f);
  p=vec3(pos.x,h+warp.z*.39-.11,pos.y);
  vFlow=vec3(s,f,a);
  gl_Position=project(p);
}`;
export const jet = `
in vec3 p;
in vec3 vFlow;
out vec4 color;
void main(){
  float f=vFlow.y;
  vec2 coord=vec2(vFlow.x*.084+vFlow.z,vFlow.y*.42-.59*time);
  vec3 n=field(coord);
  vec3 fine=field(coord*2.9+n.xz*.076);
  float core=1.-abs(vFlow.x);
  float thickness=core*.34+.61+n.x+fine.z*.66-.96*f;
  if(thickness<0.) discard;
  float heat=.61+thickness*.41+fine.x*.38+n.g*.52;
  color=vec4(air(radiance(heat),p)*scaleHDR,1.);
}`;

// Forks of volcanic lightning. Generate several fixed 3D paths instead of
// resampling noise every frame. Each flash uses a different path.
export function leaders() {
  let seed=172;
  const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)-.5;
  const data=[];
  function segment(a,b,power,id) {
    if(power>.36) {
      data.push(...a,...b,power,id);
      return;
    }
    // Fine subdivisions on the secondary forks keep their tips from
    // forming long, straight line segments at full resolution.
    const v=b.map((p,i)=>p-a[i]),span=Math.hypot(...v);
    const count=Math.max(1,Math.ceil(span/.34));
    let prev=a;
    for(let j=1;j<=count;j++){
      const pt=j===count?b:a.map((p,k)=>p+v[k]*j/count+
        .094*Math.sin(j*26.5+k*18.4+a[1]*16.7));
      data.push(...prev,...pt,power,id);
      prev=pt;
    }
  }
  function bolt(a,b,power,id,level) {
    if(!level) return segment(a,b,power,id);
    const span=Math.hypot(...a.map((p,i)=>p-b[i]));
    const c=a.map((p,i)=>(p+b[i])*.5+rng()*span*.46);
    bolt(a,c,power,id,level-1);
    bolt(c,b,power,id,level-1);
    if(level>2&&level<6&&power>.38&&rng()>.06) {
      const tip=c.map((p,i)=>p+(b[i]-a[i])*.77+span*rng()*1.74);
      bolt(c,tip,power*.39,id,level-1);
    }
  }
  for(let i=0;i<3;i++){
    const side=i===1?-1:1;
    const origin=[2*side,9+rng()*4,7];
    const bend=[side*(14+rng()*5),7+rng()*3,6];
    const foot=[side*(11+rng()*4),-16,2];
    bolt(origin,bend,.83,i,5);
    bolt(bend,foot,.72,i,6);
    bolt(origin,[-9*side,3+rng()*8,4],.32,i,6);
  }
  return new Float32Array(data);
}
export const arcVertex=`
layout(location=0) in vec3 a;
layout(location=1) in vec3 b;
layout(location=2) in vec2 info;
uniform float viewport;
out vec2 local;
flat out float span,energy;
void main() {
  vec2 corners[6]=vec2[6](vec2(-1,-1),vec2(-1,1),vec2(1,1),vec2(1,1),vec2(1,-1),vec2(-1,-1));
  vec2 st=corners[gl_VertexID];
  vec3 v=b-a;
  vec2 screenDir=vec2(dot(v,right),dot(v,up));
  vec2 axis=screenDir/max(.0001,length(screenDir));
  vec4 clip=project(cone+mix(a,b,.5+.5*st.y));
  float size=max(.07,clip.w*lens.y/viewport*1.07);
  span=.5*length(screenDir)/size;
  local=vec2(4.2,span+4.2)*st;
  clip.xy+=(axis*st.y+vec2(axis.y,-axis.x)*st.x)*4.2*size/lens;
  gl_Position=clip;
  energy=arcLight()*info.x*min(1.,span*1.63)*.089/size;
  if(mod(floor((time+.72)/5.1),3.)!=info.y)gl_Position=vec4(2,2,2,1);
}`;
export const arcFrag=`
in vec2 local;
flat in float span,energy;
out vec4 color;
void main() {
  float d=length(vec2(local.x,max(0.,abs(local.y)-span)));
  float core=exp(-d*d*2.7);
  vec3 glow=vec3(.48,.18,1.)*exp(-d*1.02);
  color=vec4(scaleHDR*energy*(vec3(1.7,1.51,3.)*core+glow),0.);
}`;
