uniform sampler2D source;
uniform bool extract;
vec3 tap(vec2 offset){
    vec3 c = getLight(source,uv+offset).rgb;
    if(extract) {
        float y = max(c.r,max(c.g,c.b));
        c *= smoothstep(.09, .95, y);
    }
    return c;
}

void main(){
    // A tent with a second, offset square of taps suppresses flicker
    // when thin, hot seams move between texels.
    vec2 d = .5/resolution;
    vec3 mid = tap(vec2(0.));
    vec3 crossT = tap(vec2(d.x,0.))+tap(vec2(-d.x,0.))
                + tap(vec2(0.,d.y))+tap(vec2(0.,-d.y));
    vec3 corners = tap(d)+tap(-d)+tap(vec2(-d.x,d.y))+tap(vec2(d.x,-d.y));
    d *= 0.5;
    vec3 inner = tap(d)+tap(-d)+tap(vec2(-d.x,d.y))+tap(vec2(d.x,-d.y));
    frag = storeLight((4.*mid+2.*crossT+corners)*.03125+inner*.125,0.);
}
