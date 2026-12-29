'use strict';
const head = `#version 300 es
precision highp float;
precision highp int;
uniform float t;
uniform vec2 size;
uniform float rangeScale;
uniform vec3 eye, rightDir, up, front;
uniform vec2 offset;
uniform float lens, sunRadius;
const float nearZ = .014, farZ = 350.;
// Stereographic lens. A spherical star stays circular even near the edge
// of a wide frame. Use the same radial depth for analytic and mesh hits.
vec3 cameraRay(vec2 xy){
  vec2 u=xy*vec2(size.x/size.y,1.)/lens;
  return normalize(front*(1.-.25*dot(u,u))+rightDir*u.x+up*u.y);
}
vec4 clip(vec3 p){
  vec3 v=p-eye;
  float z=.5*(dot(v,front)+length(v))+min(0.,dot(v,front)+.21*length(v));
  return vec4(vec2(dot(v,rightDir)*size.y/size.x,dot(v,up))*lens+offset*z,
              ((farZ+nearZ)*z - 2.*farZ*nearZ)/(farZ-nearZ), z);
}
float hash21(vec2 p) {
  vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
  q+=dot(q,q.yzx+19.19);
  return fract((q.x+q.y)*q.z);
}
float sat(float x){return clamp(x,0.,1.);}
// A fourth-root transfer gives dark nebulae more codes on RGBA8 devices.
// Half-float targets store the linear radiance directly.
vec3 encodeLight(vec3 c){
  if(rangeScale==1.) return c;
  return sqrt(sqrt(max(c,0.)*rangeScale));
}
vec3 readLight(vec3 c){
  if(rangeScale==1.) return c;
  vec3 sq=c*c;
  return sq*sq/rangeScale;
}
vec3 encodeGlow(vec3 c){
  if(rangeScale==1.) return c;
  vec3 sky=encodeLight(vec3(.005));
  return (encodeLight(c+.005)-sky)/(1.-sky);
}
`;
const fullscreen = head + `
out vec2 uv;
void main(){
  uv=vec2(gl_VertexID==1 ? 2. : 0., gl_VertexID==2 ? 2. : 0.);
  gl_Position=vec4(uv*2.-1.,0.,1.);
}`;

