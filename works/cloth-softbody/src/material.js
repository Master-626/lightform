// All lighting is evaluated in linear studio space. World-space tangent frames
// follow the two material coordinates through every bend of the spline surface.
export const shadowVertex = `#version 300 es
layout(location=0) in vec3 point;
uniform mat3 light;
uniform vec4 model;
void main(){
  vec3 p=(point*model.w+model.xyz)*light;
  gl_Position=vec4(p*vec3(1./5.6,1./5.6,-1./7.),1.);
}`;
export const shadowFragment = `#version 300 es
precision highp float;
void main(){}
`;

// Alpha stores the clearance of the lowest patch in plan view. RGB uses
// the full texture for the reflection as seen by the tilted camera. At
// grazing angles a plan-view reflection would run off the front of the map.
export const floorVertex = `#version 300 es
layout(location=0) in vec3 point;
uniform bool reflectLight;
uniform float floorY;
uniform mat3 axis;
uniform vec3 eye;
uniform vec2 scale, shift;
out vec3 projected;
out float height;
void main(){
  height=max(.0,point.y-floorY);
  vec3 p=(point-eye)*axis;
  projected=vec3(.5*(p.xy*scale-(1.+shift)*p.z),-p.z);
  if(reflectLight){
    p-=vec3(0.,2.*height,0.)*axis;
    gl_Position=vec4(p.xy*scale-shift*p.z,-1.002*p.z-.50,-p.z);
  }else{
    vec2 ground=point.xz+height*vec2(.34,-.18);
    gl_Position=vec4(ground/7.,height*.2-.99,1.);
  }
}`;
export const floorFragment = `#version 300 es
precision highp float;
uniform sampler2D scene;
uniform bool reflectLight;
in vec3 projected;
in float height;
out vec4 color;
void main(){
  if(reflectLight){
    vec2 uv=projected.xy/projected.z;
    vec3 rgb=texture(scene,uv).rgb;
#ifdef LOW_RANGE
    rgb*=2.5;
#else
    rgb=sqrt(rgb);
#endif
    // Fade out cropped source texels before the sampler clamps at the edge.
    vec2 edge=min(uv,1.-uv);
    float coverage=smoothstep(0.,.023,min(edge.x,edge.y));
    color=vec4(rgb*coverage*exp(-height*1.16),0.);
  }else color=vec4(0.,0.,0.,exp(-height*.76));
}`;

export const surfaceVertex = `#version 300 es
layout(location=0) in vec3 point;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 tangent;
layout(location=3) in vec2 uv;
uniform vec4 model;
uniform mat3 axis;
uniform vec3 eye;
uniform vec2 scale, shift;
uniform highp sampler2D cage;
uniform bool coarse;
uniform int preset,metal;
out vec3 P;
out vec3 N;
out vec3 T;
out vec2 st;
out float depth;
out vec2 horizon;

// Each side of a fold sees a different horizon. Look out along eight
// directions in material space, so even folds hidden from the camera can
// shade the valley. Distances are measured in the deformed surface.
vec2 rise(vec2 sampleUV){
  vec3 delta=textureLod(cage,sampleUV,0.).xyz-P;
  float width=length(delta);
  float elevation=dot(N,delta)/max(.09,width);
  return smoothstep(.06,.91,vec2(elevation,-elevation))*
         smoothstep(.04,.2,width)*(1.-smoothstep(.58,1.35,width));
}
vec2 foldHorizon(){
  vec2 size=vec2(textureSize(cage,0));
  vec2 center=(uv*(preset==2?size:size-1.)+.5)/size;
  vec2 sum=vec2(0.);
  vec2 dir=vec2(1.,0.);
  for(int i=0;i<8;i++){
    vec2 stepUV=dir/size;
    sum+=coarse ? rise(center+stepUV*4.7) : max(rise(center+stepUV*2.8),rise(center+stepUV*6.9));
    dir=mat2(.707107,.707107,-.707107,.707107)*dir;
  }
  return sum*.125;
}
void main(){
  P=point*model.w+model.xyz;
  N=normalize(normal);
  horizon=metal==0 ? foldHorizon() : vec2(0.);
  T=normalize(tangent);
  st=uv;
  vec3 pos=(P-eye)*axis;
  depth=-pos.z;
  gl_Position=vec4(pos.xy*scale+shift*depth,depth*1.002-.50,depth);
}`;

