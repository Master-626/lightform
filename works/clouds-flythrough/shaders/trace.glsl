#version 300 es
precision highp float;
precision highp sampler3D;
precision highp sampler2D;

uniform sampler3D uWeather;
uniform sampler3D uDetail;
uniform sampler2D uBlue;
uniform mat3 uBasis;
uniform vec3 uEye, uSun, uSeed;
uniform vec2 uPixel, uJitter;
uniform float uAspect, uFov, uClock, uShift, uSequence, uStep;
uniform int uQuality;
out vec4 result;

const vec3 SKY = vec3(0.,1.,0.);
const float FAR = 24.;
const float SIGMA = 34.;  // extinction per km at full density
float sat(float a){return clamp(a,0.,1.);}
float sq(float a){return a*a;}
float hg(float g,float mu) {
    float v=1.+g*g-2.*g*mu;
    return (1.-g*g)*inversesqrt(v)/v;
}
vec4 weather(vec3 p) {
    return textureLod(uWeather,p.xzy*vec3(1./24.,1./24.,1./6.),0.);
}
float turbulent(vec3 q) {
    return textureLod(uDetail,q,0.).r-.5;
}
float shape(float r) {return (r-.5)*1.28+uShift;}
float density(float d){return smoothstep(-.024,.184,d);}
float erosion(vec3 p, float dist, bool fine) {
    vec3 q=p+uSeed+vec3(.16,-.5,-.15)*uClock;
    q.x-=.046*p.y*p.y;
    float a=turbulent(q*.492);
    float b=turbulent(q.zyx*1.72 + a*.072 + vec3(.3,-.72,.018)*uClock);
    // Close to the camera the edges can carry more detail. Fade the
    // frequencies that a long ray step would sample as isolated sparks.
    float footprint=dist*uFov*uPixel.y*2.+(.032+.008*dist)*uStep*.28;
    float d=a*.34+b*(.132-.068*smoothstep(.021,.075,footprint));
    d+=smoothstep(4.18,5.48,p.y)*(.046*b-.015);
    d*=1.-.38*smoothstep(5.,16.,dist);
    if(fine && footprint<.047) {
        float c=turbulent(q.yzx*6.7+b*.064-.51*uClock);
        d+=.059*c*(1.-smoothstep(.013,.047,footprint));
    }
    return d;
}
// Approximate the local part of the sun integral at frequencies much higher
// than the light volume. Its far part comes from the swept optical depth.
vec3 radiance(vec3 p, vec4 field, float rho, float mu, float phase,
              vec3 sunlight, vec3 skylight, float dist, float day) {
    vec3 a=p+uSun*.054;
    vec4 f=weather(a);
    float local=shape(f.r)+erosion(a,dist,false);
    float s1=density(local);
    vec3 b=p+uSun*.157;
    float edge=uQuality==0?0.:erosion(b,dist,false);
    float s2=smoothstep(-.045,.27,shape(weather(b).r)+.85*edge);
    vec4 remote=weather(p+.29*uSun);
    float path=(1./max(.02,remote.g)-1.)*.4;
    float tau=SIGMA*(.024*rho+.082*s1+.132*s2+path);
    float powder=1.-exp(-rho*4.);
    float powderGain=mix(.58+.60*powder,1.,smoothstep(.28,.97,mu));
    float beam=phase*exp(-tau)*powderGain;
    // Translucent edges catch light across a longer path than the direct
    // lobe. Keep that wrap on sunward surfaces, away from the deep core.
    beam+=.17*phase*exp(-.52*tau)*smoothstep(.44,.98,mu)*(1.-.8*day);
    // Each higher order travels farther into shadow and scatters more broadly.
    vec3 multi=mix(vec3(.94,.83,.71),vec3(.84,.86,.89),day)*(.43+.055*mu)*exp(-.36*tau)
              +mix(vec3(1.,.53,.31),vec3(.62,.65,.68),day)*.24*exp(-.15*tau)
              +mix(vec3(.95,.31,.16),vec3(.43,.51,.65),day)*.082*exp(-.067*tau);
    vec4 above=weather(p+SKY*.096);
    float top=uQuality==0?0.:erosion(p+SKY*.096,dist,false);
    float sky=above.b*exp(-2.54*density(shape(above.r)+.80*top));
    float relief=.43+.57*sat(.57+(shape(field.r)-rho*.23)*(-3.1));
    float h=sat((p.y-.9)*.22);
    vec3 ambient=skylight*((.103+.132*h)+(.79+.98*h)*sky*relief);
    ambient+=mix(vec3(.026,.023,.041),vec3(.014,.025,.042),day)*field.a;
    // Skylight reflected by the sea reaches exposed cloud bases.
    if(p.y<1.9 && uEye.y<1.9) {
        float exposed=smoothstep(-.09,.21,-shape(weather(p-SKY*.22).r));
        ambient+=skylight*(.10+.28*exposed)*(1.-smoothstep(1.1,1.9,max(p.y,uEye.y)));
    }
    vec3 bounce=mix(vec3(1.,.67,.52),vec3(.65,.79,.88),day);
    float twilight=1.-smoothstep(-.065,.018,uSun.y);
    vec3 rim=vec3(1.,.68,.43)*smoothstep(3.4,5.6,p.y)*twilight;
    return ambient+sunlight*(1.+rim)*(beam+multi+.059*field.a*bounce);
}

