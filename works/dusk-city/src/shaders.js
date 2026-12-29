import { signalCode } from './traffic.js';
export const header = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform vec3 uEye, uSun;
uniform mat3 uBasis;
uniform vec2 uScale, uPixel, uJitter;
uniform float uTime, uDay, uNight, uLights, uMirror;
uniform sampler2D uNoise, uRooms, uSigns, uIrradiance, uWet;
uniform sampler2D uScene, uSource;
uniform highp sampler2DShadow uShade;
uniform mat3 uToSun;
vec3 sunlightCoords(vec3 position) {
  vec3 v=(position-vec3(0.,57.,-70.))*uToSun;
  return v*vec3(1./915.,1./(350.+860.*uSun.y),-1./1740.)+.5;
}
float visibility(vec3 position) {
  vec3 uv=sunlightCoords(position);
  float fade=smoothstep(.424,.5,max(abs(uv.x-.5),abs(uv.y-.5)));
  uv.z-=.00048;
  return mix(texture(uShade,uv),1.,fade);
}
float sat(float x){return clamp(x,0.,1.);}
float peak(vec3 c){return max(c.r,max(c.g,c.b));}
float sq(float x){return x*x;}
float hash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1747,.1383,.1931));
  q+=dot(q,q.yzx+19.19);
  return fract((q.x+q.y)*q.z);
}
float smoothNoise(vec2 uv) {
  vec2 i=floor(uv),f=fract(uv);
  return textureLod(uNoise,(i+f*f*(3.-2.*f)+.5)/256.,0.).g;
}
float field(vec2 uv) {
  return textureLod(uNoise,(uv+.5)/256.,0.).r;
}
vec3 ray(vec2 uv){return uBasis*vec3((uv*2.-1.-uJitter)*uScale,1.);}
vec4 project(vec3 p){
  vec3 v=(p-uEye)*uBasis;
  return vec4(v.xy/uScale+uJitter*v.z,1.00015*v.z-.32,v.z);
}
vec3 bounce(vec3 p) {
  return textureLod(uIrradiance,p.xz/1024.+.5,0.).rgb;
}
float dusk(){return (1.-uDay)*(1.-uNight);}
vec3 lightSky(){
  return mix(mix(vec3(.082,.166,.336),vec3(.019,.048,.13),uNight),vec3(.64,.81,1.08),uDay);
}
vec3 direct(){
  return mix(vec3(1.27,.366,.126)*dusk(),vec3(2.52,1.82,1.21),uDay);
}
vec3 horizon(vec3 dir){
  float warm=pow(sat(dot(uSun,dir)),4.);
  vec3 evening=mix(vec3(.144,.257,.616),vec3(3.51,.53,.132),warm);
  vec3 night=mix(vec3(.014,.044,.117),vec3(.098,.087,.244),warm);
  return mix(mix(evening,night,uNight),vec3(1.29,1.54,1.88)+warm*.6,uDay);
}
vec3 aerial(vec3 v, float altitude) {
  float warm=pow(sat(dot(v,uSun)),8.);
  float t=smoothstep(8.,148.,altitude);
  vec3 a=mix(vec3(.011,.069,.163),vec3(.083,.131,.29),t);
  a+=vec3(.193,.034,.056)*warm*(.19+.81*t);
  return mix(mix(a,vec3(.004,.018,.059)+vec3(.028,.004,.061)*warm,uNight),
    vec3(.35,.534,.815)+vec3(.51,.35,.18)*warm,uDay);
}
float band(float x,float w,float width) {
  return sat((w-abs(x))/max(.00001,width)+.5)*sat(2.*w/max(.00001,width));
}
${signalCode}
`;
export const quad =
  header +
  `
out vec2 uv;
void main(){
  uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(uv*2.-1.,1.,1.);
}
`;
const attributes = `
layout(location=0) in vec3 aLocal;
layout(location=1) in vec3 aNormal;
layout(location=2) in float aMaterial;
layout(location=3) in vec4 aCenter;
layout(location=4) in vec4 aSize;
layout(location=5) in vec4 aColor;
layout(location=6) in vec4 aParams;
mat3 rotateModel(){
  float s=sin(aCenter.w),c=cos(aCenter.w);
  float u=sin(aParams.w),v=cos(aParams.w);
  return mat3(c,0.,-s,s*u,v,c*u,s*v,-u,c*v);
}
`;
export const shadowVertex =
  header +
  attributes +
  `
void main(){
  vec3 world=rotateModel()*(aLocal*aSize.xyz)+aCenter.xyz;
  gl_Position=vec4(sunlightCoords(world)*2.-1.,1.);
}
`;
export const shadow = header + `void main(){}`;
export const surfaceVertex =
  header +
  attributes +
  `
out vec3 vWorld, vLocal;
out vec3 vNormal;
flat out vec4 vSize, vColor, vParams;
flat out float vMat;
void main(){
  vLocal=aLocal*aSize.xyz;
  mat3 rot=rotateModel();
  vNormal=rot*aNormal;
  vMat=aMaterial;
  vSize=aSize;
  vParams=vec4(aParams.xyz,aCenter.w);
  vColor=aColor;
  // Guarantee coverage for long thin sections, scaling their energy
  // back by the fraction of a pixel the unexpanded section would cover.
  float px=max(0.,dot(aCenter.xyz-uEye,uBasis[2]))*2.*uPixel.y*uScale.y*(1.+.92*uMirror);
  if(aSize.w==13.||aSize.w==14.||aSize.w==8.){
    float span=min(aSize.x,aSize.z);
    float width=max(span,min(1.17*px,span*4.));
    vLocal.xz*=width/span;
    if(aSize.w==8.)vLocal.y*=width/span;
    vParams.z=span/width;
  }
  if(aSize.w==2.){
    // Edge lights narrower than one pixel need a larger raster footprint.
    // Compensate in radiance, without widening the full face of the sign.
    vec3 grow=clamp(1.12*px/aSize.xyz,1.,3.5);
    vLocal*=grow;
    vParams.z=1./max(grow.x,max(grow.y,grow.z));
  }
  vWorld=rot*vLocal+aCenter.xyz;
  gl_Position=project(vWorld);
}
`;
const surfaceFrag =
  header +
  `
in vec3 vWorld, vLocal;
in vec3 vNormal;
flat in vec4 vSize, vColor, vParams;
flat in float vMat;
out vec4 frag;
vec3 diffuse(vec3 n,vec3 p) {
  float t=smoothstep(0.,77.,p.y);
  float face=sat(.44+n.y*.58+n.x*.119-n.z*.093);
  float occlusion=mix(.305,.94,t);
  float sunlit=visibility(p+n*.32);
  vec3 sky=lightSky()*(.123+.837*face)*occlusion;
  vec3 beam=direct()*sunlit*(.082+max(0.,dot(uSun,n)));
  return sky+beam;
}
vec3 spill(vec3 p) {
  if(p.y>22.) return vec3(0.);
  return bounce(p)*exp(-abs(p.y-3.)*.173)*uLights;
}
void finish(vec3 c) {
  float z=1./gl_FragCoord.w;
  if(uMirror>.5) {
    float tr=exp(-z*.004);
    c=mix(aerial(normalize(vWorld-uEye),vWorld.y),c,tr);
  }
  frag=vec4(c,z);
}
`;
export const surface =
  surfaceFrag +
  `
