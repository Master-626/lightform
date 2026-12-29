// Shared optical model. The depth buffer stores (1 - near / viewZ).
const header = `#version 300 es
precision highp float;
precision highp int;
uniform vec3 eye, right, up, ahead;
uniform vec2 lens, res;
uniform float time, mirror, mode, rangeScale, haze;
const float near=.045;
vec4 project(vec3 p){
  vec3 v=p-eye;
  float z=dot(v,ahead);
  return vec4(dot(v,right)*lens.x,dot(v,up)*lens.y,z-2.*near,z);
}
vec3 ray(vec2 uv){
  vec2 k=(uv*2.-1.)/lens;
  return ahead+right*k.x+up*k.y;
}
float hash(vec2 v){
  vec3 q=fract(v.xyx*vec3(.1771,.1739,.1973));
  q+=dot(q,q.zxy+21.58);
  return fract(q.y*(q.z+q.x));
}
float sat(float a){return clamp(a,0.,1.);}
float sq(float t){return t*t;}
float luma(vec3 c){return dot(c,vec3(.25,.62,.13));}
`;
const atmosphere = `
vec3 mist(vec3 c, vec3 p, float d){
  float y=max(p.y,0.);
  float low=exp(-.22*y);
  float depth=max(d-2.,0.)*haze;
  float fog=1.-exp(-.00109*depth*depth-.005*depth);
  vec3 fogCol=mix(vec3(.008,.028,.081),vec3(.045,.212,.318),low);
  fogCol*=.9+smoothstep(7.,27.,p.z)*.36;
  if(mode==2.) fogCol*=vec3(1.7,.79,1.26);
  if(mode==3.) fogCol*=vec3(.9,1.2,1.04);
  vec3 glow=vec3(.062,.248,.409)*exp(-sq(p.x*.56)-sq((y-2.)*.38))*smoothstep(9.,28.,p.z);
  return mix(c,fogCol+glow,fog*.94);
}
`;
export const full =
  header +
  `
out vec2 tex;
void main(){
  tex=vec2(ivec2(gl_VertexID<<1,gl_VertexID)&2);
  gl_Position=vec4(tex*2.-1.,0.,1.);
}`;
export const sky =
  header +
  `
in vec2 tex;out vec4 frag;
void main(){
  vec3 r=normalize(ray(tex));
  frag=vec4(mix(vec3(.087,.31,.48),vec3(.012,.035,.103),sat(abs(r.y)*1.52))*rangeScale,1.);
}`;
export const mesh =
  header +
  `
layout(location=0)in vec3 position;
layout(location=1)in vec3 normal;
layout(location=2)in vec3 color;
layout(location=3)in float surface;
layout(location=4)in vec2 mapping;
out vec3 p,n,albedo;
out vec2 uv;
flat out int mat;
void main(){
  p=position;n=normal;albedo=color;uv=mapping;mat=int(surface);
  gl_Position=project(p*vec3(1,mirror,1));
}`;
export const empty = header + `out vec4 frag;void main(){frag=vec4(0.);}`;
export const surface =
  header +
  atmosphere +
  `
in vec3 p,n,albedo;
in vec2 uv;
flat in int mat;
out vec4 frag;
uniform sampler2D atlas,noiseTex;
const int count=26;
uniform vec4 positions[count];
uniform vec3 colors[count];
void main(){
  vec3 N=normalize(n),V=eye*vec3(1,mirror,1)-p;
  float dist=length(V);
  V/=dist;
  vec3 base=albedo,emit=vec3(0.);
  vec2 wall=abs(N.x)>.55?p.zy:p.xy;
  if(abs(N.y)>.65)wall=p.xz;
  vec3 grime=texture(noiseTex,wall*vec2(.87,.116)).rgb;
  vec3 fine=texture(noiseTex,wall*1.13).rgb;
  vec3 decal=texture(atlas,uv).rgb;
  float grating=1.;
  if(mat==0){
    vec2 seams=abs(fract(wall*vec2(.75,.96))-.5);
    grating=.65+.35*smoothstep(.001,.01,min(seams.x,seams.y));
    base*=grating*clamp(.38+.51*grime.g+.51*grime.b+.4*fine.r,.31,1.3);
  }
  if(mat==2){emit=base;base=vec3(0.);}
  if(mat==3){base*=decal;}
  if(mat==4){
    emit=base*decal*decal*(.837+.236*grime.r);
    base=vec3(.046,.055,.072);
  }
  if(mat==5){
    float slats=fract(p.z*6.);
    emit=base*(.56+grime.g*.44)*(.8+.2*step(.077,slats));
    base=vec3(.03);
  }
  if(mat==6){
    float phase=p.y*99.;
    base*=.68+.2*sin(phase)+.12*cos(phase*2.);
    N=normalize(N+vec3(0,.135*cos(phase),0));
  }
  if(mat==9){
    vec2 st=wall*vec2(1.41,1.03);
    vec2 q=fract(st);
    float r=hash(floor(st));
    if(r>.62&&q.x>.34&&q.y>.53)emit=r>.91?vec3(.66,.23,.062):vec3(.013,.267,.46);
  }
  float wet=mat==8?.035:(mat==0?.51:.81);
  N=normalize(N+(vec3(fine.r,grime.r,fine.g)-.5)*wet*(mat==0?.35:.107));
  float fres=pow(1.-sat(dot(V,N)),3.);
  vec3 R=reflect(-V,N);
  float ao=.41+.59*smoothstep(.0,.61,p.y);
  vec3 diffuse=vec3(.023,.058,.102)*(.49+.51*N.y);
  vec3 specular=vec3(.007,.019,.037)*smoothstep(-.12,.77,R.y)*(.18+fres);
  for(int i=0;i<count;i++){
    vec3 offset=positions[i].xyz-p;
    float d2=dot(offset,offset);
    float att=1./(d2+.37*positions[i].w*positions[i].w+.14);
    vec3 L=offset*inversesqrt(d2+.0001);
    vec3 energy=colors[i]*max(0.,att-.006);
    float ndl=dot(N,L);
    diffuse+=energy*(.02+.202*max(ndl,0.));
    float spec=max(0.,dot(R,L));
    spec*=spec;spec*=spec;spec*=spec;spec*=spec;
    specular+=energy*spec*spec*(.091+.283*fres);
  }
  vec3 stain=texture(noiseTex,wall*vec2(.61,.072)).rgb;
  float grimeLine=smoothstep(.47,.73,stain.b+.12*(stain.g-.5));
  base*=1.-.51*grimeLine;
  if(mat==6){
    float smudge=smoothstep(.55,.586,stain.b+.091*(fine.r-.5));
    base*=vec3(.91,1.,1.1)*(1.-.34*smudge);
  }
  if(mat==1||mat==6){
    float seam=min(min(uv.x,1.-uv.x),min(uv.y,1.-uv.y));
    base+=vec3(.35)*smoothstep(.966,1.,1.-seam)*step(.43,fine.g);
  }
  vec3 result=ao*(diffuse*pow(base,vec3(1.76))*(.038+grime.b*.86+fine.r*.84)+specular*wet);
  if(mat==7){
    float rib=.37+.63*abs(N.y);
    float r=distance(p.xz,vec2(-.069,9.264));
    float panel=1.-.45*smoothstep(.33,.82,r);
    float seam=1.-.28*(1.-smoothstep(.003,.009,abs(r-.712)));
    result=vec3(1.54,.008,.023)*rib*sq(.86+.163*grime.g)*sq(albedo.r)*panel*seam+result*.12+vec3(.15,.009,.012)*fres;
  }
  if(mat==10){
    vec3 edge=mix(vec3(.53,.052,.067),vec3(.047,.448,.605),smoothstep(-.36,.13,p.x));
    result=result*.379+edge*pow(fres,1.45)*(.48+.71*fine.g)*smoothstep(.08,.8,p.y);
  }
  if(mat==8)result+=vec3(.024,.127,.16)*fres;
  result+=emit;
  frag=vec4(mist(result,p,dist)*rangeScale,1.);
}`;
export const ground =
  header +
  `
out vec2 world;
void main(){
  vec2 corners[4]=vec2[4](vec2(-4.,-12.),vec2(4.,-12.),vec2(-4.,51.),vec2(4.,51.));
  world=corners[gl_VertexID];
  gl_Position=project(vec3(world.x,0,world.y));
}`;
export const road =
  header +
  atmosphere +
  `
uniform sampler2D reflection,noiseTex,contact;
in vec2 world;out vec4 frag;
// Two independent grids of bounded ring trains. Slopes disturb the mirror, not the albedo.
vec3 impact(vec2 p,float phase){
  vec2 cell=floor(p);
  vec3 rnd=textureLod(noiseTex,(cell+.5)/512.,0.).rgb;
  vec2 q=fract(p)-.24-rnd.rg*.52;
  float life=fract(time*(.83+rnd.r*.63)+phase+rnd.b*7.);
  float r=length(q);
  float u=r-life*.41;
  float f=sin(u*117.)*(1.-smoothstep(.005,.072,abs(u)))*(1.-life)*smoothstep(0.,.051,life);
  return vec3(q/(r+.002)*f,abs(f));
}
void main(){
  vec2 screen=gl_FragCoord.xy/res;
  vec3 p=vec3(world.x,0,world.y),v=eye-p;
  float d=length(v);
  v/=d;
  vec3 noise=texture(noiseTex,world*.151).rgb;
  vec3 medium=texture(noiseTex,world*.633).rgb;
  vec3 fine=texture(noiseTex,world*vec2(1.4,2.26)).rgb;
  vec2 grit=texture(noiseTex,world*vec2(.232,.87)).rg;
  float pool=.6*noise.b+.27*medium.b+.13*medium.g+.072*(fine.r-.5);
  float water=smoothstep(.471,.532,pool+.062*(grit.x-.5));
  float pebble=sat(.24+1.27*grit.x+.68*(fine.r-.5));
  if(mode==1.)water=max(water,.81*(1.-smoothstep(.06,.87,noise.g))*(1.-smoothstep(.1,1.7,abs(p.x))));
  float rough=mix(.43+.56*pebble,.058+.036*medium.g,water);
  float boundary=abs(world.x);
  float paint=(1.-smoothstep(.026,.046,abs(boundary-2.126)+.052*(fine.g-.5)))*step(.26,medium.g+fine.r*.23);
  float gutter=smoothstep(2.23,2.28,boundary);
  float gaps=step(.947,fract(world.y*1.21))*gutter;
  float occlusion=1.-texture(contact,(world+vec2(4,10))/vec2(8,64)).a*.92;
  occlusion*=1.-.77*smoothstep(2.21,2.5,boundary);
  vec3 ripple=impact(world*1.85,.0)+impact(world*2.7+13.417,.4);
  ripple*=1.-smoothstep(7.,15.,d);
  vec2 slope=(vec2(medium.g,noise.g)-.5)*vec2(.019,.053);
  slope+=(vec2(fine.g,grit.y)-.5)*vec2(.023,.226);
  slope+=(vec2(grit.x,fine.r)-.5)*vec2(.034,.37);
  slope*=rough;
  slope+=ripple.xy*vec2(.085,.247);
  slope*=min(1.,4.5/d);
  float lod=rough*1.25+.38;
  vec3 sheen=vec3(0.);
  for(int i=-3;i<=3;i++){
    float t=float(i)/3.;
    vec2 uv=screen+slope+vec2(0.,t*rough*.164*min(1.,8./d));
    sheen+=textureLod(reflection,clamp((uv-.5)*.756+.5,.001,.999),lod).rgb*(1.-.61*abs(t));
  }
  sheen/=4.56*rangeScale;
  float fres=.62+.38*pow(1.-sat(v.y),3.);
  float gritSpec=sat(1.28*texture(noiseTex,world*.163).r+.81*(fine.r-.5));
  float reflectivity=mix(.13+.58*pebble*gritSpec,.84+.12*grit.x,water)*fres;
  vec3 roadCol=vec3(.01,.019,.033)*(.078+gritSpec*pebble*1.29);
  // Grazing microfacets stretch small highlights into broken columns.
  vec3 glints=vec3(0.);
  vec2 jitter=(grit-.5)*vec2(.021,.23);
  for(int j=-2;j<=2;j++){
    vec2 q=screen+jitter+vec2(0.,float(j)*.065-.111);
    glints+=textureLod(reflection,(q-.5)*.756+.5,3.15).rgb;
  }
  glints*=.2/rangeScale;
  float facets=sq(gritSpec)*sat(fine.g*1.64);
  roadCol+=glints*(1.-.81*water)*facets*.63;
  roadCol+=sheen*reflectivity;
  roadCol+=ripple.z*(.067+sheen*.26)*(.46+water);
  roadCol+=paint*vec3(.22,.153,.068)*(.056+medium.r)*(.24+sheen);
  roadCol*=occlusion*(1.-.95*gaps);
  frag=vec4(mist(roadCol,p,d)*rangeScale,1.);
}`;
export const rainVert =
  header +
  `
out vec2 drop;
out vec3 intensity;
void main(){
  float id=float(gl_InstanceID);
  vec3 seed=vec3(hash(vec2(id,1.)),hash(vec2(id,2.)),hash(vec2(id,3.)));
  float k=hash(vec2(id,7.));
  float z=mod(seed.z*26.-eye.z+3.,26.)-3.+eye.z;
  float h=fract(seed.y-time*(.613+.35*k))*11.;
  float x=seed.x*7.-3.5+(h-4.)*.106+.06*sin(time+z*.7);
  vec3 p=vec3(x,h,z);
  float d=length(p-eye);
  float spark=pow(k,4.);
  float len=(.098+spark*.274)*(.6+.76*seed.y);
  float width=.0021+d*.0008+spark*.00335;
  drop=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.;
  p+=vec3(.107,1.,.016)*drop.y*len*.5+right*drop.x*width;
  float mist=exp(-.062*d)*smoothstep(.12,1.3,d);
  vec3 light=mix(vec3(.89,.154,.23),vec3(.12,.58,.88),smoothstep(-2.,1.,x));
  float lit=(exp(-.68*sq(z-9.804)-sq(x-1.25))+exp(-.48*sq(z-14.13)-sq(x+1.25)))*step(h,4.2);
  intensity=(.36+light)*(.073+.277*spark)*mist*(1.+lit*3.1)*rangeScale;
  gl_Position=project(p);
}`;
export const rain =
  header +
  `
in vec2 drop;in vec3 intensity;out vec4 frag;
void main(){frag=vec4(intensity*(1.-abs(drop.x))*(1.-drop.y*drop.y),0.);}
`;
export const airVert =
  header +
  `
uniform vec3 center;
uniform vec2 size;
out vec2 local;
void main(){
  local=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.-1.;
  gl_Position=project(center+right*size.x*local.x+up*size.y*local.y);
}`;
export const air =
  header +
  `
uniform vec3 center, tint, source;
uniform float vapor,angle;
uniform sampler2D zTex,noiseTex;
in vec2 local;out vec4 frag;
void main(){
  vec2 uv=gl_FragCoord.xy/res;
  vec3 v=ray(uv);
  float depth=near/(1.-texture(zTex,uv).r+.000001);
  float t=dot(center-eye,ahead);
  if(vapor>0.){
    vec3 p=eye+v*t-source;
    float y=p.y, tm=time*.39+source.x*783.311;
    vec2 q=vec2(dot(p,right),y);
    float w=.433+.52*max(0.,y);
    q.x+=.16*y-.089*sin(y*4.-tm*1.89);
    vec2 a=q-vec2(-tm*.21,tm);
    vec2 bend=texture(noiseTex,a*.274).bg-.5;
    bend+=.5*(texture(noiseTex,(a+.28*bend)*.41+tm*.04).bg-.5);
    q.x+=bend.x*.73;
    float smoke=texture(noiseTex,(a+.292*bend)*.39).b;
    smoke+=.33*texture(noiseTex,(a-.182*bend)*.87).b;
    smoke+=.12*texture(noiseTex,a*1.82).b;
    float f=smoothstep(.302,1.17,smoke)*exp(-sq(q.x/w)*1.81-max(0.,y)*1.23);
    f*=smoothstep(-.02,.06,y)*(1.-smoothstep(1.,2.46,y));
    f*=smoothstep(-.54,.35,depth-t)*(1.-smoothstep(.73,1.,abs(local.x)));
    frag=vec4(f*tint*vapor*rangeScale,f*vapor*.52);
  }else{
    // Integrate the illuminated section of the eye ray through the cone.
    float stepSize=source.y*angle*.298;
    float start=t-stepSize*4.5;
    float sum=0.;
    for(int i=0;i<10;i++){
      float z=start+float(i)*stepSize;
      vec3 p=eye+v*z-source;
      float radius=.12+angle*max(0.,-p.y);
      float falloff=sat(1.-dot(p.xz,p.xz)/(radius*radius));
      float density=falloff*sat(-p.y*6.)*sat((source.y+p.y)*3.);
      sum+=smoothstep(-stepSize,stepSize,depth-z)*density*stepSize/(.39+p.y*p.y*.78);
    }
    frag=vec4(tint*sum*rangeScale*(mode==2.?.69:mode==3.?.69:1.),0.);
  }
}`;
const post =
  header +
  `
in vec2 tex;out vec4 frag;
uniform sampler2D src, glow;
uniform vec2 pixel;
uniform float first;
`;
export const down =
  post +
  `
void main(){
  vec2 p=pixel*.75;
  vec3 result=(texture(src,tex+p).rgb+texture(src,tex-p).rgb+
    texture(src,tex+p*vec2(1,-1)).rgb+texture(src,tex+p*vec2(-1,1)).rgb)*.25;
  float peak=max(max(result.r,result.g),result.b)/rangeScale;
  if(first>.5)result*=smoothstep(.15,.81,peak);
  frag=vec4(result,1.);
}`;
export const reconstruct =
  post +
  `
void main(){
  vec3 halo=vec3(0.);
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){
    vec2 delta=vec2(float(x)*1.41,float(y)*.85)*pixel;
    halo+=texture(glow,tex+delta).rgb*float((2-abs(x))*(2-abs(y)));
  }
  frag=vec4(texture(src,tex).rgb+.88*halo/16.,1.);
}`;
export const finish =
  post +
  `
uniform sampler2D flare;
vec3 antialias(vec2 uv){
  vec3 mid=texture(src,uv).rgb;
  vec3 a=texture(src,uv+pixel*vec2(-.7,-.7)).rgb;
  vec3 b=texture(src,uv+pixel*vec2(.7,-.7)).rgb;
  vec3 c=texture(src,uv+pixel*vec2(-.7,.7)).rgb;
  vec3 d=texture(src,uv+pixel*vec2(.7,.7)).rgb;
  vec2 edge=vec2(luma(c+d-a-b),luma(a+c-b-d));
  vec2 dir=edge*inversesqrt(dot(edge,edge)+.00001)*pixel;
  float contrast=smoothstep(.032,.28,length(edge)/rangeScale);
  vec3 filtered=(texture(src,uv+dir*.66).rgb+texture(src,uv-dir*.66).rgb)*.5;
  return mix(mid,(a+b+c+d)*.158+filtered*.368,.071+contrast*.32);
}
vec3 film(vec3 x){
  x=max(x-.002,0.);
  vec3 y=x*(2.51*x+.03)/(x*(2.43*x+.59)+.14);
  return pow(clamp(y,0.,1.),vec3(.485));
}
void main(){
  vec2 center=tex-.5;
  vec2 offset=center*dot(center,center)*.005;
  vec3 col=antialias(tex);
  col.rb=mix(col.rb,vec2(texture(src,tex+offset).r,texture(src,tex-offset).b),.28);
  vec3 halo=texture(glow,tex).rgb;
  vec3 line=vec3(0.);
  for(int i=-5;i<=5;i++){
    float f=float(i)*.2;
    line+=texture(flare,tex+vec2(f*.084,0.)).rgb*(1.-abs(f)*.77);
  }
  col=(col+.182*halo+.014*line)/rangeScale;
  col*=1.-1.25*dot(center,center);
  if(mode==1.)col*=vec3(.836,1.01,1.12);
  if(mode==2.)col*=vec3(1.04,.727,1.32);
  if(mode==3.)col*=vec3(1.17,.942,.812);
  col=film(col*.92);
  col=mix(vec3(luma(col)),col,1.11);
  float g=hash(gl_FragCoord.xy+fract(time)*1264.);
  col+=.024*(g-.5)+vec3(.014,.019,.034);
  frag=vec4(col,1.);
}`;
