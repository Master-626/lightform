#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 uv;
uniform sampler2D uInput;
uniform vec2 uRadius;
uniform int uExtract;
out vec4 result;

vec3 sampleLight(vec2 q){
    vec3 c=texture(uInput,uv+q*uRadius).rgb;
    float l=max(max(c.r,c.g),c.b);
    return uExtract==1?c*smoothstep(.32,1.65,l):c;
}
void main(){
    vec3 c=sampleLight(vec2(0.))*.25;
    c+=(sampleLight(vec2(-1.,0.))+sampleLight(vec2(1.,0.))+
        sampleLight(vec2(0.,-1.))+sampleLight(vec2(0.,1.)))*.125;
    c+=(sampleLight(vec2(1.,-1.))+sampleLight(vec2(-1.,1.))+
        sampleLight(vec2(-1.))+sampleLight(vec2(1.)))*.0625;
    result=vec4(c,1.);
}
