// Bake a curved cloud layer into an angular map. Accumulate optical depth,
// direct light and ambient sky access separately for live relighting.
in vec2 uv;
out vec4 parcel;

float projection(float a) {
    return .52*a + .48*atan(4.*a)/atan(4.);
}
vec3 toDirection(vec2 coord) {
    float a = 2.*coord.x-1.;
    float x = a;
    for (int i=0; i<5; ++i) {
        x -= (projection(x)-a) / (.52 + 1.92 / (atan(4.)*(1.+16.*x*x)));
    }
    float y = pow(coord.y*.75+.2,2.)-.04;
    float theta = x * 3.14159265;
    vec2 d = vec2(sin(theta),cos(theta)) * sqrt(max(0.,1.-y*y));
    return vec3(d.x, y, d.y);
}

uniform highp sampler3D densityMap;

// Break up columns of cloud edges where multiple scales of the same
// density lattice line up along a bearing. Keep the broad weather pattern
// and turn the two finer samples in opposite directions in world space.
const mat2 spin = mat2(.6,-.8,.8,.6);
float densityAt(vec3 p, float cutoff) {
    vec3 q = p * vec3(.224,.33,.237);
    float base = textureLod(densityMap,q,0.).r-.5;
    vec3 detail = q;
    detail.xz = spin*q.xz;
    base += .32*(textureLod(densityMap,detail*3.71,0.).r-.5);
    float boundary = p.y-.48;
    return base - cutoff - .91*boundary*boundary;
}
void main() {
    vec3 d = toDirection(uv);
    float curvature = sqrt(d.y*d.y + .0023);
    float gap = 1.-smoothstep(.046,.268,length((d.xy-vec2(.247,.10))*vec2(.8,1.)));
    float cutoff = .021 + gap*.236;
    float transmittance = 1.;
    parcel = vec4(0.);
    const int count = 32;
    float jitter = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    for (int i=0; i<count; ++i) {
        float h = (float(i)+jitter)/float(count);
        vec2 plane = d.xz * (1. + .384*h) / curvature;
        vec3 p = vec3(plane.x,h,plane.y);
        float raw = densityAt(p,cutoff);
        if (raw<-.09) continue;
        vec3 fine = p;
        fine.xz = transpose(spin)*plane;
        float density = max(0.,raw + .17*(textureLod(densityMap,fine*2.11,0.).r-.5));
        if (density>0.) {
            vec3 stepLight = vec3(.238,.45,.96);
            float near = max(0., densityAt(p+stepLight*.116,cutoff));
            float far = max(0., densityAt(p+stepLight*.45,cutoff));
            float shadow = 13.*near + 10.*far + 2.*density;
            float direct = exp(-shadow)+.15*exp(-.32*shadow);
            float layer = 1. - exp(-density * (23./float(count)) / pow(curvature,.49));
            parcel += layer * transmittance * vec4(1.,direct,h,density);
            transmittance *= 1.-layer;
            if(transmittance < .015) break;
        }
    }
}
