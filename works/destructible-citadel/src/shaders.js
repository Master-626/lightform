// One coordinate convention for material, volume and lens programs. Colors
// leaving the world shaders are linear and may exceed display white.
export const common=`#version 300 es
precision highp float;
precision highp sampler2D;
precision highp sampler2DShadow;
uniform mat4 vp, lightVP;
uniform vec3 eye, right, up, forward, sun, key, fill, haze, magic, heart, impact;
uniform float time, aspect, scaleY, skyAz, skyTilt, flash, exposure, mode, rangeScale;
uniform vec2 px;
uniform sampler2D noiseMap;
uniform sampler2DShadow shadowMap;

float saturate(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
float hash(vec2 p){
  vec3 f=fract(p.xyx*vec3(.1091,.1039,.1137));
  f+=dot(f,f.yzx+19.32);
  return fract((f.x+f.y)*f.z);
}
float cloud(vec2 p){return texture(noiseMap,p).r;}
float shadow(vec3 p){
  vec3 u=(lightVP*vec4(p,1)).xyz*.5+.5;
  return texture(shadowMap,u);
}
vec3 ray(vec2 v){return forward+scaleY*(right*v.x*aspect+up*v.y);}
vec3 gradeSky(vec3 s){
  if(mode<.5)return s;
  float v=dot(s,vec3(.28,.55,.17));
  if(mode<1.5)return mix(vec3(.028,.044,.118),vec3(.435,.276,.78),pow(v,1.65))+vec3(.1,.37,.35)*pow(v,7.)+s.b*vec3(0.,.04,.159);
  if(mode<2.5)return vec3(.037,.06,.107)+pow(v,1.6)*vec3(.54,.65,.74)+s.b*vec3(.005,.07,.13);
  return s*vec3(.98,.817,.824)+vec3(.047,.013,.037);
}
`
export const full=`
out vec2 uv;
void main(){
  uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(uv*2.-1.,0,1);
}`
const skyFn=`
uniform sampler2D skyMap;
vec3 atmosphere(vec3 d){
  float a=atan(d.x,-d.z)+skyAz;
  a=atan(sin(a),cos(a));
  vec2 coord=vec2(.5+.865*a,.5+1.345*(asin(d.y)+skyTilt));
  vec2 q=coord;
  // Compress the far side of the horizon onto the unlit half of the sky.
  if(a>0.578)q.x=1.-.36*sin((a-.578)*.955);
  if(a<-.578)q.x=.116*sin((-a-.578)*1.194);
  if(abs(a)>2.41)q.x=mix(q.x,.52,smoothstep(2.41,3.141593,abs(a)));
  q.y+=.015*sin(13.*a)*smoothstep(.57,1.57,abs(a));
  if(q.y<0.)q.y=abs(q.y)*.41;
  q.y=clamp(q.y,0.001,.999);
  vec3 raw=texture(skyMap,q).rgb;
  if(abs(a)>.53){
    // At wide orbit angles, veil the return edge in a layer of turbulent vapor.
    vec2 veil=vec2(sin(a)*.78,cos(a)*.072+coord.y*.44);
    float n=cloud(veil+vec2(time*.00048,0.));
    float mask=smoothstep(.53,.87,abs(a))*.43;
    vec3 fillSky=texture(skyMap,vec2(.74+.19*sin(a*3.),clamp(q.y+(.5-n)*.283,.01,.99))).rgb;
    raw=mix(raw,fillSky*(.65+.55*n),mask);
  }
  raw=mix(raw,vec3(.058,.136,.217),smoothstep(.96,1.36,coord.y));
  raw=mix(raw,vec3(.235,.192,.23),1.-smoothstep(-1.32,.051,coord.y));
  vec3 s=gradeSky(raw);
  vec2 toSun=(coord-vec2(.235,.593))*vec2(1.56,1.);
  if(mode>.5 && mode<1.5)toSun+=vec2(.039,-.075);
  float dist=length(toSun);
  vec3 c=pow(s,vec3(1.8))*(.35+.14/max(vec3(.075),1.12-s));
  c+=haze*exp(-dist*9.)*.79;
  if(mode<.5 || mode>2.5)c+=vec3(3.5,1.95,.83)*(1.-smoothstep(.021,.026,dist));
  if(mode>.5 && mode<1.5){
    c+=vec3(1.,.53,1.43)*(.052/max(abs(dist-.074)*55.,.026)+1.2*exp(-dist*18.));
    c=mix(c,vec3(.011,.007,.033),1.-smoothstep(.069,.074,dist));
    vec2 star=vec2(a,asin(d.y))*267.;
    float spark=hash(floor(star));
    c+=vec3(.75,.8,1.)*smoothstep(.993,1.,spark)*exp(-dot(fract(star)-.5,fract(star)-.5)*24.)*smoothstep(.43,.94,coord.y)*step(.08,dist);
  }
  if(mode>1.5 && mode<2.5){
    // Jagged filaments in the storm layer, with a broad glow through the vapor.
    float beat=exp(-6.*mod(time+2.0,5.9))+.34*exp(-19.*mod(time+1.8,5.9));
    float charge=.075+.45*exp(-1.6*mod(time+5.,2.95))+.19*beat;
    vec2 h=coord-vec2(.737,.515);
    float j=cloud(vec2(h.y*.55,.293))*.139+cloud(vec2(h.y*2.1,.72))*.027;
    j+=.057*sin(h.y*21.5)-.04*cos(h.y*13.);
    h.x-=.061-j+.12*h.y;
    float arc=abs(h.x);
    float fork=abs(h.x-h.y*.46+.149+cloud(vec2(h.y*2.31,.77))*.036);
    float fork2=abs(h.x+h.y*.373-.112+cloud(vec2(h.y*1.19,.31))*.017);
    float side=abs(h.x+h.y*.524-.089+cloud(vec2(h.y*2.61,.315))*.035);
    float branch=abs(h.x-h.y*.34+.054+cloud(vec2(h.y*2.1,.215))*.022);
    float fade=smoothstep(-.028,.152,h.y)*(1.-smoothstep(.29,.51,h.y));
    float bolt=exp(-arc*1232.)+exp(-arc*171.)*.21;
    bolt+=.41*exp(-fork*912.)*smoothstep(.126,.28,h.y)*(1.-smoothstep(.32,.36,h.y));
    bolt+=.5*exp(-fork2*1019.)*smoothstep(.049,.193,h.y)*(1.-smoothstep(.251,.285,h.y));
    bolt+=.38*exp(-side*970.)*smoothstep(-.01,.07,h.y)*(1.-smoothstep(.106,.14,h.y));
    bolt+=.29*exp(-branch*836.)*smoothstep(.07,.212,h.y)*(1.-smoothstep(.20,.238,h.y));
    c+=vec3(.47,.76,1.42)*(charge+beat)*(bolt*3.4+.47*exp(-arc*21.))*fade;
    c+=beat*vec3(.089,.19,.31);
  }
  return c;
}
`
export const skyFS=skyFn+`
in vec2 uv;
out vec4 color;
void main(){color=vec4(atmosphere(normalize(ray(uv*2.-1.)))*rangeScale,1.);}
`
export const modelVS=`
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec4 paint;
layout(location=3) in float index;
uniform sampler2D pieces;
out vec3 vWorld, vNorm, rest;
flat out vec4 vColor;
vec3 rot(vec3 p,vec4 q){return p+2.*cross(q.xyz,cross(q.xyz,p)+q.w*p);}
void main(){
  rest=position;
  vec3 p=position,n=normal;
  if(index>=1.){
    int id=int(index);
    ivec2 k=ivec2((id&255)*2,id>>8);
    vec4 data=texelFetch(pieces,k,0);
    if(data.w>.5){
      vec4 q=texelFetch(pieces,k+ivec2(1,0),0);
      p=rot(p,q)+data.xyz;
      n=rot(n,q);
    }
    if(paint.w==7.){
      float f=fract(index);
      p.z+=f*.31*sin(position.x*5.2-time*5.74);
      p.y+=f*.118*sin(position.x*4.15-time*4.32);
    }
  }
  if(paint.w==11.){
    float t=time*.37;
    p.xz-=heart.xz+vec2(0,.48);
    p.xz=mat2(cos(t),-sin(t),sin(t),cos(t))*p.xz;
    p.xz+=heart.xz+vec2(0,.48);
    n.xz=mat2(cos(t),-sin(t),sin(t),cos(t))*n.xz;
    p.y+=.12*sin(time*1.85);
  }
  vWorld=p;vNorm=n;vColor=paint;
  gl_Position=vp*vec4(p,1);
}
`
export const modelFS=`
in vec3 vWorld,vNorm,rest;
flat in vec4 vColor;
out vec4 color;
float brick(vec2 p,float mat){
  vec2 size=mat==2.?vec2(.172,.145):vec2(.394,.202);
  vec2 uv=p/size;
  uv.x+=.5*mod(floor(uv.y),2.);
  vec2 edge=abs(fract(uv)-.5)*2.;
  float m=smoothstep(.82,1.,max(edge.x,edge.y));
  return 1.+(hash(floor(uv))-.5)*.256-.37*m;
}
void main(){
  vec3 p=vWorld;
  vec3 view=eye-p,V=normalize(view),N=normalize(vNorm);
  if(dot(N,V)<0.)N=-N;
  float m=vColor.w;
  vec3 base=vColor.rgb;
  vec2 wall=abs(N.z)>abs(N.x)?rest.xy:rest.zy;
  if(abs(N.y)>.86)wall=rest.xz;
  vec2 q=rest.xy+rest.z*vec2(.51,.22);
  float grit=cloud(q*.49);
  float rough=cloud(q*.074);
  float wet=cloud(q*vec2(.126,.034));
  float age=smoothstep(.29,.715,wet*.61+grit*.39);
  vec3 diff=key;
  float vis=1.;
  if(m<9.)vis=shadow(p+N*.052+sun*.028);
  float ndl=max(0.,dot(N,sun));
  vec3 H=normalize(V+sun);
  float spec=pow(saturate(dot(N,H)),m==3.?23.:12.);
  float rim=pow(1.-saturate(dot(N,V)),3.);
  float pulse=.89+.18*sin(time*2.54);
  float depth=length(view);
  vec3 ambient=fill*(.73+.32*N.y+.18*dot(N,vec3(-.7,.15,.69)));
  if(m==0.||m==2.){
    base*=brick(wall,m)*(.658+grit*.426+rough*.266);
    base*=mix(vec3(.61,.64,.68),vec3(1.14,1.07,.98),age);
    if(m==2.)base*=.835+rough*.23;
  }else if(m==1.){
    float vein=cloud(q*vec2(.09,.235)+wet*.083);
    base*=.42+.42*rough+.58*grit+vein*.39;
    float flake=cloud(q*vec2(.83,.268)+grit*.073);
    base*=mix(.61,1.35,smoothstep(.28,.69,flake));
    base*=mix(vec3(.49,.51,.598),vec3(1.14,1.08,.921),age);
    base=mix(base,vec3(.174,.204,.065),smoothstep(.64,.76,vein)*smoothstep(-3.,0.,p.y));
    ambient*=.81;
  }else if(m==6.){
    base*=.468+1.15*grit;
    ndl=.62*ndl+.38;
  }else if(m==7.)ndl=.8;
  vec3 c=base*base*(ambient+diff*vis*(ndl+.039));
  c+=vis*key*spec*(m==3.?.73:m==2.?.165:.041);
  c+=vis*key*rim*(m==6.?.135:.047);
  if(m==3.)c+=base*.08;
  if(m==4.)c=base*(1.06+.134*sin(time*3.1+2.8*p.x));
  if(m==5.)c=magic*1.76*pulse;
  if(m==11.)c=magic*(0.27+rim*2.95+base.g*base.g*1.23+sin(7.*p.y+time)*.5)*pulse;
  vec3 toCore=heart+vec3(0,0,1.85)-p;
  c+=magic*pulse*(.12+.66*saturate(dot(N,normalize(toCore))))*2.3/(2.+dot(toCore,toCore)*1.35);
  vec3 blast=impact-p;
  c+=vec3(1.,.28,.042)*flash*(.28+saturate(dot(N,normalize(blast))))*8./(.58+dot(blast,blast));
  float fog=1.-exp(-max(0.,depth-36.-max(0.,length(eye)-62.))*.0046);
  if(m==9.)fog=clamp(.55+(depth-79.)*.0036,.41,.96);
  c=mix(c,haze*(.65+.11*N.y),fog);
  if(m==9.){
    float t=.412+.174*saturate(N.y)+.082*ndl;
    c=mix(vec3(.032,.026,.056),haze*t,fog);
  }
  color=vec4(c*rangeScale,1.);
}`

