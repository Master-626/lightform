precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler3D;
uniform mat3 basis; // right, up, forward
uniform vec3 eye;
uniform vec2 size;
uniform vec2 lens;
uniform vec2 jitter;
uniform vec3 sun;
uniform vec3 beam;
uniform vec3 ambient;
uniform float time;
uniform float warmth;
uniform float dusk;
uniform sampler2D grain;
uniform sampler3D vapor;

float sat(float f){return clamp(f,0.,1.);}
float sq(float f){return f*f;}
float noise(vec2 p){return texture(grain,p).x;}
float air(vec3 p){return textureLod(vapor,p,0.).x;}
const float near=5.;
const float far=53000.;
vec4 project(vec3 world){
    vec3 v=(world-eye)*basis;
    float z=((far+near)*v.z-2.*far*near)/(far-near);
    return vec4(v.xy/lens-jitter*v.z,z,v.z);
}
vec3 ray(vec2 uv){
    return normalize(basis*vec3((uv*2.-1.+jitter)*lens,1.));
}
float depthAt(float d){
    return near*far/(near+(1.-d)*(far-near));
}
vec4 packLight(vec3 x,float a){
#ifdef LDR
    return vec4(sqrt(max(vec3(0.),x*.25)),a);
#else
    return vec4(x,a);
#endif
}
vec3 unpackLight(vec4 x){
#ifdef LDR
    return 4.*x.rgb*x.rgb;
#else
    return x.rgb;
#endif
}
