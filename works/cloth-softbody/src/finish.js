export const screenVertex = `#version 300 es
out vec2 coord;
void main(){
  vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
  coord=p;
  gl_Position=vec4(p*2.-1.,0.,1.);
}`;

const base = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 coord;
out vec4 outColor;
uniform sampler2D source;
uniform vec2 pixel;
vec3 decode(vec3 inputColor){
#ifdef LOW_RANGE
  return inputColor*inputColor*6.25;
#else
  return inputColor;
#endif
}
float sat(float a){return clamp(a,0.,1.);}
float sq(float a){return a*a;}
float hash(vec2 p){
  vec3 s=fract(vec3(p.x,p.y,p.x)*vec3(.13217,.1431,.2192));
  s+=dot(s,s.yzx+13.61);
  return fract((s.x+s.y)*s.z);
}
`;

// Extract highlights and blur in two directions at reduced resolution.
export const bloomFragment =
  base +
  `
uniform bool extract;
void main(){
  vec3 total=vec3(0.);
  for(int i=-6;i<=6;i++){
    float x=float(i);
    vec3 p=texture(source,coord+x*pixel).rgb;
    if(extract) {
      p=decode(p);
      p*=smoothstep(.12,1.72,max(max(p.r,p.g),p.b));
    }
    total+=p*exp(-x*x*.068);
  }
  outColor=vec4(total*.15,1.);
}`;

export const composeFragment =
  base +
  `
uniform sampler2D normals,blurred;
uniform sampler2D depthLayer;
// Using the hardware depth here avoids the tiny stair steps of a half-float
// position becoming visible in shallow folds at the shortest sample radius.
float cameraDepth(vec2 uv) {
  return .25/(1.001-texture(depthLayer,uv).r);
}
uniform vec2 scale, shift;
uniform vec3 tint;
uniform float clock, focus;
uniform int contactTaps, preset;
uniform vec4 shadow;

// Sample view-space hemispheres about the visible point. Nearby folds
// attenuate bounce light even when a broad light can reach the whole area.
float contact(float depth,vec3 n){
  float angle=fract(52.982*fract(dot(gl_FragCoord.yx,vec2(.06711,.00584))))*6.283185;
  vec2 d=vec2(cos(angle),sin(angle));
  float sum=0.;
  for(int i=0;i<contactTaps;i++) {
    float x=(float(i)+.65)/float(contactTaps);
    vec2 off=d*(.018+x*x*.78);
    float z=cameraDepth(coord+off*scale*(.5/depth));
    vec3 delta=vec3(off*z/depth,depth-z);
    delta.xy+=(coord*2.-1.-shift)/scale*(z-depth);
    float l=length(delta)+.0001;
    float occ=sat(dot(n,delta)/l-.072);
    sum+=occ*max(0.,1.-l*1.24);
    d=mat2(-.73737,.67549,-.67549,-.73737)*d;
  }
  return exp(-sum*4.82/float(contactTaps));
}

uniform sampler2D floorMap;
uniform bool grounded, simpleFloor;
uniform mat3 axis, keyLight;
uniform vec3 eye;
uniform float floorY;

vec4 softFloor(vec2 uv,float level){
  vec2 d=vec2(.63,.28)*exp2(level)/512.;
  vec2 t=vec2(-d.y,d.x);
  return (textureLod(floorMap,uv+d,level)+textureLod(floorMap,uv-d,level)+
          textureLod(floorMap,uv+t,level)+textureLod(floorMap,uv-t,level))*.25;
}

// Soft, world-locked variations in the polish of the stage.
float noise2(vec2 p){
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),
             mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y)-.5;
}