// Subpixel stellar points. These stay fixed on the sky as the camera moves.
float stars(vec3 rd, float scale) {
    vec3 s=rd*scale;
    vec3 grid=floor(s);
    vec3 h=fract(grid*vec3(.1031,.1099,.1217));
    h+=dot(h,h.yzx+29.7);
    h=fract((h.yxz+h.zxy)*h);
    float brightness=smoothstep(.965,1.,h.z);
    vec3 v=fract(s)-vec3(.15+.7*h.xy,.5);
    vec3 perp=v-dot(v,rd)*rd;
    float sigma=clamp(scale*uFov*uPixel.y,.032,.164);
    return brightness*exp(-dot(perp,perp)/(.83*sigma*sigma))*(1.-smoothstep(.21,.49,abs(dot(v,rd))));
}

// A thin crescent on the celestial sphere, behind both cloud layers.
// Project the sun onto the lunar disc to orient the illuminated limb.
vec3 nightSky(vec3 rd, float y, vec3 air, float dusk) {
    vec3 moon=normalize(vec3(.033,.279,1.));
    vec3 offset=rd-moon;
    float r=length(offset);
    float edge=1.3*uFov*uPixel.y;
    const float radius=.0195;
    float disc=1.-smoothstep(radius-edge,radius+edge,r);
    float glitter=stars(rd,73.)*.74+stars(rd,149.)*.23;
    float clarity=dusk*smoothstep(.055,.32,y);
    air+=glitter*vec3(.82,.91,1.)*clarity*(1.-disc);
    vec3 light=normalize(uSun-dot(uSun,moon)*moon);
    float dark=length(offset+light*radius*.43);
    float crescent=disc*smoothstep(1.095*radius-edge,1.095*radius+edge,dark);
    float glow=.094*exp(-r*31.)+.016*exp(-r*7.);
    return air+dusk*(vec3(.88,.86,1.)*(glow+.014*disc)+vec3(3.6,2.98,2.31)*crescent);
}

// Wind-sheared ice at a much higher elevation. Intersect the layer in
// world space so distant strands have their own parallax and drift.
vec3 iceClouds(vec3 rd, vec3 air, vec3 tint, float day, float dusk) {
    float y=rd.y;
    float fade=smoothstep(.041,.235,y);
    if(fade<=0.) return air;
    vec2 p=uEye.xz+rd.xz*((11.8-uEye.y)/(y+.049))+vec2(.83,.21)*uClock;
    vec2 wind=mat2(.949,-.316,.316,.949)*p;
    vec3 q=vec3(wind*.0081,dot(p,vec2(.003,.004)));
    float a=turbulent(q);
    q.y*=2.4;
    q+=a*vec3(.07,.088,.1);
    float b=turbulent(q*1.84);
    q.y+=b*.029;
    float c=turbulent(q*vec3(5.6,6.7,3.5));
    float fibers=turbulent(q*vec3(13.6,19.4,9.)+c*vec3(.14,.04,.18));
    float ice=smoothstep(.003,.32,.36*a+.26*b+.23*c+.18*fibers);
    float underside=smoothstep(-.19,.22,b+.67*c+.48*fibers);
    vec3 color=mix(vec3(.39,.134,.118),vec3(.94,.987,1.08),day);
    color+=tint*(.31+.58*underside);
    color=mix(color,vec3(.32,.076,.155)*(.71+.58*underside),dusk);
    float reflectance=fade*ice*(.085+.163*underside)*(1.-.48*day);
    return mix(air,air*.64+color,reflectance);
}

