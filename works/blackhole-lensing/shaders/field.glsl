// A seamless material atlas. All noise coordinates wrap, including the warp
// itself, so the gas can cross the azimuthal seam without a discontinuity.
uniform sampler2D randomField;
float lattice(vec2 p, float frequency) {
    vec2 q = p * frequency;
    vec2 f = fract(q);
    vec2 i = floor(q);
    vec4 n = vec4(
        texelFetch(randomField, ivec2(mod(i, frequency)), 0).r,
        texelFetch(randomField, ivec2(mod(i+vec2(1,0), frequency)), 0).r,
        texelFetch(randomField, ivec2(mod(i+vec2(0,1), frequency)), 0).r,
        texelFetch(randomField, ivec2(mod(i+1., frequency)), 0).r);
    f = f*f*f*(f*(f*6.-15.)+10.);
    return mix(mix(n.x,n.y,f.x), mix(n.z,n.w,f.x),f.y)-0.5;
}
float fbm(vec2 p, float freq) {
    float f = 0., w = 1.;
    for (int i=0; i<6; i++) {
        f += w*lattice(p, freq);
        freq *= 2.;
        w *= 0.64;
        p += vec2(.526,.71);
    }
    return f;
}
void main(){
    vec2 p = uv;
    vec2 drift = vec2(fbm(p+.4,4.),fbm(p,4.));
    vec2 a = p + .033*drift;
    float b = fbm(a, 8.);
    vec2 v = a + .014*vec2(b,fbm(a+.36,8.));
    float grain = fbm(v+.27,16.);
    float ridges = fbm(v*vec2(1,3),8.);
    float lace = 1.-smoothstep(0.,.25,abs(ridges));
    frag = clamp(vec4(.5+.42*b+.21*grain,
                      .5+.36*ridges+.25*grain+.18*(lace-.5),
                      .5+.45*drift.x,
                      .5+.45*drift.y),0.,1.);
}
