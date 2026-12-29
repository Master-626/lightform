import {random,clamp} from './brushwork.js';

// A tile of independent, periodic multi-scale fields, cheap to sample even on
// a phone. A second plate includes the long strands of the paper pulp.
export function materials(g,seed){
  const r=random(seed),s=512;
  const bytes=new Uint8Array(s*s*4);
  function field(c,scales) {
    const z=new Float32Array(s*s);
    for(const [n,amp] of scales) {
      const grid=Float32Array.from({length:n*n},()=>r(-1,1));
      for(let y=0;y<s;y++){
        const j=y*n/s|0, b=j*n, t=((j+1)%n)*n;
        let v=y*n/s-j; v=v*v*(3-2*v);
        for(let x=0;x<s;x++){
          const l=x*n/s|0,k=(l+1)%n;
          let u=x*n/s-l; u=u*u*(3-2*u);
          z[y*s+x]+=amp*((1-v)*(grid[b+l]*(1-u)+grid[b+k]*u)+v*(grid[t+l]*(1-u)+grid[t+k]*u));
        }
      }
    }
    for(let i=0;i<z.length;i++) bytes[i*4+c]=clamp(127+z[i],0,255);
  }
  field(0,[[5,78],[11,48],[21,32],[51,16],[114,9],[225,7],[512,4]]);
  field(1,[[8,64],[17,45],[33,35],[65,19],[133,12],[256,6],[512,4]]);
  field(2,[[27,60],[48,45],[86,34],[192,24],[402,20],[512,13]]);
  field(3,[[512,126]]);
  const noise=g.texture(s,s,'rgba',bytes,true);
  const cv=document.createElement('canvas');
  cv.width=cv.height=768;
  const c=cv.getContext('2d',{willReadFrequently:true});
  c.fillStyle='#808080';c.fillRect(0,0,768,768);
  for(let i=0;i<46500;i++){
    const x=r(0,768),y=r(0,768),a=r(0,6.28),w=r(1,i%21?14:52);
    const dx=Math.cos(a)*w,dy=Math.sin(a)*w*.71;
    c.lineWidth=r(.21,1.24);
    c.strokeStyle=i%2?'#fdf8df':'#433122';
    c.globalAlpha=r(.06,.57);
    c.beginPath();
    c.moveTo(x,y);
    c.quadraticCurveTo(x+dx*.51+r(-2,2),y+dy*.51+r(-2,2),x+dx,y+dy);
    c.stroke();
  }
  return {noise,fiber:g.texture(768,768,'rgba',cv,true)};
}
export const common=`
uniform sampler2D noiseMap;
uniform float aspect;
vec4 n(vec2 p){return texture(noiseMap,p)-0.5;}
float gray(vec3 c){return dot(c,vec3(0.235,0.68,0.085));}
`;

