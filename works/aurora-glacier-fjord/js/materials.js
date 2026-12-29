const Materials = (() => {
  const surfaceVS=`
  layout(location=0) in vec3 position;
  layout(location=1) in vec3 normal;
  layout(location=2) in vec3 info;
  out vec3 world, norm, surface;
  out vec3 local;
  void main() {
    vec3 p=position;
    if(info.z>0.) {
      float speed=1./(1.+info.y*.28);
      float a=info.z*3.1;
      p.x+=speed*(.42*sin(a+uTime*.135)+.92*sin(a*.36+uTime*.045));
      p.z+=.6*speed*cos(a*.61+uTime*.128);
      p.y+=min(info.y*.1,.042)*sin(a+uTime*.95);
    }
    world=p;
    local=position+info.z;
    norm=normal;
    surface=info;
    p.y*=mirror;
    gl_Position=project(p-eye);
  }`;

  const surfaceFS=`
  in vec3 world, norm, surface, local;
  float sat(float x){return clamp(x,0.,1.);}
  void main(){
    if(world.y<0.)discard;
    vec3 delta=world-vec3(eye.x,mirror*eye.y,eye.z);
    float dist=length(delta);
    vec3 v=-delta/dist;
    vec3 n=norm*inversesqrt(max(dot(norm,norm),.00001));
    float ao=surface.x;
    float day=climate.x,storm=climate.y;
    vec3 lamp=normalize(vec3(.88,.35,.29));
    vec3 shade=mix(vec3(.015,.037,.079),vec3(.083,.121,.196),day);
    vec3 lit=mix(vec3(.21,.35,.52),vec3(1.1,.52,.31),day);
    vec3 col;
    float elevation=world.y;
    vec3 glow=mix(vec3(.003,.036,.039),vec3(.048,.009,.066),storm)*(1.-day);
    if(surface.y==0.) {
      // Angular strata and wind-loaded snow, with rock outcrops on steep slopes.
      vec2 uv=vec2(local.x+local.z*.638,local.y-local.z*.327);
      float base=fbm(uv*vec2(.43,.26));
      float crag=fbm(uv*vec2(1.26,.59)+base);
      float grit=fbm(uv*vec2(2.6,4.83)+vec2(12.,base));
      float streak=fbm(uv*vec2(.39,1.35)+crag*.35);
      float height=elevation/(.2*length(world.xz)+4.);
      float slope=n.y+.65*(crag-.5)+.53*(base-.51)+.52*(grit-.5)+.27*(streak-.5);
      float drift=height*.24+.10*smoothstep(100.,250.,dist);
      float snow=smoothstep(.726,.848,slope+drift)*smoothstep(-.03,.21,height+.26*(crag-.56));
      float rough=.70*grit+.3*streak;
      float sunlit=smoothstep(-.16,1.,dot(lamp,n)+.72*(rough-.5));
      float occlusion=ao*(.69+.74*(base-.46)+.32*rough);
      vec3 rock=vec3(.006,.011,.021)*(.30+.68*rough)*(1.0+.84*day);
      rock+=lit*sunlit*sunlit*(.017+.028*rough)*(.7+.9*day);
      vec3 snowLight=shade*(.51+.73*max(0.,n.y)) + lit*sunlit*(.39+.68*rough)+glow*max(.0,n.y);
      col=mix(rock,snowLight,snow)*occlusion;
      col+=vec3(.002,.008,.016)*pow(1.-sat(dot(v,n)),3.)*ao;
      col*=.58+.42*smoothstep(0.,5.,elevation);
    }else{
      // Thick blue ice absorbs red. Thin ridges, fractures and the waterline
      // admit more light from behind, with a broader lobe than the surface.
      float h=surface.y;
      float glacier=step(surface.z,0.);
      vec3 p=local/max(.67,pow(h,.68));
      vec2 q=vec2(p.x+mix(.43,-.56,glacier)*p.z,p.y-.09*p.z);
      q.x+=.053*fbm(q*vec2(3.,5.));
      float cells=fbm(q*vec2(6.2,2.1));
      float chips=fbm(q*29.+cells*.43);
      float veins=abs(fbm(q*vec2(4.4,1.74)+chips*.33)-.46);
      float fissure=1.-smoothstep(.005,.037,veins);
      float layers=fbm(vec2(q.x*3.,q.y*27.+cells*2.5));
      float rough=cells*.32+layers*.27+chips*.41;
      float fracture=fbm(q*vec2(17.,2.3)+.48*cells);
      float grain=fbm(q*vec2(56.,86.)+chips);
      float m=ao+.67*(rough-.52)-.177*fissure+.48*(fracture-.53)+.34*(grain-.5);
      float depth=elevation/h;
      float fres=pow(1.-sat(abs(dot(n,v))),3.);
      float direct=sat(dot(lamp,n)*.63+.44+(chips-.5)*.46);
      float up=sat(n.y);
      float cover=smoothstep(.38,.68,n.y+.58*(chips-.52)+.48*(cells-.5)+.54*(grain-.5)+.41*depth);
      float density=sat(.53+.44*m-.5*fres-.34*depth-.22*fissure);
      float thin=exp(-3.2*density)+.69*exp(-depth*9.);
      vec3 through=normalize(mix(lamp,sun,.47)+.26*n);
      float backlight=pow(sat(dot(-v,through)*.46+.54),3.);
      float wrap=sat((dot(n,lamp)+.56)/1.56);
      vec3 blue=mix(vec3(.002,.009,.044),vec3(.008,.241,.431),sat(m*.88+depth*.16));
      blue*=.24+1.14*wrap+.15*day;
      blue+=vec3(.002,.215,.286)*(thin+.52*backlight+.48*fres)*(.44+.63*wrap);
      blue*=.21+.91*sat(m+.58*(rough-.48));
      blue*=1.-glacier*(.51-.45*(rough-.44)-.28*fres);
      blue+=vec3(.003,.041,.082)*glacier*sat(.6+fracture-fissure)*(.21+depth);
      blue+=glow*fres;
      float strata=fbm(vec2(3.*q.x,17.*q.y+.68*fracture+1.4*q.x));
      vec3 band=mix(vec3(.0,.058,.086),vec3(.07,.16,.23),grain);
      blue+=band*(1.-glacier)*smoothstep(.45,.77,strata);
      blue*=.71+.46*smoothstep(.1,.83,depth)+.21*grain;
      blue+=vec3(.0,.088,.087)*smoothstep(.32,.75,depth)*(1.-glacier);
      blue*=.85+.24*smoothstep(.42,.64,cells)+.33*max(0.,rough-.58);
      blue+=vec3(.11,.23,.36)*max(0.,m-.86)*1.28*direct;
      blue+=vec3(.06,.10,.16)*up*up;
      vec3 cap=shade*1.61+lit*(.21+.96*direct)+glow;
      col=mix(blue,cap,cover*smoothstep(.015,.24,depth+.095*chips));
      col+=(lit+.12)*(.103*fres+.023*fissure)*(.46+.62*up);
      col*=.39+.68*rough+.214*grain;
      col*=.59+.41*smoothstep(0.,.037,elevation);
      col*=1.-glacier*.18;
      col=mix(col,col*vec3(1.21,1.03,.98)+vec3(.20,.075,.023)*direct,day*.55);
    }
    // Long paths through cold air turn distant ranges into silhouettes.
    float fog=1.-exp(-pow(max(0.,dist-27.)*.0037,1.31));
    float waterFog=exp(-elevation*.26)*smoothstep(22.,136.,dist);
    float veil=fbm(world.xz*.062);
    fog=mix(fog,1.,waterFog*(.17+.35*veil));
    float sunward=pow(max(.0,dot(-v,sun)),8.);
    vec3 haze=mix(vec3(.034,.082,.169),vec3(.081,.038,.148),storm);
    haze+=vec3(.045,.024,.036)*sunward;
    haze=mix(haze,vec3(.17,.124,.21)+vec3(.73,.215,.036)*sunward,day);
    col=mix(col,haze,fog);
    col+=vec3(.035,.091,.12)*waterFog*veil;
    // A low bank of sea smoke fills the deepest part of the channel.
    float mist=exp(-.18*abs(elevation-2.2))*smoothstep(41.,143.,dist)*smoothstep(.31,.85,veil);
    col+=mist*mix(vec3(.037,.099,.146),vec3(.38,.17,.073),day);
    col=clamp(col,0.,16.);frag=vec4(col,clamp(dist/540.,.001,.999));
  }`;

  const sea=`
  uniform sampler2D reflection;
  vec2 ripple(vec2 p,float t){
    return texture(randomMap,(p+vec2(19.4,t))/256.).rg-.5;
  }
  void main(){
    vec3 rd=ray();
    vec4 above=texture(reflection,uv);
    if(rd.y>=-.00001){frag=above;return;}
    float d=-eye.y/rd.y;
    vec2 p=eye.xz+rd.xz*d;
    float t=uTime;
    float grazing=clamp(-rd.y,0.,1.);
    float range=smoothstep(0.,.29,grazing);
    vec2 a=ripple(p*vec2(.58,1.36),t*.45);
    vec2 b=ripple(p*vec2(1.9,5.8)+a*.9,-t*.71);
    vec2 c=ripple(p*vec2(4.6,13.5)+b*1.17,t*1.34);
    vec2 f=ripple(p*vec2(10.3,38.)+a,-t*2.15);
    vec2 slopes=(a*.71+b+c*.66+f*.37);
    float chop=(.39+.61*range)*(1.+.38*climate.y-.58*climate.z);
    vec2 shift=slopes*vec2(.010,.054)*chop;
    float dist=above.a*540.;
    float contact=smoothstep(.0,max(1.,.052*d),abs(dist-d));
    shift*=smoothstep(.0,.067,grazing)*(.28+.72*contact);
    vec2 q=uv+shift;
    vec2 blur=vec2(.00037,.0019)*chop;
    vec3 reflected=texture(reflection,q).rgb*.52;
    reflected+=.24*(texture(reflection,q+blur).rgb+texture(reflection,q-blur).rgb);
    float tilt=grazing+slopes.y*.059*chop;
    float fresnel=.37+.16*climate.z+(.49-.08*climate.z)*pow(clamp(1.-tilt,0.,1.),4.);
    float spec=pow(max(.0,1.-abs(slopes.y-.39)*1.75),6.)*smoothstep(.08,.46,c.x);
    vec3 deep=mix(vec3(.002,.011,.024),vec3(.011,.031,.062),climate.x);
    vec3 color=reflected*fresnel*vec3(.82,.953,1.)+deep*(1.-fresnel);
    color*=.88-.17*slopes.y;
    color+=vec3(.022,.043,.067)*spec*chop;
    float trail=abs(dot(rd.xz,vec2(sun.z,-sun.x))+slopes.x*.064*chop);
    float glint=exp(-trail*52.)*smoothstep(.07,.52,slopes.y+.28*c.x);
    color+=vec3(2.73,.96,.25)*glint*climate.x*smoothstep(.08,.16,grazing);
    color+=vec3(.004,.035,.038)*exp(-abs(d-dist)*1.3)*smoothstep(.05,.27,above.b);
    frag=vec4(color,1.);
  }`;
  return {surfaceVS,surfaceFS,sea};
})();