// A room is selected per panel. The same floor ID is shared around corners.
vec3 facade(vec3 base,vec3 sky) {
  vec3 n=vNormal, dim=vSize.xyz,p=vWorld;
  float seed=vColor.a,style=vParams.x;
  bool wide=abs(n.z)>.51, office=style==1.||style==2.||style==4.;
  float lengthU=wide?dim.x:dim.z;
  float cols=max(1.,floor(lengthU/vParams.y+.5));
  float floors=max(1.,floor(dim.y/vParams.z+.5));
  vec2 pos=vec2((wide?vLocal.x*n.z:-vLocal.z*n.x)/lengthU+.5,vLocal.y/dim.y+.5);
  vec2 st=pos*vec2(cols,floors);
  vec2 fw=max(fwidth(st),vec2(.0001)), cell=floor(st),f=fract(st);
  float row=hash(vec2(cell.y,seed)), k=hash(cell+seed);
  float room=hash(floor(st*vec2(.33333,1.))+seed);
  float roomType=hash(vec2(seed,9.07));
  vec2 border=vec2(.135,.177);
  if(style==1.)border=vec2(.039,.086);
  if(style==2.)border=vec2(.023,.183);
  if(style==3.)border=vec2(.202,.149);
  if(style==4.)border=vec2(.086,.055);
  if(style==5.)border=vec2(.08,.249);
  vec2 edge=abs(f-.5);
  vec2 mask=clamp((.5-border-edge)/fw+.5,0.,1.);
  float pane=mask.x*mask.y;
  float lod=smoothstep(.205,.86,max(fw.x,fw.y));
  float ledge=band(f.y-border.y+.026,.023,fw.y);
  float frame=band(f.x-.5,.013,fw.x)+band(f.y-.68,.013,fw.y)*float(style==3.);
  base*=.74+.27*smoothstep(.02,.18,f.y);
  float stain=field(vec2(st.x*3.61,st.y*.65));
  base*=.825+stain*.264+hash(cell+4.87)*.12;
  base*=1.-.271*band(f.y-.027,.012,fw.y);
  if(style==3.||style==0.) {
    float tile=band(fract(st.y*14.)-.025,.035,fw.y*14.);
    base*=1.-.21*tile;
  }
  base+=vec3(.021,.025,.033)*ledge;
  if(office)base*=.57+.51*step(.055,f.x);
  if(style==4. || style==3.)base+=sky*.11*band(f.x-.07,.043,fw.x);
  vec3 view=normalize(p-uEye),refl=reflect(view,n);
  float fres=pow(sat(1.-abs(dot(n,view))),4.);
  vec3 glass=lightSky()*(.027+.138*sat(.32+refl.y*2.))*(.67+k*.58);
  // Warped panes catch the facing skyline and the thin copper band at dusk.
  vec2 opposite=p.xz+refl.xz*(32.+k*.21);
  float a=wide?opposite.x:opposite.y;
  float reflectionY=p.y+refl.y*32.+k*.57;
  float roof=13.+47.*hash(vec2(floor(a*.065),seed));
  float clear=smoothstep(roof-1.,roof+1.,reflectionY);
  vec2 grid=vec2(a*.37,reflectionY*.303);
  float lit=hash(floor(grid));
  float stripe=band(fract(grid.y)-.5,.31,.09)*band(fract(grid.x)-.5,.39,.12);
  glass+=mix(vec3(.18,.47,1.),vec3(1.,.4,.121),row)*stripe*smoothstep(.44,.94,lit)*
    (.034+.106*fres)*(1.-clear)*(1.-lod)*uLights;
  glass+=horizon(refl)*(.021+fres*.126)*smoothstep(7.,127.,p.y)*(.57+.58*clear);
  glass+=vec3(.31,.071,.026)*clear*exp(-abs(refl.y+.07)*10.)*dusk();
  glass+=direct()*pow(sat(dot(refl,uSun)),24.)*.39*smoothstep(14.,125.,p.y)*visibility(p+n*.43);
  glass+=vec3(.026,.043,.063)*smoothstep(.1,.95,f.y)*(.3+room);
  glass+=spill(p)*.054;
  float bright=office?row*.71+room*.2+k*.09:k*.78+room*.22;
  float prob=(.25+roomType*.48)*mix(.094,1.,uLights);
  float on=1.-smoothstep(prob-.047,prob+.047,bright);
  float temp=office?row*.39+room*.39+roomType*.22:room*.7+roomType*.3;
  vec3 lamp=mix(vec3(1.,.354,.103),vec3(1.,.802,.51),smoothstep(.11,.617,temp));
  if(temp>.63||(style==1.&&roomType>.4))lamp=mix(vec3(.66,.86,1.),vec3(.146,.602,1.),k*.63);
  if(k<.034)lamp=vec3(.195,.322,1.);
  vec2 slide=vec2(wide?view.x*n.z:-view.z*n.x,view.y);
  vec2 inside=clamp((f-border)/(.999-2.*border)+slide*.18,.002,.998);
  float image=floor(56.*hash(cell-seed+1.813));
  vec2 tile=vec2(mod(image,8.),floor(image/8.));
  float shade=textureLod(uRooms,(tile+vec2(inside.x,1.-inside.y)*.978+.011)*.125,
    clamp(log2(max(fw.x,fw.y)*128.),0.,6.)).r;
  float detail=mix(shade*shade*2.63,.59,lod);
  float intensity=(.099+1.46*sq(hash(cell+seed+44.)))*(.61+.68*row);
  vec3 emission=lamp*intensity*detail*(.42+uLights*.78);
  vec3 roomLight=glass+emission*on;
  vec3 result=mix(base,roomLight,pane*(1.-min(frame,.91)));
  float openArea=(1.-border.x*2.)*(1.-border.y*2.);
  // A shared floor colour replaces individual lights before the whole
  // window disappears between pixels. Keep the average independent of cell.
  vec3 meanLamp=mix(vec3(.99,.589,.339),vec3(.46,.736,1.),smoothstep(.42,.83,roomType));
  vec3 meanGlass=lightSky()*.126+horizon(refl)*(.026+fres*.125)*smoothstep(7.,127.,p.y);
  return mix(result,mix(base,meanGlass+meanLamp*.296*prob,openArea),lod);
}
vec3 shops(){
  vec3 p=vWorld;
  float u=abs(vNormal.z)>.7?p.x:p.z;
  float k=floor(u*.7), r=hash(vec2(k,vColor.w));
  vec2 f=vec2(fract(u*.7),.5-vLocal.y/vSize.y);
  vec2 tile=vec2(floor(r*8.),r>.39?7.:floor(6.*hash(vec2(k,8.))));
  vec3 c=textureLod(uRooms,(tile+f*.973+.015)*.125,clamp(log2(fwidth(u)*88.),0.,5.)).rrr;
  float rack=.51+1.046*r;
  c*=mix(1.4,.46,f.y);
  float frame=1.-sat((.044-min(f.x,1.-f.x))/max(.001,fwidth(u)*.7)+.5);
  frame*=1.-band(f.y-.213,.018,fwidth(f.y));
  frame*=1.-band(f.y-.923,.084,fwidth(f.y));
  return (c*c*rack+.053)*vColor.rgb*(.21+uLights)*frame+vec3(.003,.009,.023);
}
void main(){
  vec3 p=vWorld,n=normalize(vNormal);
  float kind=vSize.w,id=vColor.w;
  vec3 col=vColor.rgb, lit=diffuse(n,p), c=col*(lit+spill(p)*.319);
  if(kind==1.){
    if(abs(n.y)<.5)c=facade(c,lit);
    else c*=.84;
  }
  if(kind==2.) c=col*(.026+uLights)*vParams.z;
  if(kind==13.){
    vec3 steel=col*(.14+.24*lit);
    float litFace=.74+.21*n.y+.166*n.x+.13*n.z;
    c=mix(steel,col*litFace*uLights+steel*.31,smoothstep(0.,.68,uLights));
    c*=pow(vParams.z,.57);
  }
  if(kind==14.)c+=aerial(normalize(p-uEye),p.y)*.28*(1.-vParams.z);
  if(kind==15.){
    vec3 V=normalize(uEye-p), R=reflect(-V,n);
    float rim=pow(1.-sat(dot(n,V)),3.);
    float sheen=pow(sat(dot(R,uSun)),24.);
    vec3 tint=lightSky()+.31*spill(p);
    float shop=pow(sat(.48-.51*R.z+.37*R.x),9.);
    c+=tint*(.021+.51*rim+.287*shop+.064*max(0.,R.y));
    c+=direct()*.32*sheen*visibility(p);
    c*=.95+.1*field(p.xy*95.);
    c*=smoothstep(.12,.41,p.y);
  }
  if(kind==3.) {
    vec2 f=vLocal.xy/vSize.xy;
    if(vParams.x>.5&&dot(n,p-uEye)<0.) {
      // The front normal of a rotated box is along its local depth.
      if(vLocal.z<0.) f.x=-f.x;
    }
    f.y*=-1.;
    vec2 tile=vec2(mod(id,8.),floor(id/8.));
    vec2 tc=(tile+f*.986+.5)/8.;
    vec2 du=dFdx(tc),dv=dFdy(tc);
    float footprint=max(min(length(du),length(dv)),max(length(du),length(dv))*.28);
    float lod=clamp(log2(max(.01,footprint*2048.)),0.,5.95);
    vec2 along=length(du)>length(dv)?du:dv;
    vec3 tex=(textureLod(uSigns,tc,lod).rgb+textureLod(uSigns,tc+along*.31,lod).rgb+textureLod(uSigns,tc-along*.31,lod).rgb)*.333333;
    float front=step(.497,abs(vLocal.z/vSize.z))*step(0.,vLocal.z+vSize.z*vParams.x);
    vec3 ink=mix(col,vec3(1.),.065*smoothstep(.82,.99,tex.g));
    if(id>=32.&&id<48.)ink=vec3(1.);
    float lcd=id>=40.&&id<48.?1.-.12*sin(f.y*398.)*(1.-smoothstep(.003,.02,fwidth(f.y))):1.;
    c=mix(c*.12,tex*tex*ink*vParams.y*(.16+.98*uLights)*lcd+.005,front);
  }
  if(kind==4.) {
    vec2 f=fract(p.xz*.84),fw=fwidth(p.xz*.84);
    c*=.642+.24*hash(floor(p.xz*.84))+.093*field(p.xz*6.);
    float grout=max(band(f.x-.018,.011,fw.x),band(f.y-.018,.011,fw.y));
    c*=1.-.52*grout;
    c+=spill(p)*.1;
    if(n.y>.5&&uMirror<.5){
      vec2 uv=gl_FragCoord.xy*uPixel;
      float wet=smoothstep(.31,.74,smoothNoise(p.xz*1.42)+.15*field(p.xz*13.));
      vec2 warp=vec2(field(p.xz*11.),field(p.xz*3.))-.5;
      c+=texture(uWet,uv+warp*vec2(.01,.041)).rgb*(.054+.23*wet)*(1.-.71*grout);
    }
  }
  if(kind==16.&&n.y>.5){
    float along=vLocal.x;
    float across=vLocal.z;
    float gap=band(fract(along/.316)-.5,.017,fwidth(along/.316));
    float ridge=fract(across*12.7);
    float highlight=band(ridge-.37,.108,fwidth(across*12.7));
    float recess=band(ridge-.67,.084,fwidth(across*12.7));
    c=c*(.81+.34*highlight-.48*recess)*(1.-.67*gap)+.057*highlight;
  }
  if(kind==5.||kind==11.) {
    float state=signal(id);
    vec2 f=vLocal.xy/vSize.xy;
    if(kind==5. && vLocal.z>vSize.z*.49) {
      float d=length(f);
      bool shining=abs(state-vParams.x)<.1;
      float lens=1.-smoothstep(.364,.392,d);
      vec3 bulb=lampColor(vParams.x);
      vec2 led=f*16.;
      float dotGrid=1.-smoothstep(.21,.48,length(fract(led)-.5));
      float leds=mix(dotGrid,.43,smoothstep(.2,.88,fwidth(led.y)));
      float rim=band(d-.418,.026,.017);
      c+=vec3(.081,.104,.122)*rim*sat(.57-f.y*1.16);
      c+=vec3(.021,.031,.054)*band(d-.449,.008,.018);
      c+=bulb*(shining?.213:0.)*exp(-d*2.);
      vec3 lensColor=bulb*(shining?4.32:.036)*(.66+.25*leds+.15*cos(47.*d)+.13*(1.-d));
      lensColor+=vec3(.074,.093,.141)*exp(-68.*sq(d-.3))*smoothstep(.12,.3,f.y);
      c=mix(c,lensColor,lens);
    }
    if(kind==11.&&vLocal.z>vSize.z*.49){
      vec2 panel=vec2(f.x,fract(f.y*2.)-.5);
      c+=vec3(.031,.043,.065)*band(max(abs(panel.x),abs(panel.y))-.448,.011,.024);
      c+=lampColor(state<.5?0.:2.)*.066*exp(-length(panel)*5.)*float((f.y<0.)==(state<.5));
      f.y-=state<.5?-.232:.232;
      vec2 q=f*vec2(1.,2.24);
      float head=1.-smoothstep(.058,.087,length(q-vec2(0.,.227)));
      float legs=band(abs(q.x)+min(q.y,0.)*(state<.5?.647:.196),.039,.016)*step(-.31,q.y);
      float body=band(q.x,.072,.017)*band(q.y-.047,.106,.021);
      float arms=band(abs(q.x)-.097+.32*min(q.y,0.),.029,.014)*band(q.y-.032,.098,.011);
      c+=lampColor(state<.5?0.:2.)*4.*max(max(head,arms),max(legs*step(q.y,0.),body));
    }
  }
  if(kind==6.) c=shops();
  if(kind==7.) {
    vec2 v=(n.y>.5?vLocal.xz/vSize.xz:vLocal.xy/vSize.xy);
    float d=length(v),s=sin(d*177.);
    c*=mix(.269+.112*s,.78,smoothstep(.33,.37,d));
    if(d<.089)c+=.067;
  }
  if(kind==8.)c=col*(.16+smoothstep(-.15,.64,sin(uTime*3.+id)))*vParams.z;
  if(kind==12.&&vLocal.z>0.){
    vec2 uv=vLocal.xy/vSize.xy;
    c*=.55+.44*smoothstep(-1.,1.,sin(uv.x*21.));
    c+=vec3(.32,.24,.154)*band(length(vec2(uv.x,uv.y*2.2))-.291,.042,.033);
    c+=vec3(.21,.104,.056)*float(uv.y<-.415);
  }
  if(kind==10.) c*=.43+.33*smoothstep(-.47,.23,sin(p.y*29.));
  finish(c);
}
`;
export const car =
  surfaceFrag +
  `