// Oblique slices through the 3D noise keep swell and capillary ripples
// from sharing a repeat axis. Filter each using the projected footprint
// of this pixel on the water, especially long at grazing angles.
float wave(vec3 coord, float span) {
    return textureLod(uDetail,coord,log2(max(1.,128.*span))).r-.5;
}
vec3 seaNormal(vec2 p, float t, float slope, out float surface) {
    p*=1.64;
    float footprint=uFov*uPixel.y*t*1.72/max(.02,slope);
    vec2 swell=mat2(.984,.178,-.178,.984)*p;
    vec2 chop=mat2(.943,-.333,.333,.943)*p;
    float a=wave(vec3(swell*vec2(.052,.182),dot(p,vec2(.019,.067)))+vec3(.02,-.13,.03)*uClock,
                 footprint*.19);
    float b=wave(vec3(chop*vec2(.184,.571),swell.x*.125+a*.125)+vec3(0.,.27,.051)*uClock,
                 footprint*.58);
    float c=wave(vec3(swell*vec2(.51,1.84),chop.y*.297+b*.15)+vec3(.15,-.64,.2)*uClock,
                 footprint*1.87);
    surface=sat(.54+.53*a+.79*b+.67*c);
    return normalize(vec3(.054*b-.039*a+.058*c,1.,.049*a+.087*b+.075*c));
}
float reflectedSun(vec3 rd, vec3 normal) {
    float mu=clamp(dot(reflect(rd,normal),uSun),-1.,1.);
    return .0072*hg(.972,mu)+.005*hg(.887,mu);
}
// Looking down through the cloud layer, the sea fades into marine haze.
vec3 seaThroughHaze(vec3 rd, vec3 sunTint, float day, vec3 air) {
    float t=uEye.y/max(.001,-rd.y);
    vec3 sea=mix(vec3(.038,.058,.094),vec3(.045,.151,.213),day);
    float sheen=sq(max(0.,dot(rd.xz,normalize(uSun.xz))/max(.00001,length(rd.xz))));
    if(t<60.){
        float surface;
        vec3 normal=seaNormal(uEye.xz+rd.xz*t,t,-rd.y,surface);
        sea+=sunTint*(.05*sheen+reflectedSun(rd,normal)*(.23+surface));
    }
    vec3 marine=mix(vec3(.17,.138,.214),vec3(.183,.284,.387),day);
    float deck=smoothstep(3.85,6.55,uEye.y)*smoothstep(-.22,.22,uShift);
    marine=mix(marine,air,deck*smoothstep(12.,42.,t));
    float slope=smoothstep(0.,.14,-rd.y);
    return mix(air,mix(marine,sea,exp(-t*.105)),slope);
}

vec3 openWater(vec3 rd, vec3 sunTint, float day, float dusk, vec3 air, float edge) {
    // The water surface meets the curved horizon below horizontal. The
    // reflection narrows toward the sun and breaks up on short wavelets.
    float skyline=-sqrt(2.*uEye.y/6371.);
    if(edge<1.) {
        float slope=max(-rd.y,.001);
        float t=2.*uEye.y/(slope+sqrt(max(0.,slope*slope-skyline*skyline)));
        vec3 water=uEye+rd*t;
        float surface;
        vec3 normal=seaNormal(water.xz,t,slope,surface);
        float glint=reflectedSun(rd,normal);
        float visibility=smoothstep(.22,.91,weather(water).g);
        vec3 deep=mix(vec3(.025,.037,.084),vec3(.03,.17,.239),day);
        vec3 sea=deep*(.64+.52*surface)*(1.-.67*dusk);
        float mirror=exp(-6.5*slope)*(.13+.24*surface);
        sea+=air*mirror*mix(.20,.72,visibility);
        sea+=sunTint*glint*sq(sat(1.08*surface))*(.042+2.42*visibility);
        vec3 marine=mix(vec3(.129,.119,.198),vec3(.192,.346,.509),day)*(1.-.59*dusk);
        marine+=air*.33;
        air=mix(mix(marine,sea,exp(-t*.027)),air,edge);
    }
    return air;
}

