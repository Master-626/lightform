import { common } from './pond.js'

export const particles = common + `
uniform float unit;
uniform int group;
uniform vec4 waves[8];
out vec3 dye;
out float seed, star, focus;
void main(){
  int i=gl_VertexID;
  vec2 key=vec2(float(i),float(group)+33.);
  float a=hash(key), b=hash(key+7.), c=hash(key-43.), d=hash(key+87.);
  float twinkle=.5+.5*sin(time*(1.+b*3.)+TAU*c);
  vec2 p;
  float radius;
  seed=c;
  star=smoothstep(.96,.995,d)*pow(twinkle,5.);
  focus=1.;
  if(group==0){
    // Drifting flecks at different focal depths.
    p=(vec2(a,b)*2.-1.)*view*1.04;
    p+=vec2(.036*cos(time*.21+d*TAU),.04*sin(time*.29+c*TAU));
    radius=.002+.011*pow(c,5.);
    focus=.28+.72*d;
    float depth=noise(p*2.3+vec2(0.,time*.05));
    dye=mix(metal(),vec3(1.),d*.34)*(.21+twinkle*.85)*(.18+depth*depth*1.7);
    if(c>.974){
      radius=.021+.041*d;
      focus=.055;
      dye*=.46;
      star=0.;
    }
  } else if(group==1){
    // The current carries some dust in broad arcs and some along the fin rays.
    int fish=i%2;
    float f=fract(a+time*(.073+.034*d));
    float s=.19+2.29*f;
    float orbit=b*TAU;
    float w=sin(orbit)*(.18+.21*sq(c))+.06*sin(s*5.-time+orbit*3.);
    p=along(s,w,fish);
    radius=.002+.0088*pow(d,4.);
    float intensity=(.11+1.14*twinkle)*sin(PI*f);
    vec3 warm=mix(glow(float(fish)),metal(),smoothstep(.08,.55,b));
    float flash=gleamAt(s);
    dye=mix(warm,vec3(1.),.18*d)*intensity*(1.48+flash*2.6);
    radius*=1.+flash*.6;
  } else if(group==2){
    vec4 wave=waves[i%8];
    float age=wave.z;
    float angle=TAU*a+age*(.45+.6*c);
    float r=.026*b+(.07+.29*b)*(1.-exp(-3.4*age));
    p=wave.xy+vec2(cos(angle),sin(angle))*r;
    radius=.004+.018*pow(d,2.);
    dye=mix(metal(),vec3(1.),c*.54)*wave.w*(.75+twinkle*2.1);
    star*=wave.w;
  } else {
    float f=fract(a+time*(.31+.28*b));
    float angle=TAU*c+f*6.;
    p=pearlPos.xy+vec2(cos(angle),sin(angle))*(.021+.23*sq(1.-f));
    radius=.002+.009*b;
    dye=mix(metal(),vec3(1.),d*.6)*sin(PI*f)*(.11+twinkle)*pearlPos.z;
  }
  gl_Position=vec4(p/view,0.,1.);
  gl_PointSize=max(1.3,radius*unit)*(1.+star*5.);
}
`

export const glints = common + `
in vec3 dye;
in float seed, star, focus;
out vec4 color;
void main(){
  vec2 p=gl_PointCoord*2.-1.;
  float d=length(p);
  vec2 q=rot(p,seed*PI);
  q*=1.+star*5.;
  float foil=1.-smoothstep(.58,1.,length(q*vec2(1.,1.+seed*1.35)));
  float gleam=bell(p.x*22.)+bell(p.y*24.);
  float energy=mix(bell(d*1.85)*.6,foil,focus);
  color=vec4(dye*(energy+star*(gleam+.44)*bell(2.15*d)),1.);
}`

export const flotsam = common + `
uniform float unit;
out float seed, angle, petal, light;
void main(){
  int i=gl_VertexID;
  vec2 key=vec2(float(i),18.);
  seed=hash(key);
  float a=hash(key+3.), b=hash(key+36.);
  angle=TAU*seed+time*(a-.5)*.45;
  float size;
  vec2 p;
  if(i<7){
    // Clusters catch in opposite eddies outside the fast water.
    vec2 anchor=eddy();
    p=i<3 ? anchor : -anchor;
    if(i==1) p+=vec2(-.105,.157);
    if(i==2) p+=vec2(.104,-.319);
    if(i==4) p+=vec2(-.158,.086);
    if(i==5) p+=vec2(.23,-.112);
    if(i==6) p+=vec2(-.106,.207);
    size=i==0?.191:(i==3?.224:.072+.085*a);
    light=i==0 || i==3 ? .93 : .34+.54*b;
    petal=0.;
  } else {
    float f=fract(time*.008+a)*TAU;
    p=vec2(cos(f),sin(f))*(.72+b*.54)*view;
    size=.021+.057*seed;
    light=.38+.58*b;
    petal=1.;
  }
  p+=vec2(.041*sin(time*.46+TAU*a),.032*cos(time*.33+TAU*b));
  gl_Position=vec4(p/view,0.,1.);
  gl_PointSize=size*unit;
}`

export const flowers = common + `
in float seed, angle, petal, light;
out vec4 color;
void main(){
  vec2 q=gl_PointCoord*2.-1.;
  q.y*=1.1;
  q=rot(q,angle);
  float r=length(q);
  float a=atan(q.y,q.x);
  float sector=TAU/5.;
  float lobe=floor(a/sector+.5);
  vec2 p=rot(q,-sector*lobe);
  float h=hash(vec2(lobe,seed));
  p.x*=.96+.14*h;
  p.y+=.05*sin(lobe*4.+angle)*r;
  if(petal==1.) p=vec2(.4+q.x*.55,q.y*(.54+.49*seed));
  float vein=p.y/(.23+max(0.,p.x));
  float notch=.24*bell(vein*13.)*smoothstep(.46,.84,p.x);
  float d=length(vec2((p.x-.42)*2.25+notch,p.y*(4.74-1.55*p.x)));
  float mask=1.-smoothstep(.89,1.,d);
  float fringe=pow(.5+.5*cos(vein*70.+3.*p.x),2.)*p.x;
  vec3 pale=tint(vec3(1.,.87,.74),vec3(.85,.96,1.),vec3(1.,.74,.88));
  vec3 rose=tint(vec3(.66,.087,.094),vec3(.15,.34,.71),vec3(.81,.08,.4));
  vec3 col=mix(rose,pale,smoothstep(.08,.66,p.x+.24*vein));
  col+=.09*fringe+.16*bell((d-.84)*13.);
  col*=.8+.29*h-.2*q.y;
  if(petal==0.){
    float rays=sin(a*13.);
    float end=.28+.056*sin(lobe*16.+a*5.);
    col+=metal()*(.72*bell(rays*4.6)*step(r,end)+
        bell((r-end)*46.)*bell(rays*1.8)*1.4);
    col+=metal()*bell(r*6.);
    mask=max(mask,1.-smoothstep(.078,.15,r));
  }
  color=vec4(col*light,max(mask,.56*bell(r*1.74)));
}`