vec3 studioFloor(vec3 bg,vec2 uv){
  vec3 ray=axis*vec3((2.*uv-1.-shift)/scale,-1.);
  if(ray.y>=-.01) return bg;
  vec2 xz=eye.xz+ray.xz*((floorY-eye.y)/ray.y);
  float fade=(1.-smoothstep(4.7,7.,length(xz)))*smoothstep(.08,.72,eye.y-floorY);
  if(fade<=0.) return bg;
  float pool=exp(-sq(length(xz*vec2(.19,.4))));
  float strip=exp(-sq((xz.y+.33*xz.x-.38)*1.45)-sq(xz.x*.21));
  float gleam=exp(-sq((xz.x-2.8)*.88)-sq(xz.y*.55));
  vec3 silver=mix(tint,vec3(.67,.80,.88),.57);
  vec3 surface=vec3(.046,.057,.078)+silver*(.149*pool+.132*strip+.103*gleam);
  if(simpleFloor){
    // Approximate the contact penumbra from the existing key depth map.
    vec3 light=vec3(xz.x,floorY,xz.y)*keyLight;
    vec2 dir=vec2(1.,0.);
    float shadowing=0.;
    for(int i=0;i<8;i++){
      vec2 offset=dir*(.024+.038*float(i));
      float z=textureLod(floorMap,.5+(light.xy+offset)/11.2,0.).r;
      float gap=(.5-z)*14.-light.z;
      // Let a raised sheet throw a faint, broad shadow. Retain dark contact
      // at the hem as it settles instead of stamping its whole outline.
      shadowing+=smoothstep(-.05,.23,gap)*(.12+.88*exp(-max(0.,gap)*.94));
      dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
    }
    float baseShadow=exp(-sq(length(xz*vec2(.52,.87))));
    return mix(bg,surface*(1.-.09*shadowing)*(1.-.49*baseShadow),fade);
  }
  vec2 q=.5+xz/14.;
  float local=textureLod(floorMap,q,1.35).a;
  float medium=softFloor(q,3.2).a;
  float wide=softFloor(q,5.).a;
  float ambient=softFloor(q,6.).a;
  float occlusion=1.95*pow(local,5.)+.98*sq(medium)+1.21*wide+.78*ambient;
  float grain=.17*noise2(xz*vec2(2.,8.))+.14*noise2(xz*vec2(15.,29.));
  surface*=(1.+grain)*exp(-occlusion);
  // Rough reflection of the moving silhouette. Keep a relatively sharp
  // image at the feet and diffuse the higher parts into the pool of light.
  vec3 nearImage=textureLod(floorMap,uv,1.22).rgb;
  vec3 haze=softFloor(uv,3.42).rgb;
  vec3 reflection=(.39*nearImage+.24*haze)*(1.-.47*local);
  return mix(bg,surface+reflection*(1.+grain),fade);
}

vec3 backdrop(vec2 uv){
  vec2 p=(uv-.5-.5*shift)*vec2(pixel.y/pixel.x,1.);
  float floorLevel=p.y-shadow.y;
  // A high, raking light through haze, with a softer complementary fill.
  float beamX=p.x+.66*p.y+.19;
  float key=exp(-sq(beamX*2.4)-sq((p.y-.32)*2.76));
  float shaft=exp(-sq(beamX*7.3))+.38*exp(-sq((beamX+.26)*11.));
  float fill=exp(-sq((p.x-.45-.37*p.y)*3.6)-sq((p.y-.09)*4.1));
  float wash=exp(-sq(p.y*3.89)-sq(p.x*1.76));
  float pool=exp(-sq(floorLevel*11.)-sq((p.x-shadow.x)*1.6));
  vec3 bg=vec3(.019,.024,.045);
  float widthFade=smoothstep(.42,1.45,pixel.y/pixel.x);
  bg+=tint*(.162*key+.069*key*shaft+.054*wash)*mix(.67,1.,widthFade);
  bg+=mix(tint.bgr,vec3(.37,.62,.85),preset==1?.95:.31)*(.118*fill);
  bg+=vec3(.016,.021,.034)*smoothstep(-.2,.49,p.y);
  float lateral=(p.x-shadow.x)/shadow.z;
  float core=exp(-sq(floorLevel/shadow.w)-sq(lateral));
  float penumbra=exp(-sq(floorLevel/(shadow.w*2.34))-sq(lateral*.67));
  float bounce=exp(-sq((floorLevel+.043)*21.)-sq(lateral*.77));
  vec3 haze=mix(tint,vec3(.65,.69,.91),.23);
  bg+=haze*(.143*pool+.112*bounce);
  bg*=1.-(grounded?.28:.65)*core-.24*penumbra;
  if(grounded) bg=studioFloor(bg,uv);

  // Suspended lint picks up the key. Nearby motes are larger and defocused.
  for(int i=0;i<3;i++) {
    float j=float(i);
    float cells=11.+j*13.;
    vec2 q=p*cells+vec2(-.17,.27)*clock*(.14+j*.13);
    vec2 id=floor(q);
    vec2 center=vec2(hash(id+21.73),hash(id+36.))*.72+.14;
    float glow=hash(id+2.);
    float size=mix(.017,.061,hash(id+9.7));
    vec2 pos=fract(q)-center;
    float radius=dot(pos,pos)/(size*size);
    float scatter=smoothstep(.84,1.,glow)*exp(-radius)*(.13+.047*j);
    bg+=mix(tint,vec3(1.),.65)*scatter*(.04+key*(.68+shaft)+fill*.31+wash*.22);
  }
  return bg;
}
vec3 curve(vec3 x){
  x*=.92;
  vec3 mapped=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);
  return pow(clamp(mapped,0.,1.),vec3(1./2.2));
}

