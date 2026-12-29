uniform sampler2D source, bloom1, bloom2, bloom3, bloom4;
in vec2 uv;
out vec4 color;
vec3 tone(vec3 c) {
    c = max(c,vec3(0.));
    return clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);
}
float luma(vec3 c) {return dot(c,vec3(.2126,.7152,.0722));}

vec3 filterEdges() {
    vec2 texel = 1./vec2(textureSize(source,0));
    vec4 center = texture(source,uv);
    vec3 c = center.rgb;
    vec3 n = texture(source,uv+vec2(0,texel.y)).rgb;
    vec3 s = texture(source,uv-vec2(0,texel.y)).rgb;
    vec3 e = texture(source,uv+vec2(texel.x,0)).rgb;
    vec3 w = texture(source,uv-vec2(texel.x,0)).rgb;
    // Estimate subpixel coverage in the high-curvature direction. A
    // one-pixel dark line can have zero gradient at its centre.
    vec3 vertical = .5*(n+s), horizontal = .5*(e+w);
    float v = abs(luma(vertical-c)), h = abs(luma(horizontal-c));
    float contrast = max(v,h)/(.028+luma(c)*.55+.225*luma(vertical+horizontal));
    vec3 across = mix(horizontal,vertical,(v+.0001)/(v+h+.0002));
    vec3 corners = .25*(texture(source,uv+texel).rgb+texture(source,uv-texel).rgb
                 +texture(source,uv+texel*vec2(1,-1)).rgb+texture(source,uv+texel*vec2(-1,1)).rgb);
    float coverage = smoothstep(.032,.28,contrast) * (center.a<0. ? .54 : .32);
    return mix(c,mix(across,corners,.28),coverage);
}
void main() {
    vec3 c = filterEdges();
    vec3 glow = texture(bloom1,uv).rgb*.044 + texture(bloom2,uv).rgb*.048
              + texture(bloom3,uv).rgb*.073 + texture(bloom4,uv).rgb*.105;
    c += glow;
    vec2 radial = uv*2.-1.;
    c *= 1.-.126*dot(radial,radial);
    c = tone(c);
    c = mix(vec3(luma(c)),c,1.025);
    c = mix(c*12.92, 1.055*pow(max(vec3(0),c),vec3(1./2.4))-.055,step(.0031308,c));
    float grain = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    color = vec4(c+(grain-.5)*.009,1.);
}