const skyFrag = head + `
in vec2 uv;
out vec4 frag;
uniform sampler2D noiseMap;
uniform vec3 moon;
uniform float corona;
float field(vec3 p) {
  vec3 i=floor(p);
  vec3 f=p-i;
  f=f*f*(3.-2.*f);
  vec2 st=i.xy+i.z*vec2(67.,43.)+f.xy+.5;
  vec2 ab=textureLod(noiseMap,st/256.,0.).rg;
  return mix(ab.r,ab.g,f.z);
}
float fbm(vec3 q) {
  float a=field(q)*.515; q=q.zxy*2.03+23.3;
  a+=field(q)*.25; q=q.yzx*2.09-12.1;
  a+=field(q)*.134; q=q.yzx*2.13+25.78;
  a+=field(q)*.067; q=q.zxy*2.15-8.35;
  return a+field(q)*.034;
}
vec3 galaxy(vec3 d) {
  vec3 p=d*6.;
  float dust=fbm(p*4.7+fbm(p)*2.);
  float n=fbm(p+vec3(dust*.85,1.,dust));
  float band=abs(dot(d,normalize(vec3(.55,1.,.17)))+(n-.5)*.234);
  float veil=exp(-band*6.3);
  float mist=n*.68+dust*.59-.347;
  float hot=pow(max(mist,0.),3.)*veil;
  float small=field(p*49.)*.56+field(p*21.)*.44;
  vec3 cloud=mix(vec3(.018,.082,.215), vec3(.161,.229,.303),smoothstep(.40,.73,n));
  float lane=1.-.81*exp(-abs(band-.059-dust*.061)*36.);
  float stars=pow(field(p*515.),10.)*.26*veil*(hot*3.+.084);
  return vec3(.00072,.0016,.0041)+vec3(.003,.008,.019)*mist+
    cloud*(hot*3.32+veil*.017)*(.39+small)*lane+vec3(.57,.84,1.)*stars;
}
vec3 moonColor(vec3 n,vec3 pos,vec3 d) {
  vec3 l=normalize(-pos);
  float f=fbm(n*12.5+fbm(n*6.)*1.2);
  float m=fbm(n*53.+215.);
  float low=fbm(n*3.7);
  float day=smoothstep(-.042,.16,dot(l,n)+(m-.5)*.32);
  float rim=1.-sat(dot(n,-d));
  float dif=max(.0,dot(l,n));
  return vec3(.0017,.005,.013)*(.52+f)+vec3(1.,.56,.3)*day*(.03+dif)*pow(f*.7+m*.23+low*.34,3.)+
    pow(rim,3.)*(vec3(.021,.054,.106)+vec3(1.,.73,.46)*day*.75);
}
vec3 starSurface(vec3 n, float mu){
  float s=t*.058;
  float a=t*.018;
  n.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*n.xz;
  vec3 p=n*6.;
  vec3 swirl=vec3(fbm(p+s*.35),fbm(p.zxy+87.5-s*.47),fbm(p.yzx+32.+s*.29))-.5;
  vec3 w=p+swirl*1.54;
  float a1=fbm(w*1.35+s*.41);
  float a2=fbm(w*3.8+1.42*a1-s*.67);
  float grain=fbm(n*108.+swirl*3.2+s);
  float cell=field(n*164.+s+grain*1.3);
  float lace=1.-abs(a2-.5)*2.;
  float hot=.485*a1+.245*a2+.17*grain+.10*cell;
  float cold=smoothstep(.53,.84,field(w*.52+.6))*(1.-smoothstep(.25,.48,hot));
  float energy=clamp(.145+mu*.392+1.79*(hot-.5)-cold*.23,.04,1.);
  vec3 lava=mix(vec3(.72,.028,.0015),vec3(3.45,.485,.012),smoothstep(.05,.53,energy));
  lava=mix(lava,vec3(6.4,2.83,.64),smoothstep(.42,1.,energy));
  lava+=pow(lace,9.)*vec3(.57,.214,.041)*smoothstep(.43,.63,grain);
  lava+=vec3(3.43,1.29,.455)*pow(mu,5.35);
  return lava*(1.-cold*.51)+vec3(4.2,1.47,.27)*exp(-mu*19.);
}
// Turbulent plasma arches in a star-centred tangent frame. The height and
// width of the field lines change independently as matter flows outwards.
float arch(vec2 p,float centre,float width,float height,float noise,float phase) {
  float x=atan(sin(p.x-centre),cos(p.x-centre))/width;
  float y=(p.y-.012)/height;
  x+=y*.32;
  float r=length(vec2(x,y));
  float f=r-1.+noise*.38+.071*sin(phase+y*3.+x*2.);
  return exp(-abs(f)*22.)+.43*exp(-abs(f+.19)*38.)+
    .16*exp(-abs(f+.32)*9.)+.19*exp(-abs(f-.14)*49.);
}
vec3 plasma(vec3 q, float h, vec3 v, out float mask) {
  float theta=atan(q.y,q.x);
  float s=t*.125;
  float turb=fbm(v*8.+s*.38)-.5;
  float fil=fbm(v*43.+turb*3.2-s*.41)-.5;
  float rays=fbm(v*76.+fil*1.7+turb*6.);
  float wave=fbm(v*20.-11.*h+s*.45);
  float streamer=fbm(v*4.-2.);
  float depth=h*max(.85,3.3-3.2*streamer);
  float glow=exp(-depth*4.24)*(.043+rays*rays*.57);
  float striation=field(v*176.+turb*2.+h*.46);
  glow+=exp(-depth*1.88)*pow(rays+.15*striation,5.)*.19;
  float jet=pow(max(0.,wave*1.26+fil*.28),3.6);
  float fire=exp(-depth*13.5)*(jet*4.7+.12)*(.59+.84*striation);
  float flare=0.;
  if(h<.58){
    vec2 p=vec2(theta,h);
    float curl=turb+fil*.83+(wave-.5)*.68;
    flare=arch(p,1.96,.20,.285+.036*sin(s),curl,s)+
          arch(p,.49,.109,.178,curl,s+3.)+
          arch(p,-2.92,.12,.125,curl,s*.7)+
          arch(p,-.78,.165,.26+.028*sin(s),curl,-s);
    flare*=max(0.,wave*1.74+fil+.22*striation);
  }
  mask=sat(fire+glow+flare*.85);
  return vec3(1.,.174,.014)*(glow*1.21+.86*fire+.81*flare)+
    vec3(2.35,.92,.13)*(exp(-h*103.)+.65*max(fire-.57,0.)+.46*flare*flare);
}
void main() {
  vec2 ndc=uv*2.-1.-offset;
  vec3 d=cameraRay(ndc);
  float dist=length(eye);
  vec3 axis=-eye/max(.0001,dist);
  float along=-dot(d,eye);
  vec3 impact=(eye+d*along)/sunRadius;
  float rr=length(impact);
  float z=farZ;
  float mask=0.;
  vec3 color;
  if(rr<1. && along>0.){
    float mu=sqrt(max(0.,1.-rr*rr));
    z=max(.022,along-sunRadius*mu);
    vec3 n=impact-d*mu;
    color=starSurface(n,mu);
    mask=1.;
  }else{
    color=galaxy(d);
    vec3 ma=moon-eye;
    float at=dot(ma,d);
    float rad=.73;
    vec3 b=(d*at-ma)/rad;
    if(at>.0 && dot(b,b)<1.) {
      z=at-rad*sqrt(1.-dot(b,b));
      color=moonColor(normalize(d*z-ma),moon,d);
    }
    if(along>0. && z>along){
      float h=max(0.,rr-1.);
      vec3 v=normalize(impact);
      if(h<1.67 && corona>0.){
        vec3 basis=normalize(cross(axis,abs(axis.y)>.999?vec3(0.,0.,1.):vec3(0.,1.,0.)));
        vec3 q=vec3(dot(v,basis),dot(v,cross(basis,axis)),0.);
        color+=plasma(q,h,v,mask)*corona;
        mask*=min(corona,1.);
      }
      float veil=exp(-h*2.25);
      color+=vec3(.091,.021,.0026)*veil*corona;
    }
  }
  if(dist<sunRadius) {color=vec3(6.,2.8,.7);z=.02;}
  float Z=z==farZ?farZ:max(nearZ,.5*(dot(d,front)+1.)*z);
  gl_FragDepth=clamp(farZ*(1.-nearZ/Z)/(farZ-nearZ),0.,1.);
  frag=vec4(encodeLight(color),mask);
}`;