// Press the artwork into the sheet once. Colored, mountain and sky regions
// have different scale lengths and granulation strengths.
export const printShader=common+`
uniform sampler2D art;
uniform vec3 sun;
uniform float peaks,pond,grove;
void main(){
  vec2 scale=vec2(aspect,1);
  vec2 p=v*scale;
  vec4 a=n(p*.96+0.38);
  vec4 b=n(p*3.2+a.rg*.13);
  vec4 d=n(p*1.9);
  vec4 e=n(p*1.18+0.09);
  vec2 run=(a.rg*.016+b.rg*.008+e.bg*.003+d.ba*.002)*mix(.38,1.,peaks);
  vec3 orig=texture(art,v).rgb;
  float red=smoothstep(.03,.22,orig.r-orig.g);
  float river=peaks*smoothstep(.637,.69,v.y);
  float distanceToSun=length((v-sun.xy)*scale);
  float disk=(1.-smoothstep(sun.z,sun.z+.035,distanceToSun))*step(.001,sun.z);
  float factor=mix(1.,.45,disk);
  vec2 m=run*factor*(1.-.92*river);
  vec2 uv=v+m/scale;
  vec3 paint=texture(art,uv).rgb;
  vec3 bleed=texture(art,uv+(.36*run+a.ba*.003)*factor/scale).rgb;
  vec3 soft=texture(art,uv-(.4*run+d.ba*.002)*factor/scale).rgb;
  paint=mix(paint,(bleed+soft)*.5,.27);
  float val=gray(paint);
  // Angular rock grain, a darker dried perimeter and translucent scumbling.
  vec2 crag=p*vec2(2.55,.82)+b.rr*.035;
  crag.x-=.32*crag.y;
  float wash=n(crag).b*.36+n(crag*2.73).b*.18+b.b*.16+a.b*.21+e.a*.12;
  float grain=wash+(.5-abs(b.r*2.))*.09;
  float ink=clamp(1.-val,0.,1.);
  float local=smoothstep(0.,.42,ink)*smoothstep(0.,.47,val);
  paint+=grain*local*(.67-.44*red);
  paint-=abs(paint-(bleed+soft)*.5)*(.23+.25*a.r);
  paint+=.062*vec3(b.b+a.r)*red;
  if(sun.z>0.){
    float warmth=exp(-distanceToSun*distanceToSun*7.6)*smoothstep(.34,.94,val);
    paint+=vec3(.087,-.006,-.064)*warmth;
    // Dry pigment accumulates at the top. A veil of broken cloud grazes the foot.
    float cloud=n(p*vec2(.92,9.4)+a.rg*.052).g+.52*n(p*vec2(.9,29.)).r;
    float veil=smoothstep(-.08,.43,cloud)*smoothstep(-.013,.08,v.y-sun.y);
    paint=mix(paint,vec3(1.,.93,.79),disk*veil*.37);
    paint+=disk*vec3(.05,.10,.06)*(b.g+e.b);
    // Cut short glazes into the lit faces of the crags. Compare two
    // distances toward the light so the highlights follow the rock washes.
    if(peaks>.5 && v.y<.647){
      vec2 light=(sun.xy-v)*(.047/max(distanceToSun,.12));
      vec3 lit=texture(art,uv+light).rgb;
      vec3 nearLit=texture(art,uv+.27*light).rgb;
      float face=max(0.,gray(mix(lit,nearLit,.55))-val-.045);
      face*=smoothstep(.08,.43,val)*(1.-red)*(1.-smoothstep(.52,.647,v.y));
      paint+=vec3(.31,.142,.049)*face*(.89+.48*b.b);
      float sky=smoothstep(.92,.997,val)*(1.-smoothstep(.12,.43,v.y));
      float streak=n(p*vec2(.67,4.05)+.051*a.rg).g+.29*cloud;
      paint-=vec3(.074,.036,.008)*sky*(.72+streak)*(1.-.9*warmth);
      paint+=vec3(.022,.003,-.051)*sky*smoothstep(-.02,.33,streak);
    }
  }
  if(pond>.5){
    vec2 pool=p+vec2(.16*b.g,.17*a.r);
    float drift=n(pool*.68).r+n(pool*1.42).g*.6+.3*a.b;
    paint-=vec3(.133,.047,.035)*smoothstep(.62,1.,val)*(.52+drift);
  }
  if(grove>.5){
    float haze=smoothstep(-.21,.4,n(p*vec2(.55,2.4)+.09*b.gr).r);
    paint=mix(paint,vec3(.998,1.,.988),haze*.47*(1.-red));
  }
  // Interrupted mirror on the water. Sparse strokes are retained on top.
  if(peaks>.5 && v.y>.647){
    float depth=v.y-.647;
    vec4 wave=n(p*vec2(1.13,19.));
    vec4 ripple=n(p*vec2(.58,8.)+wave.rb*.031);
    float shore=(1.-smoothstep(.012,.046,depth))*smoothstep(0.,.005,depth);
    vec2 skip=vec2(.05*wave.r+.024*ripple.g,.013*wave.b);
    paint=mix(paint,texture(art,uv+skip/scale).rgb,.53*shore);
    vec2 ref=vec2(v.x+(ripple.r*.078+wave.g*.032)/aspect,.65-depth*1.07+wave.r*.041+ripple.b*.034);
    vec3 mirror=texture(art,ref).rgb;
    // Suppress a second disk below the glints.
    mirror=mix(mirror,vec3(.99,.977,.927),smoothstep(.062,.23,mirror.r-mirror.g));
    float value=clamp(.72-depth*1.59+ripple.g*.41+wave.b*.41,0.,.85);
    value*=smoothstep(.646,.673,v.y)*(1.-smoothstep(.968,1.,v.y)*.42);
    paint*=mix(vec3(1),mirror,value);
    paint-=vec3(.121,.068,.029)*smoothstep(0.,.15,depth)*(.74+a.g+wave.r);
    float gleam=(v.x-sun.x)*aspect+.03*ripple.r+.008*wave.g;
    float light=exp(-gleam*gleam*147.)*(1.-smoothstep(.04,.33,depth));
    paint+=vec3(.127,-.036,-.137)*light*(.64+wave.r);
    float broken=smoothstep(.11,.41,wave.g+.62*ripple.r);
    paint+=vec3(.13,.088,.027)*broken*light;
  }
  color=vec4(clamp(paint,0.,1.),1.);
}
`;