// Single scattering in a curved atmosphere, with exponential height falloff
// for molecules and haze. Approximate the second leg with a slant column.
vec3 atmosphere(vec3 rd, float mu, vec3 sunTint, float day, float dusk, out vec3 solar) {
    float y=max(.0,rd.y);
    float horizon=exp(-8.5*y);
    vec3 betaR=vec3(.0058,.0135,.033);
    float betaM=.017;
    vec3 sum=vec3(0.), tr=vec3(1.);
    float phaseR=.75*(1.+mu*mu);
    float phaseM=hg(.76,mu);
    float end=100./(y+.38);
    float last=0.;
    for(int i=1;i<=12;i++) {
        float t=end*sq(float(i)/12.);
        float r=.5*(last+t);
        float height=uEye.y+y*r+.000079*r*r;
        vec2 den=exp(-height*vec2(.125,.595));
        vec3 gas=den.x*betaR;
        float mist=den.y*betaM;
        vec3 upper=gas*8./max(.024,uSun.y+.035)+mist*1.68/max(.015,uSun.y+.017);
        vec3 src=exp(-upper)*(gas*phaseR+mist*phaseM);
        vec3 loss=exp(-(gas+mist)*(t-last));
        sum+=src*sqrt(tr*tr*loss)*(t-last);
        tr*=loss;
        last=t;
    }
    vec3 high=mix(vec3(.012,.058,.166),vec3(.006,.045,.195),day);
    vec3 air=high+sum*mix(.54,.80,day)*mix(vec3(1.1,.74,.50),vec3(.78,.93,1.08),day);
    float facing=exp(-4.8*(1.-mu));
    vec3 band=mix(mix(vec3(.71,.124,.119),vec3(1.48,.314,.038),facing),
                  vec3(.73,.86,.99),day);
    air=mix(air,band,.83*horizon);
    air+=sunTint*(.008*phaseM+.85*exp(-142.*(1.-mu)));
    air=mix(air,high,smoothstep(.085,.49,y)*.94*(1.-day));
    vec3 twilight=vec3(.009,.036,.141)+vec3(.206,.043,.14)*exp(-9.*y);
    twilight+=facing*(vec3(.41,.051,.026)*exp(-13.*y)+vec3(.025,.012,.063)*horizon);
    air=mix(air,twilight,dusk);
    if(dusk>0. && rd.y>.04) air=nightSky(rd,y,air,dusk);
    air=iceClouds(rd,air,sunTint,day,dusk);
    float edge=1.;
    if(rd.y<0.) {
        float skyline=-sqrt(2.*uEye.y/6371.);
        edge=smoothstep(skyline-.0028,skyline+.0028,rd.y);
        float clearAir=max(1.-smoothstep(1.17,2.52,uEye.y),smoothstep(.084,.29,-uShift));
        vec3 farSea=air;
        if(clearAir<1.)farSea=seaThroughHaze(rd,sunTint,day,air);
        if(clearAir>0.)air=openWater(rd,sunTint,day,dusk,air,edge);
        air=mix(farSea,air,clearAir);
    }
    float angle=length(rd-uSun);
    float disk=1.-smoothstep(.0125,.017,angle);
    solar=sunTint*(disk*22.+5.6*exp(-angle*44.))*edge;
    return air;
}