const starVert=head+`
layout(location=0) in vec3 direction;
layout(location=1) in vec3 info;
out vec3 light;
out float flare;
void main(){
  vec4 p=clip(eye+direction*235.);
  gl_Position=p;
  flare=smoothstep(.959,1.,info.x);
  float scale=clamp(min(size.y,size.x*.89)/772.,.76,1.82);
  gl_PointSize=scale*(1.28+1.64*info.x+12.*flare);
  float value=(.115+.62*info.x+1.87*flare)*(.85+.15*sin(info.z*325.+t*info.y*1.8));
  light=mix(vec3(.51,.74,1.),vec3(1.,.8,.61),info.z)*value;
}`;
const starFrag=head+`
in vec3 light;
in float flare;
out vec4 frag;
void main(){
  vec2 p=abs(gl_PointCoord-.5);
  float d=length(p);
  float peak=exp(-d*d*(14.+flare*548.));
  float halo=(exp(-d*17.)+.291*exp(-min(p.x,p.y)*98.-d*8.))*(1.-smoothstep(.21,.49,d));
  frag=vec4(encodeGlow(light*(peak+flare*halo)),0.);
}`;

const ringVert=head+`
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec4 base;
layout(location=3) in vec4 dims;
layout(location=4) in float seed;
uniform float spin;
out vec3 world, N;
out vec2 surface,edge,span;
flat out float random;
flat out int matID;
void main(){
  matID=int(base.w);
  random=seed;
  vec3 local=position*dims.xyz;
  float angle=base.x+spin+(local.x+position.y*dims.w)/14.4;
  float c=cos(angle), s=sin(angle);
  vec3 radial=vec3(s,0.,c), tangent=vec3(c,0.,-s);
  world=radial*(base.z+local.z)+vec3(0.,base.y+local.y,0.);
  N=tangent*normal.x+radial*normal.z+vec3(0.,normal.y-normal.x*dims.w/dims.y,0.);
  surface=normal.x!=0.?local.zy:normal.y!=0.?local.xz:local.xy;
  span=normal.x!=0.?dims.zy:normal.y!=0.?dims.xz:dims.xy;
  edge=surface/span;
  gl_Position=clip(world);
}`;