void main(){
  vec4 scene=texture(source,coord);
  vec3 bloom=texture(blurred,coord).rgb;
  float blur=0.;
  vec3 rgb;
  if(scene.a>0.){
    vec3 n=normalize(texture(normals,coord).rgb*2.-1.);
    float z=cameraDepth(coord);
    float ao=contact(z,n);
    if(focus>0.) blur=sat((abs(z-focus)-.58)*5.85/z);
    vec3 lit=decode(scene.rgb)*mix(vec3(.065,.048,.095),vec3(1.),ao);
    rgb=curve(lit+bloom*.091)+vec3(.011,.012,.020);
  }else{
    rgb=backdrop(coord)+bloom*.142;
  }
  vec2 offset=coord-.5-.34*shift;
  float lens=dot(offset,offset);
  rgb*=1.-lens*.78;
#ifdef LOW_RANGE
  rgb+=(hash(gl_FragCoord.xy+1.5)-.5)/255.;
#endif
  outColor=vec4(rgb,blur);
}`;

// Resolve high contrast silhouette steps along their local edge direction.
export const finishFragment =
  base +
  `
float luma(vec3 color){return dot(color,vec3(.26,.58,.16));}
vec3 sampleColor(vec2 uv){return texture(source,uv).rgb;}
void main(){
  vec2 h=pixel*.72;
  vec4 center=texture(source,coord);
  vec3 color=center.rgb;
  vec4 sw=texture(source,coord-h);
  vec4 se=texture(source,coord+vec2(h.x,-h.y));
  vec4 nw=texture(source,coord+vec2(-h.x,h.y));
  vec4 ne=texture(source,coord+h);
  float a=luma(sw.rgb), b=luma(se.rgb), c=luma(nw.rgb), d=luma(ne.rgb);
  float low=min(min(a,b),min(c,d)), high=max(max(a,b),max(c,d));
  if(high-low>max(.045,high*.11)){
    vec2 g=vec2(c+d-a-b,a+c-b-d);
    vec2 stepAlong=pixel*clamp(g/(.055+min(abs(g.x),abs(g.y))),vec2(-5.5),vec2(5.5));
    vec3 pair=(sampleColor(coord-stepAlong*.17)+sampleColor(coord+stepAlong*.17))*.5;
    vec3 wide=pair*.52+(sampleColor(coord-stepAlong*.5)+sampleColor(coord+stepAlong*.5))*.24;
    float spike=max(low-luma(color),luma(color)-high);
    color=mix(color,luma(wide)>high || luma(wide)<low ? pair : wide,.86);
    if(spike>.09){
      vec3 avg=sampleColor(coord+vec2(0.,h.y))+sampleColor(coord-vec2(0.,h.y))
              +sampleColor(coord+vec2(h.x,0.))+sampleColor(coord-vec2(h.x,0.));
      color=mix(color,avg*.25,.38);
    }
  }
  // Keep the working distance sharp. Spread only out-of-focus light,
  // allowing a soft tip to bleed a short way into the backdrop.
  float blur=max(center.a,.74*max(max(sw.a,se.a),max(nw.a,ne.a)));
  if(blur>.06){
    vec2 radius=vec2(pixel.x/pixel.y,1.)*blur*.00188;
    vec3 aperture=color;
    vec2 dir=vec2(1.,0.);
    for(int i=0;i<10;i++){
      vec2 offset=radius*dir*sqrt((float(i)+.5)*.1);
      aperture+=sampleColor(coord+offset);
      dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
    }
    color=mix(color,aperture/11.,smoothstep(.06,.56,blur));
  }
  // Dither the final display conversion, including unlit gradients.
  float grain=hash(gl_FragCoord.xy)+hash(gl_FragCoord.xy+52.1)-1.;
  outColor=vec4(color+grain*(.0085+.005*luma(color)),1.);
}`;
