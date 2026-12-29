#include world
uniform sampler2D sunMap;
uniform sampler2D scene;

void main(){
    palette();
    vec3 eye;
    mat3 rig=flight(eye);
    vec3 rd=viewRay(rig,uv);
    vec2 corner=mapCorner();
    float end = getLight(scene,uv).a;
    float distanceToFog = min(58.,end);
    const int SLICES = 28;
    float stepSize=distanceToFog/float(SLICES);
    float fog=0.;
    float cloud=0.;
    float jitter=randomField(gl_FragCoord.xy-.5).w;
    vec3 p=eye+rd*stepSize*jitter;
    float t = stepSize*jitter;
    for(int i=0;i<SLICES;i++) {
        vec2 planar = (p.xz-p.y*keyDir.xz/keyDir.y-corner)/SPAN;
        float block=textureLod(sunMap,planar,0.).x*35.-2.;
        float beam=smoothstep(-.8,1.1,p.y-block);
        // Beyond the chart we are above the ridge or outside the
        // channel. Do not extrude the last blocker across the sky.
        vec2 border=min(planar,1.-planar)*SPAN;
        beam=mix(1.,beam,smoothstep(0.,3.,min(border.x,border.y)));
        // An advected layer of river mist with a broken upper edge.
        vec4 drift=noise4(p.xz*vec2(.42,.29)+vec2(.096,-.024)*clock);
        float low=exp(-1.87*max(0.,p.y-.23-.69*drift.x));
        low*=.22+1.58*drift.z*drift.z;
        float atten=exp(-t*.056-.07*p.y);
        fog+=beam*atten*(.56+1.8*low);
        cloud+=low*atten*smoothstep(1.,10.,t);
        t+=stepSize;
        p+=rd*stepSize;
    }
    float align=max(0.,dot(rd,disk));
    float angular=.18+.82*pow(align,6.);
    vec3 scattering=sun*angular*(preset==1?.51:1.)*fog*.0082;
    scattering+=(mist+.19*sun)*(.21+angular)*cloud*.014;
    scattering*=1.-.72*smoothstep(65.,104.,end)*smoothstep(.075,.19,rd.y);
    frag=storeLight(scattering*stepSize,end);
}