const ringFrag=head+`
in vec3 world,N;
in vec2 surface,edge,span;
flat in float random;
flat in int matID;
uniform sampler2D hull;
uniform float lights;
out vec4 frag;
void main(){
  vec3 n=normalize(N),l=normalize(-world),v=normalize(eye-world);
  float facing=sat(abs(dot(n,v)));
  float sun=dot(n,l);
  vec2 st=surface+vec2(random,fract(random*43.15));
  vec4 plate=texture(hull,st*.76);
  vec4 trim=texture(hull,st*2.61);
  float footprint=length(fwidth(surface));
  float closeUp=1.-smoothstep(.0015,.011,footprint);
  vec2 border=(.5-abs(edge))*span;
  float width=min(border.x,border.y);
  float lip=1.-smoothstep(.0,.005,width);
  float line=1.-smoothstep(.0,.0018,abs(width-.012));
  float base=(plate.r*.83+trim.r*.42)*(.64+.69*random);
  float gloss=trim.a*.5+plate.a*.73;
  float material=matID==1?.27:matID==2?.36:matID==3?1.41:matID==4?.92:1.;
  vec3 albedo=vec3(.246,.326,.447);
  if(matID==4) albedo=vec3(.53,.284,.113);
  if(matID==7) {
    vec2 cell=abs(fract(surface*vec2(17.,39.))-.5);
    float edgeLine=smoothstep(.444,.49,max(cell.x,cell.y))*closeUp;
    albedo=vec3(.019,.066,.138)+edgeLine*vec3(.21,.25,.29);
    base=.81+plate.a*.21;
  }
  float ao=mix(.48,.99,smoothstep(.15,.675,abs(world.y)));
  // An irregular skyline catches light above the shade of the rails.
  float deck=smoothstep(.35,.41,abs(world.y))*(1.-smoothstep(.51,.73,abs(world.y)));
  float outer=smoothstep(13.52,14.82,length(world.xz));
  ao*=1.-.45*deck*outer;
  float rim=pow(1.-facing,3.);
  float skylight=.058+.082*max(0.,n.y)+.061*max(.0,dot(n,vec3(-.5,.4,.7)));
  float shadow=smoothstep(-.17,.16,sun);
  float diff=shadow*(.077+max(0.,sun)*.89);
  vec3 daylight=vec3(1.,.494,.181);
  vec3 light=skylight*vec3(.57,.78,1.06)+diff*daylight;
  float spec=max(0.,dot(reflect(-l,n),v));
  float shine=pow(spec,55.);
  float reflectance=pow(max(0.,dot(reflect(-v,n),normalize(vec3(.3,.65,.67)))),12.);
  vec3 col=light*albedo*base*material*(1.-.77*line*closeUp)*ao;
  col+=vec3(.043,.081,.139)*(reflectance*.75+rim*.53)*gloss;
  col+=daylight*(1.76*shine*shadow+.11*rim*shadow)*gloss*gloss*ao;
  float grazing=pow(max(0.,dot(-l,v)),4.);
  float bounce=smoothstep(.4,.95,abs(world.y))*(1.-outer*.52);
  col+=daylight*(.22*grazing+.04)*bounce*(.1+1.5*rim)*gloss;
  col+=vec3(.015,.054,.112)*pow(1.-sat(abs(world.y)*2.7),3.)*gloss*gloss*lights;
  col+=lip*(light*.12+daylight*max(0.,sun+.08)*.145)*gloss;
  // Thin specular lines on the bevels of the metal plating.
  float bevel=1.-smoothstep(.0005,.002,abs(width-.0036));
  col+=bevel*closeUp*gloss*(vec3(.075,.12,.18)+daylight*(max(0.,sun)*.65+.28*grazing));
  // Edge scatter from the extended light source, strongest near the skyline.
  float back=pow(max(0.,dot(-l,v)),7.);
  col+=vec3(1.,.34,.067)*back*lip*(.022+smoothstep(.36,1.,abs(world.y))*.47);
  vec3 windowColor=random>.685 ? vec3(1.,.456,.129) : vec3(.124,.642,1.);
  float district=hash21(floor(st*vec2(57.,136.)));
  float pulse=.79+.31*sin(t*(.94+district)+district*32.);
  pulse+=pow(sat(sin(district*238.+t*1.4)),16.)*.84;
  float windows=plate.g*(.45+trim.r)+trim.b*.29;
  if(matID==2) {
    windows+=trim.g+.18*plate.b;
    windows*=2.6;
  }
  if(matID==7) windows=0.;
  col+=windowColor*windows*pulse*(matID==2?1.42:.31)*lights;
  if(matID==5) col+=vec3(.081,1.41,3.41)*(.67+random*1.3)*lights;
  if(matID==6) col+=vec3(3.63,.72,.105)*lights*(.8+.2*sin(random*47.+t*3.));
  if(matID==8) col+=vec3(.41,3.14,5.)*lights;
  frag=vec4(encodeLight(col),0.);
}`;

