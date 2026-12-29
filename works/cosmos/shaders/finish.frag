uniform sampler2D uSource, uLight, uRandom, uScatter;
uniform float uBloom;
uniform vec2 uOffset;
vec3 toDisplay(vec3 x) {
    return mix(12.92*x, 1.055*pow(x,vec3(1./2.4))-0.055,step(0.0031308,x));
}
vec3 film(vec3 c) {
    // A soft toe and a long shoulder in linear RGB.
    c = max(c,vec3(0.));
    return (c*(2.35*c+0.058))/(c*(2.29*c+0.77)+0.17);
}
void main() {
    vec2 xy = 2.*uv-1.;
    vec3 scene = decode(texture(uSource,uv));
    vec3 light = decode(texture(uLight,uv));
    // Sample an extra wide lobe from a coarse level of the bloom pyramid.
    vec2 offset = vec2(0.038,0.);
    vec3 scatter = decode(texture(uScatter,uv+offset)) + decode(texture(uScatter,uv-offset));
    vec3 haze = light*0.47 + scatter*0.017;
    vec3 color = scene + haze*uBloom;
    color *= 1.0-0.31*dot(xy,xy);
    color = toDisplay(film(color));
    color += vec3(0.004,0.005,0.009);
    vec2 noise = texelFetch(uRandom,(ivec2(gl_FragCoord.xy + uOffset)) & 511,0).xy;
    color += (noise.x+noise.y-1.) * (0.014 + 0.018*sqrt(color.g));
    fragColor = vec4(color,1.);
}
