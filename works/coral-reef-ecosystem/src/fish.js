import {gl,program,fullVertex,screen,mesh,target,bind,cameraGLSL,TAU} from './gl.js'
import {waterGLSL} from './tides.js'
import {sites} from './reef.js'

// 16 rows of 32 boids. Each row belongs to one of several currents around the reef.
const count=512
const behaviour=`
uniform highp usampler2D positions,velocities;
vec4 positionAt(ivec2 uv){return uintBitsToFloat(texelFetch(positions,uv,0));}
vec4 velocityAt(ivec2 uv){return uintBitsToFloat(texelFetch(velocities,uv,0));}
float hash(float x){return fract(sin(x*14.317+8.119)*7314.18);}
float sizeOf(int id){
  float s=hash(float(id)+42.);
  if(id<192)return .51+.43*s;
  if(id<320)return .44+.377*s;
  if(id<384)return .172+.201*s;
  if(id<448)return .43+.55*s;
  if(id<498)return .276+.33*s;
  if(id<506)return .64+.39*s;
  return 1.02+.42*s;
}
int species(int id){
  if(id<320)return 0;
  if(id<384)return 1;
  if(id<448)return 0;
  if(id<498)return (id%3==0)?2:1;
  if(id<506)return (id%2==0)?3:2;
  return (id==508||id==511)?2:4;
}
`
const simulation=cameraGLSL+behaviour+`
uniform float dt,reset;
uniform vec3 swimmer;
uniform vec4 predator,rocks[17];

layout(location=0) out uvec4 outP;
layout(location=1) out uvec4 outV;
ivec2 address(int id){return ivec2(id%32,id/32);}
vec3 route(int id,float t){
  float f=float(id);
  vec3 q=vec3(hash(f*3.12),hash(f*3.01+53.),hash(f*.7171+5.))-.5;
  float u=q.x;
  if(id<192){
    float a=t*.147+u*2.18;
    float r=1.-u*u*2.09;
    return vec3(7.55*sin(a),5.78+1.12*sin(a*2.61+.44)+q.y*2.17*r,-4.92+4.01*cos(a)+q.z*3.06*r);
  }
  if(id<320){
    float a=-t*.154+u*2.56-.55;
    return vec3(10.*sin(a),6.55+.97*sin(a*2.)+q.y*2.13,-13.+3.74*cos(a)+q.z*3.05);
  }
  if(id<384){
    float a=t*.291+u*2.7+float(id%2)*3.14159;
    return vec3(3.64*sin(a),2.95+.64*sin(a*3.)+q.y*1.62,.23+3.36*cos(a)+q.z*2.36);
  }
  if(id<448){
    float a=-t*.19+u*2.92-.39;
    return vec3(6.63*sin(a),7.99+.57*sin(2.*a)+q.y*1.46,2.7+3.46*cos(a)+q.z*2.44);
  }
  if(id<498){
    float a=t*.273+u*3.4+float(id%2)*3.14159;
    return vec3(3.48*sin(a),1.77+.59*sin(a*2.)+q.y*1.64,-1.56+3.24*cos(a)+q.z*2.73);
  }
  if(id<506){
    float a=-t*.19+float(id-498)*.795;
    return vec3(4.*sin(a),2.95+.76*cos(a*2.32)+q.y*1.41,-.63+3.5*cos(a)+q.z*2.8);
  }
  int k=id-506;
  float offset=k==0?-.567:k==1?-.22:k==2?.401:k==3?1.75:k==4?3.85:2.84;
  float a=t*.184+offset;
  float y=k==0?3.62:k==1?3.08:k==2?3.65:k==3?4.24:k==4?4.33:2.7;
  if(k==2){
    a=.569-t*.177;
    return vec3(4.24*sin(a),y+.28+.21*sin(t*.84),.72+3.07*cos(a));
  }
  return vec3(3.8*sin(a),y+.26*sin(t*.67+f),.45+3.86*cos(a)+q.z*.9);
}
void main(){
  ivec2 addr=ivec2(gl_FragCoord.xy);
  int id=addr.y*32+addr.x;
  vec3 center=route(id,time);
  vec3 drift=(route(id,time+.05)-center)*20.;
  float len=sizeOf(id);
  if(reset>.5){
    outP=floatBitsToUint(vec4(center,len));
    outV=floatBitsToUint(vec4(drift,0.));
    return;
  }
  vec3 p=positionAt(addr).xyz;
  vec4 vel=velocityAt(addr);
  vec3 v=vel.xyz;
  vec3 separation=vec3(0),align=vec3(0),cohesion=vec3(0);
  float sum=0.;
  for(int i=0;i<512;i++){
    vec4 other=positionAt(address(i));
    vec3 d=other.xyz-p;
    float d2=dot(d,d);
    if(d2>4.||i==id)continue;
    float dist=sqrt(d2+.00001);
    float comfort=.437*(len+other.w);
    separation-=d*(max(0.,comfort-dist)/(comfort*dist));
    if(species(i)==species(id)){
      float w=max(0.,1.-dist*.5);
      align+=(velocityAt(address(i)).xyz-v)*w;
      cohesion+=d*w;
      sum+=w;
    }
  }
  if(reset<-.5) {
    // Relax overlaps at the seeded guide points before drawing the first
    // frame. Keep the velocity tangent to the school and do not advance time.
    vec3 axis=p-swimmer;
    float gap=length(axis);
    vec3 clear=axis*(max(0.,2.05-gap)/max(gap,.001));
    p+=.29*len*separation+.61*clear;
    outP=floatBitsToUint(vec4(p,len));
    outV=floatBitsToUint(vel);
    return;
  }
  vec3 steer=(align*1.37+cohesion*.51)/max(sum,1.)+separation*3.74;
  vec3 flow=drift-v;
  steer+=flow*1.54+1.14*(center-p)/max(1.,length(center-p)*.45);
  steer+=vec3(.06,.157,.152)*sin(float(id)*4.83+time*1.67);
  // Soft ellipsoids expand for the larger fish. Predict the next point of contact.
  for(int i=0;i<17;i++){
    vec4 s=rocks[i];
    vec3 radii=vec3(s.z+.37,s.w+.84,s.z+.39);
    vec3 n=(p+v*.46-vec3(s.x,0.,s.y))/radii;
    float l=length(n);
    steer+=n*(max(0.,1.14-l)*9./max(l,.01));
  }
  steer.y+=max(0.,.96-p.y)*4.-max(0.,p.y-9.32)*5.;
  vec3 away=p+v*.23-swimmer;
  steer+=away*(max(0.,2.19-length(away))*4.89/max(.15,length(away)));
  vec3 off=p-eye;
  vec3 fromRay=off-predator.xyz*max(0.,dot(off,predator.xyz));
  float r=length(fromRay);
  float panic=predator.w*(1.-smoothstep(.02,2.23,r));
  steer+=panic*(fromRay+vec3(.08,.03,-.038))/max(.14,r)*15.;
  float alarm=max(vel.w*exp(-dt*1.94),min(1.,panic));
  v+=steer*dt;
  v*=min(1.,(1.78+alarm*2.37)/max(.01,length(v)));
  v.y=clamp(v.y,-.83-alarm,.83+alarm);
  outP=floatBitsToUint(vec4(p+v*dt,len));
  outV=floatBitsToUint(vec4(v,alarm));
}`

