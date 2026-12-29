// Shared GLSL. Positive eye-space Z is forward.
export const common = `#version 300 es
precision highp float;
precision highp sampler3D;
uniform vec3 eye, right, up, forward, cone;
uniform vec2 lens;
uniform float time, night, surge, haze, scaleHDR;
uniform sampler2D drift, basalt, crust;
vec4 project(vec3 p) {
  vec3 v=p-eye;
  float z=dot(forward,v);
  return vec4(vec2(dot(right,v),dot(up,v))/lens,z*1.000404-.121,z);
}
float sat(float x) {return clamp(x,0.,1.);}
float sq(float x) {return x*x;}
vec3 field(vec2 p) {return texture(drift,p).rgb-.5;}
vec3 sunDir() { return normalize(vec3(-.33,.112,-1.)); }
vec3 horizon() { return mix(vec3(.86,.195,.090),vec3(.136,.062,.139),night); }
vec3 cool() { return mix(vec3(.085,.119,.216), vec3(.024,.049,.136),night); }
vec3 air(vec3 col,vec3 p) {
  vec3 delta=p-eye;
  float d=length(delta);
  float h=max(p.y,0.);
  float farFog=1.-exp(-max(0.,d-17.)*.0105*haze);
  float low=exp(-h*.34);
  float dust=1.-exp(-max(0.,d-6.)*.018*haze*low);
  float sun=pow(max(0.,dot(delta/d,sunDir())),16.);
  vec3 tint=mix(cool()*.59,horizon()*(.24+sun*.58),.32+sun*.5);
  col=mix(col,tint,farFog*farFog);
  col=mix(col,mix(vec3(.22,.033,.011),vec3(.083,.024,.038),night),dust*.65);
  return col;
}
// Three spectral bands in the short-wave regime. Normalize at the hot end.
// The band gains include the exposure and white balance for the scene.
vec3 radiance(float heat) {
  float T=910.+900.*clamp(heat,0.,1.035);
  return vec3(15.6,2.39,.31)*exp(vec3(22100.,27000.,31800.)*(1./1810.-1./T));
}
float river(vec2 p) {
  return p.x-3.25*sin(.237*p.y+.43)-1.48*sin(.51*p.y-.25);
}
`;
export const screen = `
out vec2 uv;
void main(){
  uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(uv*2.-1.,1.,1.);
}`;
export const sky = `
in vec2 uv;
out vec4 color;
void main() {
  vec2 q=(uv*2.-1.)*lens;
  vec3 ray=normalize(forward+q.x*right+q.y*up);
  float h=max(0.,ray.y);
  float r=distance(ray,sunDir());
  float halo=exp(-3.9*r);
  vec3 sunset=mix(horizon(),vec3(2.,.54,.135),halo*(1.-night*.94));
  vec3 bg=mix(sunset,cool(),smoothstep(.045,.42,h));
  bg=mix(bg,vec3(.013,.023,.052),smoothstep(.32,.93,h)*.86);
  bg+=mix(vec3(1.,.51,.16),vec3(.22,.088,.14),night)*exp(-12.*r);
  float sun=1.-smoothstep(.032,.034,r);
  bg+=(sun*vec3(7.,4.,1.9)+vec3(.58,.25,.1)*exp(-24.*r))*(1.-night);
  // A pair of wind-sheared cloud decks seen through the ash.
  vec2 skyUV=ray.xz/(h+.048);
  skyUV.x-=.007*time;
  vec3 cloud=field(skyUV*.041+.4);
  vec3 billow=field(skyUV*.124+cloud.rg*.033+vec2(.1,0));
  float m=cloud.x+.38*billow.b+.08*billow.g+h*.36;
  float fringe=smoothstep(-.11,.14,m)*(1.-smoothstep(.0,.22,m));
  vec3 shadow=mix(cool()*.45,horizon()*.32,exp(-3.8*h));
  // Late sky points in angular cells. Clouds extinguish them in the next mix.
  vec2 stars=vec2(atan(ray.z,ray.x),asin(clamp(ray.y,-1.,1.)))*72.;
  vec2 k=floor(stars);
  vec2 starID=fract(sin(vec2(dot(k,vec2(32.71,71.13)),dot(k,vec2(128.47,38.21))))*4416.);
  vec2 offset=fract(stars)-mix(vec2(.15),vec2(.85),starID);
  float mag=smoothstep(.80,1.,starID.x*starID.y);
  bg+=night*night*mag*exp(-245.*dot(offset,offset))*smoothstep(.084,.27,h);
  vec3 light=mix(vec3(.69,.19,.091),vec3(.24,.077,.128),night);
  vec3 clouds=mix(shadow,light,(.7+halo*.9)*sat(1.-m*2.6-h*.85));
  clouds+=light*fringe*(.35+halo)*1.3;
  float cover=smoothstep(-.15,.054,m)*smoothstep(.024,.135,h)*(.95-.32*halo);
  bg=mix(bg,clouds,cover);
  color=vec4(bg*scaleHDR,0.);
}`;

