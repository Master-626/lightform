import {header} from './sky.js';
export const shore = header + `
uniform sampler2D ranges,station;
const vec3 amber=vec3(1.,.349,.084);
void main(){
    vec3 r=ray(screen(uv));
    vec2 slope=r.xy/r.z;
    vec2 pos=slope+eye.xy*.015;
    vec2 near=slope*(1.-eye.z*.096)+eye.xy*.096;
    if(abs(pos.x)>1.31) pos.x=sign(pos.x)*(1.31+.38*(1.-exp(-(abs(pos.x)-1.31)/.38)));
    if(abs(near.x)>1.18) near.x=sign(near.x)*(1.18-.56*abs(mod(abs(near.x)-.84,.68)-.34));
    vec4 ridge=texture(ranges,vec2(.5+pos.x/3.4,1.-pos.y*2.871));
    vec4 head=texture(station,vec2(.5+near.x/2.4,1.-near.y*2.963));
    vec3 col=texture(skyMap,uv).rgb+texture(lightMap,uv).rgb;
    float sunward=exp(-6.*abs(pos.x-solar.x/solar.z));
    float flash=discharge.z, pulse=discharge.w;
    float distanceX=abs(pos.x-discharge.x/discharge.y);
    float flicker=flash*exp(-distanceX*5.6)+pulse*.086;
    vec3 glow=arc*flicker;
    vec3 mist=dusk*.55+sun*sunward*.38+glow*.34;
    float fog=noise3(vec3(pos.x*1.43-.03*t,pos.y*12.1,t*.007)).g;
    float valley=exp(-pos.y*26.)*(.34+fog*1.1);
    ridge.rgb/=max(.001,ridge.a);
    float depth=ridge.r;
    float haze=depth*(.165+.63*valley)*depth;
    vec3 rock=.048*fill+.45*glow+sun*.24*(sunward+.07);
    vec3 side=.014*fill+.004*dusk+.021*glow;
    vec3 c=side+rock*ridge.g;
    c+=mist*haze;
    c+=amber*pow(ridge.b,1.23)*2.36;
    col=mix(col,c,ridge.a);
    float ground=exp(-pos.y*71.)*(.22+1.68*noise3(vec3(pos.x*2.47-t*.092,pos.y*21.,.528+t*.034)).w);
    col+=mist*(.13+.27*fog)*ground;
    float f=flash*.54+pulse*.19;
    vec3 spot=fill*.46+arc*f*.24;
    vec3 reflected=sun*.38+arc*f*.66;
    vec3 promontory=head.r*spot+head.g*reflected+vec3(.001,.002,.004);
    promontory+=amber*pow(head.b,1.7)*5.;
    col=mix(col,promontory,head.a);
    vec2 rel=near-vec2(.628,.130);
    float d=length(rel);
    float rayWidth=.002+.057*abs(rel.x);
    float beam=exp(-pow(abs(rel.y+.084*rel.x)/rayWidth,2.))*(1.-smoothstep(.02,.25,abs(rel.x)));
    col+=amber*(1.7*exp(-d*193.)+.128*exp(-d*38.)+
          beam*(.046+.047*cos(.64*t))*(1.-smoothstep(0.,.008,rel.x)));
    frag=vec4(col,1.);
}
`;
export const lake = header + `
// Animated annular wave packets, evaluated in the lake plane.
vec3 rings(vec2 p){
    vec3 n=vec3(0);
    vec2 f=fract(p)-.5;
    vec2 b=floor(p);
    for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
        vec2 o=vec2(i,j);
        float h=hash(o+b);
        vec2 u=f-o-.65*(vec2(h,hash(o+b+17.9))-.5);
        float age=fract(t*.97+h*86.36);
        float r=length(u);
        float d=age*.47-r;
        float a=(1.-smoothstep(.0,.145,abs(d)))*smoothstep(.06,.21,age)*(1.-age*age);
        float k=sin(d*73.)*a;
        n.xy+=k*u/max(r,.01);
        n.z+=a*a;
    }
    return n;
}
void main(){
    vec3 r=ray(uv);
    vec2 v=upper(uv);
    if(v.y>=0.) {frag=vec4(texture(sceneMap,v).rgb,1);return;}
    float slope=-r.y;
    vec2 p=r.xz/max(.002,slope)+eye.xz*.54;
    float nearby=smoothstep(.0,.22,slope);
    vec3 n=noise3(vec3(p*vec2(.187,.66)+vec2(t*.024,t*.11),t*.08)).gba-.5;
    vec3 m=noise3(vec3(p*vec2(.69,2.03)+vec2(t*.093,t*.28),t*.19)).gba-.5;
    vec2 normal=n.xy+.58*m.xy;
    float wind=.34+.66*sat(weather.x);
    vec3 ring=vec3(0);
    if(slope>.069) ring=rings(p*2.2)*smoothstep(.069,.175,slope)*min(1.25,weather.x);
    normal=normal*(.84+.16*nearby)*wind+.29*ring.xy;
    vec2 offset=normal*vec2(.033,.242)*(.12+.88*smoothstep(.0,.128,slope))/view.y;
    offset.x/=view.w;
    vec2 mirror=abs(vec2(v.x,-v.y)+offset);
    vec3 col=texture(sceneMap,mirror).rgb*.6;
    col+=.21*texture(sceneMap,mirror+vec2(.0008,.0052)).rgb;
    col+=.19*texture(sceneMap,abs(mirror-vec2(.0008,.0052))).rgb;
    float fresnel=.095+.766*pow(1.-slope,4.);
    vec3 scatter=fill*.052+arc*(discharge.z*.018+discharge.w*.006);
    col=mix(scatter,col,fresnel)*vec3(.77,.92,1.);
    col+=ring.z*(.012+.104*fill);
    // Long, broken glints from the lantern on the wind-facing wavelets.
    float sx=r.x/r.z+eye.x*.096-.628;
    float glint=exp(-abs(sx+normal.x*.04)*119.)*exp(-slope*6.);
    col+=vec3(1.,.33,.053)*glint*(.035+smoothstep(.027,.05,abs(normal.y))*.05+.76*smoothstep(.26,.47,normal.y));
    frag=vec4(col,1.);
}
`;
export const reduce = header + `
uniform vec2 delta;
uniform float first;
void main(){
    vec3 c=texture(sceneMap,uv+delta).rgb+texture(sceneMap,uv-delta).rgb+
       texture(sceneMap,uv+delta*vec2(1,-1)).rgb+texture(sceneMap,uv+delta*vec2(-1,1)).rgb;
    c*=.25;
    c*=mix(1.,smoothstep(.25,.91,max(c.r,max(c.g,c.b))),first);
    frag=vec4(c,1.);
}`;
export const finish = header + `
uniform sampler2D b0,b1,b2,b3,b4;
float drops(vec2 p, float speed, float seed) {
    p.x+=p.y*.31;
    p*=vec2(1.,.063);
    p.y+=t*speed;
    vec2 cell=floor(p);
    float n=hash(cell+seed);
    vec2 local=fract(p)-.5;
    local.x+=.8*(hash(cell+n)-.5);
    float mask=smoothstep(.873,.993,n);
    float width=max(.089,.58*fwidth(p.x));
    return mask*exp(-local.x*local.x/(width*width))*(1.-smoothstep(.02,.43,abs(local.y)));
}
vec3 film(vec3 c){
    vec3 a=c*(2.51*c+.03);
    vec3 b=c*(2.43*c+.59)+.14;
    return clamp(a/b,0.,1.);
}
void main(){
    vec3 bloom=texture(b0,uv).rgb*.115+texture(b1,uv).rgb*.109+
       texture(b2,uv).rgb*.116+texture(b3,uv).rgb*.135+texture(b4,uv).rgb*.16;
    // Local contrast filter. Sample the steepest gradient only at high-contrast edges.
    vec2 px=1./vec2(textureSize(sceneMap,0));
    vec3 center=texture(sceneMap,uv).rgb;
    vec3 lr=texture(sceneMap,uv-vec2(px.x,0.)).rgb+texture(sceneMap,uv+vec2(px.x,0.)).rgb;
    vec3 tb=texture(sceneMap,uv-vec2(0.,px.y)).rgb+texture(sceneMap,uv+vec2(0.,px.y)).rgb;
    float span=abs(dot((lr+tb)*.25-center,luma));
    float weight=mix(-.38,.33,smoothstep(.005,.12,span));
    vec3 col=max(vec3(0),mix(center,(lr+tb)*.25,weight))+bloom;
    vec2 q=(uv-.5)*vec2(view.w,1.);
    q.x+=.002*sin(q.y*3.+.7*t);
    float streaks=drops(q*175.,12.,.45)+.49*drops(q*265.,16.,44.)+.72*drops(q*79.,7.,5.);
    col+=streaks*weather.x*(.018*fill+.004+arc*.009*(discharge.z+discharge.w*.37))*(1.-smoothstep(.05,.4,dot(col,luma)));
    col*=1.-.67*dot(uv-.5,uv-.5);
    col=pow(film(col),vec3(.4545));
    col+=.023*(hash(gl_FragCoord.xy+t*.001)-.5);
    frag=vec4(col,1.);
}`;
