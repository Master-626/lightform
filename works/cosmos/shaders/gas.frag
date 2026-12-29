// Periodic strips of plasma. The first coordinate is one revolution.
// Interpolating the columns explicitly makes each octave close at that seam.
uniform sampler2D uRandom;
vec4 field(vec2 p, vec2 cells) {
    vec2 x = p * cells;
    vec2 i = floor(x), f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    vec2 a = vec2(mod(i.x, cells.x), i.y + f.y);
    vec2 b = vec2(mod(i.x + 1., cells.x), a.y);
    return mix(textureLod(uRandom,(a + 0.5)/512.,0.),
               textureLod(uRandom,(b + 0.5)/512.,0.), f.x) - 0.5;
}
void main() {
    vec2 p = uv;
    p.x += p.y * 0.42;
    vec4 tide = field(p,vec2(7.,21.)) + 0.57*field(p+0.13,vec2(22.,51.))
              + 0.31*field(p,vec2(49.,100.));
    vec2 q = p + 0.019 * tide.xy + 0.004 * field(p,vec2(132.,207.)).yz;
    vec4 swirls = field(q,vec2(18.,58.)) + 0.62*field(q,vec2(45.,132.))
                + 0.43*field(q,vec2(94.,255.)) + 0.25*field(q,vec2(187.,533.))
                + 0.17*field(q,vec2(414.,1041.));
    vec2 stream = p + vec2(0.004,0.0013)*swirls.zw + vec2(0.006,0.004)*tide.zw;
    vec4 bands = field(stream,vec2(9.,82.)) + 0.8*field(stream,vec2(17.,224.))
               + 0.61*field(stream,vec2(29.,527.)) + 0.45*field(stream,vec2(115.,945.));
    // Pinch the narrow ridges around the larger eddies. A separate
    // channel stores puffs of gas with a much shorter angular extent.
    vec2 ribbon = p + vec2(0.006,0.006)*tide.yw + 0.0019*swirls.zy;
    vec4 ridges = 0.62*field(ribbon,vec2(5.,213.))
                + 0.58*field(mix(p,ribbon,0.66),vec2(10.,511.))
                + 0.47*field(mix(p,ribbon,0.38),vec2(16.,891.));
    vec2 curls = uv + vec2(0.0031,0.016)*swirls.zy + vec2(0.003,0.016)*tide.xz;
    vec4 vapor = field(curls,vec2(165.,34.))
               + 0.63*field(curls,vec2(333.,74.))
               + 0.34*field(curls,vec2(672.,142.));
    fragColor = 0.5 + vec4(0.68 * swirls.x + 0.27 * tide.w, 0.65 * bands.y,
                           0.84 * ridges.z, 0.76 * vapor.w);
}
