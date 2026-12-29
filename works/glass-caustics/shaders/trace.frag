#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
#include "scene.h"

out vec4 result;
uniform sampler2D uHistory, uKey, uRim, uStone, uEntrance, uCutout;
uniform vec2 uSize;
uniform vec3 uEye, uRight, uUp, uForward;
uniform float uSlope, uFocus, uAperture, uPrism, uIntensity;
uniform int uPass, uSeed, uPreset;
uniform bool uMoving;
uniform vec4 uBand[BANDS];
uniform vec2 uHeight[BANDS];
uniform vec4 uBubble[56];
const int AIR=8;

const float EPS=.00035, INF=1000.;
const float SWEEP_START=5.65, SWEEP_RADIUS=8.4;
const int FLOOR=6, PLASTER=7;
#include "studio.glsl"
const float TAU=6.28318530718;

uint bits;
uint avalanche(uint x){
    x ^= x>>16u; x*=0x7feb352du; x^=x>>15u; x*=0x846ca68bu; return x^(x>>16u);
}
float random(){
    bits=bits*1664525u+1013904223u;
    uint s=bits;
    s=(s^(s>>((s>>28u)+4u)))*277803737u;
    return float(s^(s>>22u))*(1./4294967296.);
}
vec2 sampleDisk(vec2 u){
    float a=TAU*u.x;
    return sqrt(u.y)*vec2(cos(a), sin(a));
}
float square(float x){return x*x;}
float maximum(vec3 c){return max(max(c.x,c.y),c.z);}
float sat(float x){return clamp(x,0.,1.);}

