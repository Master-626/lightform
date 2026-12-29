#version 300 es
precision highp float;
precision highp int;
#include <radiance>
in vec2 uv;
out vec4 pixel;
uniform sampler2D scene, blur0, blur1, blur2, blur3, blur4, blur5;
uniform float exposure,bloom;
const vec3 luminance=vec3(.24,.67,.09);

vec3 readScene(vec2 p){return unpackLight(texture(scene,p).rgb);}
vec3 antialias(){
    vec2 stepUV=1./vec2(textureSize(scene,0));
    vec3 center=readScene(uv);
    float l=dot(center,luminance);
    float a=dot(readScene(uv+stepUV*vec2(-1.,1.)),luminance);
    float b=dot(readScene(uv+stepUV),luminance);
    float c=dot(readScene(uv-stepUV),luminance);
    float d=dot(readScene(uv+stepUV*vec2(1.,-1.)),luminance);
    float low=min(min(a,b),min(c,d)),high=max(max(a,b),max(c,d));
    if(high-low<max(.024,.31*high))return center;
    vec2 tangent=vec2(a+b-c-d,a+c-b-d);
    tangent*=stepUV/(max(abs(tangent.x),abs(tangent.y))+.001);
    vec3 average=(readScene(uv+.52*tangent)+readScene(uv-.52*tangent))*.5;
    float weight=smoothstep(.14,.69,(high-low)/(high+.001));
    if(l>high*1.1)weight*=.22;
    return mix(center,average,weight*.67);
}
vec3 tonemap(vec3 x){
    // Five-coefficient ACES filmic fit. See REFERENCES.md.
    return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);
}
vec3 srgb(vec3 x){
    return mix(12.92*x,1.055*pow(x,vec3(1./2.4))-.055,step(.0031308,x));
}
void main(){
    vec3 color=antialias();
    if(bloom>0.){
        vec3 nearby=unpackLight(texture(blur0,uv).rgb);
        vec3 glow=nearby*.14+unpackLight(texture(blur1,uv).rgb)*.13
             +unpackLight(texture(blur2,uv).rgb)*.165+unpackLight(texture(blur3,uv).rgb)*.195
             +unpackLight(texture(blur4,uv).rgb)*.23+unpackLight(texture(blur5,uv).rgb)*.32;
        // Preserve local contrast in bright cloud tops below the wider glow.
        float level=dot(color,luminance);
        float contrast=(level-dot(nearby,luminance))/max(.25,level);
        color*=1.+clamp(contrast,-.42,.36)*smoothstep(.12,.55,level)*min(.27,bloom*2.);
        color+=glow*bloom*vec3(1.04,1.,.96);
    }
    float vignette=1.-.48*dot(uv-.5,uv-.5);
    color=tonemap(color*exposure*vignette);
    float luma=dot(color,luminance);
    color*=mix(vec3(.976,1.,1.042),vec3(1.017,1.,.973),smoothstep(.015,.78,luma));
    color=srgb(color);
    color=mix(vec3(dot(color,luminance)),color,1.06);
    // Fixed screen-space dither. Fold the pixel coordinates together,
    // then keep the high byte of an unsigned integer product.
    uvec2 p=uvec2(gl_FragCoord.xy);
    uint key=p.x*1664525u+p.y*1013904223u;
    key=(key^(key>>13u))*2654435761u;
    float grain=float(key>>24u)/255.-.5;
    color+=grain*(.009+.013*color.g*(1.-color.g));
    pixel=vec4(color,1.);
}
