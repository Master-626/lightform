export const header = `#version 300 es
precision highp float;
precision highp sampler3D;
in vec2 uv;
out vec4 frag;
uniform vec4 view; // facing, field height, horizon, aspect
uniform vec3 eye, sun, dusk, zenith, fill, arc, solar;
uniform vec4 weather; // rain, erosion, direct light, daylight
uniform vec4 discharge; // x, z, return stroke, sheet
uniform vec3 sheet,secondary;
uniform float t;
uniform sampler3D noiseMap;
uniform sampler2D skyMap, lightMap, sceneMap;
const vec3 luma=vec3(.2126,.7152,.0722);
float sat(float x){return clamp(x,0.,1.);}
float hash(vec2 p) {
    vec3 q=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
    q+=dot(q,q.yzx+19.19);
    return fract((q.x+q.y)*q.z);
}
vec4 noise3(vec3 p){return textureLod(noiseMap,p,0.);}
vec3 ray(vec2 v){
    vec2 p=(v-vec2(.5,view.z))*vec2(view.w,1.)*view.y;
    float c=cos(view.x),s=sin(view.x);
    return normalize(vec3(c*p.x+s,p.y,c-s*p.x));
}
vec2 upper(vec2 v) { return vec2(v.x,(v.y-view.z)/(1.-view.z)); }
vec2 screen(vec2 v) {return vec2(v.x,v.y*(1.-view.z)+view.z);}
`;