const shipVert=head+`
layout(location=0) in vec4 path;
layout(location=1) in vec3 wake;
out vec2 trail;
out vec3 tint;
out float power;
vec3 pos(float theta) {
  return vec3(sin(theta)*path.y,path.w+sin(theta*3.)*.73,cos(theta)*path.y);
}
void main(){
  float angle=path.x+t*path.z;
  float len=wake.y;
  float U=gl_VertexID>1 ? 1. : -.24;
  float V=gl_VertexID%2==0 ? -1. : 1.;
  vec4 a=clip(pos(angle)), b=clip(pos(angle-len/path.y*sign(path.z)));
  vec2 delta=(b.xy/max(.001,b.w)-a.xy/max(.001,a.w))*size;
  float w=clamp(.52+.004*length(delta)+.33*wake.z,.72,1.48)*max(.94,size.y/740.);
  vec2 perp=normalize(vec2(-delta.y,delta.x)+.00001);
  vec4 p=mix(a,b,U);
  p.xy+=perp*7.*w/size*V*p.w;
  gl_Position=p;
  trail=vec2(U,V);
  tint=wake.x<.69 ? vec3(.14,.66,1.) : vec3(1.,.45,.13);
  power=(.85+.24*sin(t*1.9+wake.z*73.))*smoothstep(1.4,4.,min(a.w,b.w));
}`;
const shipFrag=head+`
in vec2 trail;
in vec3 tint;
in float power;
out vec4 frag;
void main(){
  float x=trail.x, y=abs(trail.y);
  float tail=step(0.,x)*pow(1.-sat(x),1.35);
  float pixel=length(vec2(x*8.5,y));
  vec3 c=tint*tail*(.84*exp(-y*16.)+.137*exp(-y*3.6));
  c+=(tint+.48)*4.8*exp(-41.*pixel*pixel)+tint*exp(-3.7*pixel);
  frag=vec4(encodeGlow(c*power),0.);
}`;