export const surfaceFragment = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
in vec3 P;
in vec3 N;
in vec3 T;
in vec2 st;
in float depth;
in vec2 horizon;
uniform vec3 eye;
uniform mat3 axis, keyLight, rimLight;
uniform int preset, metal, shadowTaps;
uniform sampler2D keyMap, rimMap, weave, mirror;
uniform mat3 mirrorAxes;
uniform vec2 dims;
uniform vec3 deep, bright, glint, edge, trim;
uniform vec4 obstacle;
uniform float floorY;
uniform float gloss;
layout(location=0) out vec4 lightLayer;
layout(location=1) out vec4 viewNormal;

float sat(float t){return clamp(t,0.,1.);}
float sq(float a){return a*a;}
float rand(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.00584))));}

// Filter depth comparisons over a disc whose size grows with blocker distance.
// On the receiver plane, compensate for the depth slope across the footprint.
float visibility(sampler2D map,mat3 lamp,vec3 p,vec3 n,float rotation){
  vec3 l=p*lamp;
  vec3 norm=n*lamp;
  float z=abs(norm.z);
  vec2 center=l.xy/11.2+.5;
  float d=.5-l.z/14.;
  vec2 slope=norm.xy*(sign(norm.z)/max(.24,z)/14.);
  float bias=.00086+.0012*(1.-z);
  // Estimate blocker separation across the light, including the lit side
  // of the penumbra. A single center depth would pop at the shadow edge.
  vec2 spin=vec2(cos(rotation),sin(rotation));
  const mat2 spiral=mat2(-.73737,.67549,-.67549,-.73737);
  float weight=.20, gap=.009;
  int searchTaps=shadowTaps/2;
  for(int i=0;i<searchTaps;i++){
    vec2 off=spin*(.008+float(i)*(.25/float(searchTaps)));
    float blocker=texture(map,center+off/11.2).r;
    float height=(d+dot(off,slope)-blocker-bias)*14.;
    float covered=smoothstep(.004,.052,height);
    gap+=min(height,1.45)*covered;
    weight+=covered;
    spin=spiral*spin;
  }
  float radius=clamp(gap/weight*.208,.021,.25);
  vec2 point=spin*radius;
  float blocked=0.;
  for(int i=0;i<shadowTaps;i++){
    vec2 pos=point*sqrt((float(i)+.5)/float(shadowTaps));
    float ref=d+dot(pos,slope);
    float diff=ref-texture(map,center+pos/11.2).r;
    float soften=bias+dot(pos,pos)*.036;
    blocked+=smoothstep(soften,soften*1.7,diff);
    point=spiral*point;
  }
  return 1.-blocked/float(shadowTaps);
}

