// Shared noise texels store four independent random fields. Interpolate
// displaced slices to sample continuous clouds on the celestial sphere.
uniform sampler2D uRandom;
vec3 cloud(vec3 p) {
    vec3 f = fract(p);
    f = f*f*(3.0-2.0*f);
    vec3 i = floor(p);
    vec2 c = i.xy + f.xy + 0.5 + i.z * vec2(31.,123.);
    return mix(textureLod(uRandom,c/512.,0.).xyz,
               textureLod(uRandom,(c+vec2(31.,123.))/512.,0.).xyz, f.z) - 0.5;
}
vec3 fractal(vec3 p) {
    vec3 s = vec3(0.);
    float a = 0.95;
    for(int i=0; i<8; ++i) {
        s += cloud(p) * a;
        p = p.yzx * 2.11 + 16.23;
        a *= 0.62;
    }
    return s;
}
void main(){
    vec2 a = (uv-0.5) * vec2(2.*PI, PI);
    vec3 d = vec3(sin(a.x)*cos(a.y),sin(a.y),-cos(a.x)*cos(a.y));
    vec3 warp = fractal(d*4.6);
    vec3 s = fractal(d*13. + 0.94*warp);
    vec3 dust = fractal(d*46. + s*1.24 + 1.25*warp);
    float h = dot(d,normalize(vec3(-0.51,1.,0.114))) - 0.021
              + 0.105*warp.r + 0.035*s.z;
    float band = exp(-abs(h)*8.);
    float knots = 0.5+0.76*s.x+0.64*warp.y+0.49*dust.z;
    float lace = abs(h) + 0.035*(s.g + 0.5*dust.g);
    float clarity = smoothstep(-0.02,0.085,lace);
    float density = max(0.0, 0.42+knots);
    float core = band*density*density*(0.10+0.90*clarity);
    float gas = (0.16 + band)*pow(max(0.,0.44 + warp.b + 0.45*s.r + 0.46*dust.x),2.);
    float veil = max(0., (0.20 + 0.65*s.b + 0.7*warp.g + 0.51*dust.g)*exp(-abs(h)*5.));
    fragColor = vec4(sqrt(vec3(core,gas,veil)*0.24),1.);
}
