uniform vec4 drops[12];
uniform int dropCount;
vec4 ripple(vec2 p) {
    vec4 total = vec4(0.);
    for(int i=0; i<dropCount; ++i) {
        vec4 impact = drops[i];
        vec2 delta = (p - impact.xy) / impact.w;
        float r = max(.001,length(delta));
        float age = impact.z;
        float x = r - 2.26 * age;
        float amp = exp(-1.18*age - 2.9*x*x) * smoothstep(0.,.06,age);
        float phase = x*12.;
        total.x += amp * cos(phase)*.11*impact.w;
        total.yz += (delta/r) * amp * sin(phase)*.87;
        total.w += amp * .68;
    }
    return total;
}
