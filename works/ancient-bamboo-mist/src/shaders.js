const base = `#version 300 es
precision highp float;
precision highp sampler2D;
precision highp sampler3D;
uniform vec3 eye, rightV, forwardV, upV, lookSun, mood;
uniform float mistWeight,scaleY, aspect, time, wind, speed, gain;
uniform vec2 pixel;
uniform sampler2D noiseMap, paintMap, frame, depthMap, mistMap;
uniform sampler3D cloud;
#define gold mood.x
#define night mood.y
#define scroll mood.z
const float horizon = 320.;
const float nearZ = .072;
vec3 ray(vec2 st) {
  vec2 k=(st*2.-1.)*scaleY;
  return forwardV+rightV*k.x*aspect+upV*k.y;
}
float distanceAt(vec2 st){
  float z=texture(depthMap,st).x;
  return horizon*nearZ/(horizon-(horizon-nearZ)*z);
}
float hash(vec2 p){
  vec3 d=fract(vec3(p.xyx)*vec3(.1371,.1981,.1099));
  d+=dot(d,d.yzx+19.93);
  return fract((d.x+d.y)*d.z);
}
vec3 readNoise(vec2 p){return texture(noiseMap,p).xyz;}
float square(float a){return a*a;}
float sunFactor(vec3 d){return max(dot(d,lookSun),0.);}
vec3 linearColor(vec3 pigment){return pigment*pigment*.78;}
vec3 fogColor(float g){
  vec3 c=mix(vec3(.298,.688,.764),vec3(.84,.515,.27),gold);
  c=mix(c,vec3(.23,.33,.623),night);
  c=mix(c,vec3(.825,.806,.738),scroll);
  vec3 s=mix(vec3(1.16,1.054,.833),vec3(1.32,.901,.476),gold);
  s=mix(s,vec3(.827,.412,.439),night);
  s=mix(s,vec3(.98,.943,.86),scroll);
  return mix(c,s,.82*pow(g,9.)+.18*pow(g,34.));
}
`;
const fullVert=base+`
out vec2 uv;
void main(){
  uv=vec2(gl_VertexID==1?2.:0., gl_VertexID==2?2.:0.);
  gl_Position=vec4(uv*2.-1.,1.,1.);
}`;
const pass=base+`
in vec2 uv;
out vec4 frag;
`;
const skyFrag=pass+`
void main(){
  vec3 d=normalize(ray(uv));
  float g=sunFactor(d);
  vec3 zenith=mix(vec3(.038,.431,.563),vec3(.51,.289,.281),gold);
  zenith=mix(zenith,vec3(.037,.078,.269),night);
  vec3 air=fogColor(g);
  vec3 c=mix(air*1.07,zenith,smoothstep(.026,.48,d.y));
  vec2 p=d.xz/max(.02,d.y+.14)*.18;
  p.x+=.003*time;
  vec3 n=readNoise(p*vec2(1.7,4.3));
  float cirrus=.69*n.r+.23*readNoise(p*vec2(3.,19.)+n.r*.082).g+.08*n.b;
  float amount=smoothstep(.50,.795,cirrus)*smoothstep(.013,.183,d.y);
  c=mix(c,air*1.27+vec3(.191,.042,-.03),amount*.82);
  c=mix(c,vec3(.99,.946,.83)*(.94+n.r*.08),scroll);
  float a=length(d-lookSun);
  vec3 halo=mix(vec3(1.,.542,.182),vec3(1.,.294,.052),gold);
  halo=mix(halo,vec3(.842,.198,.21),night);
  float radius=.046+gold*.009+scroll*.003-night*.009;
  float disc=1.-smoothstep(radius-.0015,radius+.0015,a);
  vec3 col=linearColor(c)+halo*(.36*exp(-a*5.1)+.58*exp(-a*18.))*(1.-.45*night)*(1.-scroll);
  col+=mix(vec3(4.31,2.86,1.43),vec3(2.96,1.28,.77),gold)*disc*(1.-scroll);
  col=mix(col,vec3(.753,.055,.017),scroll*disc);
  vec2 t=vec2(atan(d.x,d.z),d.y)*92.;
  col+=night*step(.978,hash(floor(t)))*smoothstep(.24,.5,d.y)*(1.-smoothstep(.0,.12,length(fract(t)-.5)));
  frag=vec4(col,1.);
}`;
const geomVert=base+`
layout(location=0) in vec3 position;
layout(location=1) in vec3 pigment;
layout(location=2) in vec3 data;
out vec3 world, paint;
out vec2 uv;
flat out int mat;
void main(){
  vec3 p=position;
  mat=int(data.x);
  paint=pigment;
  uv=data.yz;
  if(mat>=4&&mat<=7){
    float t=wind;
    float bend=max(p.y-2.6,0.);
    p.x+=speed*bend*bend*(.0031*sin(.91*t+p.z*.34+p.x*.48)+.0017*sin(.51*t+.84*p.z));
    if(mat==6||mat==7){
      float w=sin(3.22*t+p.x*2.16-p.z*1.24)+.41*sin(5.23*t+p.y*4.3);
      float a=mat==6?.039:.063;
      p.xy+=vec2(a*1.36*w,a*cos(2.91*t+p.z+2.5*p.x))*(.19+data.y)*speed;
    }
  }else if(mat==8||mat==9||mat==23){
    p.x+=uv.y*.056*sin(wind+p.x*.66+p.z*.3)*speed;
  }else if(mat==16){
    float u=sin(3.4*time+p.z);
    p.x+=sin(time*.133+p.z*.014)*3.28+uv.x;
    p.z+=sin(time*.32)*2.;
    p.y+=uv.y+pow(abs(uv.x),1.4)*u*.67+.48*sin(p.z+time*.55);
  }else if(mat==17){
    float h=time+p.z;
    float t=h*1.88;
    p.x=mod(p.x+wind*.59+cos(t*.57)*.61+p.z,2.*p.z)-p.z;
    p.y=1.6+mod(p.y-time*.44+.19*sin(t*.79),10.);
    p.z+=sin(t*.33)*.97;
    float focus=smoothstep(.32,1.74,distance(eye,p));
    p.xy+=mat2(cos(t),sin(t),-sin(t),cos(t))*vec2(uv.x,uv.y*cos(t*1.63))*focus;
    p.z+=uv.y*sin(t*1.63)*focus;
  }else if(mat==21){
    // Taper the lanterns as they rise from the trees and leave the valley.
    float h=mod(p.y+.5*time,24.);
    float a=sin(time*.81+p.z);
    p.y=4.1+h;
    p.x+=.43*sin(time*.42+p.x)+h*.041;
    vec3 offset=pigment;
    offset.x+=.12*a*offset.y;
    p+=offset*smoothstep(.45,.98,night)*smoothstep(0.,2.,h)*(1.-smoothstep(20.,24.,h));
  }else if(mat==18){
    float a=time+p.x*7.3;
    p+=vec3(cos(.69*a),sin(1.36*a),sin(.51*a))*.28;
    p+=pigment.x*(rightV*uv.x+upV*uv.y)*(1.34+night*.44);
    paint=vec3((.55+.43*sin(a*2.24))*(1.-smoothstep(7.,11.,p.y)),.8,0.);
  }else if(mat==19){
    p+=pigment.x*((rightV*uv.x+upV*uv.y)*4.9-forwardV*1.12);
  }
  world=p;
  vec3 v=p-eye;
  float z=dot(v,forwardV);
  gl_Position=vec4(dot(v,rightV)/(scaleY*aspect),dot(v,upV)/scaleY,
    (horizon+nearZ)/(horizon-nearZ)*z-2.*horizon*nearZ/(horizon-nearZ),z);
}`;
const geomFrag=base+`
in vec3 world,paint;
in vec2 uv;
flat in int mat;
out vec4 frag;
void main(){
  vec3 dir=world-eye;
  float d=length(dir);
  float g=sunFactor(dir/d);
  if(mat>=18&&mat<=19){
    float r=length(uv);
    if(mat==19)frag=vec4(vec3(1.,.215,.033)*(.19+.29*night)*pow(max(0.,1.-r),3.3)*(1.+.059*sin(time*3.+world.z)),1.);
    else frag=vec4(vec3(1.6,1.22,.27)*paint.r*(.87+1.96*night)*(1.-scroll)*(2.92*exp(-r*r*61.)+.097*exp(-r*r*5.4))*smoothstep(0.,2.,d),1.);
    return;
  }
  vec3 c=paint, emit=vec3(0.);
  vec2 axis=vec2(world.x+world.z*.49,world.y+world.z*.11);
  vec3 tex=readNoise(axis*vec2(.15,.35));
  if(mat==1||mat==2||mat==15){
    vec2 st=mat==1?axis*vec2(.136,.026):world.xz*vec2(.23,.21)+world.y*.64;
    vec3 a=readNoise(st+.09*tex.rg);
    vec3 b=readNoise(st*4.4-.03*a.rg);
    float grain=.69*a.x+.31*b.r;
    float stain=smoothstep(.46,.665,grain+.072*tex.g);
    float crack=1.-smoothstep(.015,.033,abs(grain-.46));
    c*=.68+.32*stain+grain*.36-.116*crack+.16*b.g;
    if(mat==1&&d<58.)c=mix(c,c*vec3(1.1,1.13,.71),.57*stain);
    if(mat==15){
      c*=.74+.33*smoothstep(.03,.065,uv.y)+.12*b.b;
      c=mix(c,vec3(.39,.46,.2),smoothstep(.598,.729,grain)*.78);
    }
  }else if(mat==3){
    float veins=readNoise(axis*vec2(2.,.08)).g;
    c*=.68+.38*veins+.32*tex.y;
    c*=.93+.064*sin(axis.x*271.+veins*20.);
  }else if(mat==4||mat==5){
    vec3 stroke=readNoise(axis*vec2(1.7,.09));
    c*=.73+.27*stroke.r+.11*tex.g+.14*step(.63,stroke.r);
    c+=vec3(.062,.048,.013)*smoothstep(.64,.76,stroke.g);
    if(mat==4)c*=.78+.31*smoothstep(.0,.26,uv.y)-.18*smoothstep(.82,1.,uv.y);
  }
#ifdef BRUSH_PASS
  else if(mat==8||mat==9||mat==23){
    vec2 st=vec2(uv.x*.33333333+(mat==8?0.:mat==9?.33333333:.66666667),uv.y);
    vec4 brush=texture(paintMap,st);
    if(brush.a<.42)discard;
    c*=brush.r*1.4+.175;
  }
#endif
  else if(mat==11){
    c*=.9+.36*uv.y+.24*step(.86,uv.x);
  }else if(mat==12){
    float core=1.-pow(abs(uv.y-.5)*2.,1.52);
    float ribs=sin(uv.y*90.);
    c=vec3(.86,.049,.004);
    emit=mix(vec3(.48,.015,.001),vec3(3.16,.49,.04),core*core)*
         (.89+.14*ribs+.075*sin(uv.x*69.1))*(1.+.6*night+.067*sin(world.z*1.3+time*2.55));
  }else if(mat==13){
    float lattice=1.-.79*step(.79,fract(uv.x*25.))-.18*step(.89,fract(uv.y*4.));
    emit=vec3(1.55,.323,.047)*lattice*(.524+night*.93);
    c=vec3(.54,.162,.02);
  }else if(mat==14){
    c*=.72+readNoise(vec2(axis.x*1.36,world.y*.11+time*.44)).r*.72;
  }
  if(mat==21) {
    float glow=1.-smoothstep(.19,.94,uv.y);
    float edge=.74+.22*abs(sin(uv.x*12.5664));
    c=vec3(.91,.124,.019)*edge;
    emit=(vec3(.96,.052,.007)+vec3(4.45,1.84,.23)*glow)*edge*smoothstep(.02,.13,uv.y);
  }
  if(d<25.&&mat<17){
    float fleck=readNoise(world.xz*.169+world.y*vec2(.24,.19)+wind*.005).r;
    float dap=smoothstep(.55,.74,fleck+tex.b*.061);
    c*=mix(vec3(.454,.697,.837),vec3(1.29,1.149,.858),dap*(1.-night));
    c+=vec3(.091,.058,.014)*dap*(1.-night);
    c+=vec3(.034,.074,.088)*(1.-dap);
    if(mat==3||mat==10)c=mix(c,paint*vec3(.95,1.07,1.21),.58);
    float lit=1./(1.+square(distance(world,vec3(-2.5,5.9,5.84)))*1.67)+.62/(1.+square(distance(world,vec3(-4.14,5.5,10.3)))*1.75);
    float pool=1./(1.+square(distance(world,vec3(-3.4,4.54,13.21))));
    c+=vec3(.48,.147,.012)*lit*(1.+night*1.08)+vec3(.55,.23,.051)*pool*(.21+night);
    if(mat==15)c*=.84+.16*smoothstep(.02,.36,uv.x*(1.-uv.x)*4.);
  }
  c*=mix(vec3(1.),vec3(1.21,1.023,.71),gold);
  c*=mix(vec3(1.),vec3(.675,.682,.905),night);
  if(mat==20)c*=.934;
  if(mat==20 || mat==7 || mat==6 || mat==9){
    float firelight=max(0.,1.-.37*abs(world.y-4.11))*(.54+.46*sin(world.x*2.-world.z));
    c+=night*vec3(.078,.025,.023)*firelight;
  }
  if(mat==3||mat==4||mat==5)c*=1.-.095*gold;
  if(mat==3)c*=vec3(.921,1.,.96);
  if(mat==17)c*=mix(vec3(1.12,1.18,1.2),vec3(1.48,1.45,.64),gold);
  if(mat==16)c*=.42;
  if(mat==13)emit*=1.-.921*scroll;
  if(mat==12)emit*=1.-.84*scroll;
  if(mat==3||mat==10)c=mix(c,vec3(dot(c,vec3(.3,.6,.1))),scroll*.79);
  float fog=1.-exp(-.00118*pow(max(0.,d-16.),1.37));
  if(mat==1 && d>64.){
    float veil=readNoise(axis*vec2(.016,.19)-wind*.001).r;
    fog+=.39*smoothstep(.55,.76,veil)*(1.-fog)*smoothstep(68.,126.,d);
  }
  if(mat==16)fog*=.18;
  c=mix(c,fogColor(g),fog);
  frag=vec4(linearColor(c)+emit*(1.-fog*.52),1.);
}`;
// Integrate the extinction through the inversion layer, stopping at the
// opaque surface depth. In-scatter accumulates front to back.
const fogFrag=pass+`
uniform int samples;
void main(){
  vec3 v=ray(uv);
  float dep=distanceAt(uv);
  vec3 d=normalize(v);
  float start=0., stop=min(138.,dep*length(v));
  if(abs(d.y)>.0001){
    vec2 w=(vec2(-15.,14.)-eye.y)/d.y;
    start=max(0.,min(w.x,w.y));
    stop=min(stop,max(w.x,w.y));
  }
  float stepLen=max(stop-start,0.)/float(samples);
  float travel=start+stepLen*hash(gl_FragCoord.xy);
  float T=1.,sum=0.;
  for(int j=0;j<48;j++){
    if(j>=samples||T<.012||stepLen<.006)break;
    vec3 p=eye+d*travel;
    vec3 q=p*vec3(.032,.089,.026)+vec3(-wind*.008,0.,time*.0014);
    float n=texture(cloud,q).r;
    float bank=p.y+.35+(n-.51)*11.5+1.06*sin(.37*p.x+.082*p.z+.17*time);
    float water=1.-smoothstep(-2.5,3.2,bank);
    float wisps=smoothstep(.599,.792,n)*(1.-smoothstep(1.,9.,p.y));
    float density=water*.193+wisps*.071+.005*exp(-abs(bank)*.34);
    // Fine suspended layers agitated by wind above the main cloud deck.
    float strata=p.y-4.85+sin(p.z*.21+p.x*.53-wind*.38)*.36+1.74*(n-.5);
    density+=.036*max(0.,1.-abs(strata)*1.46)*smoothstep(.39,.71,n);
    float ribbon=exp(-abs(bank-3.)*1.82)*smoothstep(.33,.65,n);
    density=(density+ribbon*.048)*smoothstep(3.,16.,travel)*mix(1.,.78,gold)*mistWeight;
    float absorb=1.-exp(-density*stepLen);
    float light=.69+.38*smoothstep(-4.,3.,bank)+.55*max(0.,n-.4);
    sum+=T*absorb*light;
    T*=1.-absorb;
    travel+=stepLen;
  }
  frag=vec4(min(sum*.65,1.),1.-T,min(dep/180.,1.),1.);
}`;
const compositeFrag=pass+`
void main(){
  float z=min(distanceAt(uv)/180.,1.);
  vec2 size=vec2(textureSize(mistMap,0));
  vec2 p=uv*size-.5;
  vec2 a=fract(p);
  vec3 taps=vec3(0.);
  for(int j=0;j<4;j++){
    vec2 o=vec2(j%2,j/2);
    vec3 fog=texture(mistMap,(floor(p)+.5+o)/size).rgb;
    vec2 f=mix(1.-a,a,o);
    float w=(f.x*f.y+.008)/(1.+square((z-fog.b)*195.));
    taps+=vec3(fog.rg,1.)*w;
  }
  float g=sunFactor(normalize(ray(uv)));
  vec3 radiance=linearColor(fogColor(g)*1.12);
  vec3 col=texture(frame,uv).rgb*(1.-taps.y/taps.z)+radiance*(taps.x/(.65*taps.z));
  // Slanted light through canopy gaps. Intersect two bands of suspended
  // pollen in the near field, attenuated by the actual scene depth.
  for(int j=0;j<2;j++){
    float distanceZ=5.1+float(j)*3.7;
    vec3 p=eye+ray(uv)*distanceZ;
    vec2 shadow=vec2(p.x-.69*p.y,p.z-.24*p.y)*vec2(.113,.054);
    shadow+=.006*vec2(sin(.76*wind),cos(wind*.59));
    float beam=smoothstep(.522,.697,readNoise(shadow).x);
    beam*=smoothstep(distanceZ*.67,distanceZ*1.2,z*180.)*(1.-smoothstep(2.,8.,abs(p.x)));
    col+=vec3(1.,.724,.339)*beam*(.039+.074*gold)*(1.-night)*(1.-scroll);
  }
  frag=vec4(col,1.);
}`;
const brightFrag=pass+`
uniform float first;
void main(){
  vec2 x=vec2(pixel.x,0.),y=vec2(0.,pixel.y);
  vec3 a=texture(frame,uv).rgb*4.;
  a+=texture(frame,uv+x+y).rgb+texture(frame,uv+x-y).rgb+texture(frame,uv-x+y).rgb+texture(frame,uv-x-y).rgb;
  a*=.125;
  float light=max(a.r,max(a.b,a.g));
  a*=mix(1.,smoothstep(.48,1.31,light),first);
  frag=vec4(a,1.);
}`;
const finalFrag=pass+`
uniform sampler2D bloom0,bloom1,bloom2,bloom3;
vec3 aces(vec3 x){
  x=max(x,vec3(0.));
  return pow(clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.),vec3(.454545));
}
float luma(vec3 x){return dot(x,vec3(.276,.572,.152));}
vec3 soft(sampler2D img){
  vec2 t=.8/vec2(textureSize(img,0));
  return (texture(img,uv+t).rgb+texture(img,uv-t).rgb+texture(img,uv+vec2(-t.x,t.y)).rgb+texture(img,uv+vec2(t.x,-t.y)).rgb)*.25;
}
void main(){
  vec2 q=uv-.5;
  vec2 warp=vec2(0.);
  vec3 paper=readNoise(uv*vec2(aspect,1.)*5.71);
  warp=(paper.rg-.5)*pixel*scroll*2.18;
  vec2 u=uv+warp;
  vec3 c=texture(frame,u).rgb;
  // Subpixel edge search in the direction perpendicular to the local gradient.
  float A=luma(texture(frame,u-pixel).rgb);
  float B=luma(texture(frame,u+pixel).rgb);
  float C=luma(texture(frame,u+vec2(pixel.x,-pixel.y)).rgb);
  float D=luma(texture(frame,u+vec2(-pixel.x,pixel.y)).rgb);
  float top=max(max(A,B),max(C,D)),bottom=min(min(A,B),min(C,D));
  float edge=top-bottom, intensity=luma(c);
  if(edge>max(.026,top*.12)){
    vec2 v=vec2(A+C-B-D,C+B-A-D);
    vec2 shift=pixel*clamp(v/(min(abs(v.x),abs(v.y))+.06*top+.003),-3.,3.);
    vec3 a=.5*(texture(frame,u+shift*.22).rgb+texture(frame,u-shift*.22).rgb);
    vec3 b=.5*a+.25*(texture(frame,u+shift*.5).rgb+texture(frame,u-shift*.5).rgb);
    c=mix(c,luma(b)>top||luma(b)<bottom?a:b,.78);
  }
  vec3 bloom=soft(bloom0)*.126+soft(bloom1)*.171+soft(bloom2)*.257+soft(bloom3)*.46;
  c+=bloom*(.205+.161*night+.048*gold)*(1.-scroll*.71);
  c=aces(gain*c);
  c=mix(vec3(luma(c)),c,1.047);
  float grain=hash(gl_FragCoord.xy)-.5;
  if(scroll>.001){
    float value=luma(c);
    float ink=clamp((value-.055)*1.196-.082*min(1.,edge*3.)+.096*(paper.r-.5)+.057*(paper.g-.5),0.,1.);
    vec3 wash=mix(vec3(.055,.073,.075),vec3(.995,.953,.861),ink);
    float cinnabar=smoothstep(.28,.5,c.r-c.g)*smoothstep(.34,.66,c.r);
    wash=mix(wash,vec3(.803,.181,.087)*(.69+c.r*.38),cinnabar*.93);
    c=mix(c,wash,scroll);
  }
  c*=1.-.364*dot(q,q);
  c+=grain*(.018+.037*scroll)+vec3(.014,.022,.031);
  frag=vec4(c,1.);
}`;