const downFrag=head+`
in vec2 uv;
uniform sampler2D src;
uniform vec2 pixel;
uniform float first;
out vec4 frag;
void main(){
  vec2 d=pixel*.91;
  vec3 a=texture(src,uv).rgb*4.;
  a+=texture(src,uv+d).rgb+texture(src,uv-d).rgb;
  a+=texture(src,uv+vec2(-d.x,d.y)).rgb+texture(src,uv+vec2(d.x,-d.y)).rgb;
  a*=.125;
  if(first>0.){
    a=readLight(a);
    float peak=max(max(a.r,a.g),a.b);
    a*=smoothstep(.12,.8,peak);
    if(rangeScale<1.) a=sqrt(max(a,0.)*rangeScale);
  }
  frag=vec4(a,1.);
}`;
const blurFrag=head+`
in vec2 uv;
out vec4 frag;
uniform sampler2D src;
uniform vec2 stepUV;
void main(){
  vec3 v=texture(src,uv).rgb*.24;
  v+=(texture(src,uv+1.36*stepUV).rgb+texture(src,uv-1.36*stepUV).rgb)*.29;
  v+=(texture(src,uv+3.2*stepUV).rgb+texture(src,uv-3.2*stepUV).rgb)*.09;
  frag=vec4(v,1.);
}`;

// Integrate the visible photosphere along screen-space paths into the haze.
// The alpha channel carries emission after depth-tested hull occlusion.
const raysFrag=head+`
in vec2 uv;
out vec4 frag;
uniform sampler2D src;
uniform vec2 source;
uniform float radius;
uniform float spin;
uniform highp sampler2D depthMap;
uniform int steps;
void main(){
  vec2 axis=source-uv;
  vec2 screen=axis*vec2(size.x/size.y,1.);
  float q=length(screen)/max(radius,.001);
  float jit=hash21(gl_FragCoord.xy);
  float light=0.,weight=1.;
  vec2 delta=axis*.79/float(steps);
  for(int i=0;i<40;i++){
    if(i>=steps)break;
    vec2 p=uv+(float(i)+jit)*delta;
    float mask=texture(src,clamp(p,0.,1.)).a;
    float edge=min(min(p.x,p.y),min(1.-p.x,1.-p.y));
    light+=mask*weight*smoothstep(.0,.013,edge);
    weight*=1.-1.73/float(steps);
  }
  light=light/float(steps)*2.4;
  // Secondary volume outside the collectors. Trace toward the eye through
  // the shade of the main belt, axial rails and rotating vertical struts.
  vec2 xy=uv*2.-1.-offset;
  vec3 ray=cameraRay(xy);
  float fog=0.;
  // Stratify by projected height in the two truss openings. Intersect
  // each conical shadow surface exactly instead of stepping over thin ribs.
  float depth=texture(depthMap,uv).r;
  float opaque=nearZ/(1.-depth*(1.-nearZ/farZ))*2./(1.+dot(ray,front));
  float endZ=min(opaque,-dot(eye,ray));
  float A=dot(ray.xz,ray.xz), B=dot(eye.xz,ray.xz), C=dot(eye.xz,eye.xz);
  for(int j=0;j<12;j++){
    float h=(.42+.37*(float(j)+.5)/12.)/14.4;
    float a=ray.y*ray.y-h*h*A;
    float b=eye.y*ray.y-h*h*B;
    float c=eye.y*eye.y-h*h*C;
    float det=b*b-a*c;
    if(det<0. || abs(a)<.000001)continue;
    float z=(-b-sqrt(det))/a;
    if(z<.0 || z>endZ) continue;
    vec3 x=eye+ray*z;
    float r=length(x.xz);
    if(r>14.74){
      float theta=atan(x.x,x.z)-spin;
      float slot=abs(fract(theta*22.918312)-.5);
      float truss=abs(fract(theta*11.459156)-.5);
      float clear=smoothstep(.0,.028,.415-slot)*smoothstep(.025,.055,abs(truss-(h*14.4-.33)*.84));
      fog+=clear*exp(-.358*(r-14.74))*smoothstep(0.,.56,r-14.74)*smoothstep(0.,2.,z);
    }
  }
  float f=1.-smoothstep(3.9,5.4,q);
  frag=vec4(light*f, fog/15.*smoothstep(1.,10.,length(eye.xz)-14.),0.,1.);
}`;

