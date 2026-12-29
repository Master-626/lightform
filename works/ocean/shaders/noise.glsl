uniform sampler2D randomMap;
in vec2 uv;
out vec4 pattern;

// Periodic, smooth value noise with four unrelated channels.
vec4 noiseAt(vec2 p, int size) {
    vec2 f = fract(p);
    f = f*f*(3. - 2.*f);
    ivec2 i = ivec2(floor(p));
    ivec2 j = (i+1) & (size-1);
    i &= size-1;
    return mix(mix(texelFetch(randomMap, i, 0), texelFetch(randomMap, ivec2(j.x,i.y), 0), f.x),
               mix(texelFetch(randomMap, ivec2(i.x,j.y), 0), texelFetch(randomMap, j, 0), f.x), f.y);
}

void main() {
    vec4 sum = vec4(0.);
    vec4 strength = vec4(1.,1.,1.,1.);
    for(int octave = 0; octave < 7; ++octave) {
        int size = 8 << octave;
        vec2 p = uv * float(size) + float(octave) * 27.652;
        vec4 sampleN = noiseAt(p, size) - .5;
        sum += strength * sampleN;
        strength *= vec4(.61,.69,.79,.54);
    }
    pattern = clamp(.5 + sum*vec4(.51,.47,.41,.52),0.,1.);
}
