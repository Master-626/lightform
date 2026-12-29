#include world
uniform sampler2D scene;
uniform sampler2D haze;
uniform sampler2D history;
uniform bool accumulate;
uniform float priorStation;
uniform float priorZoom;
uniform vec2 priorLook;
uniform vec2 priorAngles;
uniform vec2 priorPan;

// Bilateral weights stop light leaking from the sky onto the foreground.
vec3 volume(float depth){
    vec3 glow=vec3(0.);
    float weight=0.;
    vec2 cell = 1./vec2(textureSize(haze,0));
    for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++){
        vec4 sampleLight=getLight(haze,uv+vec2(i,j)*cell*.81);
        float w=1./(1.+abs(sampleLight.w-depth)*1.6+float(i*i+j*j)*.25);
        glow += sampleLight.rgb*w;
        weight += w;
    }
    return glow/weight;
}

vec3 temporal(vec4 base,vec3 scatter,vec3 lo,vec3 hi,vec3 eye,vec3 rd,float water) {
    vec3 radiance = base.rgb+scatter;
    vec3 oldEye;
    mat3 priorRig=pose(priorStation,priorLook,priorAngles,priorPan,oldEye);
    vec3 ray=base.a*rd;
    if(base.a<HORIZON-1.) ray+=eye-oldEye;
    vec3 local=ray*priorRig;
    vec2 size = min(viewport.y,viewport.x*1.27)/viewport;
    if(local.z<=.01) return radiance;
    vec2 previousUV = .5+local.xy/local.z*size*priorZoom/1.13;
    if(any(greaterThan(abs(previousUV-.5),vec2(.5)))) return radiance;
    vec4 old=getLight(history,previousUV);
    float depthError=abs(length(ray)-old.a)/max(1.,old.a);
    float valid=1.-smoothstep(.018,.075,depthError);
    // Clip history to the local color envelope. This rejects old highlights
    // on moving water and at silhouettes without smearing black into the sky.
    vec3 margin=.005+.13*(hi-lo);
    vec3 prev=clamp(old.rgb,max(vec3(0.),lo+scatter-margin),hi+scatter+margin);
    float weight=valid*mix(.62,.43,water);
    vec3 mean=mix(sqrt(radiance),sqrt(prev),weight);
    return mean*mean;
}
void main(){
    vec4 base=getLight(scene,uv);
    vec3 eye;
    mat3 rig=flight(eye);
    vec3 rd=viewRay(rig,uv);
    float height=eye.y+rd.y*base.w;
    float water=(1.-smoothstep(.013,.035,abs(height)/eye.y))*step(base.w,HORIZON-1.);
    vec3 lo=base.rgb, hi=vec3(0.), neighbours=vec3(0.);
    if(accumulate || base.w<HORIZON-1.){
        // Average reflected highlights across the pixel footprint in
        // perceptual space. A shoreline must not bleed into the river.
        float weight=0.;
        for(int i=0;i<4;i++){
            vec2 delta=vec2(i<2?1.:-1.,0.);
            if(i%2==0) delta=delta.yx;
            vec4 v=getLight(scene,uv+delta/viewport);
            hi=max(hi,v.rgb);
            lo=min(lo,v.rgb);
            float valid=1.-smoothstep(.03,.1,abs(v.w-base.w)/max(1.,base.w));
            neighbours+=sqrt(v.rgb)*valid;
            weight+=valid;
        }
        if(weight>1.5){
            // Keep highlights that continue along a vein or a ledge.
            // A single hot texel would otherwise light up all bloom levels.
            float peak=max(base.r,max(base.g,base.b));
            float limit=mix(.12,.07,water)+mix(2.3,1.65,water)*max(hi.r,max(hi.g,hi.b));
            base.rgb*=mix(1.,limit/max(limit,peak),.87);
            vec3 filtered=mix(sqrt(base.rgb),neighbours/weight,.37);
            base.rgb=mix(base.rgb,filtered*filtered,water);
            lo=min(lo,base.rgb);
        }
        hi=max(hi,base.rgb);
    }
    vec3 scatter=volume(base.w);
    vec3 centerRay=viewRay(rig,uv-jitter/viewport);
    vec3 color=accumulate ? temporal(base,scatter,lo,hi,eye,centerRay,water) : base.rgb+scatter;
    frag=storeLight(color,base.w);
}
