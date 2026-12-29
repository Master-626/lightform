uniform sampler2D source;
uniform vec2 pixel;
uniform bool prefilter;
vec3 tap(vec2 d){
    vec3 c = decode(texture(source,uv+d*pixel));
    if (prefilter) {
        float l = max(c.r,max(c.g,c.b));
        c *= smoothstep(.015,.48,l) / (1.+.15*l);
    }
    return c;
}
void main(){
    vec3 b = tap(vec2(-.5,.5))+tap(vec2(-.5,-.5))+tap(vec2(.5,-.5))+tap(vec2(.5,.5));
    vec3 c = tap(vec2(-1.5,1.5))+tap(vec2(-1.5,-1.5))+tap(vec2(1.5,-1.5))+tap(vec2(1.5,1.5));
    frag = encode(b*.1875+c*.0625);
}