export const fogFS=`
in vec2 uv;
uniform sampler2D depthMap;
out vec4 color;
float linear(float z){return 162./(360.-z*359.55);}
void main(){
  vec3 rd=ray(uv*2.-1.);
  float d=linear(texture(depthMap,uv).r);
  // Limit the scattering integral to the air surrounding the citadel.
  float mid=dot(-eye,forward);
  float start=max(.46,mid-19.),end=min(d,mid+22.);
  float stepLen=max(0.,end-start)/24.;
  vec3 p=eye+rd*(start+stepLen*hash(gl_FragCoord.xy));
  vec3 delta=stepLen*rd;
  float glow=0.,tau=0.,god=0.;
  vec3 s=(lightVP*vec4(p,1)).xyz*.5+.5;
  vec3 ds=(lightVP*vec4(delta,0)).xyz*.5;
  for(int i=0;i<24;i++){
    float n=cloud(p.xy*.019+p.z*.009+vec2(-.0021,.0005)*time);
    float weight=(.38+1.29*smoothstep(.33,.727,n)+1.45*smoothstep(3.,20.,-p.y))*stepLen;
    float lit=texture(shadowMap,s);
    god+=lit*weight;
    tau+=weight;
    vec3 diff=p-heart;
    glow+=stepLen*weight/max(1.,dot(diff,diff));
    s+=ds;p+=delta;
  }
  vec3 c=key*.00091*god*(.65+pow(saturate(dot(normalize(rd),sun)),5.)*3.);
  c+=magic*.049*glow;
  // Sample the cloud bank below the island in world space. This keeps the
  // closest vapor in motion as the viewer orbits the distant matte.
  if(rd.y<-.105){
    float cloudDist=clamp((-25.-eye.y)/rd.y,1.,181.);
    vec3 top=eye+rd*cloudDist;
    vec2 flow=top.xz*.009-vec2(time*.00085,0.);
    float f=cloud(flow)*.71+cloud(flow*3.13)*.29;
    float billow=smoothstep(.44,.86,f)*smoothstep(.11,.53,-rd.y);
    float mist=smoothstep(-1.,12.,d-cloudDist+f*16.);
    float density=.43*mist*billow;
    c+=density*rangeScale*(haze*.81+fill*.28);
    tau+=density*685.;
  }
  color=vec4(c*rangeScale,exp(-.00131*tau));
}`
export const extractFS=`
in vec2 uv;
uniform sampler2D src;
uniform float threshold;
out vec4 color;
void main(){
  vec3 c=(texture(src,uv+px*vec2(.78,.78)).rgb+texture(src,uv+px*vec2(-.78,.78)).rgb+
    texture(src,uv+px*vec2(.78,-.78)).rgb+texture(src,uv-px*.78).rgb)*.25;
  if(threshold>.0)c*=smoothstep(threshold*.49,threshold*1.5,max(c.r,max(c.g,c.b))/rangeScale);
  color=vec4(c,1);
}`
export const finalFS=`
in vec2 uv;
uniform sampler2D src, depthMap, volume, bloom0,bloom1,bloom2,bloom3;
uniform vec4 shock;
out vec4 color;
float linear(float z){return 162./(360.-z*359.55);}
vec3 film(vec3 x){
  x=max(x,vec3(0));
  return pow(clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.),vec3(.45455));
}
void main(){
  vec2 dir=uv-shock.xy;
  float dist=length(dir*vec2(aspect,1.))-shock.z;
  vec2 v=uv+dir*(exp(-sq(dist*47.))*.056*shock.w);
  vec3 c=texture(src,v).rgb;
  // Contrast-sensitive edge smoothing and small-scale contact occlusion.
  float z=linear(texture(depthMap,v).r);
  vec3 avg=vec3(0.);
  float ao=0.;
  for(int i=0;i<8;i++){
    float t=float(i)*2.39996;
    vec2 delta=vec2(cos(t),sin(t))*px;
    float dz=z-linear(texture(depthMap,v+delta*(2.+float(i)*.74)).r);
    ao+=smoothstep(.07,.42,dz)*(1.-smoothstep(.6,2.2,dz));
    avg+=texture(src,v+delta*.79).rgb;
  }
  avg*=.125;
  c=mix(c,avg,.20+.24*smoothstep(.035,.32,length(c-avg)/rangeScale));
  c*=1.-.086*ao;
  vec4 vol=texture(volume,v);
  vec3 bloom=texture(bloom0,v).rgb*.082+texture(bloom1,v).rgb*.074
      +texture(bloom2,v).rgb*.091+texture(bloom3,v).rgb*.126;
  c=(c*vol.a+vol.rgb+bloom)/rangeScale;
  vec2 cc=uv-.5;
  float lens=1.-.77*dot(cc,cc);
  c=film(max(vec3(.0),c-.009)*lens*exposure);
  c=mix(vec3(dot(c,vec3(.299,.587,.114))),c,1.085);
  c+=.019*(hash(gl_FragCoord.xy+fract(time)*287.)-.5);
  color=vec4(c,1.);
}`
