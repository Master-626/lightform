export const treeVertex = `
layout(location=0) in vec3 root;
layout(location=1) in vec3 form;
layout(location=2) in vec3 traits;
out vec2 coord;
out vec3 position;
out vec3 shade, skyFill;
uniform sampler2D bounce;
void main(){
    vec2 uv=form.xy;
    float h=form.z;
    vec3 side=normalize(vec3(root.z,0.,-root.x));
    float lean=.035*sin(dot(root.xz,vec2(3.73,1.59)));
    position=root+h*(vec3(0.,uv.y,0.)+side*((uv.x-.5)*abs(traits.y)+lean*uv.y));
    coord=vec2((traits.x+mix(.004,.996,traits.y<0.?1.-uv.x:uv.x))/6.,1.-uv.y);
    // The side of each crown facing the open lake catches the sky.
    float inward=(.5-uv.x)*sign(root.x);
    shade=vec3(traits.z,uv.y,inward);
    float azimuth=atan(root.x,root.z);
    skyFill=textureLod(bounce,vec2((azimuth*.59-yaw)/SPAN+.5,.5),0.).rgb;
    gl_Position=project(position);
}`;

export const treeFragment = `
uniform sampler2D needles;
in vec3 position,shade,skyFill;
in vec2 coord;
void main(){
    vec4 bough=texture(needles,coord);
    if(position.y<0.||bough.a<.045)discard;
    float density=smoothstep(.055,.88,bough.r);
    float edge=smoothstep(-.1,.37,shade.z+.15*shade.y);
    float lit=shade.x*(.35+.74*shade.y)*(.61+1.36*edge);
    vec3 fir=vec3(.001,.003,.009)+vec3(.01,.017,.036)*bough.r;
    fir+=vec3(.094,.183,.298)*density*lit;
    if(abs(position.x-17.)<11. && abs(position.z-37.)<11.)
        fir+=fire(position)*(.09+.75*density);
    fir+=skyFill*(.54*lit*density+.006+.032*edge*shade.y);
    // Retain fractional coverage as small twigs merge into a single pixel.
    float coverage=mix(smoothstep(.045,.91,bough.a),bough.a,.56);
    frag=vec4(encodeLight(fog(fir,position)),coverage);
}`;
