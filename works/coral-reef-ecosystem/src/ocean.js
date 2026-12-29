import {cameraGLSL} from './gl.js'
import {waterGLSL} from './tides.js'

const common=cameraGLSL+waterGLSL+`
in vec2 uv;
uniform sampler2D zmap;
uniform vec2 pixel;
out vec4 frag;
float distanceToSea(vec3 ray){
  return min((sea-eye.y)/max(.0001,ray.y),52.);
}
vec3 sunshine(){return mix(vec3(.84,1.,.92),vec3(1.92,.96,.31),gold);}
float grain(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.00584))));}
`

export const shafts=common+`
void main(){
  vec3 ray=viewRay(uv);
  float D=depthAt(texture(zmap,uv).r)*length(ray);
  vec3 rd=normalize(ray);
  float dist=min(D,distanceToSea(rd));
  float mu=dot(rd,light);
  float jitter=.32+.26*grain(gl_FragCoord.xy);
  vec2 a=entry(eye), b=entry(eye+rd*dist);
  // Integrate a moving surface transmission field over the visible water column.
  float sum=0.,norm=0.;
  for(int i=0;i<14;i++){
    float k=(float(i)+jitter)/14.;
    vec2 x=mix(a,b,k);
    float w=exp(-dist*k*.076);
    vec2 o=x*.052+vec2(-.005,.008)*time;
    vec4 wave=textureLod(tides,o,1.);
    float lightMap=smoothstep(.41,.78,wave.a*.93+wave.b*.18);
    sum+=w*lightMap*lightMap;
    norm+=w;
  }
  float scatter=sum/norm;
  float phase=.31+.34/(1.025-.94*mu);
  float amount=(1.-exp(-dist*.096));
  // Fine angular variation around the shaft axis, softened by distance.
  vec3 ax=normalize(cross(light,vec3(0,1,0))),ay=cross(light,ax);
  vec2 plane=vec2(dot(rd,ax),dot(rd,ay));
  vec2 azi=plane/max(.002,length(plane));
  vec2 drift=vec2(.009,-.004)*time;
  float band=fb(azi*.48+drift)*.76+fb(azi*1.6-drift)*.24;
  float angular=pow(max(.01,band),3.7);
  float beams=.138*scatter+(.64*scatter+.536)*angular;
  frag=vec4(phase*amount*beams,scatter,0.,1.);
}`

