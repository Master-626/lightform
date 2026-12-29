import {common} from './scene.js';
export const march=common+`
in vec2 uv;
out vec4 frag;
uniform sampler2D base,lit,blackbody,spans;
uniform sampler3D plume;
uniform float wind, power, intensity, center, steps;
uniform vec2 driftA,driftC;
uniform vec3 driftB,driftD;
uniform vec3 box,warpLimit;
uniform float loopFade;
// Blend periodic turbulence coordinates ahead of the loop seam. Doing this
// before the march integrates a single plume and never doubles spark trails.
vec4 advect(vec3 p,vec3 velocity){
  vec4 a=noise4(p);
  if(loopFade<=0.)return a;
  float f=loopFade;
  return mix(a,noise4(p-4.*velocity),f)*inversesqrt(1.-2.*f*(1.-f));
}
vec3 fieldUV(vec3 p){return p/box+vec3(.5,0.,.5);}
float soot(vec3 p){return textureLod(plume,fieldUV(p),0.).g;}
void main(){
  vec3 rd=ray(uv);
  float depth=texture(base,uv).a;
  vec3 A=(vec3(-2.36,0.,-1.16)-eye)/rd, B=(vec3(2.36,4.1,1.16)-eye)/rd;
  vec3 near=min(A,B),far=max(A,B);
  float start=max(0.,max(max(near.x,near.y),near.z));
  float end=min(depth,min(min(far.x,far.y),far.z));
  vec3 color=vec3(0.);
  float trans=1.;
  vec2 refractUV=vec2(0.);
  if(start<end){
    float dt=max(.016,(end-start)/steps);
    // Distribute each 2x2 group across the four quarters of a step.
    // Shuffle their order so wispy smoke doesn't pick up diagonal bands.
    ivec2 pixel=ivec2(gl_FragCoord.xy);
    ivec2 tile=(pixel/2)%64;
    float shuffle=texelFetch(noiseTex,ivec3(tile,13),0).w*3.999;
    int index=2*(pixel.x&1)+((pixel.x^pixel.y)&1);
    int rank=index^int(shuffle);
    float offset=(fract(shuffle)-.5)*.32;
    float jitter=(float(rank)+.5+(rank<2?offset:-offset))*.25;
    float t=start+jitter*dt;
    for(int i=0;i<120;i++,t+=dt){
      if(t>=end||trans<.012)break;
      vec3 p=eye+t*rd;
      float h=p.y;
      vec3 cell=fieldUV(p);
      vec2 span=texelFetch(spans,ivec2(cell.xy*vec2(textureSize(spans,0))),0).rg;
      if(cell.z < 1.-span.x || cell.z > span.y)continue;
      vec3 stream=p-vec3(wind*h*.36,0.,0.);
      vec4 n=advect(stream*vec3(4.1,2.2,2.35)+vec3(3.,driftA),vec3(0.,-1.63*2.2,.41));
      vec4 m=advect(stream*vec3(9.6,4.15,3.8)+n.xyz*1.94+driftB,vec3(.32,-1.63*4.15-.83,.1));
      vec4 f=advect(stream*vec3(23.,9.6,6.4)+m.zxy*1.37+vec3(0.,driftC.x,0.),vec3(0.,-1.63*9.6,0.));
      vec4 fine=advect(stream*vec3(47.,18.,11.)+m.yxz+vec3(0.,driftC.y,0.),vec3(0.,-1.63*18.,0.));
      vec4 detail=n+.56*m+.30*f+.131*fine;
      vec3 delta=detail.xyz*vec3(.64,.46,.24)*min(1.31,h+.38);
      vec3 warped=p+clamp(delta,-warpLimit,warpLimit);
      vec2 fuel=textureLod(plume,fieldUV(warped),0.).rg;
      float fade=(1.-smoothstep(1.95,2.36,abs(p.x)))*(1.-smoothstep(3.55,4.1,h));
      float heat=max(0.,fuel.x*(.97+1.58*detail.w+.27*f.w)+.059*m.w)*fade;
      heat*=1.-smoothstep(1.92,2.39,h+.16*p.z);
      // Fold a finer layer through the rising curls. Erosion along the
      // crests makes room for shafts of transmitted light inside the plume.
      float smoke=0.;
      float lace=0.,wisp=0.;
      if(fuel.y>.008){
        vec4 swirl=advect(stream*vec3(10.8,7.9,5.6)+3.5*n.yzx+1.7*m.xyz+.68*f.zxy+vec3(0.,driftD.x,0.),vec3(0.,-12.6,0.));
        lace=n.w+.66*m.w+.84*swirl.w+.32*f.w+.172*fine.w;
        wisp=1.-smoothstep(.004,.158,abs(lace-.114));
        lace=clamp(lace,-.7,.72);
        smoke=max(0.,fuel.y*(.29+2.26*lace+1.56*wisp)-.036)*smoothstep(.41+.37*power,.98+.68*power,h);
      }
      smoke*=fade*(1.-smoothstep(.96,1.16,abs(p.z)));
      if(heat>.068){
        // Narrow reaction fronts fold around a brighter, slower core.
        // The coolest outer gas transmits the forest between tongues.
        float sheet=1.-smoothstep(.007,.117,abs(heat-.255));
        float hot=smoothstep(.235,1.,heat);
        float burn=smoothstep(.114,.242,heat);
        float temp=sat(.128+.713*hot+.311*sheet+.26*detail.y-.094*h);
        vec3 emission=textureLod(blackbody,vec2(temp,.5),0.).rgb;
        float density=burn*(.34+sheet*7.8+hot*4.53);
        float opacity=1.-exp(-dt*density);
        color+=trans*opacity*emission*(.59+13.7*temp*temp+1.13*sheet);
        trans*=1.-opacity*.73;
      }
      if(smoke>.006){
        vec3 toward=vec3(center,.85,0.)-warped;
        float distance=length(toward);
        float occl=soot(warped+.19*toward)+soot(warped+.39*toward)+soot(warped+.65*toward);
        vec3 scattered=vec3(1.09,.4,.126)*intensity*exp(-occl*.92*distance)/(.64+distance*distance*1.51);
        vec3 moon=vec3(.18,.14,-.15);
        float shade=3.14*soot(warped+moon)+1.71*soot(warped+2.*moon)+.47*smoke;
        scattered+=vec3(.197,.284,.38)*(.038+exp(-shade))*(.38+.32*lace+1.58*wisp)*mix(1.12,1.,sat(power));
        float block=1.-exp(-dt*smoke*3.76);
        color+=trans*block*scattered;
        trans*=1.-block;
      }
      refractUV+=dt*(smoke+max(0.,heat-.027))*f.xy;
    }
  }
  vec2 q=uv+refractUV*.038;
  vec4 lamp=texture(lit,q);
  vec4 surface=texture(base,q);
  vec3 p=eye+surface.a*ray(q);
  vec3 L=p-vec3(0.,.87,0.);
  float balance=2.*p.x/(.45+dot(L,L));
  vec3 bg=surface.rgb+lamp.rgb*intensity*clamp(1.+balance*center,.52,1.48);
  // Light scattered in the thin haze just outside the column. Stop at
  // foreground geometry so the air behind a log cannot wash out its face.
  vec3 source=vec3(center,.89,0.)-eye;
  float along=dot(rd,source);
  vec3 offset=source-rd*along;
  float haze=exp(-dot(offset,offset)*1.47)*smoothstep(-.72,.65,depth-along);
  bg+=vec3(.086,.018,.0032)*haze*intensity;
  if(lamp.a>.0001){
    float pockets=advect(p*4.7+vec3(driftD.yz,4.),vec3(.54,-.73,0.)).w;
    float burn=(.46+.68*power)*(.31+1.6*smoothstep(-.26,.25,pockets));
    float radiance=lamp.a*burn;
    bg+=radiance*vec3(1.,.04+.045*min(1.6,burn)+.059*smoothstep(.75,4.6,radiance),.0038);
  }
  // Dark smoke can have appreciable opacity with little emitted light.
  // Include it when filtering adjacent rays, leaving clear pixels crisp.
  frag=vec4(color+trans*bg,max(sat(color.r*3.),1.-trans));
}`;
export const resolve=common+`
in vec2 uv;
out vec4 frag;
uniform sampler2D src;
uniform vec2 texel;
void main(){
  // Resolve the interleaved rays before adding sparks and bloom.
  vec4 source=texture(src,uv);
  vec2 d=texel*.60;
  vec4 soft=texture(src,uv+d)+texture(src,uv-d);
  soft+=texture(src,uv+vec2(d.x,-d.y))+texture(src,uv-vec2(d.x,-d.y));
  frag=mix(source,.25*soft,smoothstep(.038,.73,source.a+soft.a));
}`;
export const sparkVS=common+`
uniform vec2 texel;
layout(location=0)in vec4 pos;
layout(location=1)in vec4 dir;
out vec2 local;
out float strength,dist;
void main(){
  vec2 c=vec2(gl_VertexID==0||gl_VertexID==3||gl_VertexID==5?-1.:1.,gl_VertexID==0||gl_VertexID==1||gl_VertexID==3?-1.:1.);
  vec2 d=normalize(vec2(dot(dir.xyz,right),dot(dir.xyz,up)));
  vec3 axis=right*d.x+up*d.y;
  float z=dot(pos.xyz-eye,look);
  float pixelSize=2.*z*lens.y*texel.y;
  // Convolve each spark with a pixel footprint on both axes. Preserve
  // integrated light even as the streak rotates across pixel boundaries.
  float coc=.012*max(0.,dot(-eye,look)-z-.36);
  float footprint=length(vec2(1.54*pixelSize,coc));
  float w=length(vec2(pos.w,footprint));
  float len=max(pos.w,length(vec2(dot(dir.xyz,right),dot(dir.xyz,up))));
  float h=length(vec2(len,footprint));
  vec3 p=pos.xyz+axis*c.y*h+(up*d.x-right*d.y)*c.x*w;
  gl_Position=project(p);local=c;strength=dir.w*pos.w*len/(w*h);dist=length(p-eye);
}`;
export const sparkFS=common+`
in vec2 local;
in float strength,dist;
out vec4 frag;
uniform sampler2D base;
uniform vec2 texel;
void main(){
  if(dist>texture(base,gl_FragCoord.xy*texel).a)discard;
  float r=dot(local,local);
  float a=pow(max(0.,1.-r),1.64);
  frag=vec4(vec3(1.,.134+.18*a+.098*local.y,.02*a)*a*strength*(1.+.47*local.y),0.);
}`;
export const down=common+`
uniform sampler2D src;
uniform vec2 texel;
uniform float first;
in vec2 uv;out vec4 frag;
void main(){
  vec3 c=vec3(0.);
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)
    c+=texture(src,uv+vec2(i,j)*texel*1.23).rgb;
  c/=9.;
  if(first>.5)c=max(c-.22,vec3(0.));
  frag=vec4(c,1.);
}`;
export const grade=common+`
in vec2 uv;
uniform sampler2D src,b0,b1,b2,b3,b4;
uniform float grainPhase;
out vec4 frag;
vec3 film(vec3 x){
  return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);
}
void main(){
  vec3 c=texture(src,uv).rgb;
  vec3 halo=texture(b0,uv).rgb*.041+texture(b1,uv).rgb*.044+texture(b2,uv).rgb*.056+texture(b3,uv).rgb*.093+texture(b4,uv).rgb*.191;
  c+=halo*vec3(.89,.51,.29);
  vec2 p=(uv-.5)*1.5;
  c*=1.04-.48*dot(p,p);
  vec3 outCol=pow(film(c),vec3(.45455));
  // Decorrelation avoids stationary diagonal patterns in the shadows.
  vec3 seed=fract(vec3(gl_FragCoord.xyx)*vec3(.1031,.103,.0973)+grainPhase);
  seed+=dot(seed,seed.yxz+33.33);
  float grain=fract((seed.x+seed.y)*seed.z)-.5;
  frag=vec4(outCol+vec3(.009,.013,.02)+grain*.018,1.);
}`;
