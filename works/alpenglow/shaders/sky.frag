in vec2 uv;
out vec4 frag;

// Light, ragged clouds in two wind layers above the denser valley weather.
vec2 cirrus(vec2 p) {
    vec2 wind=vec2(.0038,.00027)*time;
    p.y+=.12*p.x;
    vec2 large=texture(grain,p*vec2(.42,.86)-wind*.46).rg;
    vec2 u=p+vec2(.16,.054)*(large-.5)-wind;
    vec2 mid=texture(grain,u*vec2(1.36,3.5)).rg;
    vec2 q=u+vec2(.031,.028)*(mid-.5);
    vec2 fine=texture(grain,q*vec2(4.2,10.)-wind*.35,-.65).rg;
    float tendrils=texture(grain,q*vec2(13.6,37.)-.85*wind,-.82).r;
    float f=dot(large,vec2(.49,.15))+.29*mid.x+.18*fine.y+.13*tendrils;
    return vec2(smoothstep(.55,.85,f),.23*mid.x+.53*fine.x+.24*tendrils);
}
float stars(vec2 uv){
    vec2 cell=floor(uv);
    vec3 a=fract(cell.xyx*vec3(.1424,.1363,.1731));
    a+=dot(a,a.zxy+17.54);
    vec3 f=fract((a.yxz+a.yzz)*a.xzy);
    float d=length(fract(uv)-.14-f.xy*.72);
    return pow(smoothstep(.889,1.,f.z),2.)*exp(-d*d*254.);
}

void main(){
    vec3 dir=ray(uv);
    float h=max(.0,dir.y);
    float mu=dot(dir,sun);
    float west=sat(.49+.62*mu);
    float amber=pow(west,1.6);
    float hot=warmth*(1.-dusk);
    vec3 blue=mix(vec3(.012,.129,.278),vec3(.0087,.035,.07),warmth);
    vec3 sky=blue+vec3(.16,.183,.27)*exp(-h*7.);
    vec3 sunset=mix(vec3(.39,.155,.16),vec3(2.,.374,.053),amber);
    sky=mix(sky,sunset,sq(warmth)*exp(-h*(11.6-4.*amber)));
    sky+=vec3(.26,.045,.026)*exp(-sq((h-.09)*9.))*west*warmth;
    sky=mix(sky,vec3(.003,.013,.043)+vec3(.082,.095,.202)*exp(-h*11.)
      +vec3(.385,.044,.052)*exp(-sq((h-.003)*15.))*(.3+west),dusk);

    vec2 p=dir.xz/(h+.125)*.31;
    vec2 layer=cirrus(p);
    vec2 stratus=cirrus(p*vec2(.85,1.55)+vec2(.95,-.007*time));
    float veil=sat(layer.x+.53*stratus.x)*smoothstep(.0,.064,h);
    veil*=mix(.42,.94,amber)*(1.-.38*dusk);
    float fire=exp(-sq((h-.118)*7.));
    vec3 lit=mix(vec3(.36,.108,.112),vec3(1.78,.265,.064),west);
    vec3 high=mix(vec3(.039,.049,.129),vec3(.092,.108,.207),west);
    vec3 cloud=mix(high,lit,fire*(.38+.66*layer.y))*(1.54-.69*layer.x);
    cloud+=vec3(.44,.111,.05)*fire*stratus.x*(.3+west);
    cloud=mix(vec3(.5,.62,.75)*(.85+.48*layer.y),cloud,warmth);
    cloud=mix(cloud,vec3(.031,.04,.104)+vec3(.28,.053,.056)*fire*(.1+.69*stratus.x),dusk);
    sky=mix(sky,cloud,.85*veil);
    if(dusk>.03 && h>.0) {
        // A fixed celestial sphere, viewed through the upper cloud deck.
        vec2 sphere=vec2(atan(dir.x,dir.z),asin(min(h,1.)));
        float spark=stars(sphere*93.)+.33*stars(sphere*151.);
        sky+=vec3(1.25,1.5,1.78)*spark*sq(dusk)*smoothstep(.065,.34,h)*(1.-veil);
    }

    float theta=length(dir-sun);
    float transmission=(1.-dusk)*(1.-.59*veil);
    vec2 delta=(dir-sun)*mat2x3(basis[0],basis[1]);
    float angle=atan(delta.y,delta.x);
    float spikes=pow(abs(sin(angle*6.)),60.);
    vec3 glare=vec3(1.76,.35,.067)*exp(-theta*7.1)
             + vec3(4.9,1.95,.28)*exp(-theta*26.)
             + vec3(8.,4.3,1.6)*exp(-theta*97.)
             + vec3(1.9,1.24,.4)*spikes*exp(-theta*33.);
    float solar=1.-smoothstep(.0096,.0108,theta);
    sky+=transmission*(glare+vec3(37.,27.,16.)*solar);
    frag=packLight(sky,1.);
}