// Project a strip of windows onto the painted panels. Reflections slide in
// world space as the car turns from a shopfront towards the open junction.
vec3 paintReflection(vec3 p,vec3 r){
  vec2 block=mod(p.xz+36.,72.)-36.;
  bool avenue=abs(block.x)<abs(block.y);
  vec2 d=avenue?r.xz:r.zx, origin=avenue?block:block.yx;
  float distanceToWall=min(32.,(13.-origin.x*sign(d.x))/max(.21,abs(d.x)));
  vec2 facade=vec2(origin.y,p.y)+vec2(d.y,r.y)*distanceToWall;
  float h=hash(vec2(floor(facade.x*.064),97.));
  float open=smoothstep(12.+h*17.,15.+h*17.,facade.y);
  open=max(open,smoothstep(.61,.94,r.y));
  open=max(open,(1.-smoothstep(9.,13.,abs(facade.x)))*smoothstep(-.08,.38,r.y));
  vec3 sky=mix(lightSky()*1.52,horizon(r),.32);
  vec3 wall=vec3(.009,.018,.039);
  vec2 panes=facade*vec2(.47,.33);
  float k=hash(floor(panes));
  vec2 fw=clamp(fwidth(panes),.047,1.5);
  float win=band(fract(panes.x)-.5,.39,fw.x)*band(fract(panes.y)-.5,.345,fw.y);
  vec3 tungsten=mix(vec3(.22,.452,1.),vec3(1.,.49,.19),h);
  wall+=tungsten*mix(.28,win*smoothstep(.3,.91,k),1.-smoothstep(.25,.83,max(fw.x,fw.y)))*.81*uLights;
  vec3 shop=bounce(vec3(p.xz+r.xz*min(9.,distanceToWall),0.).xzy);
  wall+=shop*(.18+1.07*band(facade.y-3.7,.81,max(fw.y*3.,.3)))*uLights;
  wall+=tungsten*.29*uLights*band(fract(panes.y)-.8,.05,fw.y);
  wall*=smoothstep(-.41,.24,r.y);
  return mix(wall,sky,open)+vec3(.16,.31,.64)*exp(-abs(r.y-.218)*28.);
}
// Tinted safety glass. Trace a short refracted ray across the cabin to the
// opposite window. The sill, roof and headrests occlude the transmitted light.
vec3 cabin(vec3 l, vec3 view, vec3 env, float fres){
  float yaw=vParams.w;
  vec3 v=view;
  v.xz=mat2(cos(yaw),sin(yaw),-sin(yaw),cos(yaw))*view.xz;
  bool suv=vParams.z==1.;
  float sill=suv?.967:.856, ceiling=suv?1.644:vParams.z==2.?1.45:1.392;
  float height=(l.y-sill)/(ceiling-sill);
  float side=step(.716,abs(l.x));
  float t=min((.812-l.x*sign(v.x))/max(.01,abs(v.x)),
    ((v.z<0.?.998:1.32)-l.z*sign(v.z))/max(.01,abs(v.z)));
  vec3 back=l+v*max(.0,t);
  float window=smoothstep(sill-.08,sill+.12,back.y)*(1.-smoothstep(ceiling-.116,ceiling+.034,back.y));
  window*=smoothstep(.023,.13,abs(back.z-.2));
  float tSeat=clamp((-.09-l.z)*sign(v.z)/max(.42,abs(v.z)),.13,max(.2,t));
  vec3 seat=l+v*tSeat;
  vec2 armchair=vec2(abs(abs(seat.x)-.403),seat.y-ceiling+.262);
  float headrest=length(max(abs(armchair)-vec2(.094,.047),0.));
  float cushion=1.-smoothstep(.037,.082,min(headrest,max(armchair.y+.16,armchair.x-.206)));
  vec3 inside=mix(vec3(.002,.005,.011),lightSky()*.097+spill(vWorld)*.136+.015,window*(1.-cushion*.91));
  inside+=vec3(.007,.014,.021)*smoothstep(.64,.95,height);
  inside+=vec3(.123,.041,.012)*exp(-sq((l.y-sill-.086)*24.))*step(l.z,-.78)*uLights;
  vec3 c=inside+env*(.104+.374*fres)*(1.-.58*uDay)*(.74+.31*height);
  float pillar=abs(l.z-.163-height*.037);
  if(suv)pillar=min(pillar,abs(l.z-1.071));
  float frame=max(side*(1.-smoothstep(.048,.073,pillar)),1.-smoothstep(0.,.065,min(height,1.-height)));
  c=mix(c,env*.045+vec3(.003,.006,.012),frame);
  if(l.z>.94&&side<.5){
    c*=.919+.08*cos(l.y*161.)*(1.-smoothstep(.007,.029,fwidth(l.y)));
    c+=vec3(3.8,.031,.004)*vColor.a*band(l.x,.216,.014)*band(height-.863,.025,.026);
  }
  return c;
}
void main(){
  vec3 n=normalize(vNormal), p=vWorld, view=normalize(p-uEye);
  vec3 l=vLocal;
  float yaw=vParams.w;
  vec3 curve=vec3(l.x*.112,0.,l.z*.056);
  curve.xz=mat2(cos(yaw),-sin(yaw),sin(yaw),cos(yaw))*curve.xz;
  vec3 bevel=normalize(n+curve);
  float tilt=.114+.54*(p.y-.46)+.127*smoothstep(.53,.683,p.y);
  bevel.y+=tilt*(1.-smoothstep(.04,.46,abs(n.y)));
  bevel=normalize(bevel);
  if(vMat==1.||l.y>.894)bevel=n;
  vec3 R=reflect(view,bevel);
  float ao=smoothstep(.036,.65,p.y);
  vec3 light=diffuse(n,p)+spill(p)*.396;
  float spec=pow(sat(1.-abs(dot(bevel,view))),4.);
  vec3 env=paintReflection(p,R);
  vec3 c=vColor.rgb*(.087+light)*ao+env*(.117+spec*.685)*ao;
  c+=lightSky()*.137*pow(sat(n.y),5.);
  c+=lightSky()*(.18+.24*uLights)*exp(-sq((p.y-.618)*11.))*ao;
  c+=lightSky()*.15*band(p.y-.713,.023,.017);
  if(abs(l.x)>.91&&p.y>.293&&p.y<.82){
    float gap=min(abs(l.z-.19),min(abs(l.z+1.196),abs(l.z-1.25)));
    c*=1.-.683*band(gap,.008,.018);
    c*=1.-.59*band(p.y-.362,.017,.019);
    c+=vec3(.057,.068,.084)*band(p.y-.382,.006,.019);
  }
  if(vMat==1.) {
    c=abs(l.x)>.906?env*.29+.022:cabin(l,view,env,spec);
  }
  if(vMat==2.)c=(light*.049+vec3(.003,.004,.007)+env*.023)*(.21+.79*ao);
  if(vMat==3.)c=vec3(6.,7.5,9.)*(.075+uLights);
  if(vMat==4.)c=vec3(6.9,.027,.004)*(.334+vColor.a);
  if(vMat==5.){
    // Each plate has four seven-segment digits and a small registration bar.
    float x=l.x*sign(l.z)*11.8+2.;
    vec2 pt=vec2(fract(x)-.5,(l.y-(l.z>0.?.453:.374))*10.7);
    int digit=int(mod(floor(vParams.x*pow(.1,clamp(floor(x),0.,3.))+.0001),10.));
    int masks[10]=int[10](63,6,91,79,102,109,125,7,127,111);
    int bitH=abs(pt.y)<.22?64:pt.y>0.?1:8;
    int bitV=pt.x>0.?(pt.y>0.?2:4):(pt.y>0.?32:16);
    float h=band(abs(pt.y)-(bitH==64?0.:.43),.075,.11)*step(abs(pt.x),.32)*float((masks[digit]&bitH)!=0);
    float v=band(abs(pt.x)-.253,.083,.12)*step(abs(pt.y),.48)*float((masks[digit]&bitV)!=0);
    float letters=max(h,v)*step(abs(l.x),.167);
    letters+=band(pt.y-.802,.04,.138)*step(abs(l.x),.128);
    vec3 enamel=vParams.z==2.?vec3(.043,.169,.118):vec3(.489,.526,.463);
    c=mix(enamel,vParams.z==2.?vec3(.91):vec3(.019,.046,.052),sat(letters));
  }
  if(vMat==6.)c=env*.786+.057;
  if(vMat==7.){
    vec2 wheel=l.yz-vec2(.341,l.z>0.?1.39:-1.41);
    float r=length(wheel);
    float a=atan(wheel.y,wheel.x+1.e-6)-vParams.y;
    float spoke=cos(a*(vParams.z==1.?6.:5.)+r*6.);
    float pattern=max(smoothstep(.65,.81,spoke),1.-smoothstep(.049,.07,r));
    pattern=mix(pattern,.37,smoothstep(.041,.113,fwidth(r)));
    c=mix(light*.07+.006,env*.235+light*.26+vec3(.146,.165,.18),pattern);
  }
  if(vMat==8.){
    vec2 tc=vec2(l.x*1.9,.5-(l.y-1.69)*5.55);
    float logo=band(length(vec2(tc.x*3.,tc.y-.5))-.281,.062,.056);
    logo+=band(abs(tc.x)-.275,.107,.036)*band(tc.y-.5,.065,.062);
    c=vec3(1.85,.897,.184)*(1.-.93*sat(logo)*step(.124,abs(l.z-.249)))*(.45+.6*uLights);
  }
  if(vMat==9.)c=vec3(.97,.223,.014);
  if(vMat==10.)c=mix(vec3(.008),vec3(.44,.21,.037),mod(floor(l.z*14.)+floor(l.y*34.),2.));
  finish(c);
}
`;
export const skyStreet =
  header +
  `
