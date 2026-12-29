// Articulated gliders riding a quick thermal above the pass.
out float tint;
const vec3 flock[6]=vec3[6](
    vec3(-31.,7.,-41.),vec3(-16.,3.5,2.),vec3(-11.,6.,-30.),
    vec3(3.,-1.,-15.),vec3(15.,1.,10.),vec3(23.,-5.,-38.));
const float span[5]=float[5](0.,.34,.61,.83,1.);
const float chord[5]=float[5](.185,.195,.18,.146,.029);
const int corner[6]=int[6](0,1,2,2,1,3);
void main(){
    int id=gl_InstanceID;
    float j=float(id);
    float turn=.127*time+j*.094-.42;
    vec3 center=vec3(-900.,3811.,6030.)+flock[id]+
        vec3(90.*(1.-cos(turn)),5.*sin(.18*time+j),92.*sin(turn));
    vec3 ahead=normalize(vec3(sin(turn),.07*cos(time*.18+j),cos(turn)));
    if(id>=3) center.y+=8.;
    vec3 wing=normalize(cross(vec3(0,1,0),ahead));
    vec3 dorsal=cross(ahead,wing);
    int i=gl_VertexID;
    float u,v,w;
    float bank=.08+.34*sin(.7*time+2.13*j);
    if(i<48) {
        int cornerId=corner[i%6];
        int k=(i%24)/6+(cornerId>>1);
        float side=i<24 ? -1. : 1.;
        float f=span[k];
        float stroke=time*12.8+j*1.7;
        float amount=smoothstep(.42,.9,sin(time*1.3+j*2.1));
        float elbow=.37+.61*sin(stroke)*amount;
        float wrist=-.196+.79*sin(stroke-1.13)*amount;
        float inner=min(f,.55),outer=max(0.,f-.55);
        u=side*(cos(elbow)*inner+cos(wrist)*outer);
        v=sin(elbow)*inner+sin(wrist)*outer;
        v+=chord[k]*float((cornerId%2)*2-1)*.51;
        w=chord[k]*float((cornerId%2)*2-1)+.094*sin(4.*f)-.07*f;
    } else {
        u=float((i-48)%3-1)*.094;
        v=abs(u)-.116;
        w=i<51 ? (.35-5.*abs(u)) : (-.48+2.4*abs(u));
    }
    vec3 vertex=center+(wing*(u*cos(bank)-v*sin(bank))+
       dorsal*(u*sin(bank)+v*cos(bank))+w*ahead)*(1.55+.14*cos(j*2.));
    tint=smoothstep(550.,1800.,length(eye-center));
    gl_Position=project(vertex);
}