// A flat backing with tangent quarter-cylinder returns and two side walls.
// The glass and the entire normal camera range lie inside the sweep.
struct Hit {float t; int id; vec3 n;};
Hit room(vec3 p, vec3 d,bool primary){
    float floorT=d.y<0.?-p.y/d.y:INF;
    float wallT=d.z<0.?(WALL-p.z)/d.z:INF;
    vec3 normal=vec3(0,0,1);
    const float start=SWEEP_START, radius=SWEEP_RADIUS;
    float x=p.x+d.x*min(floorT,wallT);
    if(abs(x)>start){
        float side=sign(x);
        vec2 rel=p.xz-vec2(side*start,WALL+radius);
        float a=max(1.e-9,dot(d.xz,d.xz));
        float b=dot(rel,d.xz);
        float det=b*b-a*(dot(rel,rel)-radius*radius);
        float t=(-b+sqrt(max(0.,det)))/a;
        vec2 arc=rel+t*d.xz;
        if(arc.y>0. || det<0.){
            t=side*d.x>1.e-6?(side*(start+radius)-p.x)/d.x:INF;
            normal=vec3(-side,0.,0.);
        }else normal=vec3(-arc.x,0.,-arc.y)/radius;
        if(t>EPS)wallT=t;
        // The photographer's end of the studio is open. Keep the backing
        // extended for very wide framing, but let return rays see the windows.
        if(!primary && d.z>0. && p.z+d.z*wallT>8.5)wallT=INF;
    }
    if(min(wallT,floorT)>=INF)return Hit(INF,0,vec3(0));
    if(floorT<wallT)return Hit(floorT,FLOOR,vec3(0,1,0));
    return Hit(wallT,PLASTER,normal);
}
void sphere(vec3 p,vec3 d,vec3 c,int id,inout Hit hit){
    vec3 q=p-c;
    float b=dot(q,d), disc=b*b-dot(q,q)+c.y*c.y;
    if(disc>0.){
        float s=sqrt(disc);
        float t=(-b-s)>EPS?-b-s:-b+s;
        if(t>EPS && t<hit.t)hit=Hit(t,id, (q+t*d)/c.y);
    }
}
void vessel(vec3 p,vec3 d,inout Hit hit){
    vec3 v=p-vec3(VX,0,VZ);
    // Clip against the circumscribed cylinder before testing any of the bands.
    float A=dot(d.xz,d.xz),B=dot(d.xz,v.xz),C=dot(v.xz,v.xz);
    // The axial and parallel cases can occur in a top-down close-up.
    A=max(A,1.e-12);
    float det=B*B-A*(C-1.211);
    if(det<0.)return;
    float radius=sqrt(det), near=max(0.,(-B-radius)/A), far=min(hit.t,(-B+radius)/A);
    if(near>=far)return;
    vec2 yy=v.y+d.y*vec2(near,far);
    vec2 yr=vec2(min(yy.x,yy.y),max(yy.x,yy.y));
    if(yr.y<0. || yr.x>LIP)return;

    for(int i=0;i<BANDS;i++){
        vec2 heights=uHeight[i];
        if(yr.x>heights.y || yr.y<heights.x)continue;
        vec4 band=uBand[i];
        float g=v.y-band.z;
        float a=A-band.y*d.y*d.y, b=B-band.y*d.y*g, c=C-band.x-band.y*g*g;
        float disc=b*b-a*c;
        if(disc<0.)continue;
        vec2 roots;
        if(abs(a)<1.e-7){
            if(abs(b)<1.e-8)continue;
            roots=vec2(-.5*c/b);
        }else roots=(-b+vec2(-1,1)*sqrt(disc))/a;
        vec2 h=v.y+roots*d.y;
        float t=INF;
        if(roots.x>EPS && h.x>=heights.x && h.x<heights.y)t=roots.x;
        if(roots.y>EPS && h.y>=heights.x && h.y<heights.y)t=min(t,roots.y);
        if(t<hit.t){
            vec3 q=v+d*t;
            hit=Hit(t,VASE,vec3(q.x,-band.y*(q.y-band.z),q.z)*band.w);
        }
    }
    vec3 caps=abs(d.y)>.0000001?(vec3(0.,.182,LIP)-v.y)/d.y:vec3(INF);
    vec3 q=(A*caps+2.*B)*caps+C;
    if(caps.x>EPS && caps.x<hit.t && q.x<.34711)hit=Hit(caps.x,VASE,vec3(0,-1,0));
    if(caps.y>EPS && caps.y<hit.t && q.y<.36165)hit=Hit(caps.y,VASE,vec3(0,1,0));
    if(caps.z>EPS && caps.z<hit.t && q.z>INNER_EDGE && q.z<OUTER_EDGE)hit=Hit(caps.z,VASE,vec3(0,1,0));
    if(hit.id!=VASE)return;
    vec3 x=v+hit.t*d;
    vec3 n=normalize(hit.n);
    if(dot(x.xz,n.xz)>0.){
        // Fine radial flutes fade out at the foot and at the polished lip.
        float amplitude=FLUTE*smoothstep(.035,.245,x.y)*(1.-.84*smoothstep(1.72,2.27,x.y))*(1.-smoothstep(2.6,3.11,x.y));
        float theta=atan(x.z,x.x);
        float phase=RIDGES*theta+x.y*.22+.76*sin(3.*theta+x.y*3.2)+.38*cos(theta*6.-x.y*4.8);
        float tilt=sin(phase)*amplitude*smoothstep(FLUTE_START,FLUTE_END,abs(dot(n,d)));
        n.y+=.11*tilt*cos(3.*theta+x.y*3.2);
        n=normalize(n+vec3(-n.z,0,n.x)*tilt);
    }
    hit.n=n;
}
Hit intersect(vec3 p,vec3 d,bool primary){
    Hit h=room(p,d,primary);
    #define BALL(i,x,z,r) sphere(p,d,vec3(x,r,z),i,h);
    BALLS
    vessel(p,d,h);
    return h;
}
// Small inclusions in the blown crystal. Their normals point into
// air so the two sides use the same glass/air boundary rules as the bowl.
void inclusions(vec3 p, vec3 d, inout Hit h){
    if(h.id!=CRYSTAL || dot(h.n,d)<0.)return;
    for(int i=0;i<56;i++){
        vec4 bubble=uBubble[i];
        vec3 q=p-bubble.xyz;
        float b=dot(q,d);
        vec3 perp=q-b*d;
        float det=bubble.w*bubble.w-dot(perp,perp);
        if(det<=0.)continue;
        float r=sqrt(det),t=-b-r;
        if(t<EPS)t=-b+r;
        if(t>EPS && t<h.t)h=Hit(t,AIR,-(q+d*t)/bubble.w);
    }
}
void optical(int id,float wave,out float ior,out vec3 absorb){
    if(id==AIR)id=CRYSTAL;
    ior=1.;absorb=vec3(0);
    #define GLASS(i,n,s,r,g,b) if(id==i){ior=n+s*wave;absorb=vec3(r,g,b);}
    GLASSES
}