export const volume = header + `
uniform sampler3D cell;
uniform float steps, jitter, blend;
uniform sampler2D prior;
float phase(float mu,float g){
    return (1.-g*g)*pow(1.+g*g-2.*mu*g,-1.5);
}
float wisps(vec2 p){
    vec4 n=noise3(vec3(p.x*.31,p.y*1.45,1.07));
    vec4 b=noise3(vec3(p.x*.82,p.y*3.1,.17)+.044*n.yxz);
    vec3 q=vec3(p.x*2.2,p.y*6.5,.313)+.247*b.rgb;
    vec4 d=noise3(q);
    vec4 f=noise3(vec3(p.x*6.4,p.y*18.4,.8)+d.gbr*.179);
    return smoothstep(.32,.69,n.y*.49+b.z*.26+n.r*.16+d.x*.205+f.w*.103-.132);
}
vec3 air(vec3 r,float mu){
    float y=max(r.y,0.);
    float a=acos(clamp(mu,-1.,1.));
    float east=exp(-a*a*1.75);
    vec3 fog=mix(dusk,sun*.65,east*.61);
    vec3 col=mix(fog,zenith,1.-exp(-y*(weather.w>1.1?7.5:4.9)));
    col+=sun*(.078*exp(-a*1.75)+.29*exp(-a*6.5)+.76*exp(-a*23.));
    vec2 p=vec2(atan(r.x,r.z)+.001*t,y+.038*r.x);
    float v=wisps(p*.83+vec2(.7,.5)+.16*y);
    col=mix(col,fill*1.15+sun*east*.38,v*.54);
    float band=wisps(p*vec2(1.15,2.3)+vec2(1.7,5.21)+.26*y);
    col=mix(col,fill*.17+sun*east*.072,band*smoothstep(.035,.14,y)*.56);
    col+=sun*vec3(1.,.83,.37)*(1.9*exp(-a*50.)+5.5*(1.-smoothstep(.011,.016,a)))*max(0.,1.-band*1.12);
    if(weather.w>1.1) {
        // Low light streams through gaps in the high haze as the squall recedes.
        vec2 fromSun=r.xy/r.z-solar.xy/solar.z;
        vec2 dir=fromSun/max(.0001,length(fromSun));
        float lanes=noise3(vec3(dir*.71,.001*t)).g;
        float rays=noise3(vec3(dir*2.45,.002*t)).r;
        col+=sun*vec3(.83,.62,.24)*(.05+.53*lanes*lanes+.21*rays)*
             exp(-a*4.8)*(1.-smoothstep(-.01,.07,fromSun.y));
        col+=sun*vec3(.75,.68,.34)*.44*exp(-a*12.2);
        col=mix(col,zenith,.45*smoothstep(.26,.645,r.y));
    }
    if(weather.w<.1) {
        vec2 grid=vec2(atan(r.x,r.z),asin(r.y))*107.;
        float star=hash(floor(grid));
        col+=vec3(.65,.79,1.)*smoothstep(.987,1.,star)*exp(-dot(fract(grid)-.5,fract(grid)-.5)*101.)*.48*smoothstep(.08,.43,y);
    }
    return col;
}
void main(){
    vec3 r=ray(screen(uv));
    float mu=dot(solar,r);
    vec3 col=air(r,mu);
    vec3 scattered=vec3(0);
    float tr=1., boltVisibility=1.;
    float fl=discharge.z, gl=discharge.w;
    float j=fract(hash(gl_FragCoord.xy)+jitter);
    float hg=.829*phase(mu,.57)+.171*phase(mu,-.33);
    vec3 edgeLight=sun*(.155*hg+.24)*weather.z;
    vec3 lamp=vec3(discharge.x,2.78,discharge.y);
    vec3 extra=vec3(secondary.x,2.28,secondary.y);
    float lightDist=(discharge.y-eye.z)/r.z;
    vec3 wind=vec3(-.054*t,-.008*t,.014*t);
    float start=max((5.-eye.z)/r.z,1.12/max(r.y,.00001));
    float stop=min((22.-eye.z)/r.z,min(11.96/max(r.y,.00001),28.));
    float stride=clamp((stop-start)/steps,.049,.54);
    float dist=start+j*stride;
    for(int i=0;i<146;i++){
        if(dist>stop||tr<.0025) break;
        vec3 p=eye+dist*r;
        vec3 w=p+wind*vec3(.4+.1*p.y,1.,1.);
        vec3 warp=noise3(w*.115).gba-.5;
        vec3 q=p+vec3(warp.x*.42,warp.y*.163,warp.z*.5)
                 +vec3(.27*sin(.11*t+.53*p.y),.078*cos(.21*t+p.x),.06*sin(.13*t));
        if(weather.w>1.1){
            q.x+=1.6+.12*p.y;
            q.y-=.37;
        }
        vec3 st=(q-vec3(-16.,0.,4.))/vec3(32.,12.,20.);
        vec4 field=textureLod(cell,st,0.);
        if(field.x>.007){
            vec4 textureA=noise3(w*.406+warp*.088)-.5;
            vec4 textureB=noise3(w*1.31+.108*textureA.yzw+wind*.156)-.5;
            float e=textureA.x*.46+textureA.y*.285+textureB.x*.18+textureB.z*.133;
            float rho=sat(field.r*(1.05+e)-weather.y+e*.86);
            float opacity=1.-exp(-rho*stride*5.25);
            float transmission=sat(field.g*(1.+.14*e));
            float sky=sat(field.b*(1.+.67*e));
            float altitude=smoothstep(1.42,8.2,p.y);
            float direct=pow(transmission,5.7)+.21*transmission*transmission+.04*transmission;
            vec3 light=edgeLight*direct*(.46+.54*smoothstep(.04,.83,rho));
            light+=fill*(.029+.056*altitude + pow(sky,2.2)*(1.05+.72*altitude));
            light+=dusk*.009*(1.-altitude);
            float key=sat(field.a*(1.07+.42*e+.13*textureB.y));
            light+=(sun*.139+fill*.17)*pow(key,2.36)*(.18+.84*altitude);
            // A pair of internal sources and the upper portion of the channel.
            vec3 delta=p-lamp;
            delta.y-=clamp(delta.y,-1.74,.34);
            float range2=dot(delta,delta);
            vec3 rel=(p-sheet)*vec3(.8,1.23,1.);
            float distance2=dot(rel,rel);
            float scatter=(fl*.68*exp(-.51*range2)/(.36+range2)
                        +gl*1.03*exp(-.24*distance2)/(.6+distance2));
            if(secondary.z>0.){
                vec3 d=p-extra;
                float r2=dot(d,d);
                scatter+=secondary.z*.73*exp(-.4*r2)/(.34+r2);
            }
            light+=arc*scatter*(.041+1.45*sky+.20*rho+.83*e);
            light=mix(light,dusk,.13*smoothstep(9.,26.,dist));
            scattered+=tr*opacity*light;
            tr*=1.-opacity;
            if(dist<lightDist)boltVisibility=tr;
        }
        dist+=stride;
    }
    col=col*tr+scattered;
    // Slant precipitation spans a second, shallow volume below cloud base.
    float wet=weather.x;
    if(r.y<.45){
        float through=1.;
        vec3 rain=vec3(0);
        for(int i=0;i<14;i++){
            float z=7.5+(float(i)+j)*.73;
            vec3 p=eye+r*((z-eye.z)/r.z);
            if(p.y>3.75)break;
            vec2 xz=vec2(p.x+.32*p.y,z);
            float wall=exp(-dot((xz-vec2(-.7,13.))/vec2(4.7,3.9),(xz-vec2(-.7,13.))/vec2(4.7,3.9)));
            xz.x-=t*.064;
            vec4 b=noise3(vec3(xz*.098,p.y*.012));
            vec4 f=noise3(vec3(xz.x*1.35+xz.y*.013,xz.y*.133,p.y*.015+t*.012));
            float flow=p.x+p.y*.34-.052*t;
            float gust=noise3(vec3(flow*1.22+.05*b.x,p.y*.024,t*.023)).a;
            float filament=.05+gust*.65+.39*noise3(vec3(flow*4.89+.081*gust,p.y*.032,t*.031)).b;
            float strength=wall*(.04+b.y*.71+f.y*.47)*(.39+filament*1.53);
            float rho=wet*strength*(1.-smoothstep(1.9,3.28,p.y));
            vec3 light=fill*(.081+.11*b.r+.1*f.r)*(.02+1.62*filament)+dusk*.01;
            vec3 delta=p-lamp;
            delta.y*=.29;
            float d2=dot(delta,delta);
            light+=arc*(fl*.185/(.23+d2)+gl*.16/(1.+.2*d2));
            if(secondary.z>0.){
                vec2 d=p.xz-extra.xz;
                light+=arc*secondary.z*.16/(.34+dot(d,d));
            }
            float a=1.-exp(-rho*.49);
            rain+=through*a*light;
            through*=1.-a;
        }
        col=mix(col,col*through+rain,smoothstep(-.105,.025,r.y)*(.99-.79*smoothstep(.14,.36,r.y)));
        col+=arc*fl*.176*exp(-length((r.xz-normalize(lamp.xz-eye.xz))*43.))*exp(-r.y*2.4);
    }
    frag=mix(vec4(col,boltVisibility),texture(prior,uv),blend);
}
`;
