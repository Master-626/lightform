import {gl, state, shared, bind, blend, mesh, quadGrid, program, target, random} from './gl.js'
import {vents} from './trench.js'

const rng=random(6346)
const particles=mesh([3,3],Float32Array.from({length:13200*6},rng))
const snow=program(shared+`
layout(location=0) in vec3 seed;
layout(location=1) in vec3 choice;
uniform vec4 cursor;
uniform vec2 wake;
out vec3 light;
out float blur;
void main(){
  vec3 p=seed*vec3(30.,17.,29.)-vec3(15.,8.5,16.);
  float f=time*(.1+choice.y*.4);
  p.x+=sin(p.y+f)*.21+cos(p.z*.4+f*.71)*.45;
  p.y+=cos(p.x*.8+.2*f)*.38-time*(.025+choice.z*.115);
  p.y=mod(p.y-eye.y+8.5,17.)-8.5+eye.y;
  p.z+=.22*cos(p.y*1.6+f);
  vec4 clip=project(p);
  vec2 coord=clip.xy/max(clip.w,.001);
  vec2 delta=(coord-cursor.xy)*vec2(aspect,1.);
  float dist=length(delta);
  float spin=exp(-5.*dist*dist)*cursor.z*(.37+.99*choice.z);
  mat2 rot=mat2(cos(spin),sin(spin),-sin(spin),cos(spin));
  vec2 shift=rot*delta*(1.+.28*spin)-delta;
  shift+=wake*(.3+sin(f+seed.z*41.))*.38;
  clip.xy+=shift*clip.w/vec2(aspect,1.);
  gl_Position=clip;
  float d=max(.01,clip.w);
  blur=1.-smoothstep(1.,5.1,d);
  float glow=smoothstep(.935,1.,choice.x);
  float r=(.018+.043*choice.y*choice.y+.112*glow)*resolution.y/d;
  r=min(r,resolution.y*.052)+.016*resolution.y*blur;
  gl_PointSize=max(1.45,r);
  float bright=(.092+.25*choice.x+1.04*glow)*min(r*.57,1.);
  light=mix(vec3(.44,.83,1.),vec3(.02,1.,1.24),glow);
  if(choice.z>.9)light=vec3(1.,.31,.15);
  if(choice.z<.14)light=vec3(.46,.29,1.);
  light*=bright*(.64+.36*cos(choice.x*102.+time*(.7+choice.z)))*exp(-d*.066)
    *smoothstep(.45,2.,d)*smoothstep(0.,1.45,8.5-abs(p.y-eye.y));
}`,`
in vec3 light;
in float blur;
out vec4 color;
void main(){
  vec2 p=gl_PointCoord*2.-1.;
  float r2=dot(p,p);
  float core=exp(-r2*10.)+.12*exp(-r2*3.8);
  float soft=(.066+.041*smoothstep(.4,.6,r2))*(1.-smoothstep(.53,.92,r2));
  color=vec4(light*mix(core,soft,blur),0.);
}`)
// A small shoal with swiveling tails. Depth and body length vary within the school.
const fishShader=program(shared+`
layout(location=0) in vec3 origin;
layout(location=1) in vec3 shape;
layout(location=2) in vec2 params;
out float shade;
void main(){
  vec3 center=origin;
  float t=params.y+time*4.;
  center.x+=time*.34;
  center.x=mod(center.x+14.,28.)-14.;
  center.y+=.54*sin(.63*center.x+time*.26)+.05*sin(t);
  vec3 p=shape;
  p.y+=shape.x*.23*cos(.63*center.x+time*.26);
  p.z+=sin(5.*p.x+t)*p.x*.44;
  gl_Position=project(center+p*params.x);
  shade=.34+.14*origin.z/(-14.)+.12*shape.z;
}`,shared+`
in float shade;
out vec4 color;
void main(){
  vec3 bg=texture(water,gl_FragCoord.xy/resolution).rgb;
  color=vec4(bg*shade,1.);
}`)
const fish=[]
for(let i=0;i<57;i++){
  const center=[-8+(rng()-.5)*6,2.35+(rng()+rng()-1)*1.52,-5-rng()*6]
  const scale=.16+.32*rng(), offset=rng()*10
  function tri(...corners){for(const p of corners)fish.push(...center,...p,scale,offset)}
  const nose=[.59,0,0],tail=[-.38,0,0],top=[.08,.166,0],bottom=[.12,-.13,0]
  for(const side of [-1,1]){
    const belly=[0,0,side*.09]
    tri(tail,top,belly);tri(top,nose,belly);tri(nose,bottom,belly);tri(bottom,tail,belly)
    tri([-.24,0,0],[-.64,.168*side,0],[-.5,0,0])
  }
}
const shoal=mesh([3,3,2],fish)

