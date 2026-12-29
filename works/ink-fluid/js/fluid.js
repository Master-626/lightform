// Velocities are in cells/second. A face-centered difference pair makes the
// pressure Laplacian exactly the composition of divergence and gradient.
const base=`
uniform sampler2D flow;
uniform vec2 cell;
uniform float dt;
vec2 velocity(vec2 p) {return texture(flow,p).xy;}
`;
const nib=`
uniform vec4 segment[12], tip[12];
uniform float count,aspect;
float dab(vec2 p,int i,out float width){
  vec2 axis=vec2(aspect,1.);
  vec2 delta=(segment[i].zw-segment[i].xy)*axis;
  vec2 q=(p-segment[i].xy)*axis;
  float along=clamp(dot(delta,q)/max(1e-9,dot(delta,delta)),0.,1.);
  width=mix(tip[i].x,tip[i].y,along);
  return length(q-delta*along)/max(.0001,width);
}
`;
const advect=base+nib+`
void main(){
  vec2 current=velocity(v);
  vec2 back=v-dt*cell*velocity(v-.5*dt*cell*current);
  vec2 u=velocity(back)*exp(-1.82*dt);
  for(int j=0;j<12;j++){
    if(float(j)>=count)break;
    float w;
    float d=dab(v,j,w);
    vec2 travel=(segment[j].zw-segment[j].xy)/cell;
    vec2 radial=(v-segment[j].zw)/cell;
    u+=exp(-.83*d*d)*(travel*7.7+radial*1.33)*tip[j].z;
  }
  color=vec4(clamp(u,vec2(-115),vec2(115)),0,1);
}`;
const curl=base+`
void main(){
  vec2 dx=velocity(v+vec2(cell.x,0))-velocity(v-vec2(cell.x,0));
  vec2 dy=velocity(v+vec2(0,cell.y))-velocity(v-vec2(0,cell.y));
  color=vec4(.5*(dx.y-dy.x),0,0,1);
}`;
const confine=base+`
uniform sampler2D spin;
float strength(vec2 p){return abs(texture(spin,p).x);}
void main(){
  vec2 x=vec2(cell.x,0),y=vec2(0,cell.y);
  vec2 rot=vec2(strength(v+y)-strength(v-y),strength(v-x)-strength(v+x));
  vec2 u=velocity(v)+dt*7.5*rot*texture(spin,v).r/(length(rot)+.0001);
  u*=step(v,1.-cell*.7);
  color=vec4(u,0,1);
}`;
const div=base+`
uniform sampler2D prior;
void main(){
  vec2 lo=vec2(velocity(v-vec2(cell.x,0)).x,velocity(v-vec2(0,cell.y)).y)*step(cell*.7,v);
  vec2 diff=velocity(v)-lo;
  color=vec4(texture(prior,v).x*.71,diff.x+diff.y,0,1);
}`;
const pressureBase=`
uniform sampler2D pressure;
float p(vec2 uv){return texture(pressure,uv).x;}
`;
const solve=pressureBase+`
uniform vec2 cell;
void main(){
  vec2 x=vec2(cell.x,0),y=vec2(0,cell.y);
  float d=texture(pressure,v).y;
  color=vec4(mix(p(v),(p(v+x)+p(v-x)+p(v+y)+p(v-y)-d)*.25,.76),d,0,1);
}`;
const project=base+pressureBase+`
void main(){
  vec2 gradient=vec2(p(v+vec2(cell.x,0)),p(v+vec2(0,cell.y)))-p(v);
  color=vec4(velocity(v)-gradient,0.,1.);
}`;
const disperse=base+nib+`
uniform sampler2D water,sediment,pulp;
uniform vec2 pixel;
uniform vec3 pigment;
uniform float dilution;
void main(){
  vec2 pos=v*vec2(aspect,1);
  vec4 grain=texture(pulp,pos*1.43)-.5;
  vec4 felt=texture(pulp,pos*3.24+grain.rg*.069)-.5;
  vec3 dry=texture(sediment,v).rgb;
  vec4 ink=texture(water,v);
  vec2 back=v-velocity(v)*cell*dt*(.44+.16*min(ink.a,1.));
  vec2 x=vec2(pixel.x,0), y=vec2(0,pixel.y);
  vec4 carried=texture(water,back);
  vec4 across=(texture(water,back+x)+texture(water,back-x))*.5;
  vec4 down=(texture(water,back+y)+texture(water,back-y))*.5;
  vec4 spread=mix(across,down,clamp(.5+.8*grain.g,.12,.88));
  float activeWater=min(1.,carried.a+spread.a);
  float speed=(.6+activeWater*9.)*(1.+grain.b*1.54);
  ink=mix(carried,spread,clamp(dt*speed,0.,.55));
  // A single continuous deposit even at the joins between pointer samples.
  float fresh=0.,load=0.;
  float wash=smoothstep(.0,.64,dilution);
  if(count>0.){
    vec2 fiber=grain.rg*.004+felt.gb*.003+grain.ba*.0015;
    for(int j=0;j<12;j++){
      if(float(j)>=count)break;
      float w;
      float d=dab(v+fiber*mix(.36,1.,wash),j,w);
      float bristle=.042*sin(68.*d+felt.b*3.)+grain.b*.12;
      float edge=1.-smoothstep(.66+bristle,1.05+bristle,d);
      float amount=edge*(.68+.27*cos(d*2.7))+exp(-d*d*1.7)*.22;
      // Channels run along the local contour of the nib. The tooth of the
      // sheet skips short sections of the outer hairs on a dry pass.
      if(wash<1.&&d<1.6){
        vec2 axis=vec2(aspect,1.);
        vec2 dir=(segment[j].zw-segment[j].xy)*axis;
        dir=length(dir)<.0001?vec2(.86,-.51):normalize(dir);
        vec2 offset=(v-segment[j].xy)*axis;
        float hair=dot(offset,vec2(-dir.y,dir.x))/max(w,.0001);
        float band=hair*min(48.,w/pixel.y*2.1)+1.4*grain.r;
        float hairs=.55*sin(band)+.45*sin(1.67*band+1.9+grain.g*3.);
        float pickup=hairs*.55+grain.b*1.4+felt.b*.74+grain.a*.47;
        float split=smoothstep(.23,.87,d);
        float bite=smoothstep(-.63,-.08,pickup+.46-split*.67);
        float rim=1.-smoothstep(.89,1.04,d-.13*pickup);
        float dryMark=rim*(.86-.24*d)*mix(1.,bite,.32+.68*split);
        amount=mix(dryMark,amount,wash);
      }
      fresh=max(fresh,amount*tip[j].w);
      load=max(load,exp(-d*d*.79)*tip[j].w);
    }
  }
  float pool=clamp(ink.a,0.,1.);
  float ratio=.009+.66*dilution+.121*wash;
  vec3 add=pigment*fresh*(1.24-dilution*.61)*(.97+grain.a*.25+felt.b*.31);
  dry+=add*(1.-ratio);
  ink.rgb+=add*ratio;
  ink.a=min(1.6,ink.a+load*(.38*wash+1.58*dilution));
  // Pigment settles faster at a receding wet front and in absorbent fibers.
  float edge=max(0.,spread.a-carried.a);
  float absorb=dt*(.44+1.07*(1.-pool)+7.*edge)*(1.+.87*grain.b+.31*felt.b);
  ink.a=max(0.,ink.a-dt*(.16+.15*ink.a+.08*grain.g));
  vec3 transfer=ink.rgb*clamp(ink.a<.0005?1.:absorb,0.,1.);
  color=vec4(min(vec3(7.),ink.rgb-transfer),ink.a);
  stain=vec4(min(vec3(8.),dry+transfer),1.);
}`;
const flatten=`uniform sampler2D a,b;
void main(){color=vec4((texture(a,v).rgb+texture(b,v).rgb)/8.,1.);}`;
const restore=`uniform sampler2D saved;
void main(){color=vec4(0);stain=texture(saved,v)*8.;}`;