function anatomy(){
  const verts=[],index=[]
  // Longitudinal rings along a streamlined body.
  const stations=[
    [-.363,.025,.009],[-.279,.038,.017],[-.19,.085,.04],[-.115,.13,.064],
    [.015,.166,.084],[.136,.164,.086],[.235,.128,.074],[.31,.09,.054],
    [.364,.052,.035],[.418,.021,.023],[.442,.001,.001]
  ]
  const n=14
  for(let j=0;j<stations.length;j++){
    const [x,y,z]=stations[j]
    const prev=stations[Math.max(0,j-1)],next=stations[Math.min(stations.length-1,j+1)]
    for(let k=0;k<n;k++){
      const a=k*TAU/n,b=Math.sin(a),c=Math.cos(a)
      verts.push(x,b*y,c*z,(prev[1]-next[1])/(next[0]-prev[0]),b,c*1.4,0)
      if(j){
        const l=(j-1)*n+k,r=(j-1)*n+(k+1)%n
        index.push(l,r,l+n,r,r+n,l+n)
      }
    }
  }
  function fin(kind,points){
    const start=verts.length/7
    for(let j=0;j<points.length;j++){
      const [x,y,z=0]=points[j]
      verts.push(x,y,z,0,.18,1,kind)
      if(j>1) index.push(start,start+j-1,start+j)
    }
  }
  fin(1,[[-.299,0],[-.338,.041],[-.526,.151],[-.584,.162],[-.571,.139],[-.483,.049],[-.464,0],[-.483,-.049],[-.57,-.136],[-.584,-.162],[-.526,-.151],[-.338,-.041]])
  fin(2,[[.115,.12],[.124,.153],[.081,.211],[.048,.218],[-.016,.216],[-.082,.204],[-.174,.16],[-.246,.101],[-.294,.068],[-.18,.076],[-.06,.113]])
  fin(3,[[.048,-.1],[-.005,-.16],[-.106,-.19],[-.169,-.196],[-.212,-.171],[-.275,-.098],[-.298,-.062],[-.093,-.093]])
  // The dorsal streamer is a bent ribbon. Triangle fans fill in the trailing curve.
  const pennant=[[.026,.131,.117],[.04,.221,.099],[.022,.287,.072],[-.047,.344,.051],
    [-.156,.394,.031],[-.31,.423,.017],[-.48,.43,.008],[-.688,.404,.001]]
  pennant.forEach(([x,y,w],i)=>{
    const j=verts.length/7
    for(let side of [-.5,.5])verts.push(x+side*w,y+side*w*i*.47,0,0,.41,1,4)
    if(i)index.push(j-2,j-1,j,j,j-1,j+1)
  })
  for(let k of [-1,1])fin(5,[[.151,.004,.075*k],[.069,.011,.093*k],[-.057,-.051,.146*k],[-.023,-.068,.139*k],[.129,-.039,.079*k]])
  return {vao:mesh(verts,[3,3,1],index),length:index.length}
}

