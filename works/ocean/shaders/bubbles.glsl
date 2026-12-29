uniform sampler2D randomMap, pattern;
in vec2 uv;
out vec4 foamMask;

// Distance to the two nearest nuclei in a periodic cellular pattern.
vec2 cells(vec2 p,int size) {
    vec2 x = p*float(size);
    vec2 f = fract(x);
    ivec2 base = ivec2(floor(x));
    float near = 2., next = 2.;
    for (int j=-1;j<=1;j++) for(int i=-1;i<=1;i++) {
        ivec2 offset = ivec2(i,j);
        vec2 nucleus = texelFetch(randomMap,(base+offset)&(size-1),0).xy;
        vec2 d = vec2(offset) + .06 + .88*nucleus-f;
        float r = dot(d,d);
        next = min(next,max(near,r));
        near = min(near,r);
    }
    return sqrt(vec2(near,next));
}

void main() {
    vec4 n = texture(pattern,uv);
    vec2 p = uv+.017*(n.rg-.5);
    vec2 large = cells(p,16);
    vec2 small = cells(uv+.002*n.gb,64);
    vec2 fine = cells(uv,128);
    float filaments = 1.-smoothstep(.0,.17,large.y-large.x);
    float lace = 1.-smoothstep(.0,.235,small.y-small.x);
    float holes = smoothstep(.03,.39,fine.x)*smoothstep(.0,.22,small.x);
    foamMask = vec4(filaments,lace,holes,n.b);
}