export function solver(g){
  const velocityPass=g.pass(advect),omega=g.pass(curl),confinePass=g.pass(confine);
  const divergence=g.pass(div),iterate=g.pass(solve),subtract=g.pass(project);
  const inkPass=g.pass(disperse,2),save=g.pass(flatten),recover=g.pass(restore,2);
  return (aspect,pulp,low)=>{
    const h=Math.round(Math.min(low?118:184,414/aspect));
    const w=Math.round(h*aspect);
    const fine=low?3:4;
    const flow=g.pair(w,h,'rg'),spin=g.target(w,h,'r'),pressure=g.pair(w,h,'rg');
    const ink=g.pair(w*fine,h*fine,'ink','ink');
    const cell=[1/w,1/h],pixel=[cell[0]/fine,cell[1]/fine];
    const buffers=[flow,spin,pressure,ink];
    const segment=new Float32Array(48),tip=new Float32Array(48);
    let remain=0,hasInk=false;
    function step(dt,strokes,pigment,dilution){
      if(strokes.length){
        hasInk=true;
        remain=7.2;
      }
      if(remain<=0)return false;
      remain-=dt;
      for(let i=0;i<strokes.length;i++){
        segment.set(strokes[i].slice(0,4),i*4);
        tip.set(strokes[i].slice(4),i*4);
      }
      const brush={segment,tip,count:strokes.length,aspect,dt,cell};
      velocityPass(flow.dst,{...brush,flow:flow.src});flow.swap();
      omega(spin,{flow:flow.src,cell});
      confinePass(flow.dst,{flow:flow.src,cell,dt,spin});flow.swap();
      divergence(pressure.dst,{flow:flow.src,cell,prior:pressure.src});pressure.swap();
      for(let i=0;i<(low?9:15);i++){
        iterate(pressure.dst,{pressure:pressure.src,cell});pressure.swap();
      }
      subtract(flow.dst,{cell,flow:flow.src,pressure:pressure.src});flow.swap();
      inkPass(ink.dst,{...brush,pulp,pixel,flow:flow.src,pigment,dilution,...fields()});
      ink.swap();
      return true;
    }
    function fields(){return {water:ink.src.textures[0],sediment:ink.src.textures[1],hasInk:+hasInk};}
    function snapshot(){
      if(!hasInk)return null;
      const result=g.target(w*fine,h*fine,'rgba');
      save(result,{a:fields().water,b:fields().sediment});
      return result;
    }
    function reset(snapshot){
      flow.clear();pressure.clear();ink.clear();
      hasInk=!!snapshot;remain=0;
      if(hasInk)recover(ink.src,{saved:snapshot});
    }
    return {step,fields,snapshot,reset,wet:()=>remain>0,free:()=>buffers.forEach(b=>b.free())};
  };
}