const fishVert=cameraGLSL+behaviour+`
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in float part;

out vec3 p,N,local;
flat out int kind,fin;
flat out float seed,side;
void main(){
  int id=gl_InstanceID;
  ivec2 uv=ivec2(id%32,id/32);
  vec4 state=positionAt(uv),v=velocityAt(uv);
  seed=hash(float(id)+2.15);
  kind=species(id); fin=int(part);
  if(fin==4&&kind!=4){gl_Position=vec4(0,0,5,1);return;}
  vec3 F=normalize(v.xyz+vec3(.0001,0,0)), Z=normalize(cross(F,vec3(0,1,0))),Y=cross(Z,F);
  float beat=time*(6.14+2.93*seed)+float(id)*3.4;
  float bank=sin(beat*.37)*(kind==0?.264:.118)+.23*v.y;
  Y=normalize(Y+Z*bank);Z=cross(F,Y);
  side=abs(dot(normalize(eye-state.xyz),Z));
  mat3 basis=mat3(F,Y,Z);
  float height=kind==0?.698:kind==1?.94:kind==4?1.31:1.18;
  local=pos;
  vec3 q=pos;
  if(fin==4){
    q.x+=.132*smoothstep(.31,.46,q.y);
    q.y+=(.018-.027*q.x)*sin(beat*.47+q.x*6.);
  }
  if(kind==0 && (fin==2||fin==3)){
    q.y*=.88;
    q.x-=.084*smoothstep(.13,.21,abs(pos.y));
  }
  if(kind==4 && fin==0){
    q.y+=.013*smoothstep(.298,.39,q.x);
    q.x+=.036*smoothstep(.31,.4,q.x);
  }
  if(fin==1&&kind!=0&&kind!=4){
    q.x+=.074*max(0.,(-pos.x-.32)*3.7);
    q.y*=.69;
  }
  if(fin==5)q.z+=pos.z*sin(beat*.72)*.19;
  if(kind==4&&fin!=4){
    q.x+=min(q.x,0.)*-.15;
    if(fin==1){q.y*=.74;q.x+=.073*max(0.,(-pos.x-.3)*4.);}
  }
  float flex=pow(max(0.,.21-q.x),2.)*(.283+.139*v.w);
  q.z+=flex*sin(beat+5.9*q.x)+.013*cos(beat);
  q.y*=height;
  vec3 n=normal;
  n.y/=height;
  if(fin!=0)n.z=sign(dot(eye-state.xyz,Z));
  n.x+=flex*1.5*cos(beat+q.x*5.9);
  N=basis*n;
  p=state.xyz+basis*q*state.w;
  gl_Position=project(p);
}`