// The brass reflects the overhead diffuser, a pair of vertical strip lights
// and the light pool on the ground. Use angular coordinates so the softboxes
// retain their width near the rim of the sphere.
float stripBox(vec2 r,vec2 halfSize,float blur){
  vec2 d=abs(r)-halfSize;
  float distanceToBox=length(max(d,0.))+min(0.,max(d.x,d.y));
  return 1.-smoothstep(-blur,blur,distanceToBox);
}
vec3 studio(vec3 r,float blur){
  float sky=smoothstep(-.13,.74,r.y);
  vec3 result=mix(vec3(.009,.014,.031),vec3(.48,.57,.73),sky);
  result+=vec3(.32,.27,.24)*exp(-sq((r.y+.87)*5.)-sq((r.x+.26)*2.2));
  result+=vec3(.095,.113,.144)*exp(-sq((r.y+.32)*6.5));
  result+=vec3(.18,.224,.32)*exp(-sq((r.y+.1)*19.));
  vec2 uv=vec2(atan(r.x,r.z),asin(clamp(r.y,-1.,1.)));
  vec2 left=uv+vec2(.92,.13);
  // Feather the key across its face and along its length. A dimmer strip
  // next to it leaves a line of dark metal between the two reflections.
  float key=stripBox(left,vec2(.154,.72),.105+blur);
  key*=.35+.65*exp(-sq((left.x-.085)*7.)-sq((left.y-.21)*1.8));
  key+=.36*stripBox(left-vec2(.29,.06),vec2(.021,.62),.041+blur);
  result+=vec3(1.88,1.81,1.64)*key;
  result+=vec3(.24,.26,.32)*exp(-sq(left.x*2.8)-sq(left.y*1.5));
  vec2 right=uv-vec2(.92,.46);
  result+=vec3(1.54,2.19,3.12)*stripBox(right,vec2(.072,.62),.101+blur);
  result+=vec3(.7,.78,.96)*stripBox(right-vec2(.26,.08),vec2(.021,.46),.04+blur);
  result+=vec3(2.41,2.05,1.84)*stripBox(uv-vec2(-.53,.99),vec2(.77,.24),.16);
  float rim=exp(-sq((r.y-.23)*5.)-sq(r.x*1.5))*smoothstep(.16,.78,-r.z);
  return result+vec3(2.1,2.7,3.3)*rim;
}
// Elliptical microfacet response plus a long, soft gleam across the yarn.
vec3 lightSilk(vec3 l,vec3 v,vec3 n,vec3 t,vec3 b,vec3 dye,vec3 spec,float rough,
               float strength,float lit,vec3 lightColor){
  float nl=dot(n,l);
  float diffuse=sat((nl+.16)/1.16);
  float transmit=pow(sat(-nl),1.2)*(.078+.235*sq(sat(-dot(l,v))));
  vec3 h=normalize(v+l);
  float ht=dot(t,h),hb=dot(b,h),hn=sat(dot(n,h));
  float nv=sat(dot(n,v));
  float grazing=pow(1.-sat(dot(h,v)),4.);
  vec2 a=vec2(.41,.146)*rough;
  float aniso=1./sq(sq(ht/a.x)+sq(hb/a.y)+hn*hn+.0001);
  float thread=exp(-sq(hb/(.123*rough))-sq(ht/.72))*hn;
  float crossThread=exp(-sq(ht/(.156*rough))-sq(hb/.50))*hn;
  float nap=pow(sat(1.-hn*hn),3.0)*(.12+.88*sq(1.-nv));
  float sheen=(aniso*.82+thread*.43+crossThread*.23)*(.57+grazing*3.)/(.32+nv*.68);
  vec3 top=spec*(sheen*strength+nap*.24)*sqrt(sat(nl));
  vec3 body=dye*(diffuse+transmit);
  return (body+top)*lightColor*lit;
}

float lineAt(float x,float c,float radius,float aa){
  // Integrate both sides of a narrow thread. Its contribution falls with
  // its width in pixels, even when the center lands on a sample exactly.
  float u=x-c;
  return smoothstep(-aa,aa,u+radius)-smoothstep(-aa,aa,u-radius);
}

