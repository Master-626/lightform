layout(location=0) in vec3 local;
layout(location=1) in vec3 fabric;
layout(location=2) in vec3 tangent;
uniform mat3 basis;
uniform vec2 lens, boat;
uniform vec3 eye, tiles;
uniform sampler2D disp0;
uniform float gridSize, mirror, t, pixelAngle;
out vec3 panel, position;
out float distanceToEye;

vec3 motion(vec2 at) {
    return textureLod(disp0,at/tiles.x+.5/gridSize,1.4).xyz;
}
vec3 orient(vec3 p, float roll, float pitch, float bearing) {
    p.yz = mat2(cos(roll),-sin(roll),sin(roll),cos(roll))*p.yz;
    p.xy = mat2(cos(pitch),sin(pitch),-sin(pitch),cos(pitch))*p.xy;
    p.xz = mat2(cos(bearing),sin(bearing),-sin(bearing),cos(bearing))*p.xz;
    return p;
}
void main() {
    vec3 heave = motion(boat);
    float pitch = .054*(motion(boat+vec2(5,0)).y-motion(boat-vec2(5,0)).y);
    float roll = .134+.061*sin(t*.81) + .03*heave.z;
    float bearing = .39+.074*sin(t*.17);
    vec3 p = local;
    p.y -= .16;
    p = orient(p,roll,pitch,bearing);
    p += heave + vec3(boat.x,0.,boat.y);
    p.y *= mirror;
    vec3 camera = (p-eye)*basis;
    panel = fabric;
    if (fabric.x==1. && camera.z>0.) {
        vec3 axis = orient(tangent,roll,pitch,bearing);
        axis.y *= mirror;
        axis = axis*basis;
        vec2 line = axis.xy*camera.z-camera.xy*axis.z;
        float pixel = pixelAngle*camera.z;
        panel.z = fabric.z / pixel;
        panel.y = fabric.y*(1.35+.5*panel.z);
        camera.xy += vec2(-line.y,line.x)/max(.001,length(line))*panel.y*pixel;
    }
    position = p;
    distanceToEye = length(p-eye);
    gl_Position = vec4(camera.xy/lens,1.000012*camera.z-.09,camera.z);
}