in vec2 uv;
out vec4 frag;
float clouds(vec2 p) {
  float s=0.;
  for(int i=0;i<6;i++) {
    s+=smoothNoise(p)*exp2(-float(i));
    p=mat2(1.74,-1.23,1.23,1.74)*p+13.09;
  }
  return s*.508;
}
vec3 sky(vec3 rd) {
  float e=max(rd.y,0.), sun=sat(dot(uSun,rd));
  vec3 high=mix(mix(vec3(.006,.039,.161),vec3(.002,.004,.021),uNight),vec3(.088,.344,.827),uDay);
  vec3 low=horizon(rd), mid=mix(vec3(.206,.134,.361),vec3(.018,.032,.108),uNight);
  mid=mix(mid,vec3(.438,.817,1.3),uDay);
  float fade=smoothstep(.021,.278,e);
  vec3 sky=mix(mix(low,mid,fade),high,1.-exp(-e*e*4.));
  sky+=vec3(3.76,.946,.192)*dusk()*pow(sun,187.)*smoothstep(-.02,.082,e);
  sky+=vec3(1.04,.132,.078)*dusk()*pow(sun,9.)*exp(-sq((e-.191)*8.));
  sky+=vec3(.147,.297,.782)*uNight*pow(sun,210.)*smoothstep(.02,.17,e);
  float angular=mix(.022,.011,uNight);
  vec2 disk=((rd-uSun)*uToSun).xy/angular;
  float radius=length(disk);
  float sunSize=1.-smoothstep(.95,1.03,radius);
  // Lower the spatial frequency on the shaded horizon. At a grazing angle
  // a planar projection compresses cloud detail into dense horizontal lines.
  float away=1.-smoothstep(.12,.75,sun);
  vec2 st=rd.xz/sqrt(e*e+.081*e+.017+.062*away)*vec2(2.23,mix(4.18,2.47,away));
  st+=vec2(uTime*.014,73.);
  float wisps=clouds(st*vec2(1.54,2.61)+vec2(68.3,uTime*.008));
  vec2 layer=st*.745+.218*(wisps-.5);
  float weather=clouds(layer);
  float cloud=weather*.8+wisps*.2;
  float amount=smoothstep(.44,.572,cloud)*smoothstep(.056+.044*away,.223+.136*away,e);
  // A shallow light ray through the cloud catches the lower edges. The
  // cool upper layer stays visible against the last band of direct light.
  float below=clouds(layer+vec2((rd.x-uSun.x)*.059,-.093));
  float rim=smoothstep(-.025,.103,weather-below)*(1.-smoothstep(.53,.67,cloud));
  float silver=pow(sun,12.)*.81+.19;
  vec3 bright=mix(vec3(1.61,.286,.13),vec3(.128,.117,.288),smoothstep(.114,.561,e));
  bright=mix(mix(bright,vec3(.026,.048,.144),uNight),vec3(1.78,1.76,1.71),uDay);
  vec3 dark=mix(vec3(.057,.065,.174),vec3(.003,.011,.046),uNight);
  dark=mix(dark,vec3(.332,.478,.742),uDay);
  vec3 volume=mix(bright,dark,smoothstep(.403,.621,cloud+e*.108));
  volume+=rim*silver*(vec3(1.62,.37,.152)*dusk()+vec3(.096,.23,.527)*uNight*pow(sun,54.)+.7*uDay);
  volume+=vec3(1.61,.47,.186)*dusk()*pow(sun,153.);
  if(sunSize>0.){
    float maria=.65*smoothNoise(disk*3.65)+.35*smoothNoise(disk*10.);
    float moon=(.56+.82*maria)*(.49+.7*sqrt(sat(1.-radius*radius))-.32*disk.x);
    sky+=sunSize*mix(vec3(15.,5.4,1.63),vec3(.85,1.12,1.43)*moon,uNight);
  }
  sky+=vec3(.99,.252,.125)*dusk()*sq(wisps)*(1.-smoothstep(.09,.29,e))*smoothstep(0.,.076,e);
  vec2 stars=rd.xz/(e+.36)*414.;
  float star=hash(floor(stars));
  sky+=uNight*smoothstep(.99,1.,star)*exp(-60.*dot(fract(stars)-.5,fract(stars)-.5))*e;
  return mix(sky,volume,amount*.956);
}
float inStrip(float value,float a,float b,float aa) {
  return band(value-(a+b)*.5,(b-a)*.5,aa);
}
// A few last drops land in the shallow pools. Anchor each wave to the
// street plane so it foreshortens and stays in place during the crane move.
vec2 drip(vec2 p, float footprint) {
  vec2 cell=floor(p);
  float clock=uTime*.82+hash(cell);
  vec2 centre=.28+.44*vec2(hash(cell+floor(clock)),hash(cell.yx-floor(clock)-1.5));
  vec2 d=fract(p)-centre;
  float t=fract(clock), r=length(d);
  float wave=r-.295*t;
  float envelope=exp(-sq(wave*22.))*sin(t*3.14159)*(1.-smoothstep(.014,.07,footprint));
  return d/max(.021,r)*cos(wave*159.)*envelope;
}
vec3 asphalt(vec3 p,vec3 dir) {
  vec2 xz=p.xz, local=mod(xz+36.,72.)-36.,ab=abs(local);
  bool along=ab.x<ab.y;
  vec2 q=along?local:local.yx*vec2(-1.,1.);
  float a=abs(q.x),l=abs(q.y);
  vec2 fw=max(vec2(.001),fwidth(q));
  float strip=inStrip(l,9.72,13.48,fw.y)*inStrip(a,0.,8.32,fw.x);
  float zebra=band(fract(q.x*.853)-.5,.288,fw.x*.853)*strip;
  float dirLane=step(q.x*q.y,0.);
  float stop=band(l-14.27,.215,fw.y)*dirLane*inStrip(a,.29,8.39,fw.x);
  float paint=max(stop,zebra);
  float curb=band(a-8.23,.087,fw.x);
  float lane=band(a-4.03,.089,fw.x)*band(mod(l,7.7)-3.85,1.958,fw.y);
  paint=max(paint,(lane+curb)*smoothstep(13.47,13.74,l));
  float arrowY=(q.x<0.?q.y:-q.y)-20.2;
  float arrowX=abs(mod(a,4.)-2.);
  float pointer=inStrip(arrowY,-2.72,2.45,fw.y)*band(arrowX,.119,fw.x);
  pointer=max(pointer,band(arrowX-(arrowY+2.49)*.437,.164,fw.x+fw.y*.437)*inStrip(arrowY,-2.57,-1.11,fw.y));
  paint=max(paint,.92*pointer*step(a,8.));
  float yellow=band(a-.166,.085,fw.x)*smoothstep(14.17,14.43,l);
  vec4 grit=texture(uNoise,xz*.179);
  vec3 crackle=texture(uNoise,xz*.044).rgb;
  float pools=smoothNoise(xz*.366)*.47+smoothNoise(xz*.152)*.33+crackle.b*.2;
  float smoothness=smoothstep(.386,.67,pools);
  float wear=grit.r*.52+.37*crackle.r+pools*.55;
  vec3 spill=bounce(p)*uLights;
  float sunny=visibility(p+vec3(0.,.1,0.));
  vec3 light=vec3(.135,.23,.44)*(.53-.32*uNight)+uDay*vec3(.21,.31,.45)+spill*.72;
  light+=sunny*direct()*(.09+uSun.y*.69);
  vec3 base=mix(vec3(.027,.038,.06)*(.52+.52*wear),vec3(.488,.51,.523),sat(paint*wear));
  base=mix(base,vec3(.76,.294,.03),yellow*wear);
  // Cast iron drain covers, patched bitumen and worn wheel tracks.
  vec2 drain=vec2(q.x-5.08,q.y+5.67);
  float drainDist=length(drain);
  float metal=1.-smoothstep(.413,.444,drainDist);
  float cover=.4+.237*sin(drain.x*109.)*sin(drain.y*109.);
  cover+=.432*band(drainDist-.389,.026,.023);
  cover*=.3+.7*step(.019,abs(drainDist-.333));
  base*=mix(1.,cover,metal);
  float joint=mod(q.y+field(xz*.54)*.065,13.082)-2.5;
  float line=band(joint,.021,fw.y);
  base*=1.-.31*line;
  float track=abs(mod(a,4.)-2.);
  base*=1.-.19*inStrip(track,.56,1.18,.297)*smoothstep(13.,19.,l);
  vec3 color=base*light+spill*.089;
  float fr=(.176+.68*pow(sat(1.-abs(dir.y)),3.))*(1.-.58*metal-.18*line);
  float rough=1.-smoothness*.78;
  vec2 ripple=(grit.gb-.5)*.52+(crackle.gb-.5)*.79;
  ripple+=vec2(smoothNoise(xz*vec2(3.,9.)),field(xz*vec2(1.2,4.8)))*.34-.17;
  ripple*=rough*vec2(.013,.089);
  float footprint=max(fw.x,fw.y);
  if(footprint<.07){
    vec2 wave=drip(xz,footprint);
    ripple+=wave*vec2(.007,.041)*(.33+.67*smoothness);
    color+=max(0.,wave.y)*(.021+spill*.118);
  }
  vec3 ref=vec3(0.);
  vec2 span=vec2(rough*.0016,rough*.012);
  for(int i=0;i<7;i++){
    float d=float(i)-3.;
    ref+=texture(uWet,clamp(uv+ripple+span*vec2(sin(d*9.7),d),.0,1.)).rgb*(4.-abs(d));
  }
  ref*=.0625;
  float pathWet=.78+.21*smoothNoise(xz*vec2(1.11,.367))+.29*sq(grit.r);
  color+=ref*fr*(.51+smoothness*.544)*(.92-.47*sat(paint+yellow))*pathWet;
  // A broader lobe below each active signal survives even where the
  // specular image of the lens falls below the camera's field of view.
  if(l>8. && l<23. && a<8.9 && length(xz)<329.){
    vec2 block=floor((xz+36.)/72.);
    float state=signal(16.+dot(block,vec2(5.4,-6.9))+(along?0.:12.));
    vec2 bulb=vec2(-5.011+.681*state,10.785)*sign(q.y);
    vec2 toEye=uEye.xz-block*72.;
    if(!along)toEye=toEye.yx*vec2(-1.,1.);
    vec2 axis=normalize(toEye-bulb+vec2(.0001));
    float facing=smoothstep(.24,.93,axis.y*sign(q.y));
    vec2 v=q-bulb;
    float offset=dot(v,vec2(-axis.y,axis.x))+(crackle.g-.5)*.49;
    float streak=exp(-sq(offset/(.19+.47*rough)))*smoothstep(.02,1.6,dot(v,axis));
    float falloff=1.-smoothstep(1.4,10.,length(v));
    color+=lampColor(state)*facing*falloff*pathWet*uLights*(.021+.218*streak*wear)*sat(1.3-abs(dir.y));
  }
  color+=light*.027*grit.x*grit.b;
  return color;
}
void main(){
  vec3 v=ray(uv),rd=normalize(v);
  if(rd.y>=-.0002||uMirror>.5) {
    frag=vec4(sky(rd),2000.);
  }else{
    float z=-uEye.y/v.y;
    if(z>=1510.){
      frag=vec4(horizon(rd),2000.);
      return;
    }
    vec3 p=uEye+v*z;
    vec3 c=asphalt(p,rd);
    frag=vec4(c,min(z,2000.));
  }
}
`;

export const haloVertex =
  header +
  attributes +
  `
