uniform mat3 basis;
uniform vec2 lens, grid;
uniform vec3 eye;
uniform float gridSize;
uniform sampler2D disp0, disp1, disp2;
uniform vec3 tiles;
out vec3 world;
out vec2 material;
out float largeHeight;
#include <ripples>

vec3 displacement(sampler2D map, float size, float footprint) {
    float lod = max(0.,log2(footprint*gridSize/size));
    return textureLod(map, material/size+.5/gridSize,lod).xyz;
}

void main() {
    // A trapezoid aligned with the view. Exponential spacing assigns most of the
    // vertices to the first few swells while still covering several kilometres.
    float row = float(gl_VertexID / int(grid.x));
    float col = float(gl_VertexID)-grid.x*row;
    vec2 at = vec2(col,row)/(grid-1.);
    float z = 1.78 * exp(at.y*8.22) - 2.35;
    // Leave guard rows behind the eye. Horizontal displacement can carry
    // them into the frustum, especially looking steeply down at a trough.
    z -= 3.6*(1.-smoothstep(-.57,2.25,z));
    float x = (at.x*2.-1.) * (3.2 + (max(z,0.)+eye.y*.93) * lens.x*1.24);
    vec2 forward = vec2(-basis[0].z,basis[0].x);
    material = eye.xz + basis[0].xz*x + forward*z;
    float stepWidth = (max(z,0.)+2.35)*5.2/grid.y;
    vec3 swell = displacement(disp0, tiles.x, stepWidth);
    vec3 d = swell + displacement(disp1, tiles.y, stepWidth);
    d += displacement(disp2, tiles.z, stepWidth) * (1.-smoothstep(.05,.32,stepWidth));
    d.y += ripple(material+d.xz).x;
    world = vec3(material.x,0.,material.y)+d;
    largeHeight = swell.y;
    vec3 camera = (world-eye) * basis;
    gl_Position = vec4(camera.xy/lens, 1.000012*camera.z-.09, camera.z);
}
