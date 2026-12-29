#include <atmosphere>
uniform sampler2D randomMap;
uniform mat3 basis;
uniform vec2 lens;
in vec2 uv;
out vec4 color;

void main() {
    vec3 d = normalize(basis*vec3((2.*uv-1.)*lens,1));
    // Below the horizon the surface covers the entire pixel.
    if (d.y<-.018) {
        color = vec4(horizon,1.);
        return;
    }
    float dist = length(d-sun);
    vec3 sky = skyLight(d);
    float visibility;
    sky = atmosphere(d, sky, 1., visibility);
    if(night>.01) {
        // Close the longitude grid on a cell boundary and taper the last
        // fraction of a cell so a star cannot be cut by the azimuth wrap.
        vec2 q = vec2(atan(d.x,d.z)*(1100./PI),asin(d.y)*350.);
        vec4 rnd = textureLod(randomMap, (floor(q)+.5)/512.,0.);
        vec2 cell = fract(q);
        float radius = length(cell-(.34+.32*rnd.yz));
        vec2 border = min(cell,1.-cell);
        float stars = step(.984,rnd.x)*exp(-sq(radius*5.2))*rnd.w;
        stars *= smoothstep(0.,.04,min(border.x,border.y));
        sky += stars * smoothstep(.06,.38,d.y)*visibility*night;
    }
    float size = mix(.016,.020,night);
    float edge = max(.00035,.66*fwidth(dist));
    float disk = 1.-smoothstep(size-edge,size+edge,dist);
    float rim = pow(size/max(size,dist),1.35);
    vec3 solar = lightColor * (disk*18.0 + rim*2.0);
    if (night > .01) {
        float regolith = textureLod(pattern,(d.xy-sun.xy)*3.8,0.).b;
        solar = mix(solar,lightColor*(disk*(.88+regolith*1.3)+.2*rim),night);
    }
    sky += solar * max(.25,sourcePower+night) * (1.-storm) * visibility;
    sky = headlands(d,sky,0.);
    color = vec4(sky,1.);
}
