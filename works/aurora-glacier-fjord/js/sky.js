// Shared linear-light sky and curtain renderer.
const Sky = (() => {
  const atmosphere = `
  float starField(vec2 p,float scale,float density) {
    vec2 q=p*scale;
    vec2 i=floor(q);
    vec3 id=hash3(i);
    vec2 delta=fract(q)-.5-(id.xy-.5)*.79;
    float brightness=smoothstep(1.-density,1.,id.z);
    float pix=max(length(fwidth(q))*.34,.018);
    float r=(.022+.052*id.x*id.x);
    float sigma=r*r+pix*pix;
    float d=dot(delta,delta);
    float v=exp(-d/sigma)+.07*exp(-d/(sigma*6.));
    return brightness*v*r*r/sigma;
  }
  void main(){
    vec3 dir=ray();
    dir.y=abs(dir.y);
    float y=dir.y;
    vec2 az=dir.xz/(y+.115);
    vec2 dome=dir.xz/(1.+y);
    float k=dot(dir.xz,sun.xz);
    float day=climate.x, storm=climate.y;
    vec3 top=mix(vec3(.002,.004,.017),vec3(.009,.003,.026),storm);
    vec3 low=mix(vec3(.035,.121,.195),vec3(.093,.060,.199),storm);
    vec3 sky=mix(top,low,exp(-y*5.6));
    sky+=vec3(.17,.103,.125)*exp(-10.*y)*(.25+.75*pow(max(0.,k),4.));
    // Dusk airglow and dawn afterglow.
    float glow=pow(max(0.,k),7.);
    vec3 dawnSky=mix(vec3(.026,.072,.172),vec3(.31,.17,.23),exp(-y*3.6));
    dawnSky+=mix(vec3(.12,.079,.058),vec3(1.5,.383,.056),glow)*exp(-6.*y);
    sky=mix(sky,dawnSky,day);
    float distSun=distance(dir,sun);
    sky+=vec3(.76,.43,.18)*day*exp(-12.*distSun);
    vec2 galaxy=dome*mat2(.76,-.65,.65,.76);
    float milk=fbm(galaxy*8.+6.);
    float lane=galaxy.y-.63+(milk-.5)*.16;
    float cosmos=exp(-lane*lane*72.)*milk*milk;
    sky+=vec3(.049,.065,.119)*cosmos*(1.-day);
    vec2 plane=dome*vec2(1.34,1.34);
    float small=starField(plane,520.,.092);
    float med=starField(plane-1.,205.,.056);
    float large=starField(plane+1.,101.,.026);
    sky+= (1.-day*.97)*smoothstep(.038,.22,y)*
        (vec3(.70,.84,1.)*(small*(.65+cosmos*5.)+med*1.64)+large*vec3(1.,.91,.84)*1.76);
    // Celestial disk with earthshine on its dark side.
    float limb=1.-smoothstep(.014,.0156,distSun);
    vec3 shift=normalize(sun+vec3(-.006,.004,0.));
    float lit=smoothstep(.0138,.0156,distance(dir,shift));
    sky+=mix(vec3(.28,.48,.86),vec3(1.,.46,.14),day)*
        (.24*exp(-42.*distSun)+.031*exp(-9.*distSun));
    sky=mix(sky, mix(vec3(.027,.052,.089)+lit*vec3(3.8,4.0,4.4),vec3(9.,5.4,1.4),day),limb);
    // Long streaks of cirrus pass across the low sky.
    vec2 q=az*vec2(1.,3.8) + vec2(uTime*.005,14.);
    q+=vec2(milk*.44);
    float vapour=fbm(q*1.4);
    float cover=smoothstep(.49,.77,vapour)*exp(-y*3.7);
    vec3 cloud=mix(vec3(.064,.098,.163),vec3(.125,.113,.167)+vec3(1.,.29,.18)*(.28+glow)*smoothstep(.5,.76,vapour),day);
    sky=mix(sky,cloud,cover*(.55+.40*day));
    frag=vec4(sky,1.);
  }`;

  // Each control point specifies x/z and base height/z. Project onto y=1
  // so a curl in the drawing also folds the emitting volume in 3D.
  const paths=[
    [[-2.5,.86],[-1.2,.81],[-.8,.604],[-.54,.492],[-.32,.491],[-.104,.528],[.079,.427],[.017,.33],[-.092,.299],[.009,.255],[.302,.308],[.462,.355],[.81,.59],[1.22,.62],[2.2,.48]],
    [[-2.1,.45],[-1.05,.4],[-.79,.341],[-.54,.344],[-.36,.279],[-.33,.227],[-.47,.213],[-.48,.187],[-.217,.154],[.15,.146],[.35,.178],[.59,.302],[.9,.313],[1.56,.34],[2.6,.31]],
    [[-2.2,.52],[-1.2,.7],[-.78,.85],[-.18,.80],[.08,.615],[.26,.544],[.57,.529],[.72,.589],[.63,.692],[1.3,.92],[2,.8]],
    [[-2.7,.23],[-1.1,.26],[-.37,.28],[0,.182],[.31,.22],[.77,.225],[1.33,.29],[2.68,.34]]
  ];
  function curtain() {
    const v=[],i=[];
    const cubic = (a,b,c,d,t) => b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));
    for(let k=0;k<6;k++){
      const p=paths[k%4], n=p.length-1, m=n*46;
      for(let j=0;j<=m;j++){
        const s=j*n/m,l=Math.min(n-1,Math.floor(s)),t=s-l;
        const interp=axis=>cubic(p[Math.max(0,l-1)][axis],p[l][axis],p[l+1][axis],p[Math.min(l+2,n)][axis],t);
        const d=1/interp(1),x=interp(0)*d;
        const arc=(k>=4?Math.PI:0);
        const z=Math.cos(arc)*d-Math.sin(arc)*x;
        const a=Math.sin(arc)*d+Math.cos(arc)*x;
        const r=v.length/4;
        v.push(a,z,s+k*24,0, a,z,s+k*24,1);
        if(j<m)i.push(r,r+2,r+1, r+1,r+2,r+3);
      }
    }
    return {v,i};
  }
  const curtainVS = `
  layout(location=0) in vec4 control;
  uniform int slices;
  out vec4 beam;
  out vec3 emitted;
  void main() {
    int k=int(control.z/24.)%4;
    float s=control.z;
    float time=uTime*(1.+climate.y*.54);
    float layer=(float(gl_InstanceID % slices)+.5)/float(slices)*2.-1.;
    float inv=gl_InstanceID<slices?1.:-1.;
    vec2 base=control.xy;
    float phase=s*1.64-time*.26;
    float w=sin(phase)+.48*cos(4.2*s-time*.38)+.18*sin(s*8.8+time*.69);
    float ripple=.007*sin(s*17.5+time*.55)+.003*sin(s*42.1+time);
    float amp=.88+.63*climate.y;
    base.x+=amp*(w*.055+sin(s*.86+time*.24)*.115);
    base.y*=1.+amp*(.083*sin(s*2.-time*.29)+.039*sin(s*5.24+time*.49)+ripple);
    base.x+=.074*climate.z*base.y;
    base.x-=.052*climate.y*base.y;
    base.y*=1.+.25*climate.z-.1*climate.y;
    float spread=(k==0?.059:k==1?.093:.12);
    base.x+=layer*.011*base.y;
    base*=1.+layer*spread;
    float altitude=mix(.71,3.9,control.w);
    vec3 field=vec3(.078*base.x+.098,.0,.39);
    vec3 pos=vec3(base.x,altitude,base.y)+field*(altitude-1.);
    float band=k==0?1.13:k==1?.316:k==2?.134:.069;
    float lit=(.69+.29*sin(s*1.47-time*.5)+.20*cos(3.33*s-time*.35)+.15*cos(s*8.8+time*.65));
    float u=mod(s,24.);
    float endPoint=k<2?14.:k==2?10.:8.;
    float tendril=max(.105,lit)*band*smoothstep(0.,.64,min(u,endPoint-u));
    float width=.225+.096*cos(s*2.5+time*.46)+.08*w;
    float weight=exp(-layer*layer*2.36)*1.78/float(slices);
    emitted=vec3(tendril*weight, max(.053,width),float(k));
    beam=vec4(altitude,s,control.w,layer);
    pos.y*=inv;
    gl_Position=project(pos);
    gl_Position.z=.99999*gl_Position.w;
  }`;
  const curtainFS=`
  in vec4 beam;
  in vec3 emitted;
  void main(){
    float t=uTime*(1.+climate.y*.54);
    float h=clamp(beam.x-1.,-.29,2.9);
    float x=beam.y+.057*h;
    float l=beam.w;
    // Filaments share long-range drift but travel at different rates within
    // each band. The emissive core tapers off towards the edge of a sheet.
    float cloud=textureLod(randomMap,vec2(x*.077-t*.009,.51+.024*h),0.).r;
    float thread=textureLod(randomMap,vec2(x*.297-t*.017+.002*l,.251+.005*h+t*.0008),0.).r;
    float grain=textureLod(randomMap,vec2(x*.93-t*.023+.001*l,.377+.001*h),0.).r;
    float wave=.49*cloud+.34*thread+.17*grain;
    // Narrow a filament's contribution as its sheet turns edge-on.
    float compression=length(vec2(dFdx(x),dFdy(x)))*size.y*lens;
    float facing=inversesqrt(1.+.011*min(compression,60.)*min(compression,60.));
    float rays=(.15+3.38*wave*wave);
    float width=max(.045,emitted.y+.113*wave);
    float edge=smoothstep(-.063,.041,h);
    float v=max(h,0.);
    float profile=edge*exp(-v/width)*(.68+exp(-v*14.)*.49);
    float rayLight=(.19+.81*rays)*profile+.085*exp(-abs(h)*3.9);
    float secondary=step(.5,emitted.z);
    vec3 lower=mix(vec3(.049,1.,.285),vec3(.01,.84,.71),secondary);
    vec3 upper=mix(vec3(.008,.63,.75),vec3(.083,.22,.56),secondary);
    float tint=clamp(climate.y*(1.-.72*secondary)+climate.z*.22,0.,1.);
    lower=mix(lower,vec3(.005,.68,.97),climate.z*.73);
    lower=mix(lower,vec3(.45,.105,1.),tint);
    upper=mix(upper,vec3(.96,.036,.38),tint);
    float shift=smoothstep(.034,.57,v+.13*(cloud-.42));
    vec3 light=mix(lower,upper,shift);
    light+=vec3(.45,.028,.26)*smoothstep(.30,.87,v);
    float strength=emitted.x*rayLight*intensity*facing*(1.-climate.x*.78);
    vec3 energy=light*strength*((1.-smoothstep(1.6,2.87,h))*smoothstep(-.29,-.085,h));
    // Edge-on strips can collapse to subpixel slivers. A non-finite sample
    // must never reach additive blending or it will contaminate the bloom.
    if(any(isnan(energy))||any(isinf(energy)))discard;
    frag=vec4(clamp(energy,0.,4.),0.);
  }`;
  return {atmosphere,curtain,curtainVS,curtainFS};
})();