out vec2 f;
flat out vec3 light;
void main(){
  vec2 corners[4]=vec2[4](vec2(-1,-1),vec2(1,-1),vec2(-1,1),vec2(1,1));
  f=corners[gl_VertexID];
  vec3 p=aCenter.xyz;
  float r=aSize.x;
  float mode=aSize.w;
  vec3 d=normalize(uEye-p);
  float dist=length(uEye-p);
  vec3 color=aColor.rgb*aColor.w;
  if(mode==1.||mode==2.){
    float facing=dot(d,vec3(sin(aCenter.w),0.,cos(aCenter.w)));
    if(mode==1.){
      float axis=smoothstep(.35,.87,facing);
      float far=smoothstep(8.,46.,dist);
      color*=axis*mix(.34,.93,far);
      r*=mix(.42,.84,axis)*mix(.66,1.,far);
    }else color*=smoothstep(0.,.58,facing);
  }
  if(mode==2.) {
    float id=mod(aParams.x,100.);
    float l=floor(aParams.x/100.);
    color*=lampColor(l)*float(abs(signal(id)-l)<.01);
  }
  if(mode==3.) color*=.12+smoothstep(-.15,.64,sin(uTime*3.+aParams.x));
  gl_Position=project(p);
  gl_Position.xy+=f*r/uScale;
  // Avoid slicing the glare at the camera-facing bumper or beacon casing.
  float bias=mode==1.?.66:mode==3.?.52:0.;
  gl_Position.z-=.32*bias/max(1.,gl_Position.w-bias);
  light=color*(mode==2.?mix(.15,1.,uLights):uLights)*exp(-.0025*dist);
}
`;
export const halo =
  header +
  `
