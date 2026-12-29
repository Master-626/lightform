// One row of square tiles in frequency space. Each height wave travels
// independently, with a counter-propagating component from its mirror bin.
uniform sampler2D spectrum;
uniform vec3 tiles;
uniform float t, wind, scale, chop;
uniform int n;
out vec4 value;

vec2 rotatePhase(vec2 z, float angle) {
    return mat2(cos(angle), sin(angle), -sin(angle), cos(angle)) * z;
}

void main() {
    ivec2 idx = ivec2(gl_FragCoord.xy);
    int layer = idx.y / n;
    ivec2 q = idx & (n-1);
    ivec2 signedBin = ((q + n/2) & (n-1)) - n/2;
    float k = length(vec2(signedBin)) * 6.2831853 / tiles[layer];
    vec4 a = texelFetch(spectrum, idx, 0);
    vec2 b = texelFetch(spectrum, ((-q) & (n-1)) + ivec2(0,layer*n), 0).rg;
    float w = sqrt(k * 9.81);
    float speed = wind / 12.0;
    float gain = mix(0.18, 1., smoothstep(0., 6., wind)) * pow(max(.04, speed), .46);
    gain *= mix(.45 + .55 * scale, scale, 1. - smoothstep(.7, 18., k));
    gain = min(gain, 1.86);
    float qChop = chop * mix(1.52, 1.02, smoothstep(1., 36., k)) / max(1., gain * .87);
    vec2 fwd = rotatePhase(a.xy, -w*t);
    vec2 rev = rotatePhase(b, -w*t) * vec2(1,-1);
    vec2 height = gain * (fwd + rev);
    vec2 horizontal = qChop * vec2(-height.y, height.x);
    // Store the trace of the compression tensor at a slightly earlier time.
    float delay = w * vec3(.56, .19, .075)[layer];
    vec2 history = k * gain * (rotatePhase(fwd, delay) + rotatePhase(rev, -delay));
    // Pair four real-valued transforms into two complex ones.
    value = vec4(height + vec2(-history.y,history.x),
                 a.z * horizontal + a.w * vec2(-horizontal.y,horizontal.x));
}
