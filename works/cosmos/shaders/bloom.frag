uniform sampler2D uSource, uCoarse;
uniform vec2 uTexel;
uniform int uUp;
vec3 tap(float x, float y) {
    return decode(texture(uSource,uv+uTexel*vec2(x,y)));
}
void main() {
    vec3 c;
    if (uUp==0) {
        c = (tap(-0.65, -0.65)+tap(-0.65,0.65)+tap(0.65,0.65)+tap(0.65,-0.65))*0.25;
    } else {
        vec3 sum = tap(-1.,-1.) + tap(-1.,1.) + tap(1.,-1.) + tap(1.,1.);
        sum += 2.*(tap(-1.,0.) + tap(1.,0.) + tap(0.,-1.) + tap(0.,1.));
        sum += 4.*tap(0.,0.);
        c = sum * (1./16.);
        c = mix(decode(texture(uCoarse,uv)), c, 0.60);
    }
    fragColor = encode(c);
}
