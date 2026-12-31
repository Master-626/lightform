// Distances are in pond space. One unit covers half the shorter side of the screen.
export const common = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform vec2 view;
uniform float time, pulse;
uniform vec3 palette, pearlPos;
uniform sampler2D grain;
uniform sampler2D path;
const float PI = 3.14159265;
const float TAU = 6.2831853;
float sq(float x){ return x*x; }
float sat(float x){ return clamp(x, 0., 1.); }
float bell(float x){ return exp(-x*x); }
// Distance along the spine, shared by the skin, fins and suspended gold.
float gleamAt(float s){ return bell((s-pulse)*6.8); }
vec2 rot(vec2 p, float a) {
  float s=sin(a), c=cos(a);
  return mat2(c,s,-s,c)*p;
}
float hash(vec2 p) {
  vec3 v = fract(p.xyx*vec3(.4439,.3031,.1971));
  v += dot(v, v.zxy+19.19);
  return fract((v.x+v.y)*v.z);
}
float noise(vec2 p) {
  vec2 f=fract(p);
  return texture(grain,(floor(p)+f*f*(3.-2.*f)+.5)/256.).r;
}
vec3 tint(vec3 a, vec3 b, vec3 c) {
  return a*palette.x+b*palette.y+c*palette.z;
}
vec3 metal() {
  return tint(vec3(1.,.61,.188),vec3(.66,.92,1.),vec3(1.,.63,.46));
}
vec3 glow(float id){
  vec3 sun = tint(vec3(.99,.145,.016), vec3(.14,.62,1.), vec3(1.,.18,.37));
  vec3 moon = tint(vec3(.052,.66,.93), vec3(.67,.93,1.), vec3(.54,.22,1.));
  return mix(sun,moon,id);
}
// RG is position and BA is its normal in the surface plane.
vec4 spine(float s, int fish) {
  float f=clamp(s*100.+5.,0.,254.);
  int i=int(f);
  vec4 a=texelFetch(path,ivec2(i,fish),0);
  vec4 b=texelFetch(path,ivec2(i+1,fish),0);
  return mix(a,b,fract(f));
}
vec2 eddy() {
  return view * (view.y > 1. ? vec2(.58,.717) : vec2(.758,.55));
}
vec2 along(float s, float w, int fish) {
  vec4 line=spine(s,fish);
  return line.xy+w*line.zw;
}
`

export const screen = `#version 300 es
out vec2 uv;
void main(){
  uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(uv*2.-1.,0.,1.);
}`

export const pool = common + `
in vec2 uv;
out vec4 color;

// A crest has a sharp reflected lip, a soft trough and a weaker echo.
float face(float phase) {
  float x=fract(phase)-.5;
  return .82*bell(x*16.)+.33*bell((x-.13)*26.)+.15*bell(x*7.)-.17*bell((x+.16)*6.);
}
float ripple(vec2 d, float scatter, float offset){
  float r=length(d);
  float angle=dot(d,vec2(.73,.68))/(r+.001);
  float glint=pow(abs(angle),4.)+.15;
  float h=face(r*9.-time*.57+offset+.073*scatter);
  return h*bell(r*3.25)*glint*smoothstep(.015,.115,r);
}

float clouds(vec2 p){
  return .49*noise(p)+.27*noise(rot(p*2.13,.8))+.14*noise(p*4.5)+
         .066*noise(rot(p*9.4,1.2))+.034*noise(p*20.);
}