export const ocean=common+`
uniform sampler2D scene,volume;
vec3 surface(vec3 rd,vec3 p){
  vec2 x=p.xz;
  vec2 w=slope(x*.049+time*vec2(.006,-.017));
  vec2 m=slope(x*vec2(.122,.18)-time*vec2(.016,.018)+w*.081);
  vec2 r=slope(x*.44+.096*m+time*vec2(-.032,.019));
  vec2 ripple=w*.617+m*.524+r*.243;
  vec3 n=normalize(vec3(ripple.x,-1.,ripple.y));
  float ci=clamp(-dot(n,rd),0.,1.);
  float k=1.-1.333*1.333*(1.-ci*ci);
  vec3 reflectRay=reflect(rd,n);
  vec3 escape=1.333*rd+(1.333*ci-sqrt(max(k,0.)))*n;
  vec3 sunAir=normalize(vec3(light.x*1.333,sqrt(max(.015,1.-1.777*dot(light.xz,light.xz))),light.z*1.333));
  float facing=clamp(dot(escape,sunAir),0.,1.);
  float upwards=clamp(escape.y,0.,1.);
  vec2 skyPos=escape.xz/(.29+upwards)*.253+time*.0024;
  float cloud=.78*fb(skyPos)+.22*fb(4.27*skyPos);
  vec3 sky=mix(vec3(.56,1.46,1.48),vec3(.018,.268,.668),sqrt(upwards));
  sky+=vec3(.84,.96,.99)*smoothstep(.51,.782,cloud);
  sky=mix(sky,sky*vec3(1.86,.86,.31)+vec3(.274,.116,0),gold);
  sky+=sunshine()*(pow(facing,13.)*.74+pow(facing,170.)*3.1+pow(facing,980.)*19.);
  // TIR sees the darker lagoon and the mottled, illuminated bottom.
  vec2 reflected=p.xz+reflectRay.xz*sea/max(.19,-reflectRay.y);
  vec4 bottom=texture(tides,reflected*.066);
  float patches=.12+smoothstep(.26,.85,bottom.a)*.72+.33*bottom.b;
  float brightness=.03+.68*clamp(-reflectRay.y,0.,1.);
  vec3 lagoon=mix(vec3(.001,.015,.061),vec3(.006,.136,.29),brightness);
  vec3 mirror=lagoon*(.25+patches*.87)+sunshine()*.039*patches;
  float fresnel=.021+.979*pow(1.-sqrt(max(0.,k)),5.);
  vec3 col=mix(mirror,sky,(1.-fresnel)*smoothstep(-.013,.015,k));
  float mu=max(0.,dot(rd,light));
  col+=sunshine()*pow(mu,32.)*(.48+3.*pow(max(0.,ci),8.));
  col+=sunshine()*(.016+pow(mu,8.)*.81)*smoothstep(.46,.85,ci)*(.31+bottom.b);
  return col;
}
float ambientOcclusion(float d){
  float total=0.;
  vec2 stepSize=vec2(lens.y/lens.x,1.)*clamp(.185/d,.003,.067)/lens.y;
  for(int i=0;i<6;i++){
    float a=float(i)*2.4;
    vec2 delta=vec2(cos(a),sin(a))*stepSize*(.26+.148*float(i));
    float dif=d-depthAt(texture(zmap,uv+delta).r);
    total+=smoothstep(.009,.13,dif)*(1.-smoothstep(.17,1.1,dif));
  }
  return 1.-total*.121;
}
void main(){
  vec3 ray=viewRay(uv),rd=normalize(ray);
  float d=depthAt(texture(zmap,uv).r);
  float dist=min(d*length(ray),distanceToSea(rd));
  bool openWater=d>79.96;
  vec3 p=eye+rd*dist;
  vec3 col;
  vec4 material=texture(scene,uv);
  if(!openWater)col=material.rgb*ambientOcclusion(d);
  else if(p.y>sea-.01)col=surface(rd,p);
  else col=vec3(.0,.054,.114);
  float mu=max(0.,dot(rd,light));
  float glow=pow(mu,7.);
  vec3 absorb=vec3(.158,.091,.084);
  vec3 transmit=exp(-max(dist-2.12,0.)*absorb);
  float rising=smoothstep(-.221,.701,rd.y);
  float sunward=glow*(.87+.3*rising);
  vec3 deep=mix(vec3(.0015,.042,.164),vec3(.005,.226,.529),rising);
  deep+=vec3(.011,.296,.169)*sunward;
  deep=mix(deep,deep*vec3(1.88,.99,.681)+vec3(.083,.031,.0)*rising,gold);
  float medium=1.-exp(-max(dist-1.89,0.)*.071);
  vec2 shafts=texture(volume,uv).rg;
  vec3 lightColor=mix(vec3(.316,.92,1.01),vec3(2.11,.916,.243),gold);
  vec3 fog=deep*(medium*(.77+.42*shafts.y));
  fog+=lightColor*shafts.x*(.094+1.12*rising)*smoothstep(1.,9.,dist);
  fog+=sunshine()*(.025*glow+.43*pow(mu,106.)+2.45*pow(mu,294.))*medium;
  if(openWater&&p.y>sea-.01)fog*=1.-smoothstep(.35,.83,rd.y)*.73;
  float zenith=smoothstep(.73,.98,forward.y);
  fog*=1.-zenith*(.69-.53*glow);
  // Thin fins and shell edges need a little local contrast in sun shafts.
  // Fade the adjustment out for distant fish so they still fall into blue.
  if(!openWater)fog*=mix(material.a,1.,smoothstep(5.,18.,dist));
  col=col*transmit+fog;
  frag=vec4(col,1.);
}`