export const planView = `
layout(location=0) in vec3 pos;
void main() {
  gl_Position=vec4(pos.xz/48.,1.-(pos.y+2.)/24.,1.);
}`;
export const depthOnly = `void main(){}`;
export const solid = `
layout(location=0) in vec3 pos;
layout(location=1) in vec2 data;
out vec3 p;
out vec2 attr;
void main() {
  p=pos;
  attr=data;
  gl_Position=project(pos);
}`;

export const cliff = `
in vec3 p;
in vec2 attr;
uniform highp sampler2D heightMap;
out vec4 color;
float altitude(vec2 pt) {
  return 46.-48.*texture(heightMap,pt/96.+.5).r;
}
float shade(vec2 o,float stride) {
  return sat((altitude(p.xz+o*stride)-p.y+.045)/stride);
}
void main() {
  vec3 N=normalize(cross(dFdx(p),dFdy(p)));
  vec3 V=normalize(eye-p);
  float reflected=0.;
  vec3 lit;
  float h=max(p.y,0.);
  if(attr.y>.5) {
    vec3 sampleAt=field(p.xz*.022+p.y*.018);
    float slope=max(0.,dot(N,sunDir()))*(attr.y>1.5?1.:.34);
    lit=(.29+.9*sampleAt.y+1.5*slope)*vec3(.046,.042,.064)*attr.x;
    if(attr.y>1.5) {
      // Lava forks follow polar channels, broadening below the break in slope.
      vec2 rel=p.xz-cone.xz;
      float r=length(rel);
      float a=atan(rel.x,rel.y);
      float f=h/cone.y;
      vec3 n=field(vec2(a*1.1,r*.046));
      float branch=a*11.6+.49*sin(r*.53+a*6.)+n.x*1.29+sampleAt.x*1.53;
      float vein=abs(sin(branch));
      float hot=(1.-smoothstep(.0,.93,vein))*.23 + (1.-smoothstep(.0,.135+f*.17,vein))*.49;
      hot*=smoothstep(.01,.77,f+.166*sin(8.*a)+.11*cos(16.*a));
      float trunk=abs(a+.24+sin(.41*r)*.109+sampleAt.y*.18);
      hot=max(hot,.59*(1.-smoothstep(.0,.056,trunk))*smoothstep(.22,.65,f));
      float rim=smoothstep(.91,1.02,f);
      hot+=.075+.25*f+.45*rim+.10*field(p.xz*.06).r;
      lit+=radiance(hot)*.65;
      reflected=smoothstep(.35,.74,hot)*.96;
      lit+=vec3(.86,.058,.006)*exp(-max(0.,r-3.)*.39);
    }
  } else {
    // Project stone detail in the local face plane to avoid stretching.
    vec3 T=abs(N.y)>.76 ? normalize(cross(vec3(0,0,1),N)) : normalize(cross(N,vec3(0,1,0)));
    vec3 B=cross(N,T);
    vec2 uv=vec2(dot(p,T),dot(p,B));
    vec3 rock=texture(basalt,uv*vec2(.12,.08)).rgb;
    vec3 fine=texture(basalt,uv*.44).rgb;
    float albedo=attr.x*max(.08,(rock.b*.74+.26*fine.b)*1.53-.17);
    vec2 normal=(rock.rg-.5)*.98+(fine.rg-.5)*.59;
    vec3 n=normalize(N+T*normal.x+B*normal.y);
    vec2 dir=normalize(N.xz+vec2(.001));
    vec2 side=vec2(-dir.y,dir.x);
    float ao=shade(dir,.41)*.33+shade(dir+side*.93,1.1)*.22+
             shade(dir-side*.93,1.1)*.22+shade(dir,3.)*.23;
    vec2 samplePos=p.xz+dir*(2.+h*.48);
    float openWater=1.-.92*smoothstep(-.05,.9,altitude(samplePos));

    float nearFlow=exp(-.058*sq(river(samplePos)));

    float upward=.16+.84*sat(dot(n,normalize(vec3(dir.x,-.9,dir.y))));
    float bounce=upward*(.28+.72*openWater)*(.7+nearFlow*.9)
         *(.54*exp(-h*.46)+1.8*exp(-h*3.));
    float skylight=.18+.74*sat(n.y*.84+.3);
    float slope=max(0.,dot(n,sunDir()));
    lit=vec3(.014,.02,.034)*skylight*(1.-night*.38);
    lit+=vec3(.056,.022,.014)*slope*(1.-night);
    lit+=vec3(.014,.027,.048)*max(0.,dot(n,vec3(-.75,.64,-.13)))*night;
    lit+=vec3(.57,.052,.006)*bounce;
    vec3 toVent=vec3(-3.,3.,-10.)-p;
    lit+=vec3(1.,.12,.008)*max(0.,dot(n,normalize(toVent)))*surge*9./(1.+dot(toVent,toVent));
    reflected=sat(1.-exp(-bounce*11.));
    lit*=albedo*(1.-.92*ao)*(.38+.62*smoothstep(0.,.35,h+rock.b*.18));
    vec3 reflectDir=reflect(-V,n);
    float fres=pow(1.-sat(dot(n,V)),4.);
    lit+=vec3(.085,.11,.162)*(.12+fres)*sat(reflectDir.y)*albedo*(1.-ao);
    lit+=vec3(.9,.34,.125)*pow(sat(dot(reflectDir,sunDir())),16.)*.34*(1.-night)*(1.-ao);
  }
  color=vec4(air(lit,p)*scaleHDR,reflected);
}`;