in vec2 f;
flat in vec3 light;
out vec4 frag;
void main(){
  float r=dot(f,f);
  float glow=.0088/(r+.008)-.0087;
  glow+=exp(-abs(f.y)*128.-abs(f.x)*3.74)*.283;
  frag=vec4(light*max(0.,glow)*(1.-smoothstep(.49,1.,r)),0.);
}
`;
export const poolVertex =
  header +
  attributes +
  `
out vec2 q;
flat out float power;
void main(){
  vec2 corners[4]=vec2[4](vec2(-1,-1),vec2(1,-1),vec2(-1,1),vec2(1,1));
  q=corners[gl_VertexID]*vec2(3.,10.3)-vec2(0.,3.8);
  vec3 p=aCenter.xyz+rotateModel()*vec3(q.x,0.,q.y);
  gl_Position=project(p);
  power=aColor.w;
}
`;
export const pool =
  header +
  `
in vec2 q;
flat in float power;
out vec4 frag;
void main(){
  float t=sat((-q.y-1.97)*.132);
  float x=abs(q.x)-.56;
  float beam=exp(-sq(x/(.322+t*.97)))*smoothstep(1.98,3.15,-q.y)*sq(1.-t);
  float tail=exp(-sq(x/.59)-sq((q.y-2.53)/1.4))*power;
  float edge=max(abs(q.x)/1.17,abs(q.y)/2.53);
  float tyres=length((abs(q)-vec2(.93,1.4))*vec2(3.,1.8));
  float ao=smoothstep(.04,1.23,tyres)*(.047+.953*smoothstep(.75,1.09,edge));
  frag=vec4((vec3(.53,.715,1.)*.282*beam+vec3(.518,.009,.003)*tail)*uLights,1.-ao);
}
`;

// Fog uses linear distance. For the much smaller differences needed by
// SSAO, invert the 24-bit hardware depth and reconstruct the road plane.
export const air =
  header +
  `