const fishFrag=cameraGLSL+waterGLSL+`
in vec3 p,N,local;
flat in int kind,fin;
flat in float seed,side;
out vec4 frag;
float stripe(float d,float r){return 1.-smoothstep(r-.006,r+.006,abs(d));}
void main(){
  float x=local.x,y=local.y;
  vec3 n=normalize(N),V=normalize(eye-p);
  if(dot(n,V)<0.)n=-n;
  float glint=max(0.,dot(n,normalize(V+light)));
  float shine=pow(glint,33.)*2.1+pow(glint,9.)*.26;
  vec3 ink=vec3(.008,.012,.026),lemon=vec3(1.64,.822,.022),pearl=vec3(.97,1.13,1.03);
  float u=x-y*.24+2.37*y*y;
  float back=smoothstep(-.084,.092,y);
  vec3 c;
  if(kind==0){
    c=mix(vec3(.64,.839,.92),vec3(.002,.044,.18),back);
    c=mix(c,vec3(.14,.724,1.03),stripe(y-.021+x*x*.21,.014));
    c=mix(c,lemon,stripe(y-.073+x*x*.41,.015)*(1.-smoothstep(.24,.29,x)));
    if(fin>0)c=fin==1?mix(lemon,vec3(.19,.32,.36),seed*.56):vec3(.14,.34,.44);
  }else if(kind==1){
    c=mix(vec3(1.52,.51,.069),vec3(.85,.043,.024),back);
    c=mix(c,vec3(1.37,.073,.35),seed*.45);
    if(fin>0)c=mix(c,lemon,.68);
  }else if(kind==2){
    c=mix(vec3(.057,.414,1.51),vec3(.008,.047,.713),back);
    if(fin==1||x<-.29)c=lemon;
    else if(fin>0)c=fin==5?lemon:ink;
    else {
      float hook=length((local.xy-vec2(-.041,.026))*vec2(.49,1.));
      c=mix(c,ink,max(stripe(y-.093+.46*x*x,.021),stripe(hook-.064,.022)));
      c=mix(c,vec3(.036,.42,1.),stripe(y+.106-x*x,.011));
    }
  }else if(kind==3){
    c=mix(vec3(1.64,.53,.016),lemon,back);
    c+=.154*stripe(y-.014,.005);
    if(fin==5)c*=.65;
  }else{
    c=mix(pearl,lemon,smoothstep(.015,.078,-u));
    if(u<-.167)c=mix(lemon,pearl,smoothstep(.17,.255,-u));
    c=mix(c,ink,max(stripe(u-.276,.055),stripe(u-.033,.068)));
    if(fin==1)c=mix(ink,lemon,smoothstep(.42,.48,-x));
    if(fin==4)c=pearl*.93;
    if(fin==5)c=mix(lemon,pearl,.34);
  }
  if(fin==0){
    float gill=stripe(x-.18+y*y*1.64,.005)*stripe(y,.084);
    c*=1.-.39*gill;
    c=mix(c,ink,.87*stripe(y+.006-.014*cos(18.*x),.0034)*smoothstep(.369,.417,x));
    float d=length((local.xy-vec2(.273,.033))*vec2(1.,kind==0?.81:1.27));
    c=mix(c,vec3(1.12,.69,.23),1.-smoothstep(.03,.037,d));
    c=mix(c,ink,1.-smoothstep(.018,.028,d));
    c+=2.6*(1.-smoothstep(.005,.011,length(local.xy-vec2(.28,.04))));
    // Staggered scale highlights follow the curve of the flanks.
    vec2 scales=vec2((x-1.88*y*y)*44.,y*64.);
    scales.x+=.5*mod(floor(scales.y),2.);
    vec2 cell=fract(scales)-.5;
    float fleck=smoothstep(.32,.52,length(cell))*smoothstep(.1,.5,cell.x);
    float filterScale=1.-smoothstep(.007,.024,fwidth(x)+fwidth(y));
    c*=1.+(fleck-.17)*.47*filterScale;
    // Iridescent lateral line and a cooler shadow beneath each gill plate.
    float line=y+.033+.68*x*x;
    if(kind==0)c+=vec3(.06,.165,.19)*stripe(line,.006)*(1.-smoothstep(.25,.37,-x));
    c*=1.-.31*stripe(x-.159+1.94*y*y,.014)*stripe(y,.092);
    shine*=.81+fleck*.86;
  }else{
    vec2 pivot=fin==5?vec2(.148,.01):fin==1?vec2(-.302,0.):vec2(.107,0.);
    float angle=atan(y-pivot.y,x-pivot.x);
    float rays=cos(angle*54.)*(1.-smoothstep(.028,.079,fwidth(angle)));
    float edge=fin==1?smoothstep(.49,.59,-x):smoothstep(.146,.216,abs(y));
    c*=.68+.239*rays+.22*edge;
    if(fin!=4)c+=vec3(.069,.118,.125)*edge;
  }
  float l=clamp(dot(n,light),0.,1.);
  float ca=caustic(p);
  float glimmer=.61+.41*sin(time*3.+seed*91.);
  vec3 sun=mix(vec3(1.05,1.,.87),vec3(1.68,.95,.43),gold);
  vec3 lit=c*(vec3(.141,.203,.234)+sun*(.16+l)*(.46+.81*ca));
  lit+=sun*shine*glimmer*(kind==0?1.:.43);
  lit+=vec3(.064,.158,.226)*pow(1.-abs(dot(n,V)),4.);
  float facing=dot(V,light);
  lit*=mix(1.07,.22,smoothstep(.24,.8,-facing)*smoothstep(.01,.57,-V.y));
  lit+=vec3(.6,.86,.96)*shine*glimmer*.3;
  lit*=mix(1.,.23,smoothstep(.12,.65,-V.y));
  float bounce=1.-smoothstep(.061,.39,-V.y);
  float rim=pow(1.-clamp(dot(V,n),0.,1.),2.75);
  lit+=c*vec3(.47,.3,.25)*bounce*(.35+.68*ca);
  lit+=vec3(.41,.49,.51)*rim*(.41+bounce)*smoothstep(.11,.5,n.y);
  if(kind!=0)lit+=c*vec3(.113,.074,.039)*(.49+ca+.72*gold);
  if(kind==0){
    float flash=pow(max(0.,sin(seed*62.1+time*1.46)),6.);
    lit+=c*vec3(.44,.67,.71)*flash*(.32+bounce);
    lit*=.22+(.51+.46*seed)*smoothstep(.0,.82,side);
  }
  frag=vec4(lit,kind==0?.44:.62);
}`

export function shoals(){
  const {vao,length}=anatomy()
  const drawFish=program(fishVert,fishFrag,'fish')
  const step=program(fullVertex,simulation,'school update')
  // Integer attachments are core WebGL2. Bit reinterpretation preserves the full
  // floating-point values even without the optional float color buffer extension.
  const state=()=>target(32,16,false,[gl.RGBA32UI,gl.RGBA32UI],false)
  let a=state(),b=state()
  const rocks=sites.flat()
  return {
    advance({eye,time,predator,swimmer},dt,reset=false){
      gl.disable(gl.DEPTH_TEST)
      const passes=reset?[1,-1,-1,-1,-1]:[0]
      for(const phase of passes){
        bind(b)
        step({eye,time,swimmer,dt,reset:phase,rocks,predator},{positions:a.colors[0],velocities:a.colors[1]})
        screen()
        ;[a,b]=[b,a]
      }
    },
    draw(cam,tides){
      drawFish(cam,{positions:a.colors[0],velocities:a.colors[1],tides})
      gl.bindVertexArray(vao)
      gl.drawElementsInstanced(gl.TRIANGLES,length,gl.UNSIGNED_INT,0,count)
    }
  }
}
