#version 300 es
precision highp float;
#include <radiance>
uniform sampler2D source;
uniform float threshold;
in vec2 uv;
out vec4 pixel;
vec3 readLight(vec2 p){return unpackLight(texture(source,p).rgb);}
void main(){
    vec2 dx=1./vec2(textureSize(source,0));
    vec3 a=readLight(uv)*4.;
    a+=readLight(uv+dx);
    a+=readLight(uv-dx);
    a+=readLight(uv+dx*vec2(-1.,1.));
    a+=readLight(uv+dx*vec2(1.,-1.));
    a*=.125;
    float m=max(max(a.r,a.g),a.b);
    pixel=vec4(packLight(a*mix(1.,smoothstep(.06,.72,m),threshold)),1.);
}