const billow=quadGrid(1,1,(u,v)=>[u,v])
const steam=program(shared+`
layout(location=0) in vec2 uv;
uniform vec3 source;
uniform float radius;
out vec2 st;
void main(){
  st=uv;
  vec3 world=source+basis[0]*(uv.x-.5)*radius*6.+vec3(0.,uv.y*radius*9.-.13*radius,0.);
  gl_Position=project(world);
}`,shared+`
in vec2 st;
out vec4 color;
uniform sampler2D src;
uniform float id;
void main(){
  float h=st.y;
  vec2 p=vec2(st.x-.5,h);
  p.x-=h*(.12*sin(h*9.-time*.8+id)+.09*cos(h*5.+id));
  vec2 flow=vec2(id*.28,-time*.106);
  vec4 a=texture(texNoise,p*1.6+flow);
  vec4 b=texture(texNoise,p*vec2(2.2,2.8)+a.rg*.37+flow*1.47);
  vec4 c=texture(texNoise,p*6.3+flow*3.+b.rg*.15);
  float width=.041+.301*h;
  float f=(p.x/width+(.41+h*.85)*(a.b-.5)+1.5*(b.r-.5));
  float shape=exp(-f*f*1.9);
  float gas=shape*smoothstep(.21,.66,b.r*.69+c.g*.24+a.r*.29);
  float hot=exp(-h*18.)*(.41+b.g);
  float mask=smoothstep(.0,.027,h)*(1.-smoothstep(.26,.95,h));
  float air=mask*(gas*.96+bell(f*.63)*.12);
  vec2 uv=gl_FragCoord.xy/resolution;
  vec2 offset=(c.rg-.5)*.036*(.16+hot)*air;
  vec3 behind=texture(src,uv+offset).rgb;
  vec3 smoke=mix(vec3(.003,.009,.018),vec3(.064,.18,.27),pow(b.r*c.r*2.,2.));
  vec3 lit=mix(behind,smoke,.86);
  lit+=vec3(1.92,.34,.056)*hot*(.7+a.g);
  color=vec4(lit*air,air);
}`)
const sparks=mesh([3],Float32Array.from({length:3*380},rng))
const jets=program(shared+`
layout(location=0) in vec3 seed;
uniform float radius, id;
uniform vec3 source;
out float k;
void main(){
  float h=fract(seed.z+time*(.096+.23*seed.x));
  vec3 p=source;
  p.y+=h*radius*6.;
  p.xz+=radius*(.33+1.55*h)*(seed.xy*2.-1.+vec2(.57*cos(time*.83-h*6.+id),.4*sin(time-h*4.)));
  gl_Position=project(p);
  gl_PointSize=max(1.5,(.012+.064*seed.y)*radius*resolution.y/max(1.,gl_Position.w));
  k=sq(1.-h)*(.31+1.75*seed.x);
}`,`
in float k;
out vec4 color;
void main(){
  vec2 v=gl_PointCoord-.5;
  color=vec4(vec3(1.,.33,.058)*exp(-31.*dot(v,v))*k,0.);
}`)
let copy
export function currents(main){
  gl.depthMask(false)
  if(state.layer<.86) {
    fishShader()
    shoal.draw()
  }
  if(Math.abs(state.layer-2)>.9)return
  if(!copy||copy.w!==main.w||copy.h!==main.h){
    if(copy)copy.destroy()
    copy=target(main.w,main.h)
    main.use()
  }
  bind(3,copy.texture)
  gl.copyTexSubImage2D(gl.TEXTURE_2D,0,0,0,0,0,main.w,main.h)
  for(let i=vents.length-1;i>=0;i--){
    const [x,y,z,radius]=vents[i]
    const u={source:[x,y-32,z],radius,id:i}
    blend()
    steam(u)
    billow.draw()
    blend(true)
    jets(u)
    sparks.draw(gl.POINTS)
  }
}
export function plankton(){
  blend(true)
  snow()
  particles.draw(gl.POINTS)
}
