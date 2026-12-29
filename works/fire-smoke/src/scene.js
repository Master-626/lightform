export const common=`#version 300 es
precision highp float;
precision highp sampler2D;
precision highp sampler3D;
uniform vec3 eye, right, up, look;
uniform vec2 lens;
uniform float lift;
uniform sampler3D noiseTex;
float sat(float x){return clamp(x,0.,1.);}
vec4 noise4(vec3 p){
  vec3 f=fract(p);
  return textureLod(noiseTex,(floor(p)+f*f*(3.-2.*f)+.5)/64.,0.)-.5;
}
float noise1(vec3 p){return noise4(p).w;}
vec3 ray(vec2 uv){
  vec2 d=(2.*uv-1.-vec2(0.,lift))*lens;
  return normalize(look+right*d.x+up*d.y);
}
vec4 project(vec3 p){
  vec3 v=p-eye;
  float z=dot(look,v);
  return vec4(vec2(dot(v,right),dot(v,up))/lens+vec2(0.,lift*z),1.005*z-.201,z);
}
`;
export const plane=common+`
out vec2 uv;
void main(){
  uv=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
  gl_Position=vec4(2.*uv-1.,0.,1.);
}`;
const shadowMap=`
vec3 lamp=vec3(0,.87,0);
vec3 shadowPos(vec3 p){
  vec3 d=p-lamp;
  float len=length(d);
  return vec3(d.xz/(len-d.y+.001),len/14.);
}
`;
export const shadowVS=common+shadowMap+`
layout(location=0)in vec3 pos;
void main(){vec3 q=shadowPos(pos);gl_Position=vec4(q.xy,2.*q.z-1.,1.);}`;
export const shadowFS=common+`
out vec4 frag;
void main(){frag=vec4(gl_FragCoord.z);}`;
export const objectVS=common+`
layout(location=0)in vec3 pos;
layout(location=1)in vec3 normal;
layout(location=2)in vec4 attr;
layout(location=3)in vec3 color;
out vec3 P,N,C;
out vec2 U;
flat out vec2 mat;
void main(){P=pos;N=normal;U=attr.xy;mat=attr.zw;C=color;gl_Position=project(P);}`;
const outputs=`
layout(location=0)out vec4 ambient;
layout(location=1)out vec4 light;
const vec3 moonlight=vec3(.22,.62,1.);
// The gap in the canopy is above and to the right of the fire. Break up
// the shafts with two layers of branches at different distances.
vec3 air(vec3 rd){
  float align=sat(dot(rd,normalize(vec3(.37,.22,-1.))));
  float sky=pow(align,6.);
  float gap=pow(align,59.);
  vec2 slope=rd.xy/max(.42,-rd.z);
  float k=slope.x-.68*slope.y;
  float mask=.63*noise1(vec3(17.*k,2.1*rd.y,5.2))
             +.28*noise1(vec3(41.*k,3.4*rd.y,2.5))
             +.09*noise1(vec3(130.*k,rd.y,9.1));
  float shafts=exp(-26.*(k-.217)*(k-.217))*(.12+sky);
  float veil=.55+.68*noise1(rd*vec3(5.,11.,8.));
  return vec3(.009,.024,.046)*(.38+sky*(.72+veil))
       +vec3(.054,.13,.17)*shafts*max(0.,.44+2.3*mask)*(.48+veil)
       +vec3(.13,.215,.264)*gap*(.53+.81*veil);
}
`;
export const skyFS=common+outputs+`
uniform sampler2D forest;
in vec2 uv;
void main(){
  vec3 rd=ray(uv);
  vec3 c=texture(forest,vec2(uv.x,1.-uv.y)).rgb;
  ambient=vec4(air(rd)*.78+pow(c,vec3(2.2))*.66,25.);
  light=vec4(0.);
}`;
export const objectFS=common+outputs+shadowMap+`
uniform sampler2D shadows;
in vec3 P,N,C;
in vec2 U;
flat in vec2 mat;
float shadow(){
  vec3 q=shadowPos(P);
  if(length(q.xy)>1.)return 1.;
  float s=0.;
  vec2 cyc=vec2(.0024,0);
  for(int j=0;j<12;j++){
    float d=texture(shadows,.5+.5*q.xy+cyc*sqrt(float(j))).x;
    s+=smoothstep(-.002,.001,d-q.z+.002);
    cyc=mat2(-.737,.675,-.675,-.737)*cyc;
  }
  return s/12.;
}
vec2 cell(vec2 x){
  vec2 p=floor(x),f=fract(x),d=vec2(10.);
  for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){
    vec2 k=vec2(float(i),float(j));
    vec2 m=k+.5+noise4(vec3(p+k,16.)).xy*.91-f;
    float a=dot(m,m);
    d=vec2(min(d.x,a),min(d.y,max(d.x,a)));
  }
  return sqrt(d);
}
void main(){
  vec3 view=eye-P;
  float dist=length(view);view/=dist;
  vec3 n=normalize(N),face=normalize(cross(dFdx(P),dFdy(P)));
  float id=mat.x;
  int m=int(mat.y+.5);
  float radius=length(P.xz);
  vec3 albedo=C;
  float glow=0.;
  float spec=.12,relief=.44;
  vec4 large=noise4(P*5.);
  vec4 med=noise4(19.*P+large.xyz);
  vec4 grit=noise4(P*91.+med.xyz);
  vec4 sand=noise4(P*226.);
  float rough=large.w*.9+med.w*.74+grit.w*.54+sand.w*.39;
  float bump=0.;
  if(m==0){
    bump=med.a+.32*grit.a+.12*sand.a;
    albedo*=max(.05,.65+rough*.86);
    albedo=mix(albedo*.21,albedo,smoothstep(.71,1.52,radius+.23*large.r));
    albedo*=mix(vec3(1),vec3(.46,.83,.54),smoothstep(1.6,3.,radius+large.b));
    spec=.038+.16*smoothstep(.12,.53,med.x+.73*grit.z);
    glow=smoothstep(.04,.54,rough)*2.*(1.-smoothstep(.42,.83,radius));
  }
  if(m==1 || m==2){
    n=normalize(mix(n,face,m==1?.42:.64));
    bump=med.y+.41*grit.a+.17*sand.z;
    relief=.33;
    albedo*=max(.11,.89+.68*rough+.16*sin(82.*P.y+21.*large.w+8.*med.z));
    if(m==1){
      float stratum=abs(sin(dot(P,vec3(6.,38.,11.))+id+2.*large.x+.56*med.x));
      albedo*=vec3(1.+.14*cos(id),1.,1.+.24*sin(id))*(.72+.49*smoothstep(.78,.99,stratum));
      float flecks=smoothstep(.42,.67,sand.x+.58*grit.y);
      float moss=smoothstep(.65,1.02,large.x+.56*med.a+.44*grit.x+.24*n.y);
      albedo=mix(albedo,vec3(.085,.123,.052),moss*smoothstep(1.,1.7,radius));
      albedo*=.94+flecks*.84;
      spec=.16+.23*smoothstep(-.25,.22,rough)+flecks*.87;
      albedo*=.6+.4*smoothstep(-.01,.07,P.y);
    }else{
      // Fine cold ash floats above the incandescent coal underneath.
      float coal=smoothstep(-.39,.74,rough+cos(id)*.42+.34*grit.x+.23*sand.z);
      float ash=smoothstep(.12,.58,med.y+.83*grit.z+.53*sand.x+.13*n.y);
      float hot=coal*coal*(1.-.93*ash);
      glow=hot*(1.36+2.07*smoothstep(-.19,.38,grit.y+.63*med.x));
      albedo=albedo*.23+.19*ash;
      bump+=ash*.5;
      spec=.14;
    }
  }
  if(m==3 || m==4 || m==5){
    vec2 wood=vec2(U.x*19.,U.y*8.)+id;
    if(m==5)wood*=vec2(2.1,.65);
    vec2 q=wood+.84*large.xy+.42*med.xz+.19*grit.xy;
    vec2 cracks=cell(q);
    float seam=cracks.y-cracks.x;
    float grooves=noise1(vec3(wood*vec2(2.9,.88)+large.xy*2.+.46*med.xy,3.));
    float side=sin(wood.x*12.+grooves*3.);
    float flake=smoothstep(.015,.28,seam);
    bump=flake+.4*grooves+.22*grit.z+.16*sand.a;
    albedo*=max(.09,.42+.8*grooves+.75*rough+.2*side)*(.35+.65*flake);
    relief=.45;spec=.09;
    if(m==3){
      float burn=sat(1.3-1.52*radius+.38*rough);
      float ember=sin(id*2.2+U.y*9.)*.28+.77*burn+.58*large.z+.32*med.z;
      float split=1.-smoothstep(.012,.098,seam);
      float crack=split*(.43+.83*grit.y);
      float red=smoothstep(.32,1.09,ember+.28*grit.a+.2*sand.a);
      float crust=smoothstep(.19,.68,rough+.34*grooves+.23*sand.z)*burn;
      float cinders=smoothstep(.41,.68,grit.a+.73*sand.y+.34*grooves);
      glow=red*(crack*7.65+.073+.54*cinders)+.019*burn;
      albedo+=vec3(.29,.27,.24)*crust*(1.-split);
      spec+=crust*.48;
      float edge=pow(1.-sat(dot(n,view)),3.);
      glow+=edge*(.48+.44*rough)*smoothstep(-.3,.6,n.y);
    }else if(m==4){
      float r=length(U+.057*med.xz+.02*grit.xy);
      float rings=sin(63.*r+large.x*4.);
      float split=sin(6.*atan(U.y,U.x)+3.*med.w);
      albedo=C*max(.1,1.+.32*rings+rough)*mix(.18,1.,1.-smoothstep(.75,.95,r));
      bump=rings*.17+grit.a;
      glow=smoothstep(.75,.95,r)*smoothstep(.15,.73,large.y+.4*grit.w+.21*sin(id));
      albedo*=1.-.9*step(.91,split)*smoothstep(.34,.76,r);
    }
  }
  if(m==8 && med.w+.5*grit.x<-.36+.5*U.x)discard;
  if(m>=6){
    albedo*=.78+.57*med.a+.14*large.r;
    spec=m==6?.082:.013;relief=.06;
  }
  vec3 dp1=dFdx(P),dp2=dFdy(P),gx=cross(dp2,n),gy=cross(n,dp1);
  vec3 grad=sign(dot(dp1,gx))*(gx*dFdx(bump)+gy*dFdy(bump));
  n=normalize(n-relief*(grad/(length(gx)+length(gy)+1e-6)*3.2+grit.rgb+sand.zxy*.72));
  vec3 toLight=lamp-P;
  float d=length(toLight);vec3 L=toLight/d;
  float ndl=dot(n,L);
  float dif=max(0.,ndl*.81+.19);
  if(m==6){dif+=.76*max(0.,-ndl);albedo*=1.6;}
  if(m==7)dif+=.47*max(0.,-ndl);
  float occlusion=.13+.87*shadow();
  float glint=pow(max(0.,dot(n,normalize(view+L))),m==1?38.:22.);
  float attenuation=4.27/(.45+d*d+.045*d*d*d*d);
  vec3 fire=(vec3(1.,.293,.061)*albedo*(dif*occlusion+.049)
           +vec3(1.,.48,.17)*glint*spec*occlusion)*attenuation;
  // The bed of coals is a much lower, softer source than the flame.
  float hearth=1.-smoothstep(.77,1.4,radius);
  vec3 bed=vec3(-P.x,.105-P.y,-P.z);
  fire+=vec3(1.,.107,.018)*hearth*albedo*(.18+max(0.,dot(n,normalize(bed))))*1.8;
  vec3 moon=normalize(vec3(.48,.68,-.56));
  float rim=max(0.,dot(n,moon));
  float grazing=pow(1.-sat(dot(view,n)),3.);
  float exposure=smoothstep(-.48,.24,noise1(P*vec3(.62,.21,.62))+.14*n.y);
  vec3 sky=albedo*vec3(.059,.153,.235)*(.17+.81*rim);
  if(m==6)sky+=vec3(.012,.057,.063)*pow(rim,3.)*(.58+large.y);
  if(m==5 || m==7)sky+=vec3(.023,.066,.099)*pow(rim,3.)*max(.0,.84+rough);
  float silver=pow(sat(dot(n,normalize(view+moon))),27.);
  sky+=moonlight*(.27*grazing*rim*rim+.32*silver)*spec*(.15+exposure)*(.51+.49*smoothstep(.95,2.1,radius));
  // Low, patchy ground fog separates the pines into planes.
  float layer=exp(-2.1*abs(P.y-.63+.29*noise1(P*1.4)));
  float fog=1.-exp(-max(0.,dist-5.55)*(.081+layer*.132));
  vec3 ambientCol=mix(sky,air(-view)*(.87+.31*layer),fog);
  ambient=vec4(ambientCol,dist);
  // Keep incandescent material independent of instantaneous direct light.
  light=vec4(fire,glow)*(1.-fog);
}
`;
export const focusFS=common+outputs+`
in vec2 uv;
uniform sampler2D worldA,worldB;
uniform vec2 texel;
uniform float focus,coverage;
void main(){
  vec4 a=texture(worldA,uv);

  float blur=smoothstep(.5,6.,abs(a.w-focus))*.0043+max(focus-a.w-1.22,0.)*.006;
  vec2 shift=vec2(1.,0.);
  vec3 ca=vec3(0.);vec4 cb=vec4(0.);
  float sum=0.;
  for(int i=0;i<18;i++){
    shift=mat2(-.737,.675,-.675,-.737)*shift;
    vec2 off=uv+shift*(texel*(.55+.25/coverage)+vec2(blur*lens.y/lens.x,blur))*sqrt((float(i)+.5)/18.);
    vec4 test=texture(worldA,off);
    float weight=test.w<a.w-1.&&blur>.001?mix(.02,1.,smoothstep(1.,3.2,test.w-focus)):1.;
    sum+=weight;
    ca+=test.rgb*weight;cb+=texture(worldB,off)*weight;
  }
  // Measure nearby occlusion once, at scene build, in opposed pairs.
  // A flat sloped surface cancels out. Reject unrelated depth layers.
  float cavity=0.;
  if(abs(a.w-focus)<3.){
    vec2 radius=.065/(a.w*lens);
    for(int i=0;i<8;i++){
      shift=mat2(-.737,.675,-.675,-.737)*shift;
      vec2 offset=shift*radius*(.15+float(i)*.11);
      vec2 dz=a.w-vec2(texture(worldA,uv+offset).w,texture(worldA,uv-offset).w);
      vec2 weight=1.-smoothstep(vec2(.105),vec2(.36),abs(dz));
      cavity+=sat((dot(weight,dz)-.007)*14.);
    }
  }
  float contact=1.-.061*cavity;
  ambient=vec4(ca*(contact/sum),a.w);
  light=(cb/sum)*vec4(vec3(contact),1.);
}`;