export const composeShader=common+`
uniform sampler2D print,detail,fiber,water,sediment;
uniform float clock,peaks,pond,grove,hasInk,progress,swell;
uniform vec3 touch;
uniform vec4 fish[3];
uniform sampler2D score;
vec3 exposeInk(vec3 paint,float delta,vec2 fiber){
  float age=delta+.009*fiber.x;
  float reveal=smoothstep(-.01,.029,age);
  float rim=exp(-abs(age-.018)*38.);
  return mix(vec3(1.),paint-(1.-paint)*rim*(.36+fiber.y),reveal);
}
uniform vec2 frame;
void main(){
  vec2 uv=vec2(v.x,1.-v.y);
  vec2 scale=vec2(aspect,1);
  vec2 p=uv*scale;
  vec4 g=n(p*1.63);
  vec4 grit=n(p*2.15+vec2(.5,.7));
  vec4 f=n(p*.77+g.rr*.052);
  vec2 u=uv;
  float lake=peaks*smoothstep(.652,.728,uv.y);
  vec4 wave=vec4(0);
  if(lake>0.){
    vec2 flow=n(p*vec2(.68,2.8)+vec2(.021,-.009)*clock+f.rg*.14).rg;
    wave=n(p*vec2(.82,11.)+vec2(clock*.023,-clock*.078)+flow*.16);
    u+=vec2(.011,.0027)*(wave.rg+flow.gr*.68)*lake/scale;
  }
  // Only shift the pond wash. The user's own ink stays on the paper.
  float glint=0.;
  if(pond>.5 && swell>0.){
    vec2 shift=.004*n(p*1.4+vec2(clock*.058,clock*.021)+f.rg*.25).rg;
    for(int i=0;i<3;i++){
      vec2 d=(uv-fish[i].xy)*scale;
      float r=length(d)/fish[i].z;
      shift+=d*(1.-smoothstep(.12,.235,r))*.052*sin(32.*r-clock*1.95+float(i));
    }
    if(touch.z>0.){
      vec2 d=(uv-touch.xy)*scale;
      float radius=length(d);
      float front=radius-.16*(1.-touch.z);
      float phase=front*367.+g.g*1.3;
      float amp=smoothstep(0.,.025,radius)*smoothstep(-.054,-.011,front)
               *(1.-smoothstep(.0,.012,front))*touch.z;
      shift+=d*(.0024/max(radius,.001))*sin(phase)*amp;
      glint=.099*amp*cos(phase)*(.91+f.g);
    }
    u+=shift*smoothstep(0.,1.,swell)/scale;
  }
  vec3 image=texture(print,u).rgb+glint;
  if(peaks>.5){
    image+=lake*(wave.r*.059+wave.g*.036)*vec3(.96,.88,.76);
    vec2 mist=p*vec2(.66,3.94)+vec2(clock*.011,0)+f.rg*.084;
    float fog=n(mist).r*.74+n(mist*1.54+vec2(.1+clock*.003,.2)).g*.47;
    fog=smoothstep(-.14,.47,fog)*smoothstep(.232,.658,uv.y)*(1.-smoothstep(.548,.659,uv.y));
    float rock=smoothstep(.064,.61,gray(image));
    image=mix(image,vec3(1),fog*rock*.91);
  }
  vec2 q=vec2((uv.x-.5)*frame.x+900.,uv.y*1000.);
  float t=clock;
  vec2 duv=(g.rg*.00165+f.ba*.00068+grit.ba*.00039)/scale;
  vec2 move=vec2(0);
  if(peaks>.5 && q.x>710.){
    if(q.y<450.)move=vec2(53.*sin(t*.064),5.*sin(t*.32+q.x*.03));
    if(q.y>630.)move=vec2(26.*sin(t*.051),1.3*sin(t*.83));
  }
  vec2 pos=uv+duv-move/vec2(frame.x,1000.);
  // A rotated four-tap resolve on premultiplied ink keeps fine edges
  // velvety, even over reserved white paper.
  vec2 pixel=1./vec2(textureSize(print,0));
  vec2 dx=pixel*vec2(.39,.17),dy=pixel*vec2(-.17,.39);
  vec4 top=(texture(detail,pos+dx)+texture(detail,pos-dx)
           +texture(detail,pos+dy)+texture(detail,pos-dy))*.25;
  if(peaks>.5 && q.x>710. && pos.y>.74 && pos.y<.831){
    float depth=pos.y-.74;
    vec2 ref=vec2(pos.x+(.044*wave.g+.027*wave.r)/aspect,.74-depth*.85+wave.b*.014);
    vec4 shadow=texture(detail,ref);
    shadow*=clamp(.56+wave.r*.85-depth*5.,0.,.68)*(1.-smoothstep(.046,.088,depth));
    top+=shadow*(1.-top.a);
  }
  top.rgb/=max(.0001,top.a);
  if(progress<1.){
    vec2 front=(.069*f.rg+.047*g.rg+.012*grit.rb)/scale;
    // Narrow the wetting front between adjacent fins on tall sheets.
    vec4 map=texture(score,uv+front*mix(1.,.39,pond));
    vec2 age=progress-map.rb-map.ga/255.+.019*g.bb;
    image=exposeInk(image,age.x,grit.ba);
    top.rgb=exposeInk(top.rgb,age.y,grit.gb);
    top.a*=smoothstep(-.009,.008,age.y);
  }
  if(peaks>.5 && q.x<705.){
    float worn=smoothstep(825.,980.,q.y+f.b*129.+grit.b*65.+g.g*83.);
    top.a*=1.-.98*worn;
    top.rgb+=worn*vec3(.21,.26,.28);
    float mist=1.-smoothstep(.38,.72,uv.y);
    top.rgb=mix(top.rgb,vec3(.53,.62,.65),(.105+.12*f.g)*mist);
  }
  if(grove>.5 || pond>.5){
    float dry=grit.b*.122+f.r*.069+g.a*.038+g.g*.056;
    top.rgb+=dry*vec3(1.,.94,.89);
    top.a*=1.-.17*smoothstep(.21,.48,g.b+grit.g*.63);
  }
  image=mix(image,top.rgb,top.a);
  if(hasInk>.5){
    vec2 b=uv+(f.rg*.0032+g.ba*.002+grit.gb*.0013)/scale;
    vec4 wet=texture(water,b);
    vec3 density=texture(sediment,b).rgb+wet.rgb;
    image*=exp(-density);
  }
  // Subtractive paper white and ink black, with a soft response in shadows.
  float ink=clamp(1.-gray(image),0.,1.);
  float grain=(g.a*.061+grit.a*.047+g.b*.072+grit.g*.043);
  image-=(1.-image)*grain*(1.5-ink);
  image=clamp(image,.0,1.);
  vec3 base=vec3(.987,.969,.918)+vec3(.038,.042,.047)*(f.r+g.r*.38+grit.b*.21);
  vec3 fil=texture(fiber,p*1.64).rgb-.5;
  vec3 pulp=texture(fiber,vec2(p.y,-p.x)*.91+f.rg*.006).rgb-.5;
  base+=fil*.149+pulp*.076;
  base+=vec3(.011,.008,.005)*(g.b+grit.r);
  float vignette=dot(uv-.5,uv-.5);
  base-=vec3(.092,.10,.118)*vignette;
  vec3 reflectance=pow(image,vec3(2.2))*pow(base,vec3(2.2));
  reflectance+=vec3(.0015,.0023,.0035)*ink;
  vec3 srgb=pow(reflectance,vec3(1./2.2));
  srgb+=(g.a+grit.a)*.018+fil*.034;
  color=vec4(srgb,1.);
}
`;