void main() {
  vec2 p=(uv*2.-1.)*view;
  vec2 q=rot(p,-.68);
  float t=time*.055;
  vec2 d=vec2(noise(2.*q+t),noise(3.*q-t));
  float mist=clouds(q*vec2(2.6,6.1)+1.8*d+vec2(0,t));
  float grit=clouds(q*vec2(6.,14.)+d*3.+mist*.56);
  float depth=sat(.62*mist+.72*grit-.29);
  vec3 water=tint(vec3(.015,.178,.184),vec3(.042,.15,.33),vec3(.17,.045,.24));
  vec3 deep=tint(vec3(.003,.015,.029),vec3(.003,.009,.042),vec3(.022,.003,.047));
  float beam=bell((q.y+.04*q.x)*1.8)*(.5+.75*noise(vec2(q.y*7.-t,2.)));
  float edge=dot(uv-.5,uv-.5);
  vec3 col=deep+water*(.25+.85*beam+depth)*depth*(1.22-edge*2.);
  col+=water*vec3(1.5,1.1,1.)*sq(smoothstep(.46,.89,mist))*.66;
  // Fine moving light seams on the bed.
  vec2 l=3.1*p+.95*d+mist*.41;
  float a=noise(l+t), b=noise(l*1.2-t);
  float focus=bell((a-b)*28.)+.55*bell((a+b-1.02)*33.);
  col+=water*focus*beam*depth*.46;
  float speck=noise(q*144.+d*7.);
  col+=metal()*max(grit+mist-1.16,0.)*(.14+2.5*pow(speck,8.));
  col+=water*sq(beam)*.18*noise(vec2(q.y*33.-t,.5));
  float glint=noise(q*31.+vec2(0.,time*.16))+.23*speck;
  float rings=ripple(p-eddy(),glint,.6)+ripple(p+eddy(),glint+.15,.1);
  vec2 head0=spine(.013,0).xy, head1=spine(.013,1).xy;
  float a0=ripple(p-head0,glint,.3), a1=ripple(p-head1,glint,.68);
  col+=mix(metal(),vec3(.65,.9,.95),.56)*rings*(.25+.51*glint);
  col+=(glow(0.)*a0+glow(1.)*a1)*(.31+.46*glint);
  // Stretched arcs left by earlier circuits, broken up by the moving surface.
  vec2 flow=(p-(head0+head1)*.44)/(1.+.58*(view-1.));
  float r=length(flow);
  vec2 axis=flow/max(.001,r);
  float angle=atan(axis.y,axis.x);
  float z=r+.021*sin(4.*angle+r*11.-t*5.)+.036*mist;
  float seam=face(z*11.7+glint*.092+.19*sin(time*.39));
  float scatter=smoothstep(.47,.84,noise(axis*3.1+r*4.+vec2(t,-t)));
  float fleck=smoothstep(.52,.93,glint);
  float shade=bell((z-.835)*5.35)*scatter;
  col+=water*shade*seam*(.71+glint);
  col+=metal()*shade*fleck*(.37*seam+.085*pow(speck,4.));
  col+=metal()*(.19+.72*fleck)*bell((z-.894)*268.)*scatter;
  color=vec4(col,1.);
}`

// The first reduction picks up only luminous details. Later stages spread their energy.
export const shrink = common + `
in vec2 uv;
uniform sampler2D image;
uniform bool extract;
out vec4 color;
vec3 light(vec2 d){
  vec3 c=texture(image,uv+d).rgb;
  if(!extract) return c;
  float l=max(max(c.r,c.g),c.b);
  return c*smoothstep(.62,1.31,l);
}
void main(){
  vec2 s=.85/vec2(textureSize(image,0));
  vec3 c=light(-s)+light(s)+light(vec2(s.x,-s.y))+light(vec2(-s.x,s.y));
  color=vec4(c*.25,1.);
}`

export const surface = common + `
uniform sampler2D image, halo0, halo1, halo2, halo3, halo4;
uniform vec4 waves[8];
in vec2 uv;
out vec4 color;
void main(){
  vec2 p=(uv*2.-1.)*view;
  vec2 slope=vec2(0.);
  float light=0.;
  for(int i=0;i<8;i++){
    vec4 wave=waves[i];
    if(wave.w<=0.) continue;
    vec2 delta=p-wave.xy;
    float r=length(delta), age=wave.z;
    float u=r-age*.66;
    float h=wave.w*smoothstep(0.,.045,r)*bell(u/(.07+age*.055));
    slope+=delta/(.001+r)*h*sin(u*88.);
    float ridge=sq(sq(.5+.5*cos(u*88.)));
    float sharp=bell(sin(u*44.)*9.);
    light+=h*(.55*ridge+.72*sharp)*(.75+.25*delta.y/(r+.001));
  }
  vec2 lookup=uv+(.007*slope)/view;
  vec3 col=texture(image,lookup).rgb;
  vec3 soft=.065*texture(halo0,lookup).rgb+.12*texture(halo1,lookup).rgb+
            .135*texture(halo2,lookup).rgb+.188*texture(halo3,lookup).rgb+
            .36*texture(halo4,lookup).rgb;
  // The same slopes that bend the image turn a crest towards the moon.
  float glint=sat(dot(slope,vec2(-.62,.78)));
  col+=soft+light*metal()*.74+vec3(.61,.89,1.)*.61*sq(sq(glint));
  // The food pearl sits on top of the moving surface.
  if(pearlPos.z>0.){
    vec2 q=p-pearlPos.xy;
    float r=length(q);
    float rays=bell(q.x*560.)+bell(q.y*560.);
    float fire=bell(r*9.)*.35+bell(r*30.)+bell(r*12.)*.48*rays;
    col+=pearlPos.z*(metal()*fire+vec3(1.,.94,.79)*bell(r*88.)*2.);
  }
  col*=1.07-.98*dot(uv-.5,uv-.5);
  // Compress the bright side of the curve while keeping colored shadows.
  col=mix(col,.675+.343*(1.-exp(-2.93*(col-.675))),step(.675,col));
  col+=.028*(hash(gl_FragCoord.xy)-.5);
  color=vec4(col,1.);
}`
