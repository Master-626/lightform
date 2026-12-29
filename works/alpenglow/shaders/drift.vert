// Parcels of snow leave the crest, lift into turbulent air and disperse.
// The low-frequency gust field modulates several neighbouring sources together.
layout(location=0) in vec4 crest;
layout(location=1) in vec4 randoms;
out vec2 disk;
out vec3 world;
out float opacity;
out float brightness;
uniform sampler2D nearShadow;
void main(){
    vec2 quad=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;
    float start=randoms.x*27.+randoms.y;
    float lifetime=10.+randoms.z*12.;
    float age=fract(time/lifetime+randoms.x);
    float seconds=age*lifetime;
    float gust=sin(crest.x*.002+crest.z*.003-(time-seconds)*.67);
    float speed=27.+randoms.y*17.+9.*gust;
    float dist=seconds*speed;
    vec3 p=crest.xyz;
    p.x+=dist;
    p.y+=(.15+.16*randoms.w+.07*gust)*dist-.000285*dist*dist+sin(3.*seconds+start)*2.5;
    p.z+=dist*(.16+.34*(randoms.z-.5));
    float radius=(23.+.28*dist)*(.74+randoms.w*.52);
    float width=radius*(1.+.48*age);
    float height=radius*(.44+.37*randoms.y);
    world=p+basis[0]*width*quad.x+basis[1]*height*quad.y;
    disk=quad;
    brightness=smoothstep(3280.,4540.,crest.y);
    opacity=crest.w*(.73+.28*gust)*(1.-smoothstep(.08,.98,age))*smoothstep(.0,.09,age);
    opacity*=.19+.81*smoothstep(-26.,3.,crest.y-textureLod(nearShadow,.5+crest.xz/12294.,0.).r);
    opacity*=smoothstep(180.,580.,length(p-eye));
    gl_Position=project(world);
}