// Static fragments are reused while the camera is still. Reconstruct the
// position of each lit face and vary the indirect light every frame.
export const relight = `
in vec2 uv;
uniform highp sampler2D layer;
uniform sampler2D source;
out vec4 color;
void main() {
  float depth=texture(layer,uv).r;
  gl_FragDepth=depth;
  vec4 solid=texture(source,uv);
  vec2 q=(uv*2.-1.)*lens;
  vec3 p=eye+(.0605/(1.000202-depth))*(forward+right*q.x+up*q.y);
  float hot=field(p.xz*.046-vec2(.004,.022)*time).r;
  float pulse=1.45*hot+.126*sin(p.x*1.3+time*1.7+p.z*.39);
  vec3 factor=vec3(1.,.91,.56)*clamp(pulse,-.69,.78)*solid.a;
  color=vec4(solid.rgb*(1.+factor),0.);
}`;

export const water = `
layout(location=0) in vec2 xz;
out vec3 p;
void main(){
  vec2 moving=xz-vec2(0,time*.64);
  vec3 swell=textureLod(drift,moving*.024,0.).rgb-.5;
  vec2 flowAt=vec2(xz.x-.33*(xz.x-river(xz)),xz.y*.86-time*.42);
  float ridge=textureLod(crust,(flowAt+swell.xy*1.33)/21.,3.8).r;
  float ripple=sin(xz.x*1.7+xz.y*1.98-1.59*time+swell.b*2.);
  p=vec3(xz.x,.42*swell.x+.14*swell.y+.038*ripple-.142*ridge+.043,xz.y);
  gl_Position=project(p);
}`;