const toneFrag=head+`
in vec2 uv;
uniform sampler2D src, b0,b1,b2,b3,b4,scatter;
uniform float bloom, rays, exposure;
uniform vec2 source;
uniform float radius;
out vec4 frag;
vec3 aces(vec3 c){
  return clamp(c*(2.51*c+.03)/(c*(2.43*c+.59)+.14),0.,1.);
}
void main(){
  vec4 scene=texture(src,uv);
  vec3 blur=texture(b0,uv).rgb*.215+texture(b1,uv).rgb*.17+
        texture(b2,uv).rgb*.139+texture(b3,uv).rgb*.18+texture(b4,uv).rgb*.23;
  if(rangeScale<1.) blur=blur*blur/rangeScale;
  vec3 col=readLight(scene.rgb)+blur*bloom;
  vec2 radial=texture(scatter,uv).rg;
  vec2 v=(uv-source)*vec2(size.x/size.y,1.);
  float r=length(v)/max(radius,.001);
  float shafts=radial.x*(1.-.86*scene.a)*(.267+smoothstep(.83,1.53,r)*.56)*exp(-.78*max(0.,r-1.));
  float shade=radial.y*(.13+.87*exp(-.64*max(0.,r-1.)));
  col+=rays*(shafts+shade*.89)*vec3(.392,.124,.025);
  // Optical veiling glare and a narrow, gently stretched diffraction lobe.
  float streak=exp(-abs(v.y)*175.)*exp(-abs(v.x)*5.5);
  col+=rays*vec3(.144,.059,.019)*streak*(1.-scene.a);
  vec2 fall=(uv-.5)*vec2(1.,.9);
  col*=1.-.81*dot(fall,fall);
  col=pow(aces(col*exposure),vec3(.454545));
  frag=vec4(col,1.);
}`;
const aaFrag=head+`
in vec2 uv;
uniform sampler2D src;
uniform vec2 pixel;
out vec4 frag;
float luma(vec3 c){ return dot(c,vec3(.25,.63,.12)); }
void main(){
  vec3 c=texture(src,uv).rgb;
  float M=luma(c);
  vec3 upColor=texture(src,uv+vec2(0.,pixel.y)).rgb;
  vec3 dnColor=texture(src,uv-vec2(0.,pixel.y)).rgb;
  vec3 rtColor=texture(src,uv+vec2(pixel.x,0.)).rgb;
  vec3 lfColor=texture(src,uv-vec2(pixel.x,0.)).rgb;
  float N=luma(upColor),S=luma(dnColor),E=luma(rtColor),W=luma(lfColor);
  float hi=max(M,max(max(N,S),max(E,W)));
  float lo=min(M,min(min(N,S),min(E,W)));
  if(hi-lo>max(.058,hi*.123)){
    vec2 slope=vec2(S-N,E-W);
    vec2 v=slope*pixel/(max(abs(slope.x),abs(slope.y))+.035);
    vec3 avg=(texture(src,uv+.66*v).rgb+texture(src,uv-.66*v).rgb)*.5;
    float diagonal=2.*min(abs(slope.x),abs(slope.y))/(.04+abs(slope.x)+abs(slope.y));
    c=mix(c,avg,.36+.49*diagonal);
    vec3 crossAvg=.25*(upColor+dnColor+rtColor+lfColor);
    float impulse=abs(M-luma(crossAvg))/(hi-lo);
    c=mix(c,crossAvg,.26*smoothstep(.27,.82,impulse));
  }else{
    c+=(c-.25*(upColor+dnColor+rtColor+lfColor))*.086;
  }
  float grain=(hash21(gl_FragCoord.xy)-.5)*.008;
  frag=vec4(c+grain,1.);
}`;
