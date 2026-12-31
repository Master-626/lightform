import { common } from './pond.js'

// Common parameterization for both fish. Each patch runs from root to tip (u)
// and across the membrane (v). Draw transparent layers from the bed upwards.
export function koiMesh(low) {
  const vertices = [], indices = []
  function patch(part, m, n, side = 1) {
    if (low && m > 20) {
      m = Math.ceil(m * .46)
      n = Math.ceil(n * .56)
    }
    const first = vertices.length / 4
    for (let i = 0; i <= m; i++) {
      for (let j = 0; j <= n; j++) {
        vertices.push(i / m, 2 * j / n - 1, part, side)
        if (!i || !j) continue
        const k = first + i * (n + 1) + j
        indices.push(k - n - 2, k - n - 1, k, k, k - 1, k - n - 2)
      }
    }
  }
  patch(0, 105, 6) // reflected color and shadow
  patch(1, 106, 18) // wake
  patch(2, 64, 44) // undertrain
  patch(3, 76, 92) // caudal fin
  const train = indices.length
  for (const sign of [-1, 1]) {
    patch(4, 36, 32, sign) // pelvic
    patch(5, 48, 46, sign) // pectoral
  }
  patch(6, 116, 60) // back
  patch(7, 54, 20) // dorsal
  for (const sign of [-1, 1]) {
    patch(8, 1, 1, sign) // eye
    patch(9, 32, 1, sign) // barbels
    patch(10, 26, 1, sign)
  }
  return { train, vertices: new Float32Array(vertices), indices: new Uint16Array(indices) }
}

export const vertex = common + `
layout(location=0) in vec4 patchUV;
out vec2 uv;
out vec3 point;
out float flash;
flat out float id, side;
flat out int part;

float widthAt(float s) {
  float cap=sqrt(max(0.,1.-sq(max(0.,1.-s/.185))));
  float belly=1.-.77*smoothstep(.31,1.,s);
  float skull=.85+.15*smoothstep(.10,.31,s);
  return .158*cap*belly*skull;
}
void main(){
  int fish=gl_InstanceID;
  id=float(fish);
  float u=patchUV.x, v=patchUV.y;
  part=int(patchUV.z);
  side=patchUV.w;
  float t=time*2.1+id*2.2;
  float s=u, w=v, z=0.;
  uv=patchUV.xy;
  if (part==0){
    s=u*2.46-.04;
    w=.34*v;
  } else if(part==1){
    s=.18+u*2.31;
    w=v*(.24+.15*u)+.046*sin(8.*u-t);
  } else if(part==2 || part==3){
    float back=part==2 ? 1. : 0.;
    float lobe=.68+.41*pow(abs(v),.86)+.12*sin(v*6.+1.)+.068*sin(v*12.+t*.3);
    float pleat=sin(v*20.-u*5.+t)+.44*sin(v*33.+u*8.);
    s=.936+u*(lobe+.18*back)+.013*u*pleat;
    float fan=.032+.194*sin(u*2.35)-.022*back;
    w=v*fan+.008*u*pleat+.032*u*sin(v*7.+t-5.*u);
    w+=back*(.05*sin(6.*u-t)*u+.066*u);
    z=.03+sin(u*PI*.83)*(.04*pleat+.065*sin(v*7.-u*4.+t));
  } else if(part==4 || part==5){
    bool large=part==5;
    float flap=sin(t-4.*u+side*.7);
    float lobe=.77+.22*cos(v*3.-1.)+.06*sin(6.*v+t*.67);
    float pleat=sin(v*13.+flap-u*4.);
    s=(large?.231:.55)+.029*v+u*lobe*(large?.41:.32)+flap*.033*u;
    w=(large?.11:.078)+u*(large?.115:.063)+
      (.016+(large?.114:.087)*sin(2.2*u))*v;
    w+=u*((large?.046:.033)*flap+.008*pleat)+.015*sin(6.*u+v+t*.4);
    w*=side;
    z=.024*pleat*u+.037*flap+.01;
  } else if(part==6){
    float radius=widthAt(s);
    w=radius*sin(1.57*v);
    z=1.2*radius*cos(1.57*v);
  } else if(part==7) {
    float f=.5+.5*v;
    s=.326+.53*u+.177*f*sin(PI*u*.82);
    w=sin(u*PI)*(.006+f*(.083+.026*sin(u*8.-t)));
    z=.18*(1.-u)+.093*f*sin(PI*u);
  } else if(part==8) {
    s=.122;
    w=.118*side;
  } else {
    float len=part==9 ? 1. : .62;
    s=.047+len*u*(.239*u-.085)-.004*v;
    w=side*(.073+len*u*(.164+.026*sin(t-4.*u)));
    w+=side*v*.0035*(1.-.75*u);
  }
  vec2 pos=along(s,w,fish);
  if(part==8) pos+=(uv*vec2(2.,1.)-vec2(1.,0.))*.026*length(spine(s,fish).zw);
  if(part==0) pos+=vec2(.042,-.06);
  point=vec3(pos,z);
  flash=gleamAt(s);
  gl_Position=vec4(pos/view,0.,1.);
}`