export const melt = `
uniform highp sampler2D heightMap;
in vec3 p;
float atShore(vec2 q) {
  return smoothstep(.0,.3,46.-48.*texture(heightMap,q/96.+.5).r);
}
out vec4 color;
void main() {
  vec2 q=p.xz;
  vec3 V=normalize(eye-p);
  float lateral=river(q);
  float flow=exp(-.076*lateral*lateral);
  vec2 moving=vec2(mix(q.x,lateral,.33),q.y*.86-time*.42);
  vec3 large=field(moving*.022);
  vec3 mid=field(moving*.064+large.xy*.057-vec2(.001,.008)*time);
  vec2 bend=moving+large.xy*1.33+.36*mid.yz;
  bend.y+=flow*(.58*large.z+.48*mid.x);
  vec3 plate=texture(crust,bend/21.,-.56).rgb;
  vec3 small=texture(crust,bend*.136+mid.xy*.024-vec2(.002,.009)*time,-.45).rgb;
  vec3 current=field(bend*.139-vec2(.005,.043)*time);
  vec2 curls=bend+mid.rg*.55+current.rb*.23;
  vec3 detail=texture(crust,curls*.29,-.58).rgb;
  float caverns=.24*atShore(q+vec2(.59,.18))+.19*atShore(q+vec2(-.5,.34))
           +.2*atShore(q+vec2(-.21,-.5))+.2*atShore(q+vec2(.17,.91))
           +.17*atShore(q+vec2(.42,-.49));
  float stream=exp(-.37*sq(lateral+large.x*4.5+mid.z*2.));
  float heat=plate.r*1.05+small.r*.22+mid.x*.21+large.y*.15-.187;
  heat+=flow*(.125+.17*current.b)+stream*(.34+.46*mid.y+.18*current.r);
  heat=max(heat,small.r*.73+plate.r*.35+current.y*.12-.12);
  heat=max(heat,detail.r*.55+small.r*.27+plate.r*.18-.15);
  // Short ridges stretch along the pressure front and tear in hot channels.
  float pressure=moving.y+.58*large.x+.41*mid.z+.095*current.y;
  float phase=pressure*34.+sin(pressure*5.4)+sin(curls.x*3.8);
  float skin=1.-smoothstep(.02,.28,small.r+.27*mid.x);
  float vein=max(0.,detail.r-.53);
  float ripple=cos(phase)*(1.-smoothstep(1.,4.,fwidth(phase)));
  float fragment=1.-smoothstep(.019,.17,detail.r+.49*current.y);
  float crease=pow(.5+.5*ripple,3.);
  heat+=.14*(detail.r-.33)+.105*ripple+.12*current.x;
  heat-=skin*(.17+crease*.17)+.13*(1.-smoothstep(.04,.22,plate.r))+.037;
  heat+=vein*.46;
  heat-=fragment*.21*max(0.,1.-plate.r);
  heat-=caverns*.57;
  float fissure=length((q-vec2(-3,-10))*vec2(.62,1.));
  heat+=exp(-fissure*.65)*(.24+surge*.24);
  heat+=.53*exp(-.85*length(q-vec2(-13.8,-7.2)));
  heat=mix(heat,min(heat,.24),smoothstep(27.,42.,length(q)));
  vec2 bump=plate.gb-.5+(small.gb-.5)*.77+(detail.gb-.5)*.51+vec2(0.,ripple*.24);
  vec3 normal=normalize(vec3(bump.x*1.3,.87,bump.y*1.3));
  vec3 R=reflect(-V,normal);
  float glass=smoothstep(.0,.49,heat);
  float roughness=mix(.71,.29,glass);
  float metal=.18+.52*glass;
  vec3 base=vec3(.011,.016,.024)*(.74+1.18*current.b);
  vec3 f0=mix(vec3(.043),base*2.,metal);
  vec3 fres=f0+(1.-f0)*pow(1.-sat(dot(V,normal)),5.);
  vec3 stone=base*(1.-metal)*sat(normal.y*.79+current.x);
  vec3 reflection=mix(vec3(.063,.019,.009),cool()*.74,smoothstep(-.05,.47,R.y));
  reflection+=horizon()*.52*pow(sat(dot(R,sunDir())),mix(73.,12.,roughness));
  stone+=reflection*fres*(1.-roughness*.36);
  stone+=vec3(.19,.22,.29)*pow(sat(R.y),16.)*(.22+fres.x)*(.65+.35*ripple);
  stone+=vec3(.112,.008,.001)*pow(sat(plate.r*.91+large.x*.29),2.);
  float embers=smoothstep(.48,.86,small.r);
  heat+=embers*.134+current.g*.091+.072*detail.g-.034;
  heat=max(heat,small.r*.58+plate.r*.23+vein*.4-.098);
  heat=heat>.56 ? .56+.458*(1.-exp(-1.53*(heat-.56))) : heat;
  heat-=.086*skin+.087*fragment+.026;
  heat+=.049*current.y+vein*.13;
  vec3 col=stone+radiance(heat);
  color=vec4(air(col,p)*scaleHDR,smoothstep(.23,.88,heat));
}`;
export const waterfall = `
in vec3 p;
in vec2 attr;
out vec4 color;
void main() {
  vec2 q=vec2(attr.x,attr.y-time*.64);
  vec3 bands=field(q*vec2(.75,.14));
  float runnel=field(q*vec2(1.51,.047)+bands.xy*.051).x;
  float dark=field(vec2(q.x*.88,attr.y*.054)+bands.xy*.017).y;
  vec3 tear=texture(crust,vec2(attr.x*.61,attr.y*.147-time*.11)+bands.xy*.039).rgb;
  float edge=abs(attr.x*2.-1.);
  float beads=field(q*vec2(3.48,.58)+bands.xy*.2).x;
  float density=.59-edge*.29+bands.x*.81+tear.r*.44+dark*1.08+runnel*.87+beads*.54;
  density+=.077*sin(146.*q.x+9.*bands.y)-.03*attr.y;
  density+=.16*(1.-smoothstep(0.,.18,abs(attr.x-.51)));
  density=.50+.416*tanh((density-.50)*2.45);
  if (edge+bands.x*.41>.986 || density<.242) discard;
  color=vec4(air(radiance(density),p)*scaleHDR,1.);
}`;
