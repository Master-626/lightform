in vec2 uv;
out vec4 frag;
uniform sampler2D image;
uniform sampler2D bloom1;
uniform sampler2D bloom2;
uniform sampler2D bloom3;
uniform sampler2D bloom4;
uniform float exposure;

vec3 curve(vec3 v) {
    return clamp(v*(2.51*v+.03)/(v*(2.43*v+.59)+.14),0.,1.);
}
vec3 glow(sampler2D src) {
    vec2 p=.66/vec2(textureSize(src,0));
    return .25*(unpackLight(texture(src,uv+p))+unpackLight(texture(src,uv-p))+
                unpackLight(texture(src,uv+vec2(p.x,-p.y)))+unpackLight(texture(src,uv-vec2(p.x,-p.y))));
}
void main(){
    vec3 c=unpackLight(texture(image,uv));
    vec2 texel=1./size;
    vec3 surround=unpackLight(texture(image,uv+vec2(texel.x,0.)))+
                  unpackLight(texture(image,uv-vec2(texel.x,0.)))+
                  unpackLight(texture(image,uv+vec2(0.,texel.y)))+
                  unpackLight(texture(image,uv-vec2(0.,texel.y)));
    c=max(.76*c,c+.38*(c-.25*surround));
    vec3 bloom=.21*glow(bloom1)+.21*glow(bloom2)+.25*glow(bloom3)+.33*glow(bloom4);
    c+=vec3(.105,.11,.129)*bloom;
    vec2 p=uv-.5;
    c*=exposure*(1.02-.94*dot(p,p));
    c=pow(curve(c),vec3(.454545));
    vec3 seed=fract((gl_FragCoord.xyx+floor(time*18.))*vec3(.111,.173,.227));
    seed+=dot(seed,seed.zyx+21.42);
    float g=fract((seed.x+seed.y)*seed.z);
    c+=(g-.5)*.017;
    frag=vec4(c,1.);
}
