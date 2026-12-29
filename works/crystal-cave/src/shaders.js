const header = `#version 300 es
precision highp float;
uniform vec3 eye, right, up, ahead;
uniform vec2 lens, res;
uniform float time, shift, flip;
uniform sampler2D noiseMap;
const vec3 air=vec3(.009,.052,.145);
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
float rand(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
`
const project = `
vec4 project(vec3 p){
 vec3 d=p*vec3(1,flip,1)-eye;
 float z=dot(d,ahead);
 return vec4(vec2(dot(d,right),dot(d,up))*lens,z*1.002-.1001,z);
}
`
export const solid = header+project+`
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 color;
layout(location=3) in vec4 props;
out vec3 P,N,C;
out vec4 A;
void main(){
 P=position+vec3(0,0,shift);
 N=normal; C=color; A=props;
 gl_Position=project(P);
}
`
const surface = header+`
in vec3 P,N,C;
in vec4 A;
out vec4 frag;
uniform sampler2D lightMap;
vec3 V;
float dist;
void start(){
 if(P.y<-.002) discard;
 vec3 v=eye*vec3(1,flip,1)-P;
 dist=length(v); V=v/dist;
}
void emit(vec3 rgb){
 float transmission=exp(-.012*dist-.0015*dist*dist);
 vec3 fog=air*mix(.56,1.27,exp(-P.y*.36));
 float orchid=1.-smoothstep(6.,19.,abs(mod(P.z,96.)-49.));
 fog*=mix(vec3(.87,1.04,1.),vec3(3.3,.71,1.23),orchid);
 // A single non-finite edge sample would spread across every bloom level.
 if(any(isnan(rgb)) || any(isinf(rgb)))rgb=C*.1;
 frag=vec4(mix(fog,clamp(rgb,0.,16.),transmission),dist);
}
vec3 noise(vec2 p){return texture(noiseMap,p).rgb;}
float caustic(vec2 q){
 vec2 warp=texture(noiseMap,q*.5+vec2(.005,-.013)*time,1.9).rg-.5;
 q+=.051*warp;
 float a=texture(noiseMap,q+time*vec2(.009,.013),.42).a;
 float b=texture(noiseMap,vec2(-q.y,q.x)*1.5+time*vec2(-.016,.012),.5).a;
 return a*(.49+b)+.22*b;
}
`
export const rock=surface+`
void main(){
 start();
 vec3 fn=normalize(cross(dFdx(P),dFdy(P)));
 fn*=sign(dot(fn,V));
 vec3 n=normalize(mix(normalize(N)*sign(dot(N,V)),fn,.61));
 vec3 p=P*(15./96.);
 vec3 w=n*n;
 vec3 a=noise(p.zy),b=noise(p.xz),c=noise(p.xy);
 vec3 tex=a*w.x+b*w.y+c*w.z;
 float grain=noise(p.xy*4.3+p.z*.8).b;
 vec3 bump=vec3(0,a.g-.5,a.r-.5)*w.x+vec3(b.r-.5,0,b.g-.5)*w.y+vec3(c.r-.5,c.g-.5,0)*w.z;
 n=normalize(n+bump*2.06);
 float moss=smoothstep(.46,.82,tex.b+.21*n.y);
 vec3 stone=C*mix(vec3(.17,.17,.23),vec3(.048,.29,.23),moss);
 float seam=abs(fract(.29*P.y+P.x*.094+P.z*(6./96.)+tex.b*.4+.036*grain)-.5);
 float quartz=(1.-smoothstep(.007,.023+fwidth(seam),seam))*smoothstep(.47,.74,grain);
 stone+=vec3(.13,.23,.29)*quartz;
 float value=sq(.16+1.25*tex.b)*(.21+1.45*grain)*A.x;
 float wet=.11+.67*exp(-P.y*2.8)+.39*tex.b;
 vec3 diffuse=vec3(.023,.049,.125)*(.56+.44*n.y);
 vec3 spec=vec3(.0);
 int cell=int(floor(mod(P.z,96.)*.5))*16+int(clamp(floor(P.x*.5+8.),0.,15.));
 for(int i=0;i<7;i++){
  vec4 lamp=texelFetch(lightMap,ivec2(i*2,cell),0);
  vec3 l=lamp.xyz-P;
  l.z-=96.*floor(l.z/96.+.5);
  float d2=dot(l,l)+.001;
  float fade=sq(sat(1.-d2*lamp.w))/(1.+7.*d2*lamp.w);
  l*=inversesqrt(d2);
  vec3 power=texelFetch(lightMap,ivec2(i*2+1,cell),0).rgb*fade;
  diffuse+=power*(.1+1.22*max(0.,dot(n,l)));
  spec+=power*pow(max(0.,dot(normalize(l+V),n)),29.);
 }
 vec3 col=(stone*diffuse*value+spec*wet*(.28+1.18*grain)*A.x);
 float rim=pow(1.-sat(dot(n,V)),5.);
 col+=diffuse*(.018+.23*tex.b)*rim*wet;
 col+=vec3(.001,.006,.014)*moss*value;
 // Reflected light crawls up the underside of wet outcrops and fades
 // into a narrow meniscus where the surface touches the bank.
 float bounce=caustic((P.xz+P.y*vec2(.46,.79))*(12./96.));
 float edge=exp(-max(P.y,0.)*58.);
 col+=(vec3(.008,.14,.25)+diffuse*.33)*(.36+.56*tex.b)*
      (bounce*exp(-P.y*1.43)*(.72-.54*n.y)+edge*(.12+.51*grain));
 // Only the vault emits through this rough opening. Overhanging stone
 // and the calcite fringe stay in silhouette in front of it.
 if(P.y>8. && A.w>.5){
   vec2 q=(vec2(P.x,mod(P.z,96.))-vec2(4.7,83.5))*vec2(.45,.62);
   float edge=length(q)+.68*(tex.b-.5)+.31*(grain-.5);
   float cracks=.11+.89*smoothstep(.31,.57,grain);
   col+=vec3(1.,.52,.14)*((1.-smoothstep(.46,.81,edge))*3.4*cracks+.44*exp(-2.2*edge));
 }
 emit(col);
}
`
export const gem=surface+`
void main(){
 start();
 vec3 n=normalize(N), r=reflect(-V,n);
 float u=A.x, h=A.y, k=A.z;
 float cap=step(A.w,-.00001), s=abs(A.w);
 float f=abs(dot(n,V));
 float facet=sin(7.*n.x+2.5*n.y+4.*n.z+k);
 float side=min(u,1.-u)-.5*cap*s;
 float edge=min(side,s*.87);
 float pixel=fwidth(edge);
 float line=(1.-smoothstep(.0,.005+pixel*.95,edge))*(1.-.66*smoothstep(.02,.24,pixel));
 float bevel=exp(-max(0.,edge)*43.);
 vec2 q=vec2(u*.24,h*1.32)+k+V.xy*.075;
 float cloud=noise(q*.63).b, vein=noise(q*vec2(5.,.36)).b;
 float cut=fract(q.y*2.3+.49*u*facet+.23*r.y+.05*cloud);
 float broken=smoothstep(.29,.34,cut)*(.25+.75*cut);
 float striae=pow(vein,4.)*1.85+.065*sin(164.*u)*(1.-smoothstep(.0,.032,fwidth(u)));
 float shadow=smoothstep(-.7,.87,facet);
 float arc=fract(2.71*h-.47*u+.36*r.x+cloud*.27);
 float inside=pow(sat(1.-arc),6.)*(.17+broken);
 float fissure=pow(sat(1.-abs(2.*cut-.83)),36.)*smoothstep(.33,.65,cloud);
 float face=.105+.69*shadow+.32*broken+.12*cap;
 float fire=(.056+sq(cloud*1.32)+striae)*face;
 float band=abs(fract(h*3.7+sin(k)*u*.52+.05*noise(q*5.).b)-.5);
 fire*=.63+.37*smoothstep(.01,.26,band);
 float core=exp(-sq((h-.41+.17*facet)*4.6))*(.19+.67*cloud);
 vec3 base=mix(vec3(.015,.035,.34),vec3(.21,.007,.29),sat(C.r*1.85));
 vec3 tint=mix(base,C,smoothstep(.16,.96,h+.13*facet+.12*cloud));
 vec3 col=tint*(fire+core+inside)*(.28+.91*smoothstep(.01,.68,h));
 // Growth planes and tiny suspended inclusions slide behind the polished face.
 vec2 inner=vec2(u,h*4.)+r.xy*.13+V.xy*.17;
 float fault=fract(inner.y*.72+.52*abs(inner.x-.36)+k+.09*cloud);
 float plane=smoothstep(.25,.265,fault)*(1.-smoothstep(.265,.73,fault));
 col*=1.-.39*plane*(.48+.52*cloud);
 col+=mix(C,vec3(.84,.94,1.),.34)*pow(sat(1.-abs(.5-fault)*2.),48.)*.24*cloud;
 // View-dependent inner faces. A ray travels further behind the center
 // of the cut than near a bevel, splitting into a fine prismatic seam.
 vec3 ray=refract(-V,n*sign(dot(n,V)),.645);
 float path=.21+.63*sqrt(sat(4.*u*(1.-u)));
 vec2 back=vec2(u,h*4.)+path*vec2(dot(ray,vec3(.78,.17,.6)),ray.y)*.81;
 float prism=fract(back.y*.71+abs(back.x-.69)*.82+.081*cloud+.41*k);
 float layer=smoothstep(.3,.32,prism)*(1.-smoothstep(.32,.84,prism));
 float clear=1.-smoothstep(.045,.24,fwidth(u));
 float dispersion=sat(.76+.61*r.y)*clear;
 vec3 bandColor=mix(vec3(.08,.51,.98),vec3(1.,.19,.86),sat(C.r*1.85));
 col=mix(col,col*vec3(.61,.67,1.)+bandColor*.11,layer*.73*clear);
 vec3 spectrum=vec3(.306,.32,.334);
 vec3 shift=abs(vec3(prism)-spectrum);
 col+=pow(clamp(1.-shift*13.,0.,1.),vec3(5.))*dispersion*(C+.36)*.33;
 col+=vec3(.38,.72,1.)*pow(sat(dot(r,normalize(vec3(-.34,.81,-.46)))),34.)*(.31+vein*1.27);
 vec2 dust=inner*16.+k;
 float inclusion=rand(floor(dust));
 float point=exp(-dot(fract(dust)-.5,fract(dust)-.5)*130.);
 col+=vec3(.52,.91,1.)*point*smoothstep(.92,.996,inclusion)*(1.-smoothstep(.18,.53,fwidth(dust.x)));
 col+=C*(.085+.92*h)*pow(1.-sat(f),4.);
 float flash=(.15+1.79*pow(vein,2.))*(.48+.9*broken);
 col+=mix(C,vec3(1),.25)*((.81*line+.48*bevel)*flash+.54*fissure+pow(sat(h),17.)*1.6)*(.19+h);
 col+=vec3(.52,.91,1)*pow(sat(dot(r,normalize(vec3(.54,.76,.26)))),19.)*1.34;
 vec3 skylight=vec3(4.7-P.x,13.2-P.y,83.5-mod(P.z,96.));
 col+=vec3(1.,.58,.21)*pow(sat(dot(r,normalize(skylight))),28.)*2.*(1.-smoothstep(11.,21.,length(skylight)));
 emit(col*(.94+.069*sin(time*1.34+k)));
}
`
export const flora=surface+`
void main(){
 start();
 float a=A.y, t=A.z, k=A.w;
 vec3 n=normalize(N);
 float rim=1.-sat(abs(dot(n,V)));
 vec3 col;
 if(A.x<1.5){
   float ridges=.5+.5*sin(a*13.+k+3.*t);
   float fibers=mix(ridges,.5,smoothstep(.09,.38,fwidth(a)));
   vec3 stem=mix(C,vec3(.59,.57,.91),.23+.25*t);
   col=stem*(.019+.66*t*t*t)*(.33+.27*rim+.24*fibers);
   col+=C*sq(rim)*(.039+.48*t*t*t*t);
 }else if(A.x<2.5){
   float d=abs(t-1.);
   vec2 p=vec2(cos(a),sin(a))*(1.-d);
   vec3 m=noise(p*.31+k);
   float phase=46.*a+2.3*m.b+1.53*sin(2.*a+k)*d;
   float rib=.5+.5*cos(phase);
   float lines=mix(rib*rib*rib,.31,smoothstep(.032,.13,fwidth(a)));
   vec2 cells=p*4.4;
   vec2 id=floor(cells)+floor(k*31.);
   vec2 dotPos=fract(cells)-.22-.56*vec2(rand(id),rand(id+5.));
   float sz=.054+.111*rand(id+.17);
   float aa=clamp(length(fwidth(cells))*.36,.017,.23);
   float dots=(1.-smoothstep(sz*.54-aa*.51,sz+aa,length(dotPos)))*(.46+.54*rand(id-4.));
   dots=mix(dots,.022,smoothstep(.16,.58,length(fwidth(cells))));
   float vigor=.68+.23*cos(3.*k)+.14*sin(a*3.+k);
   float lip=exp(-d*10.)*vigor;
   float light=.061+.38*sq(d)+.16*rim+1.09*lip+lines*.19;
   vec3 shade=C*vec3(.26,.13,.53)+vec3(.044,.003,.19);
   vec3 skin=mix(shade,C,smoothstep(.03,.81,1.-d));
   float variation=sin(7.*k);
   skin*=vec3(1.+.32*variation,.92-.28*variation,1.-.48*variation);
   vec3 pearl=mix(C,vec3(1.,.81,.67),.53);
   col=skin*light*(.22+1.19*m.b)+C*pow(m.r,6.)*.23;
   vec3 sky=normalize(vec3(-.46,.84,.31));
   float gloss=pow(sat(dot(reflect(-V,n),sky)),16.);
   col+=vec3(.25,.52,1.)*gloss*(.32+.41*m.b);
   col+=pearl*1.69*dots*smoothstep(.08,.21,d);
   if(t>1.){
     float comb=.5+.5*cos(2.*phase+.63);
     float gill=mix(comb*comb,.37,smoothstep(.018,.083,fwidth(a)));
     vec3 under=mix(skin,pearl,.23+.18*sin(a*3.-k));
     col=under*(.14+lines*.58+gill*.37+.26*lip+.33*d)*(.54+.91*m.b);
     col*=1.-.67*smoothstep(.7,.96,d);
   }
   col+=pearl*(.72*exp(-d*54.)*vigor+.04*lines+.09*lip);
   col*=1.-.46*smoothstep(6.,19.,dist);
 }else if(A.x<3.5){
   float blade=t*t*t*(.31+.81*k)+.024;
   float subpixel=smoothstep(.35,1.6,fwidth(a));
   col=C*blade*(.35+.69*abs(dot(normalize(N),V))+.51*exp(-abs(a-.5)*49.))*(1.-.61*subpixel);
 }else col=C*(.008+.09*t*t)*(1.-.55*smoothstep(.36,1.,fwidth(a)));
 emit(col);
}
`
export const water=surface+`
uniform sampler2D reflection;
void main(){
 start();
 vec2 p=P.xz;
 // Filter fine wind ripples before they can break up the long colored reflections.
 float footprint=length(fwidth(p));
 float detail=1.-smoothstep(.035,.25,footprint);
 vec2 grad=texture(noiseMap,p*vec2(.056,8./96.)+vec2(.002,.006)*time,1.42).rg-.5;
 grad+=.52*(texture(noiseMap,p*vec2(.09,18./96.)-vec2(.002,.009)*time,1.02).rg-.5);
 grad+=.34*detail*(texture(noiseMap,p*vec2(.19,34./96.)+time*vec2(.011,-.009),.76).rg-.5);
 grad+=vec2(.022*sin(p.x*4.+time),.024*sin(p.y*15.708+p.x*2.-time*1.45));
 vec2 q=p*.5;
 vec2 id=floor(q);
 float s=rand(mod(id,48.));
 float life=fract(time*.49+s);
 vec2 delta=fract(q)-.5+.08*vec2(sin(83.*s),cos(173.*s));
 float d=length(delta);
 float ring=sin(128.*(d-life*.42))*exp(-sq((d-life*.37)/.065))*(1.-life)*step(.51,s);
 ring*=1.-smoothstep(.009,.042,fwidth(d));
 grad+=delta/(d+.01)*ring*.23;
 vec3 n=normalize(vec3(.077*grad.x,1,.106*grad.y));
 vec2 uv=gl_FragCoord.xy/res;
 vec2 dr=vec2(dot(vec3(grad.x,0,grad.y),right),dot(vec3(grad.x,0,grad.y),ahead));
 vec2 offset=dr*vec2(.031,.118)*min(1.,8./dist);
 vec2 tap=vec2(.00095,.0035)*min(1.,8./dist)+.55/res;
 vec3 mirrored=texture(reflection,uv+offset).rgb*.4;
 mirrored+=.22*(texture(reflection,uv+offset+tap).rgb+texture(reflection,uv+offset-tap).rgb);
 mirrored+=.08*(texture(reflection,uv+offset+2.*tap).rgb+texture(reflection,uv+offset-2.*tap).rgb);
 float fres=.32+.55*pow(1.-sat(dot(V,n)),3.);
 vec2 bed=p-V.xz*.51+grad*.37;
 float mineral=noise(bed*(9./96.)).b;
 float flux=caustic(bed*(16./96.));
 float depth=smoothstep(.16,.84,mineral);
 vec3 base=mix(vec3(.001,.009,.027),vec3(.001,.033,.046),depth)*(.57+grad.y*.45);
 base+=vec3(.005,.23,.24)*flux*(.09+.91*depth)*sq(1.-fres);
 vec3 crest=mix(vec3(.034,.43,.54),mirrored,.26)*max(0.,ring)*.36;
 frag=vec4(base+mirrored*fres+crest,dist);
}
`
export const flutter=header+project+`
layout(location=0) in vec3 anchor;
layout(location=1) in vec3 local;
layout(location=2) in vec3 motion;
layout(location=3) in vec4 pattern;
out vec3 P,N,C;
out vec4 A;
mat2 turn(float r){return mat2(cos(r),sin(r),-sin(r),cos(r));}
void main(){
 float t=time+motion.y;
 float beat=t*(12.6+.96*sin(motion.y))+.51*sin(3.4*t);
 P=anchor+vec3(.37*sin(1.36*t),.23*sin(t*2.)+.035*sin(beat),.59*cos(.91*t));
 P.z-=96.*floor((P.z-eye.z)/96.+.5);
 vec3 v=local;
 if(pattern.x>.5){
   float bend=.39+.82*sin(beat-.33*pattern.x-.27*abs(v.x));
   v.xz=turn(bend*sign(v.x))*v.xz;
   v.z+=.1*sq(v.y);
 }
 v.yz=turn(.64+.27*sin(1.9*t))*v.yz;
 v.xy=turn(motion.z+.25*sin(2.2*t))*v.xy;
 v.xz=turn(.42*sin(1.36*t+1.57))*v.xz;
 P+=v*motion.x;
 N=local; A=pattern; C=vec3(1.,.36,.07);
 gl_Position=project(P);
}
`
export const silk=surface+`
void main(){
 start();
 vec2 p=vec2(abs(N.x),N.y);
 float fade=1.-smoothstep(5.,16.,dist);
 vec3 col=vec3(.43,.096,.022)+vec3(2.1,1.02,.35)*smoothstep(.01,.15,p.y);
 if(A.x>.5){
   float r=A.y;
   float vein=A.z/max(r,.001);
   float line=pow(.5+.5*cos(6.283*vein),11.)*(1.-smoothstep(.13,.65,fwidth(vein)));
   float eyelet=length((p-vec2(.475,-.176))*vec2(1.1,.88));
   float rim=1.-smoothstep(.0,.12,1.-r);
   vec3 amber=mix(vec3(1.24,.225,.026),vec3(2.59,1.19,.21),smoothstep(.17,.82,p.x+p.y*.39));
   col=amber*(.49+.51*r)*(1.-.68*line);
   col=mix(col,vec3(.12,.026,.005),1.-smoothstep(.034,.092,eyelet));
   col+=vec3(1.72,1.13,.52)*(rim+exp(-sq((eyelet-.104)*56.)));
 }
 emit(col*(.1+.9*fade));
}
`
export const points=header+project+`
layout(location=0)in vec3 position;
layout(location=1)in vec3 color;
layout(location=2)in vec3 data;
out vec3 C;
flat out float kind;
out float blur;
void main(){
 vec3 p=position+vec3(0,0,shift);
 kind=data.z;
 float t=data.y+time*(.55+.55*fract(data.y));
 if(kind<.5) p+=vec3(.24*sin(t),.24+.31*sin(t*.78),.21*cos(t));
 if(kind==3.)p.xz+=.07*vec2(sin(t),cos(t));
 gl_Position=project(p);
 float d=gl_Position.w;
 // Bias just the droplet toward the eye by its attachment depth. Keep the
 // projection on the stem and the depth test against stone and other roots.
 if(kind==4. && d>.1)gl_Position.z-=.1001*.046/(d-.046);
 float sz=res.y*lens.y*data.x/max(.16,d);
 blur=1.-smoothstep(.2,2.5,d);
 gl_PointSize=clamp(sz*1.17+res.y*.019*blur,2.,res.y*.16);
 float flicker=.29+.71*sq(sin(t*1.31));
 if(kind==4.)flicker=.64+.31*sq(sin(t*.73));
 if(kind==2.) flicker=pow(max(0.,sin(t*2.)),6.);
 C=color*flicker*smoothstep(.01,.23,d)*exp(-d*.067)*min(1.,sz*.61);
}
`
export const spark=header+`
in vec3 C;
flat in float kind;
in float blur;
out vec4 frag;
void main(){
 vec2 p=gl_PointCoord*2.-1.;
 float d=length(p);
 float a=3.4*exp(-d*d*7.1);
 if(kind==4.)a=1.26*exp(-d*d*6.3)+4.1*exp(-d*d*45.);
 if(kind==2.)a=exp(-d*7.)+3.*pow(max(0.,1.-d),2.)*exp(-abs(p.x*p.y)*235.);
 a=mix(a,.17*(1.-smoothstep(.75,.98,d)),blur);
 vec3 color=kind==4.?mix(C,vec3(max(C.r,max(C.g,C.b))),.28*exp(-d*d*68.)):C;
 frag=vec4(color*a,0.);
}
`
export const screen=header+`
out vec2 uv;
void main(){
 uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 gl_Position=vec4(uv*2.-1.,.5,1);
}
`
const pass=header+`
in vec2 uv;
out vec4 frag;
uniform sampler2D source, secondary;
`
export const scatter=pass+`
void main(){
 vec2 q=(uv*2.-1.)/lens;
 vec3 dir=normalize(ahead+right*q.x+up*q.y);
 float dist=texture(source,uv).w;
 // On the river continue the ray upwards as far as the mirrored hit.
 float reflected=1.-smoothstep(.004,.036,abs(eye.y+dir.y*dist));
 float travel=mix(dist,max(dist,texture(secondary,uv).w),reflected);
 float ds=min(travel,42.)/float(STEPS);
 float s=rand(gl_FragCoord.xy);
 vec3 sum=vec3(0.);
 for(int i=0;i<STEPS;i++){
   float t=(float(i)+s)*ds;
   vec3 p=eye+t*dir;
   float albedo=p.y<0.?.24:1.;
   p.y=abs(p.y);
   float id=floor((p.z-1.)/32.);
   float z=p.z-id*32.-17.;
   float second=step(.5,mod(id,3.))*step(mod(id,3.),1.5);
   float third=step(1.5,mod(id,3.));
   float k=mix(.46,-.58,second);
   vec2 v=vec2(p.x-k*(p.y-2.)+second*1.4,z+p.y*.21);
   v=mix(v,vec2(p.x-p.y*.35,z-p.y*.18),third);
   float cone=max(.86,2.92-p.y*(.121-.04*third));
   vec2 st=v/cone;
   float mask=exp(-dot(st,st*.73));
   
   float n=textureLod(noiseMap,st*.13+vec2(time*.001,mod(id,3.)*.32),1.).b;
   float fine=textureLod(noiseMap,st*vec2(.6,.066)+.4,1.).b;
   float shafts=(.048+smoothstep(.37,.74,n)*(.15+1.94*smoothstep(.15,.88,fine)));
   float fog=textureLod(noiseMap,p.xz*(5./96.)+p.y*.024+vec2(.006*time,0),2.).b;
   float light=mask*shafts*(.52+fog)*(.17+.14*p.y);
   light+=exp(-.1*z*z-.041*p.x*p.x)*(fog*.26+.09)*exp(-p.y*.67);
   vec3 tint=mix(vec3(.18,.76,1.),vec3(.53,.23,1.),second);
   vec3 sun=mix(vec3(.16,.48,.82),vec3(1.,.55,.19),smoothstep(.19,.88,mask)*smoothstep(.1,5.,p.y));
   float gaps=smoothstep(.24,.78,fine);
   tint=mix(tint,sun*(.32+.69*gaps),third);
   sum+=tint*light*ds*.154*exp(-.033*t)*smoothstep(.1,6.,t)*albedo;
 }
 frag=vec4(sum,dist);
}
`
export const compose=pass+`
void main(){
 vec4 raw=texture(source,uv);
 vec2 size=vec2(textureSize(secondary,0)),st=uv*size-.5;
 vec3 haze=vec3(0);
 float den=.0001;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
   vec2 p=floor(st+.5)+vec2(i,j);
   vec4 f=texture(secondary,(p+.5)/size);
   vec2 d=st-p;
   float weight=exp(-.92*dot(d,d)-sq(5.*(f.w-raw.w)/max(raw.w,.1)));
   haze+=weight*f.rgb;
   den+=weight;
 }
 vec2 px=1./res;
 float occ=0.;
 vec2 v=vec2(.011,0.)*clamp(7./raw.w,.27,2.);
 for(int i=0;i<8;i++){
   float dz=raw.w-texture(source,uv+v*vec2(.61,1.)*float(i+2)*.25).w;
   occ+=smoothstep(.012,.14,dz)*(1.-smoothstep(.14,1.19,dz));
   v=mat2(-.737,.676,-.676,-.737)*v;
 }
 frag=vec4(raw.rgb*max(.4,1.-occ*.09)+haze/den,raw.w);
}
`
export const reduce=pass+`
uniform float first;
void main(){
 vec2 d=.82/vec2(textureSize(source,0));
 vec3 c=texture(source,uv).rgb*4.;
 c+=texture(source,uv+d).rgb+texture(source,uv-d).rgb;
 c+=texture(source,uv+vec2(d.x,-d.y)).rgb+texture(source,uv+vec2(-d.x,d.y)).rgb;
 c*=.125;
 c*=mix(1.,smoothstep(.115,.53,max(c.g,max(c.r,c.b))),first);
 frag=vec4(c,1.);
}
`
export const diffuse=pass+`
void main(){
 vec2 d=.79/vec2(textureSize(source,0));
 vec3 c=texture(source,uv+d).rgb+texture(source,uv-d).rgb;
 c+=texture(source,uv+vec2(d.x,-d.y)).rgb+texture(source,uv+vec2(-d.x,d.y)).rgb;
 frag=vec4(.185*c+.42*texture(secondary,uv).rgb,1.);
}
`
export const finish=pass+`
uniform float exposure;
float lumin(vec3 c){return dot(c,vec3(.23,.65,.12));}
vec3 aces(vec3 c){
 return clamp(c*(2.51*c+.03)/(c*(2.43*c+.59)+.14),0.,1.);
}
void main(){
 vec4 raw=texture(source,uv);
 vec2 pix=1./res;
 vec3 a=texture(source,uv+vec2(-pix.x,0)).rgb, b=texture(source,uv+vec2(pix.x,0)).rgb;
 vec3 c=texture(source,uv+vec2(0,-pix.y)).rgb, d=texture(source,uv+vec2(0,pix.y)).rgb;
 vec2 edge=vec2(lumin(a-b),lumin(c-d));
 float contrast=length(edge);
 vec2 offset=pix*(vec2(-edge.y,edge.x)/(contrast+.0001))*.615;
 vec3 scene=mix(raw.rgb,(texture(source,uv-offset).rgb+texture(source,uv+offset).rgb)*.5,.69*smoothstep(.01,.15,contrast));
 // A single bright or dark pixel on a thread has little directional gradient.
 vec3 nearMean=(a+b+c+d)*.25;
 float isolated=abs(lumin(nearMean-raw.rgb))/(.043+lumin(nearMean+raw.rgb));
 scene=mix(scene,nearMean,.35*smoothstep(.24,.85,isolated)*(1.-smoothstep(.04,.24,contrast)));
 float coc=clamp(.71*abs(1.-6.8/max(raw.a,.4))-.55,0.,4.)*res.y/880.;
 if(coc>.15){
   vec2 dr=vec2(0.,coc)*pix;
   vec3 sum=vec3(0.);
   for(int i=1;i<=10;i++){
     sum+=texture(source,uv+dr*sqrt(float(i)*.1)).rgb;
     dr=mat2(-.737,.676,-.676,-.737)*dr;
   }
   scene=mix(scene,sum*.1,smoothstep(.15,1.6,coc)*.89);
 }
 vec3 glow=texture(secondary,uv).rgb;
 vec3 final=(scene+.42*glow)*exposure;
 vec2 p=uv-.5;
 final*=1.-1.02*dot(p,p);
 final=aces(max(vec3(0.),final*vec3(.98,1.,1.08)));
 final=mix(vec3(lumin(final)),final,1.068);
 final=max(vec3(0.),final);
 final=mix(final*12.92,1.055*pow(final,vec3(1./2.4))-.055,step(.0031308,final));
 final+=vec3(.005,.008,.021)*(1.-final);
 final+=(rand(gl_FragCoord.xy)-.5)*.015;
 frag=vec4(final,1.);
}
`