void main(){
  vec3 v=normalize(eye-P);
  vec3 n=normalize(N);
  if(dot(n,v)<0.) n=-n;
  vec3 t=normalize(T-n*dot(n,T));
  vec3 b=cross(n,t);
  float jitter=rand(gl_FragCoord.xy)*6.283;
  float key=visibility(keyMap,keyLight,P,n,jitter);
  float rim=visibility(rimMap,rimLight,P,n,jitter+1.43);
  float nv=sat(dot(n,v));
  vec3 baseN=n;
  vec2 uv=st*dims;
  vec3 cloth;
  if(metal==1) {
    vec3 R=reflect(-v,n);
    float hair=texture(weave,st*vec2(2.,10.)).b-.5;
    vec3 plating=mix(vec3(.96,.572,.221),vec3(.96,.94,.86),pow(1.-nv,3.));
    vec3 sky=studio(R,.026+hair*.083);
    vec4 reflected=textureLod(mirror,(n*mirrorAxes).xy*.5+.5,1.0+.9*(1.-nv));
    vec3 reflection=reflected.rgb*reflected.rgb*2./max(.01,reflected.a);
    vec3 env=sky*(1.-reflected.a)+reflection*1.54;
    float sparkle=.984+hair*.12;
    cloth=plating*env*sparkle*(.76+.16*key+.08*rim);
    cloth+=plating*(.005+pow(1.-nv,4.)*.27);
  } else {
    // The tile stores two yarn slopes and their local packing density. Mips
    // integrate the finest crossings before they become subpixel patterns.
    vec2 clothDx=dFdx(uv),clothDy=dFdy(uv);
    vec2 pitch=sqrt(clothDx*clothDx+clothDy*clothDy);
    // Resolve each yarn separately. A receding weft can vanish while the
    // warp crossing the same pixel remains perfectly legible.
    vec2 repeat=preset==2?vec2(12.,5.):dims*vec2(1.01,1.10);
    vec2 detail=1.-smoothstep(vec2(.19),vec2(.49),pitch*64.*repeat/dims);
    vec4 yarn=texture(weave,st*repeat,.21)-.5;
    vec2 threads=yarn.rg*detail;
    float density=yarn.b*min(detail.x,detail.y);
    // A second, coarser scale encodes irregular tension between bundles.
    // Use whole repeats on the tube for continuous normals across the seam.
    vec2 coarse=preset==2 ? vec2(4.,2.) : dims*vec2(.319,.413);
    vec4 bundle=texture(weave,st*coarse,.32)-.5;
    vec2 ripple=bundle.rg*(1.-smoothstep(vec2(.19),vec2(.49),pitch*64.*coarse/dims));

    // Fold the material coordinates at each miter. Distances are in studio
    // units so the rolled selvage has the same width on every cloth.
    vec2 nearEdge=min(st,1.-st)*dims;
    bool side=preset!=2 && nearEdge.x<nearEdge.y;
    float d=side?nearEdge.x:nearEdge.y;
    if(preset==2) d=min(d,abs(st.y-.5)*dims.y);
    vec2 alongDx=side?clothDx.yx:clothDx;
    vec2 alongDy=side?clothDy.yx:clothDy;
    vec2 footprint=abs(alongDx)+abs(alongDy);
    float along=side?st.y:st.x;
    float lengthUV=side?dims.y:dims.x;
    float count=floor(lengthUV*7.15+.5);
    float cycles=along*count;
    float span=footprint.x*count/lengthUV;
    float aa=max(.00075,footprint.y*.66);
    float visible=1.-smoothstep(.019,.058,footprint.y);
    float hem=1.-smoothstep(.032,.154,d);
    float pipe=lineAt(d,.015,.0068,aa);
    float stripe=lineAt(d,.107,.004,aa)+.46*lineAt(d,.126,.0028,aa);
    float stitch=.56+.39*cos(cycles*31.41593)*(1.-smoothstep(.18,.51,span*5.));
    float seam=lineAt(d,.035,.004,aa)*stitch;

    // Filter the two slanted sides of the diamond along *both* axes.
    // At a distance the braid converges to a single, quiet band of thread.
    float knot=abs(fract(cycles)-.5);
    float braidWidth=sqrt(aa*aa+sq(span*.046)+.000001);
    float braid=lineAt(abs(d-.069)+.075*knot,.021,.0034,braidWidth);
    float tiny=smoothstep(.16,.43,span)+smoothstep(.012,.036,footprint.y);
    braid=mix(braid,.18*lineAt(d,.069,.022,aa),sat(tiny));
    float edgeMix=sat((stripe*.68+pipe*.74+seam*.61+braid*.64)*visible);

    // A rounded lip turns into a shallow channel at the row of stitches.
    // Flip the weft basis on the reverse face to keep the turn consistent.
    float lip=-.65*exp(-sq(d/.011))+.29*exp(-sq((d-.023)/.009));
    float roll=lip-.16*exp(-sq((d-.044)/.009))+.07*sin(164.*d)*hem;
    roll*=1.-smoothstep(.005,.021,aa);
    vec2 ridges=side?vec2(roll,0.):vec2(0.,roll);
    if(preset!=2) ridges*=sign(.5-st);
    else ridges.y*=sign(sin(12.56637*st.y));
    ridges.y*=sign(dot(n,N));
    vec2 bump=threads*vec2(.129,.142)+ripple*.031+ridges;
    n=normalize(n+t*bump.x+b*bump.y);
    t=normalize(t-dot(t,n)*n);
    b=cross(n,t);
    float sweep=preset==2?.5+.47*sin(st.x*6.28+.34):st.x;
    float gradient=sat(-.14+1.38*sweep+.24*(st.y-.5)+.11*sin(st.y*5.+st.x*3.));
    if(preset==2) gradient=sat(.50+.46*sin(6.283185*st.x+.34)+.10*sin(6.283185*st.y));
    vec3 dye=mix(deep,bright,smoothstep(-.03,1.03,gradient));
    float fres=pow(1.-nv,3.2);
    float luster=sat(-.11+.36*dot(n,vec3(.67,.63,-.38))+1.15*sweep);
    vec3 sheen=mix(glint,edge,luster);
    vec3 spec=mix(sheen,trim,.84*edgeMix);
    dye*=1.+.19*density+.09*yarn.a+.05*bundle.a-.25*hem;
    dye=mix(dye,trim,edgeMix*(preset==1?.65:.54));
    float r=1.01-.135*density-.064*yarn.a-.048*bundle.a;
    vec3 kc=vec3(1.38,1.48,1.59);
    vec3 rc=vec3(.84,.82,1.31);
    vec3 fillDir=normalize(vec3(.85,.23,.49));
    float blend=gloss*(1.33+.31*edgeMix);
    float softbox=.53+.47*smoothstep(-3.4,2.2,-P.x+.21*P.y);
    vec3 direct=lightSilk(keyLight[2],v,n,t,b,dye,spec,r,blend,key*softbox,kc);
    direct+=lightSilk(rimLight[2],v,n,t,b,dye,mix(spec,vec3(.82,.92,1.),.42),r,blend*.82,rim,rc);
    direct+=lightSilk(fillDir,v,n,t,b,dye,edge,r*1.41,blend,.25+.37*rim,vec3(.39,.36,.53));
    vec3 R=reflect(-v,n);
    float ambient=.044+.062*sat(n.y*.5+.5);
    float sheenBox=exp(-sq((R.y-.45)*2.56)-sq((R.x+.18)*.89));
    float strip=exp(-sq((R.x+.86)*4.5)-sq((R.y-.1)*1.79));
    vec3 indirect=dye*ambient+vec3(.002,.004,.012)*(.56+.44*nv);
    indirect+=spec*gloss*(.053*sheenBox+.068*strip)*(.25+.75*key);
    indirect+=sheen*(.022+.143*rim+.117*key)*fres;
    indirect+=mix(sheen,vec3(1.),.45)*.22*pow(1.-nv,8.)*sat(n.y+.62);
    // Light grazing the left-hand ridges and a cool strip behind the hem.
    float rake=exp(-sq((R.x+.82)*10.)-sq((R.y-.03)*2.35));
    float contour=pow(sat(dot(n,normalize(vec3(1.,.48,-.28)))),6.);
    indirect+=glint*gloss*(.188*rake*(.15+.85*key));
    vec3 cool=mix(edge,vec3(.41,.71,1.36),.66);
    indirect+=cool*rim*(.50*contour+.041*edgeMix+.23*fres);
    if(preset==2) {
      // The inflated study also catches a low, cool strip on its underside.
      vec3 lower=normalize(vec3(.37,-.85,-.43));
      float softBox=exp(-sq((R.y+.68)*5.8)-sq((R.x-.21)*1.85));
      indirect+=mix(dye,spec,.42)*(.072*sat(-n.y)+softBox*gloss*.21);
      direct+=lightSilk(lower,v,n,t,b,dye,glint,r*1.2,blend,.18+.18*rim,vec3(.49,.82,.97));
    }
    // A diffused rear strip catches the silhouette and the facing lip of
    // a fold. Tint the bounce by the warm metal just next to the fabric.
    float kicker=exp(-sq((R.x-.72)*6.1)-sq((R.y+.04)*1.8));
    indirect+=glint*gloss*rim*(.084*kicker+.067*fres*sat(P.z+.86));
    if(preset!=0) {
      vec3 toBall=obstacle.xyz-P;
      float bounce=exp(-max(0.,length(toBall)-obstacle.w)*2.7)*sat(dot(n,normalize(toBall))+.16);
      indirect+=vec3(1.,.56,.24)*bounce*(.06+.24*dye);
    }
    float valley=dot(baseN,N)>0.?horizon.x:horizon.y;
    vec3 bounceLight=vec3(.002,.004,.010)*(.5+.5*sat(baseN.y+.5));
    float falloff=.57+.43*sat(.65+P.y*.33);
    cloth=(direct*exp(-1.72*valley)+indirect*exp(-3.7*valley)+bounceLight)*falloff;
    cloth*=mix(.42,1.,smoothstep(0.,.62,P.y-floorY));
    if(preset!=0) {
      float h=length(P-obstacle.xyz)-obstacle.w;
      cloth*=mix(.73,1.,smoothstep(.0,.37,h));
    }
  }
  cloth=max(vec3(.0),cloth);
#ifdef LOW_RANGE
  lightLayer=vec4(sqrt(cloth*.16),depth/32.);
#else
  lightLayer=vec4(cloth,depth/32.);
#endif
  viewNormal=vec4(.5+.5*(baseN*axis),1.);
}`;

// Mirror ball projection. Each cloth vertex, the eye and the center of the
// sphere determine a plane. In that plane, solve for the polar angle of the
// reflecting normal. Render into normal coordinates, with radial depth to
// resolve overlapping layers. The texture gets filtered to model metal polish.
export const mirrorVertex = `#version 300 es
layout(location=0) in vec3 point;
layout(location=1) in vec3 normal;
layout(location=3) in vec2 uv;
uniform vec4 ball;
uniform vec3 eye;
uniform mat3 mirrorAxes;
out vec3 normalW, towardBall;
out vec2 fabricUV;
out float valid;
void main(){
  vec3 p=(point-ball.xyz)*mirrorAxes;
  float D=length(p);
  float a=ball.w/length(eye-ball.xyz), b=min(ball.w/D,.999);
  float theta=atan(length(p.xy),p.z);
  float limit=acos(a);
  valid=limit+acos(b)-theta;
  float angle=theta/(2.-b);
  for(int i=0;i<3;i++) {
    float s=sin(angle), c=cos(angle);
    float incident=angle+atan(a*s,1.-a*c);
    float change=(1.-a*c)/(1.+a*a-2.*a*c);
    float arc=b*sin(incident);
    float residual=angle+incident-asin(arc)-theta;
    float derivative=1.+change*(1.-b*cos(incident)/sqrt(1.-arc*arc));
    angle=clamp(angle-residual/derivative,0.,limit);
  }
  vec3 m=vec3(p.xy/max(length(p.xy),.000001)*sin(angle),cos(angle));
  normalW=normalize(normal);
  towardBall=mirrorAxes*(m*ball.w-p);
  fabricUV=uv;
  gl_Position=vec4(m.xy,D*.222-1.,1.);
}`;

export const mirrorFragment = `#version 300 es
precision highp float;
in vec3 normalW,towardBall;
in vec2 fabricUV;
in float valid;
uniform vec3 deep,bright,glint,trim;
uniform int preset;
out vec4 color;
void main(){
  if(valid<0.) discard;
  vec3 v=normalize(towardBall);
  vec3 n=normalize(normalW);
  n*=sign(dot(v,n));
  vec3 R=reflect(-v,n);
  float k=max(0.,dot(n,vec3(-.5,.71,.5)));
  vec3 dye=mix(deep,bright,preset==2?.50+.4*sin(6.283185*fabricUV.x+.34):.24+.56*fabricUV.x);
  float border=min(min(fabricUV.x,fabricUV.y),min(1.-fabricUV.x,1.-fabricUV.y));
  if(preset==2) border=min(abs(fabricUV.y-.5),min(fabricUV.y,1.-fabricUV.y));
  float piping=1.-smoothstep(.003,.006,abs(border-.013));
  vec3 radiance=mix(dye,trim,piping*.8)*(.14+.7*k);
  radiance+=glint*(.65*pow(max(0.,dot(R,vec3(-.49,.71,.50))),8.)+.11*pow(1.-max(0.,dot(n,v)),3.));
  radiance*=.27+.73*smoothstep(.015,.85,length(towardBall));
  color=vec4(sqrt(max(radiance,vec3(0.))*.5),1.);
}`;
