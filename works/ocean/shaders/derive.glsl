uniform sampler2D field, oldFoam;
uniform vec3 tiles;
uniform float dt, foam, travel;
uniform int n, layer, reset;
layout(location=0) out vec4 displacement;
layout(location=1) out vec4 surface;

vec4 sampleWave(ivec2 p) {
    return texelFetch(field, (p & (n-1)) + ivec2(0, layer*n), 0).zxwy / 1024.;
}
void main(){
    ivec2 p = ivec2(gl_FragCoord.xy);
    vec4 d = sampleWave(p);
    float spacing = tiles[layer] / float(n);
    vec3 dx = vec3(1,0,0) + (sampleWave(p+ivec2(1,0)).xyz - sampleWave(p-ivec2(1,0)).xyz) / (2.*spacing);
    vec3 dz = vec3(0,0,1) + (sampleWave(p+ivec2(0,1)).xyz - sampleWave(p-ivec2(0,1)).xyz) / (2.*spacing);
    float squish = 1. - cross(dz,dx).y;
    float limit = pow(travel,vec3(1.,1.46,1.9)[layer]);
    d.xz *= limit;
    dx.xz = mix(vec2(1,0),dx.xz,limit);
    dz.xz = mix(vec2(0,1),dz.xz,limit);
    vec3 normal = cross(dz,dx);
    float J = normal.y;
    vec2 slope = normal.xz / max(.28, J);
    float source = smoothstep(.48 - .20*foam, .64 - .14*foam, squish);
    float earlier = smoothstep(.29 - .066*foam, .44 - .05*foam, d.w);
    float faded = reset == 1 ? 0.0 : texelFetch(oldFoam,p,0).a * exp(-dt * vec3(.76,1.15,2.4)[layer]);
    surface = vec4(slope, squish, max(faded, max(source, earlier*.59)));
    displacement = vec4(d.xyz, J);
}
