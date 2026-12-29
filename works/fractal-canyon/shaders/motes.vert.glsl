// Recycled world-space points. The light passes through a stationary
// volume of drifting minerals whose depth is tested against the terrain.
#include world
out vec3 tint;
out float distanceFromEye;
out float focus;
void main(){
    vec3 eye;
    mat3 basis=flight(eye);
    palette();
    float id = float(gl_VertexID);
    vec4 rnd = randomField(vec2(mod(id,256.),floor(id/256.)+76.));
    vec4 r = randomField(vec2(mod(id,256.),floor(id/256.)+112.));
    float wind = .53*clock+r.w*125.;
    float z = eye.z+mod(36.*rnd.z-eye.z+sin(.51*wind),36.);
    float x = course(z)+17.*(rnd.x-.5)+1.45*sin(wind*.73);
    float y = mod(11.*rnd.y+clock*(.12+.22*r.x)+.54*cos(wind),11.);
    vec3 p = vec3(x,y,z)-eye;
    vec3 view = p*basis;
    vec2 size = min(viewport.y,viewport.x*1.27)/viewport;
    vec2 pos = view.xy*(2.*zoom/1.13)*size;
    gl_Position = vec4(pos,0.,view.z);
    distanceFromEye=length(p);
    float fade=smoothstep(.5,2.1,distanceFromEye)*(1.-smoothstep(10.,26.,distanceFromEye));
    fade *= smoothstep(0.,1.,y)*(1.-smoothstep(9.,11.,y));
    float diameter=(.012+.034*r.y)*viewport.y/max(1.,distanceFromEye)*zoom;
    focus = smoothstep(.55,5.,distanceFromEye);
    gl_PointSize=clamp(4.+diameter*(1.4-focus*.51),4.,68.);
    float flux = (.14+2.1*pow(rnd.w,3.))*(.62+.38*cos(.9*clock+r.z*32.));
    tint = (ember+.24*sun)*flux*fade*(.23+.77*focus);
}