in vec2 uv;
out vec4 frag;
vec3 pointAt(vec2 st,float z) {return vec3((st*2.-1.-uJitter)*uScale,1.)*z;}
uniform sampler2D uDepth;
vec3 positionAt(vec2 st) {
  float raw=textureLod(uDepth,st,0.).r;
  float z=.16/((1.-raw)+.000075);
  if(raw==1.) z=min(2000.,uEye.y/max(.000001,-ray(st).y));
  return pointAt(st,z);
}
vec3 closest(vec3 a, vec3 b) {
  return dot(a,a)<dot(b,b)?a:b;
}
float occlusion(vec3 p) {
  if(p.z>210.)return 1.;
  vec2 dx=vec2(2.*uPixel.x,0.),dy=vec2(0.,2.*uPixel.y);
  vec3 a=closest(positionAt(uv+dx)-p,p-positionAt(uv-dx));
  vec3 b=closest(positionAt(uv+dy)-p,p-positionAt(uv-dy));
  vec3 n=cross(b,a);
  n*=inversesqrt(max(1.0e-18,dot(n,n)));
  float radius=min(.059,1.31/(p.z*uScale.y));
  float sum=0.;
  vec2 v=vec2(.893,.45);
  for(int i=0;i<10;i++) {
    vec2 q=uv+v*radius*(.082+.087*float(i))*vec2(uScale.y/uScale.x,1.);
    q=(floor(q/uPixel)+.5)*uPixel;
    vec3 delta=positionAt(q)-p;
    float dist=dot(delta,delta);
    float dotN=dot(n,delta)/sqrt(.0009+dist);
    sum+=max(0.,dotN-.147)*sat(1.-dist*.092);
    v=mat2(-.737,.676,-.676,-.737)*v;
  }
  return 1.-min(.718,sum*.185)*(1.-smoothstep(110.,215.,p.z));
}
void main(){
  vec4 sample0=texture(uScene,uv);
  vec3 p=pointAt(uv,sample0.w);
  float ao=occlusion(positionAt(uv));
  vec3 color=sample0.rgb*mix(ao,1.,smoothstep(.42,1.67,peak(sample0.rgb)));
  vec3 v=ray(uv), dir=normalize(v);
  float lengthM=length(p);
  if(sample0.w<1998.){
    float tr=1., dist=min(lengthM,1800.);
    vec3 scatter=vec3(0.);
    float jitter=.475+hash(gl_FragCoord.xy)*.05;
    for(int i=0;i<8;i++){
      float u=float(i)*.125;
      float stepSize=dist*((2.*u+.125)*.125);
      vec3 q=uEye+dir*(dist*u*u+stepSize*jitter);
      float h=max(q.y,0.);
      float vapour=field(q.xz*.045+vec2(q.y*.013,uTime*.048));
      float local=exp(-h*.041);
      float density=(.00147+.0034*local)*(.69+.59*vapour)*(1.-.48*uDay);
      float alpha=1.-exp(-stepSize*density);
      vec3 light=aerial(dir,h);
      float lod=clamp(log2(stepSize*.53),1.,6.);
      light+=.52*textureLod(uIrradiance,q.xz/1024.+.5,lod).rgb*local*local*uLights;
      float sun=visibility(q);
      float shaft=pow(sat(dot(uSun,dir)),7.);
      light=light*(.749+.251*sun)+direct()*(.065+.171*shaft)*sun;
      light+=vec3(.82,.286,.063)*dusk()*sun*pow(sat(dot(uSun,dir)),126.);
      light*=.18+.82*smoothstep(0.,97.,dist);
      scatter+=light*alpha*tr;
      tr*=1.-alpha;
    }
    color=color*tr+scatter;
    color=mix(color,horizon(dir),smoothstep(412.,1430.,lengthM));
  }
  frag=vec4(color,1.);
}
`;

export const down =
  header +
  `