// Octahedral lookup for the direct view of the studio and light cards.
uniform sampler2D uCards;
vec4 studioCards(vec3 d){
    vec2 v=d.xy/max(dot(abs(d),vec3(1)),.0001);
    if(d.z<0.)v=(1.-abs(v.yx))*octSign(v);
    return textureLod(uCards,.5+.5*v,0.);
}
vec3 backdrop(vec3 d){return studioCards(d).rgb;}
float occlusion(vec2 p,vec2 c,float r){
    vec2 v=(p-c)/r;
    return smoothstep(.07,.46,length(v))*(1.-.90/square(1.+dot(v,v)));
}
float contact(vec3 p,bool wall){
    if(wall)return .54+.46*smoothstep(.0,.55,p.y);
    float ao=(.45+.55*smoothstep(.0,.58,p.z-WALL));
    ao*=smoothstep(.50,.98,length(p.xz-vec2(VX,VZ)))*.91+.09;
    #define CONTACT(i,x,z,r) ao*=occlusion(p.xz,vec2(x,z),r);
    #undef BALL
    #define BALL CONTACT
    BALLS
    return ao;
}

vec2 atlas(vec3 p,bool wall){
    return vec2(.5+p.x/(CACHE_X*2.),(CACHE_Y+(wall?-p.y:p.z-WALL))/(CACHE_Y+CACHE_Z-WALL));
}
vec3 decode(vec3 e){return (exp2(e*e*12.)-1.)/16.;}
float canopy(vec2 x,float lod){
    vec2 at=vec2(.5,2./3.)+x/vec2(12.,-9.);
    float inner=textureLod(uCutout,at,lod).r;
    float outer=textureLod(uCutout,at,lod+1.25).r;
    return mix(.13,1.,mix(inner,outer,.34));
}
// The key is flagged in floor coordinates, the rim in wall coordinates.
// The smaller return opening catches the left shoulder of the vessel.
float keyWindow(vec2 xz){
    float q=xz.y-.455*xz.x;
    if(uPreset==1)q-=.59;
    if(uPreset==2){
        q=.47*xz.y+.575*xz.x;
        float band=1.-.92*smoothstep(-.2,.81,xz.x)*(1.-smoothstep(.016,.182,abs(q-.39)));
        return smoothstep(-1.26,-.83,q)*(1.-smoothstep(1.65,2.86,q))*band;
    }
    float beam=smoothstep(-1.60,-1.35,q)*(1.-smoothstep(1.61,2.31,q));
    beam*=1.-.34*(1.-smoothstep(.025,.23,abs(q-.89)));
    beam+=.51*(1.-smoothstep(.028,.20,abs(q+2.13)));
    return beam*(xz.x<-1.6?canopy(xz,3.53):1.);
}
float rimWindow(vec2 xy){
    float q=xy.y+.59*xy.x+.16;
    if(uPreset==1)q=xy.y+.71*xy.x+.63;
    if(uPreset==2)q=1.2*xy.y-.45*xy.x-.07;
    float mainBeam=smoothstep(1.09,1.68,q)*(1.-smoothstep(2.56,3.29,q));
    mainBeam+=.35*smoothstep(3.32,3.80,q)*(1.-smoothstep(3.88,4.24,q));
    mainBeam+=.43*(1.-smoothstep(.015,.16,abs(q-.91)));
    float side=(1.-smoothstep(.77,1.55,abs(xy.x+2.30)))*(1.-smoothstep(2.03,2.84,xy.y));
    if(xy.x>.65 && uPreset!=2)mainBeam*=canopy(xy,3.06);
    return max(mainBeam,.89*side);
}
vec2 windows(vec3 p){
    return vec2(keyWindow(p.xz-p.y*KEY.xz/KEY.y),rimWindow(p.xy-(p.z-WALL)*RIM.xy/RIM.z));
}
vec2 chart(vec2 uv,bool wall,float lod,float size){
    float margin=.5*exp2(ceil(lod))/size;
    uv.y=wall?min(.375-margin,uv.y):max(.375+margin,uv.y);
    return uv;
}
struct Cache {vec2 visibility; vec3 flux;};
Cache receiver(vec3 p,bool wall,float lod){
    vec2 uv=atlas(p,wall);
    float edge=smoothstep(0.,.063,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
    if(edge==0.)return Cache(vec2(1.),vec3(0));
    vec2 coord=chart(uv,wall,lod,float(textureSize(uKey,0).y));
    vec4 k=textureLod(uKey,coord,lod);
    vec4 r=textureLod(uRim,coord,lod);
    float level=max(0.,lod-1.);
    vec4 entry=textureLod(uEntrance,chart(uv,wall,level,float(textureSize(uEntrance,0).y)),level);
    entry=entry*vec4(12.,8.,12.,8.)-vec4(6.,2.5,6.,2.5);
    // A caustic can cross a shadow edge. Test the original incident beam,
    // not the receiver where the refracted rays finally land.
    vec3 flux=keyWindow(entry.xy)*sun*decode(k.rgb)+rimWindow(entry.zw)*lantern*decode(r.rgb);
    return Cache(mix(vec2(1.),max(vec2(0.),(vec2(k.a,r.a)-.05)/.95),edge),flux*uIntensity*edge);
}
vec3 bounceColor(vec3 p,vec3 d){
    Hit h=room(p,d,false);
    if(h.id==0)return backdrop(d);
    vec3 strip=vec3(0.);
    // Narrow overhead strip above the back of the set. Its reflection
    // traces the curvature of the rolled lip and the top of the spheres.
    if(d.z<-.04){
        float z=(WALL+.22-p.z)/d.z;
        if(z>EPS && z<h.t){
            vec2 q=p.xy+z*d.xy;
            float width=abs(q.y-3.77-.125*q.x);
            float silk=1.-smoothstep(.05,.23,width);
            float lamp=1.-smoothstep(.022,uMoving?.11:.06,width);
            float fade=1.-smoothstep(.61,1.76,abs(q.x+1.48));
            float edge=1.-smoothstep(.26,1.24,abs(q.x-1.91));
            vec3 gel=mix(sun,vec3(1),.44)*fade+vec3(.45,.74,1.)*edge;
            strip=gel*(4.1*silk+(uMoving?15.:24.)*lamp);
        }
    }
    // Finite side diffusers stand at x = +/-3.2. Only a panel in front
    // of the first opaque surface may replace its reflection.
    float t=(3.2-sign(d.x)*p.x)/max(.0001,abs(d.x));
    vec3 card=p+t*d;
    vec4 panel=vec4(0.);
    if(t>EPS && t<h.t && card.y>.04 && card.y<5.5 && card.z<4.5){
        panel=studioCards(d);
        panel.a*=smoothstep(.04,.64,card.y)*(1.-smoothstep(3.6,5.5,card.y));
        panel.a*=(1.-smoothstep(2.68,4.5,card.z))*smoothstep(0.,.58,h.t-t);
        panel.rgb=min(panel.rgb,vec3(uMoving?22.:55.));
        if(panel.a>.999)return panel.rgb;
    }
    p+=d*h.t;
    bool wall=h.id==PLASTER;
    Cache cache=receiver(p,wall,2.);
    vec2 shaft=windows(p)*cache.visibility;
    vec3 rgb=wall ? paint*(ambient+lantern*(.045+.47*shaft.y)) : stone*(ambient+.45*sun*shaft.x);
    // A grazing reflection in polished stone returns some sky light into
    // the underside of the glass. Keep it broad, and mask the incident sun.
    if(!wall){
        vec3 mirror=vec3(d.x,-d.y,d.z);
        float glaze=.035+.56*pow(1.-abs(d.y),4.);
        rgb+=glaze*(ambient*2.8+sun*shaft.x*11.*pow(max(0.,dot(mirror,KEY)),18.));
    }
    rgb+=.68*cache.flux;
    return mix(min(rgb*contact(p,wall),vec3(8.))+strip,panel.rgb,panel.a);
}
// Trace the reflection of the other glass pieces in a primary surface.
// The transmitted part of this branch uses the filtered studio estimate.
vec3 reflectedScene(vec3 p,vec3 d){
    Hit h=intersect(p,d,false);
    if(h.id==0 || h.id>=FLOOR)return bounceColor(p,d);
    vec3 n=normalize(h.n);
    if(dot(d,n)>0.)n=-n;
    p+=h.t*d;
    float ior;vec3 a;
    optical(h.id,0.,ior,a);
    float f=.044+.956*pow(1.+dot(n,d),5.);
    vec3 reflection=f*bounceColor(p,reflect(d,n));
    vec3 tint=exp(-a*(h.id==VASE?.28:1.25));
    vec3 t=refract(d,n,1./ior);
    if(h.id!=VASE){
        float len=2.*dot(-n,t)*(h.id==CRYSTAL?.925:(h.id==HONEY?.561:(h.id==PEARL?.332:.218)));
        p+=len*t;
        vec3 exitDir=normalize(2.*dot(t,n)*t-n);
        t=refract(t,exitDir,ior);
        tint=exp(-a*len);
    }
    return reflection+(1.-f)*tint*min(bounceColor(p,t),vec3(4.));
}

// Area light next-event estimate. Sampling an actual rectangle gives
// a smoothly widening penumbra in addition to the two collimated sources.
vec3 softbox(vec3 p,vec3 n,vec2 xi){
    vec3 delta=vec3(-3.6+2.25*xi.x,5.8,.8+2.45*xi.y)-p;
    vec3 d=normalize(delta);
    float w=max(0.,dot(d,n))*max(d.y,0.)/dot(delta,delta);
    if(w<=0.)return vec3(0.);
    // The broad overhead fill only needs a visibility test. Use a bulb
    // and a neck bound for its soft shadow, avoiding a second shell solve.
    Hit h=Hit(INF,0,vec3(0));
    #undef BALL
    #define BALL(i,x,z,r) sphere(p,d,vec3(x,r,z),i,h);
    BALLS
    sphere(p-vec3(0,-.20,0),d,vec3(VX,1.10,VZ),VASE,h);
    sphere(p-vec3(0,1.36,0),d,vec3(VX,.47,VZ),VASE,h);
    sphere(p-vec3(0,2.24,0),d,vec3(VX,.46,VZ),VASE,h);
    if(h.t*h.t<dot(delta,delta))return vec3(0);
    return sun*w*1.33;
}
vec3 shade(vec3 p,vec3 d,vec3 n,bool wall,float lod,bool direct,out vec3 material,out vec3 normal){
    vec2 coord=wall?vec2(p.x+sign(p.x)*(p.z-WALL),p.y):p.xz;
    vec3 tex=textureLod(uStone,coord*vec2(.207,.219),lod).rgb-.5;
    vec3 grain=textureLod(uStone,coord*.049+.42,max(0.,lod-1.7)).rgb-.5;
    vec2 bump=(tex.xy+.37*grain.xy)*.26;
    normal=normalize(n+(wall?vec3(bump.x*n.z,bump.y,-bump.x*n.x):vec3(bump.x,0.,bump.y)));
    material=(wall?paint:stone)*max(.19,1.+1.02*tex.z+.54*grain.z);
    Cache cache=receiver(p,wall,lod*.51);
    vec2 mask=cache.visibility;
    vec3 caustics=cache.flux;
    vec2 beam=windows(p);
    float ao=contact(p,wall);
    vec3 light;
    if(wall){
        float shaft=beam.y;
        float pool=exp(-.17*square(p.x+.18)-.29*square(p.y-.77));
        float warm=exp(-.35*square(p.x+.62)-.36*square(p.y-.14));
        float weight=exp(-.065*square(p.x)-.11*square(p.y-1.65));
        light=ambient*(.40+.61*pool)+lantern*(.02+1.30*shaft*weight+.42*warm)*max(0.,dot(normal,RIM))*mask.y;
        light+=sun*(.023*pool);
        light+=caustics*3.22;
    }else{
        float shaft=beam.x;
        float pool=exp(-.096*square(p.x-.21)-.28*square(p.z-.05));
        float key=.006+shaft*(.34+.53*pool)+.045*pool;
        light=ambient*(.18+.36*pool);
        light+=sun*max(0.,dot(normal,KEY))*mask.x*key;
        light+=lantern*max(0.,dot(normal,RIM))*mask.y*(.03+.29*pool);
        light+=caustics*(3.35+1.10*pool);
        // Sparsely polished flecks catch light on the otherwise matte stone.
        vec3 micro=normalize(n+vec3(tex.x,0,tex.y)*1.4);
        float glint=pow(max(0.,dot(micro,normalize(KEY-d))),115.);
        light+=glint*mask.x*sun*key;
    }
    if(direct)light+=softbox(p,n,uPass==0?vec2(.5):vec2(random(),random()))*(wall?.09:.48);
    return material*light*ao;
}
// Screen distance to the wall joint. Project the plane through
// the eye and the edge onto the sensor, including its tilt at oblique yaw.
float jointCoverage(vec3 p,vec3 d,float t,out vec3 foot,out vec3 normal){
    foot=vec3(p.x,0,WALL);
    normal=vec3(0,0,1);
    if(abs(p.x)>SWEEP_START){
        vec2 center=vec2(sign(p.x)*SWEEP_START,WALL+SWEEP_RADIUS);
        vec2 radial=center-p.xz;
        radial.y=max(0.,radial.y);
        normal.xz=normalize(radial);
        foot.xz=center-normal.xz*SWEEP_RADIUS;
    }
    vec3 plane=vec3(0.,dot(uEye-foot,normal),0.)-uEye.y*normal;
    vec2 grad=vec2(dot(uRight,plane),dot(uUp,plane));
    float pixel=2.*uSlope*t*dot(uForward,d)/uSize.y;
    float width=pixel*max(length(grad),.001);
    float distance=abs(dot(p-foot,plane));
    return .5*(1.-smoothstep(0.,width,distance));
}
vec3 path(vec3 p, vec3 d,float wave, out float first){
    vec3 light=vec3(0.), beta=vec3(1.);
    bool scattered=false;
    float distanceSoFar=0.;
    int limit=uMoving?9:15;
    for(int i=0;i<15;i++){
        if(i>=limit)break;
        Hit h=intersect(p,d,i==0);
        if(!scattered && i>0)inclusions(p,d,h);
        if(i==0){
            first=h.id>=FLOOR?h.t:-h.t;
            if(first>0.)wave=0.;
        }
        if(h.id==0){
            light+=beta*(scattered?min(backdrop(d),vec3(.45)):backdrop(d));
            break;
        }
        distanceSoFar+=h.t;
        p+=d*h.t;
        vec3 n=normalize(h.n);
        if(h.id==FLOOR || h.id==PLASTER){
            vec3 albedo,ns;
            bool wall=h.id==PLASTER;
            float footprint=distanceSoFar*uSlope*610./(uSize.y*max(.28,abs(dot(n,d))));
            float lod=clamp(log2(footprint)-1.49,0.,7.);
            vec3 value=shade(p,d,n,wall,lod,!scattered,albedo,ns);
            if(i==0 && uPass==0){
                vec3 foot,side;
                float coverage=jointCoverage(p,d,h.t,foot,side);
                if(coverage>0.){
                    vec3 other=wall?vec3(0,1,0):side;
                    vec3 edge=shade(foot,d,other,!wall,lod,true,albedo,ns);
                    value=mix(value,edge,coverage);
                }
            }
            light+=beta*(scattered?min(value,vec3(.70)):value);
            if(scattered || uMoving || uPass==0)break;
            // One additional non-delta scatter, with a mixture of a broad
            // stone reflection lobe and cosine-weighted diffuse interreflection.
            float spec=wall?0.:.018+.070*pow(1.-abs(dot(n,d)),5.);
            float pdf=wall?0.:.57;
            vec2 s=sampleDisk(vec2(random(),random()));
            if(random()<pdf){
                beta*=spec/pdf;
                d=normalize(reflect(d,ns)+.125*vec3(s.x,s.y,0));
                d.y=abs(d.y);
            }else{
                beta*=.050*albedo/(1.-pdf);
                float z=sqrt(max(.0,1.-dot(s,s)));
                d=wall?vec3(n.z*s.x+n.x*z,s.y,-n.x*s.x+n.z*z):vec3(s.x,z,s.y);
            }
            p+=n*EPS;
            scattered=true;
            continue;
        }
        if(scattered && i>2){
            light+=beta*min(vec3(.45),bounceColor(p,d))*.46;
            break;
        }
        float ior;
        vec3 extinction;
        optical(h.id,wave,ior,extinction);

        // Long, shallow striae from cooling the glass.
        if(h.id!=AIR){
            vec3 grain=sin(p.yzx*17.+sin(p.zxy*9.))+.58*sin(42.*p+sin(31.*p.yzx));
            float amplitude=h.id==VASE?.0046:(h.id==CRYSTAL?.0016:.0028);
            n=normalize(n+grain*amplitude*smoothstep(.02,.21,abs(dot(n,d))));
        }
        bool inside=dot(n,d)>0.;
        if(inside){
            beta*=exp(-extinction*h.t);
            n=-n;
        }
        if(maximum(beta)<.00045)break;
        float eta=inside?ior:1./ior;
        float ci=sat(-dot(n,d));
        float k=1.-eta*eta*(1.-ci*ci);
        float ct=sqrt(max(0.,k));
        float f=.5*(square((eta*ci-ct)/max(.000001,eta*ci+ct))+square((ci-eta*ct)/max(.000001,ci+eta*ct)));
        bool reflection=k<=0.;
        if(!reflection){
            if(!inside){
                // Split the first interface. The reflected branch uses the studio
                // approximation so even a single sample contains the softboxes.
                vec3 refl=i==0?reflectedScene(p+n*EPS,reflect(d,n)):min(bounceColor(p,reflect(d,n)),vec3(5.));
                light+=beta*f*(scattered?min(refl,vec3(.8)):refl);
                beta*=1.-f;
            }else if(h.id!=VASE && h.id!=AIR){
                // On a sphere the angle at the next internal hit is invariant.
                float rad=h.id==CRYSTAL?.925:(h.id==HONEY?.561:(h.id==PEARL?.332:.218));
                vec3 r=reflect(d,n);
                float t=2.*rad*ci;
                vec3 nn=n-r*t/rad;
                vec3 leave=ior*r+(ior*ci-ct)*nn;
                vec3 estimate=bounceColor(p+t*r,leave);
                light+=beta*f*(1.-f)*exp(-extinction*t)*(scattered?min(estimate,vec3(.5)):estimate);
                beta*=1.-f;
            }else if(uMoving || uPass==0 || f<.165){
                if(f>.55)reflection=true;
                else{
                    light+=beta*f*1.15*ambient;
                    beta*=1.-f;
                }
            }else reflection=random()<f;
        }
        if(reflection){
            d=reflect(d,n);
            p+=n*EPS;
        }else{
            d=normalize(eta*d+(eta*ci-ct)*n);
            p-=n*EPS;
        }
    }
    return light;
}

void main(){
    lights();
    ivec2 px=ivec2(gl_FragCoord.xy);
    // Use the same lens, path decisions and pixel jitter for consecutive
    // R/G/B probes. A full-color first pass seeds all three running means.
    int channel=(uPass+2)%3;
    int cycle=(uPass+2)/3;
    vec4 history=texelFetch(uHistory,px,0);
    // Red records the actual lens ray classification anew on every cycle.
    bool sharedSample=uPass>0 && (history.a>0. || uPrism==0.);
    if(sharedSample && channel!=0){
        result=history;
        return;
    }
    uint key=avalanche(uint(px.x)+uint(px.y)*198491317u+uint(uSeed));
    bits=key;
    vec2 jitter=fract(vec2(random(),random())+float(cycle)*vec2(.754877666,.569840296))-.5;
    vec2 lens=sampleDisk(fract(vec2(random(),random())+float(cycle)*vec2(.438578,.328173)));
    bits=avalanche(key+uint(cycle)*0x9e3779b1u);
    if(uPass==0){jitter=vec2(0);lens=vec2(0);}
    vec2 uv=(gl_FragCoord.xy+jitter-.5*uSize)/uSize.y;
    vec3 aim=uForward+2.*uSlope*(uRight*uv.x+uUp*uv.y);
    vec3 origin=uEye+uAperture*(lens.x*uRight+lens.y*uUp);
    vec3 ray=normalize(uEye+aim*uFocus-origin);
    // Overlapping sensor bands. Stratify through each response with a
    // separately scrambled irrational rotation, preserving RGB correlation.
    float xi=fract(float(avalanche(key^0x896f52a3u))*(1./4294967296.)+.61803399*float(cycle))-.5;
    float w=channel==0?-.405+.48*xi:(channel==1?-.055+.443*xi:.423+.609*xi);
    float first=0.;
    vec3 L=path(origin,ray,uPass==0?0.:uPrism*w,first);
    // A subpixel light can flash across many pixels when upscaled. Compress
    // its radiance before interpolation, with the same gain in each band.
    if(uMoving && first<0.){
        float peak=maximum(L);
        L/=1.+.26*max(0.,peak-1.45);
    }
    L=clamp(L,vec3(0),vec3(16.));
    if(any(isnan(L))||any(isinf(L)))L=vec3(0.);
    if(uPass==0){result=vec4(L,first);return;}
    // Keep center-ray depth for filtering. Its sign is only a one-cycle
    // tag, read by the other two probes with precisely the same camera ray.
    if(channel==0)history.a=first>0.?abs(history.a):-abs(history.a);
    float weight=1./(float(cycle)+.55);
    if(first>0. || uPrism==0.)history.rgb+=(L-history.rgb)*weight;
    else history[channel]+=(L[channel]-history[channel])*weight;
    result=history;
}
