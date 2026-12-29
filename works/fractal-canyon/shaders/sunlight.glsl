#include world
// Orthographic light pass. Store the height of the first blocker above
// each point on the water plane, as seen along the incident light.
void main(){
    palette();
    vec2 base = uv*SPAN+mapCorner();
    vec3 start = vec3(base.x,0.,base.y)+keyDir*(32./keyDir.y);
    float h = -2.;
    for (int i=0;i<48;++i) {
        float d=field(start);
        if(d<.074) {
            h=start.y;
            break;
        }
        start-=keyDir*d*.52;
        if(start.y<0.) break;
    }
    frag=vec4((h+2.)/35.,0.,0.,1.);
}