in vec2 uv;
out vec4 frag;
uniform float uFirst;
vec3 sampleGlow(vec2 d) {
  vec3 c=texture(uSource,uv+d*uPixel).rgb;
  if(uFirst>.5) {
    float strength=peak(c);
    c*=smoothstep(.18,1.14,strength)*min(1.,5.6/(strength+.001));
  }
  return c;
}
void main(){
  vec3 a=sampleGlow(vec2(0.))*.25;
  a+=(sampleGlow(vec2(1.28,0.))+sampleGlow(vec2(-1.28,0.))+
      sampleGlow(vec2(0.,1.28))+sampleGlow(vec2(0.,-1.28)))*.125;
  a+=(sampleGlow(vec2(-1.41,-1.41))+sampleGlow(vec2(1.41,1.41))+
      sampleGlow(vec2(-1.41,1.41))+sampleGlow(vec2(1.41,-1.41)))*.0625;
  frag=vec4(a,1.);
}
`;
export const grade =
  header +
  `
in vec2 uv;
out vec4 frag;
uniform sampler2D uB1,uB2,uB3,uB4,uB5;
vec3 tonemap(vec3 v) {
  // ACES-style rational shoulder with a small pull towards white at highlights.
  v=max(v,vec3(0.));
  v=mix(v,vec3(dot(v,vec3(.25,.62,.13))),smoothstep(1.54,8.,peak(v))*.162);
  return clamp((v*(2.51*v+.03))/(v*(2.43*v+.59)+.14),0.,1.);
}
void main(){
  vec3 color=texture(uSource,uv).rgb;
  vec3 glow=.088*texture(uB1,uv).rgb+.09*texture(uB2,uv).rgb+
     .121*texture(uB3,uv).rgb+.148*texture(uB4,uv).rgb+.176*texture(uB5,uv).rgb;
  color+=glow*mix(.68,.36,uDay);
  color+=max(glow-.065,vec3(0.))*vec3(.112,.026,.011)*dusk();
  vec2 v=uv*2.-1.;
  float vignette=1.-.298*smoothstep(.22,2.,dot(v,v));
  color*=vignette*mix(.89,.68,uDay);
  color*=vec3(.966,1.029,1.083);
  color=tonemap(color);
  color=mix(vec3(dot(color,vec3(.25,.62,.13))),color,1.116);
  color=clamp(color,0.,1.);
  color=mix(color,smoothstep(vec3(0.),vec3(1.),color),.129);
  color+=vec3(.0017,.0051,.012)*(1.-color);
  frag=vec4(pow(color,vec3(.454545)),1.);
}
`;
export const finish =
  header +
  `
in vec2 uv;
out vec4 frag;
float luma(vec3 v){return dot(v,vec3(.24,.63,.13));}
vec3 filterEdge(){
  vec3 c=texture(uSource,uv).rgb;
  vec3 left=texture(uSource,uv-vec2(uPixel.x,0.)).rgb;
  vec3 right=texture(uSource,uv+vec2(uPixel.x,0.)).rgb;
  vec3 down=texture(uSource,uv-vec2(0.,uPixel.y)).rgb;
  vec3 up=texture(uSource,uv+vec2(0.,uPixel.y)).rgb;
  float l=luma(left),r=luma(right),u=luma(up),d=luma(down);
  float contrast=max(max(l,r),max(u,d))-min(min(l,r),min(u,d));
  vec2 dir=vec2(u-d,l-r);
  dir/=max(.048,length(dir));
  vec3 blur=(texture(uSource,uv+dir*uPixel*.751).rgb+texture(uSource,uv-dir*uPixel*.751).rgb)*.5;
  return mix(c,mix(blur,(left+right+up+down)*.25,.214),.69*smoothstep(.044,.27,contrast));
}
void main(){
  vec3 c=filterEdge();
  float noise=hash(gl_FragCoord.xy)-.5;
  frag=vec4(c+noise*(.016-.008*luma(c)),1.);
}
`;
export const leavesVertex =
  header +
  attributes +
  `
out vec2 tc,local;
out vec3 position;
flat out vec3 tint;
void main(){
  vec2 corners[4]=vec2[4](vec2(-1,-1),vec2(1,-1),vec2(-1,1),vec2(1,1));
  vec2 f=corners[gl_VertexID];
  tc=(vec2(mod(aColor.w,4.),floor(aColor.w*.25))+vec2(f.x,-f.y)*.493+.5)*.25;
  vec3 p=aCenter.xyz;
  float angle=aCenter.w;
  float c=cos(angle),s=sin(angle);
  local=mat2(c,-s,s,c)*f;
  vec2 d=local*aSize.xy*.5;
  d.x+=sin(uTime*1.13+p.x+aParams.x)*.021*(local.y+1.);
  position=p+uBasis[0]*d.x+uBasis[1]*d.y;
  tint=aColor.rgb;
  gl_Position=project(position);
}
`;
export const leaves =
  header +
  `
uniform sampler2D uBotany;
in vec2 tc,local;
in vec3 position;
flat in vec3 tint;
out vec4 frag;
void main(){
  vec4 texel=texture(uBotany,tc);
  if(texel.a<.44)discard;
  vec3 n=normalize(uBasis*vec3(local*1.55,-max(.01,1.-length(local))));
  vec3 ambient=lightSky()*(.47+n.y*.29);
  vec3 lamplight=bounce(position)*uLights*(.88+texel.g*texel.g);
  vec3 solar=direct()*visibility(position)*(.089+sat(dot(n,uSun)));
  float fres=pow(sat(length(local)),4.);
  vec3 c=(ambient+lamplight*.42+solar)*tint*(.24+texel.r*texel.r*1.793);
  c+=(lamplight+ambient)*pow(texel.g,18.)*.09;
  c+=fres*lightSky()*.063;
  frag=vec4(c,1./gl_FragCoord.w);
}
`;