export const fragment = common + `
in vec2 uv;
in vec3 point;
in float flash;
flat in float id, side;
flat in int part;
out vec4 color;
const vec3 pearl=vec3(1.,.934,.768);

// Dappled patches run underneath both the raised scale edges and the gill plate.
vec3 pigment(vec2 p, float flank) {
  p.y*=.68;
  vec2 q=p+vec2(.085*noise(p*8.),.092*noise(p*11.+id));
  float ink=noise(q*5.75+id)+.29*noise(p*16.)+.12*noise(p*40.);
  float cloud=smoothstep(.77,.894,ink);
  float fleck=smoothstep(.94,1.02,ink);
  vec3 warm=tint(vec3(.81,.038,.003),vec3(.022,.245,.59),vec3(.79,.025,.19));
  vec3 cool=tint(vec3(.008,.24,.341),vec3(.32,.65,.78),vec3(.23,.037,.54));
  vec3 enamel=mix(warm,cool,id);
  vec3 white=mix(pearl,vec3(.76,.98,1.),id);
  float edge=smoothstep(.2,.98,abs(flank));
  vec3 base=mix(enamel,glow(id)*1.12,.33-.24*edge);
  base=mix(base,white,(.59+.16*id)*cloud);
  base=mix(base,metal(),fleck*.5);
  return mix(base,enamel,(.48-.14*id)*bell(p.x*4.));
}

vec4 body(float u, float v, vec3 n, vec3 light, float sparkle) {
  float f=abs(v);
  vec2 p=vec2(u*1.22,v*.234);
  float dapples=noise(point.xy*7.+time*.12);
  float skin=noise(p*120.);
  vec3 base=pigment(p,v);
  float gill=.219-.07*sq(f)+.022*cos(5.*v);
  float plate=u-gill;
  float scales=smoothstep(.002,.035,plate);
  // Rows alternate by half a scale. The back of each plate throws a curved
  // crescent of shadow and a hairline of reflected light on the next row.
  vec2 st=vec2(u*37.-2.6*f*f,v*8.6);
  float row=floor(st.y+.5);
  float y=st.y-row;
  float column=st.x+.5*mod(row,2.)+1.36*y*y;
  float x=fract(column);
  float seed=hash(vec2(floor(column),row));
  float width=min(.24,.1+.21*fwidth(st.x));
  float edge=bell((x-.87)/width)*.1/width*(1.-2.1*y*y);
  float shine=bell((x-.72)*4.)*(.25+.75*seed);
  float facet=.64+.28*x+.24*seed-.22*bell(x*5.)-.12*sq(y*2.);
  vec3 h=normalize(light+vec3(0,0,1));
  float spec=sat(dot(n,h));
  float diff=sat(dot(n,light));
  float glint=pow(spec,18.);
  float rim=pow(1.-abs(n.z),1.45);
  float luster=.22+.58*diff+.34*dapples+.16*skin;
  vec3 col=base*luster*mix(1.,facet,scales);
  vec3 gilt=mix(metal(),vec3(.69,1.,1.),id*.51);
  col+=gilt*(.17+.33*diff+1.4*glint)*scales*
       (.88*edge*(.28+seed)+.34*shine);
  col+=gilt*2.55*scales*shine*smoothstep(.82,.99,seed)*(.25+.75*sparkle);
  col+=pow(spec,9.)*mix(base,pearl,.5)*.31;
  col+=pearl*pow(spec,72.)*(.12+.31*skin+shine*scales);
  col+=rim*(.12*base+.28*gilt)+gilt*bell((f-.93)*36.)*.59;
  // Moving caustics and a near-field light from the floating pearl.
  float caustic=bell((dapples+.14*noise(point.xy*14.-time*.25)-.55)*21.);
  col+=caustic*(.17*base+.075*gilt)*diff;
  if(pearlPos.z>0.){
    vec3 d=vec3(pearlPos.xy,.29)-point;
    float falloff=.024/(.047+dot(d,d));
    col+=metal()*pearlPos.z*falloff*(.19+.76*sat(dot(n,normalize(d))));
  }
  col+=flash*gilt*(.17+.68*scales*(edge+shine)*(.4+seed));

  // Curved operculum, forehead, nostrils and lip.
  col*=1.-.45*bell(plate*86.);
  col+=gilt*(.61*bell((plate+.012)*213.)+.17*bell((plate+.028)*175.))*(.33+f);
  col+=pearl*.25*bell((plate+.048)*34.)*diff;
  float brow=length(vec2((u-.111)*11.,(f-.66)*3.2));
  col*=1.-.69*bell(brow*1.8);
  col+=gilt*.46*bell((brow-.65)*12.);
  float nostril=length(vec2((u-.062)*1.24,(f-.32)*.21));
  col*=1.-.7*bell(nostril*148.);
  col+=pearl*.24*bell((nostril-.008)*311.);
  col+=gilt*bell((u-.013-.02*f*f)*240.)*.6;
  col+=pearl*.52*bell((u-.037)*76.)*bell(v*2.7);
  col*=1.-.31*bell((u-.006)*240.);
  return vec4(col,1.);
}

vec4 silk(float u, float v, vec3 n, vec3 light, float sparkle) {
  bool tail=part==2 || part==3;
  bool dorsal=part==7;
  float width=tail ? 23. : dorsal ? 6. : 12.;
  float warp=v*width+.28*sin(6.*v-3.*u+time*1.8)+.1*sin(v*26.+u*11.);
  float seed=hash(vec2(floor(warp),id));
  float rib=fract(warp);
  // Widen subpixel rays while preserving their integrated brightness.
  float size=fwidth(warp);
  float blur=min(.29,.077+size*.36);
  float ridge=bell((rib-.5)/blur)*.077/blur;
  float hair=mix(pow(.5+.5*cos(warp*PI*6.),4.),.273,smoothstep(.08,.32,size));
  float folds=sin(11.*v-5.*u+time*2.1);
  float fresnel=1.-abs(n.z);
  float softness=sat(dot(n,light));
  float streak=pow(sat(dot(n,normalize(light+vec3(0,0,1)))),15.);
  vec3 base=glow(id);
  vec3 hem=mix(metal(),vec3(.54,1.,1.),id*.39);
  float scallop=1.-.06*seed-.048*sq(2.*rib-1.);
  float edge=bell((u-scallop)*86.);
  float lit=.46+.48*softness+.35*fresnel+.2*folds;
  vec3 col=base*(.67+.19*seed+.15*folds+.27*u)*lit;
  col+=mix(base,pearl,.5)*(.19*hair+.54*streak);
  col+=hem*(.26+.87*seed+sparkle*.89)*ridge;
  col+=hem*(.14+.37*seed)*edge;
  if(dorsal) col*=.7;
  col+=hem*bell((abs(v)-.985)*51.)*1.07;
  col+=flash*hem*(.26+1.8*ridge+.37*hair);
  float opacity=.57+.39*ridge+.13*hair+.21*fresnel-.29*u*u;
  opacity*=1.-smoothstep(scallop-.026,scallop+.015,u);
  if(part==2) opacity*=.46;
  if(dorsal) opacity*=.78*smoothstep(0.,.15,u)*(1.-smoothstep(.72,1.,u));
  if(!tail) opacity*=smoothstep(0.,.18,u);
  return vec4(col,sat(opacity));
}

void main(){
  float u=uv.x, v=uv.y;
  vec3 gold=metal();
  if(part==0){
    float aura=bell(v*1.9)*smoothstep(0.,.14,u)*(1.-smoothstep(.56,1.,u));
    color=vec4(.23*glow(id)*(.34+abs(v)),.77*aura);
    return;
  }
  if(part==1){
    float phase=5.*u-time*.4+id;
    float strand=10.*v+.74*sin(6.*v+phase)+1.33*sin(phase*1.83+v*3.);
    float opacity=smoothstep(.0,.29,u)*(1.-smoothstep(.4,1.,u))*(1.-v*v);
    float a=hash(vec2(floor(strand),id));
    float thread=bell((fract(strand)-.5)*11.);
    color=vec4(mix(glow(id),gold,a),opacity*(.064+1.13*a*thread));
    return;
  }
  if(part==8){
    vec2 p=uv*vec2(2.,1.)-vec2(1.,0.);
    float r=length(p);
    vec3 col=vec3(.008,.009,.017)+gold*.17*bell((r-.83)*31.);
    col+=gold*bell((r-.59)*9.)*(.87-.84*p.y);
    col+=vec3(.22,.35,.4)*bell(length(p-vec2(-.11,.19))*4.);
    col+=vec3(1.8)*bell(length(p-vec2(-.21,.26))*9.);
    col+=pearl*bell(length(p-vec2(.28,-.1))*18.);
    color=vec4(col,1.-smoothstep(.84,.98,r));
    return;
  }
  if(part>=9){
    color=vec4(gold*1.25+.22*pearl,(1.-v*v)*(1.-.6*u));
    return;
  }
  vec3 n=normalize(cross(dFdx(point),dFdy(point)));
  vec3 light=normalize(vec3(-.53+.26*sin(time*.6),.63,.81));
  float sparkle=noise(point.xy*29.+time*.62);
  if(part==6) color=body(u,v,n,light,sparkle);
  else color=silk(u,v,n,light,sparkle);
}`
