in vec2 uv;
out vec4 frag;
uniform sampler2D inputMap;
uniform float first;
vec3 sampleLight(vec2 p) {
    vec3 l=unpackLight(texture(inputMap,p));
    float m=max(max(l.x,l.y),l.z);
    return l*mix(1.,smoothstep(.17,1.2,m),first);
}
void main(){
    vec2 r=1./vec2(textureSize(inputMap,0));
    vec3 col=sampleLight(uv)*4.;
    col+=sampleLight(uv+r)+sampleLight(uv-r);
    col+=sampleLight(uv+r*vec2(1.,-1.))+sampleLight(uv+r*vec2(-1.,1.));
    frag=packLight(col*.125,1.);
}
