in float tint;
out vec4 frag;
void main(){
    frag=packLight(vec3(.013,.014,.021)+tint*vec3(.049,.05,.055),1.);
}