export const snowVert=cameraGLSL+`
uniform vec2 pixel;
out vec3 glow;
out float distanceZ;
flat out float bubble;
float rnd(float x){return fract(sin(x*53.712+33.19)*9876.123);}
void main(){
  float id=float(gl_VertexID);
  bubble=step(2380.,id);
  float r=rnd(id+6.);
  vec3 p=vec3(rnd(id*4.27)*27.-13.,rnd(id+.18)*10.,rnd(id*7.31)*27.-15.);
  p.y=mod(p.y+time*(.03+.06*r),10.);
  p.xz+=.31*vec2(sin(time*.56+p.z),cos(time*.43+p.x));
  if(bubble>.5){
    float col=mod(id,4.);
    float y=mod(rnd(id+12.)*12.+time*(.53+r*.147),10.);
    p=vec3(col==0.?-3.32:col==1.?4.46:col==2.?-1.82:1.55,
        y,col==0.?3.4:col==1.?1.1:col==2.?-2.5:-4.6);
    p.xz+=vec2(sin(y*3.+id),cos(y*4.+id))*.111+vec2(.08*y+.11*sin(2.*y),.1*y);
    if(p.y<1.66)p.y=-2.;
  }
  gl_Position=project(p);
  float d=gl_Position.w;
  distanceZ=d;
  float s=(.0036+r*r*.021)*(1.+bubble*3.35);
  gl_PointSize=clamp(s/(lens.y*d*pixel.y),1.,29.);
  glow=vec3(.81,.97,1.)*smoothstep(.56,3.16,d)*(1.-smoothstep(8.,20.,d))*(.14+.51*r);
  glow*=.65+.35*sin(id+time*.9)+.31*bubble;
}`
export const snowFrag=cameraGLSL+`
uniform sampler2D zmap;
uniform vec2 pixel;
in vec3 glow;
in float distanceZ;
flat in float bubble;
out vec4 frag;
void main(){
  if(depthAt(texture(zmap,gl_FragCoord.xy*pixel).r)<distanceZ)discard;
  vec2 q=gl_PointCoord*2.-1.;
  float r=length(q);
  float value=1.-smoothstep(0.,1.,r);
  if(bubble>.5){
    value=(1.-smoothstep(.76,1.,r))*smoothstep(.52,.83,r)*(.44-.29*q.y);
    value+=1.41*(1.-smoothstep(.04,.24,length(q-vec2(.31,-.55))));
  }
  frag=vec4(glow*value,1.);
}`

export const blur=`
in vec2 uv;
uniform vec2 stepUV;
uniform sampler2D inputImage;
uniform float filterBright;
out vec4 frag;
void main(){
  vec3 c=texture(inputImage,uv).rgb*4.;
  c+=texture(inputImage,uv+stepUV*vec2(1,1)).rgb;
  c+=texture(inputImage,uv+stepUV*vec2(-1,1)).rgb;
  c+=texture(inputImage,uv+stepUV*vec2(1,-1)).rgb;
  c+=texture(inputImage,uv-stepUV).rgb;
  c*=.125;
  float lum=max(max(c.r,c.g),c.b);
  if(filterBright>.5)c*=smoothstep(.49,1.42,lum);
  frag=vec4(c,1.);
}`

export const grade=`
in vec2 uv;
uniform vec2 pixel;
uniform sampler2D image,glow1,glow2,glow3,glow4;
uniform float time,gold;
out vec4 frag;
float lum(vec3 c){return dot(c,vec3(.282,.569,.149));}
vec3 antialias(){
  vec3 mid=texture(image,uv).rgb;
  vec3 a=texture(image,uv+pixel*vec2(-.69,.69)).rgb;
  vec3 b=texture(image,uv+pixel*.69).rgb;
  vec3 c=texture(image,uv-pixel*.69).rgb;
  vec3 d=texture(image,uv+pixel*vec2(.69,-.69)).rgb;
  float la=lum(a),lb=lum(b),lc=lum(c),ld=lum(d);
  float hi=max(max(la,lb),max(lc,ld)),lo=min(min(la,lb),min(lc,ld));
  if((hi-lo)<.126*hi+.009)return mid;
  vec2 edge=vec2(lc+ld-la-lb,la+lc-lb-ld);
  vec2 v=clamp(edge/(min(abs(edge.x),abs(edge.y))+.027+.11*hi),-3.,3.)*pixel*.244;
  vec3 across=(texture(image,uv+v).rgb+texture(image,uv-v).rgb)*.5;
  return mix((a+b+c+d)*.19+mid*.24,across,.55);
}
vec3 filmic(vec3 v){
  return clamp((v*(2.51*v+.03))/(v*(2.43*v+.59)+.14),0.,1.);
}
void main(){
  vec3 col=antialias();
  vec3 bloom=texture(glow1,uv).rgb*.22+texture(glow2,uv).rgb*.24
    +texture(glow3,uv).rgb*.24+texture(glow4,uv).rgb*.3;
  col+=bloom*.276;
  vec2 q=uv*2.-1.;
  col*=1.051*(1.-.249*dot(q,q));
  col=filmic(max(col,vec3(0.)));
  col=mix(vec3(lum(col)),col,1.105);
  col=pow(max(vec3(.00015),col),vec3(.468));
  vec3 n=fract(vec3(gl_FragCoord.xyx+floor(time*16.))*.1031);
  n+=dot(n,n.yzx+33.33);
  float grain=fract((n.x+n.y)*n.z)-.5;
  col+=grain*.016;
  frag=vec4(col,1.);
}`