void main(){
    vec2 uv=(gl_FragCoord.xy+uJitter)*uPixel;
    vec2 st=(uv*2.-1.)*vec2(uAspect,1.)*uFov;
    vec3 rd=normalize(uBasis*vec3(st,1.));
    float mu=clamp(dot(rd,uSun),-1.,1.);
    float jitter=fract(texelFetch(uBlue,ivec2(gl_FragCoord.xy)%128,0).r+uSequence);
    float day=smoothstep(.09,.46,uSun.y);
    float dusk=1.-smoothstep(-.082,.016,uSun.y);
    float light=smoothstep(-.085,.032,uSun.y);
    vec3 tint=mix(vec3(1.,.155,.045),vec3(1.,.674,.192),smoothstep(.008,.124,uSun.y));
    tint=mix(tint,vec3(1.,.967,.908),day)*light;
    vec3 sunlight=tint*mix(3.64,1.86,day);
    vec3 ambient=mix(vec3(.038,.077,.175),vec3(.087,.154,.284),day)*(1.-.48*dusk);
    float phase=hg(.70,mu)*.157+hg(-.34,mu)*.074+.115;
    vec3 solar;
    vec3 sky=atmosphere(rd,mu,tint,day,dusk,solar);

    // Above the deck, rays to distant cells still cross the cloud layer.
    // Integrate a coarse tail, folding it into the horizon haze with distance.
    float highView=smoothstep(4.92,6.72,uEye.y)*smoothstep(-.65,-.12,uShift);
    float range=FAR+44.*highView;
    float start=0., limit=range;
    if(abs(rd.y)>.0001) {
        vec2 hit=(vec2(.65,6.)-uEye.y)/rd.y;
        start=max(0.,min(hit.x,hit.y));
        limit=min(limit,max(hit.x,hit.y));
    }
    float t=start+uStep*(.032+.008*start)*jitter;
    vec3 sum=vec3(0.);
    float opacityLeft=1., depth=0.;
    float lightAir=0., air=0.;
    for(int i=0;i<384;i++){
        if(opacityLeft<.006) {opacityLeft=0.;break;}
        if(t>=limit)break;
        float ds=uStep*(.032+.008*t);
        ds+=smoothstep(21.,41.,t)*t*.033;
        vec3 p=uEye+rd*t;
        vec4 field=weather(p);
        float base=shape(field.r);
        // Increase spacing continuously in empty regions. A decorrelated
        // stride there keeps later surface samples off concentric shells.
        float skip=smoothstep(.18,.57,-base);
        float stride=(.032+.196*skip)*(.88+.24*fract(jitter+float(i)*.381966));
        // Spend shorter steps on the sparsely occupied fringe of a billow.
        float fringe=1.-smoothstep(.068,.216,abs(base+.035));
        // Limit stride on the fringe even at Low. The limit grows more
        // slowly with depth than the free-air step, then lifts in the tail.
        float cap=.022+.013*uStep+.0036*t+max(0.,t-18.)*.045;
        ds=mix(ds,min(ds,cap),fringe);
        ds=max(ds,stride*skip);
        ds=min(ds,limit-t);
        float amount=opacityLeft*ds;
        air+=amount;
        lightAir+=amount*smoothstep(.70,.999,field.g)*exp(-t*.131);
        if(base>-.23){
            float d=base+erosion(p,t,uQuality!=0);
            float rho=density(d)*(1.-smoothstep(18.+highView*9.,range,t));
            // Keep the layer boundary soft even as the coverage control
            // expands the density contours up to the limits of the field.
            if(uShift>.05)rho*=smoothstep(.65,.96,p.y)*(1.-smoothstep(5.64,6.,p.y));
            // Fade extinction inside the nearest part of a billow so that
            // a camera crossing the boundary can still resolve its structure.
            rho*=.016+.984*smoothstep(.09,.84,t);
            if(rho>.00025){
                float weight=opacityLeft*(1.-exp(-SIGMA*rho*ds));
                vec3 color=radiance(p,field,rho,mu,phase,sunlight,ambient,t,day);
                sum+=color*weight;
                depth+=t*weight;
                opacityLeft-=weight;
            }
        }
        t+=ds;
    }
    float travel=depth+opacityLeft*FAR;
    // Keep the close bank clear. Successive layers recede into a sunlit
    // veil, cooler outside the sun's aureole and rosier at late twilight.
    float mist=1.-exp(-travel*(.022+.029*smoothstep(1.,11.,travel)));
    float shafts=lightAir/max(.01,air);
    vec3 haze=mix(vec3(.070,.103,.238),vec3(.31,.54,.94),day)*(1.-.67*dusk);
    haze+=vec3(.105,.022,.095)*dusk;
    haze+=tint*(.094+.018*hg(.75,mu))*(.16+1.7*shafts);
    float beyond=smoothstep(4.65,6.2,uEye.y)*smoothstep(14.,min(range,48.),travel);
    haze=mix(haze,sky,beyond);
    mist=mix(mist,1.,beyond);
    vec3 col=mix(sum,haze*(1.-opacityLeft),mist)+sky*opacityLeft;
    // Do not let a truncated optical path or a fog approximation expose
    // the much brighter photosphere. Thin edges still transmit direct light.
    col+=solar*opacityLeft*smoothstep(.006,.034,opacityLeft);
    col+=tint*(.0045+.00205*hg(.745,mu))*lightAir*(1.-opacityLeft*.70);
    // In free flight below the marine deck, light the distant underside
    // through the same horizon haze that attenuates the water.
    if(uEye.y<1.45) {
        float under=1.-smoothstep(.48,1.45,uEye.y);
        float glow=1.-exp(-.009*sq(max(0.,travel-.72)));
        col=mix(col,min(sky,vec3(2.2)),.82*glow*under*(1.-opacityLeft));
    }
    result=vec4(max(vec3(0.),col),min(FAR,travel));
}
