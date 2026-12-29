uniform mat3 basis;
uniform vec2 lens;
uniform vec3 eye, tiles;
uniform float gridSize, t, wind, foam, pixelAngle;
uniform sampler2D disp0, disp1, slope0, slope1, randomMap;
out float opacity;
out float dust;

// Derive droplets from the same material coordinates as the breaking folds.
// Stable random phases give each source a smooth launch and landing.
void main() {
    int id = gl_VertexID;
    vec4 r = texelFetch(randomMap,ivec2(id&511,id>>9),0);
    vec4 seed = texelFetch(randomMap,ivec2(id&511,(id>>9)+256),0);
    vec2 p = vec2(id&255,id>>8) + r.xy;
    p = p*.2109375 - 27.;
    float age = fract(t*(1.11+seed.x*.94)+r.z);
    vec2 large = p/tiles.x+.5/gridSize;
    vec2 medium = p/tiles.y+.5/gridSize;
    vec4 a = textureLod(slope0,large,.0);
    vec4 b = textureLod(slope1,medium,.0);
    float fold = a.z+.81*b.z;
    float breaking = smoothstep(.37,.62,fold+.088*a.w);
    breaking *= smoothstep(5.,17.,wind)*foam;
    dust = step(.78,seed.y);
    opacity = breaking * sin(3.14159*age) * mix(.61,.056,dust);
    if(opacity<.004) {
        gl_Position = vec4(2,2,2,1);
        gl_PointSize = 1.;
        return;
    }
    vec3 position = vec3(p.x,0.,p.y) + textureLod(disp0,large,0.).xyz+textureLod(disp1,medium,0.).xyz;
    float lift = (.08+.36*seed.w*seed.w)*wind/15.;
    position.y += 4.*age*(1.-age)*lift;
    position.xz -= vec2(.24,.43)*age*vec2(seed.z,r.w);
    vec3 camera = (position-eye)*basis;
    gl_Position = vec4(camera.xy/lens,1.000012*camera.z-.09,camera.z);
    float size = mix(.009+.013*seed.y,.22+.117*r.w,dust);
    gl_PointSize = clamp(size / (pixelAngle*max(1.,camera.z)),1.,42.);
}
