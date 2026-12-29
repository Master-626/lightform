in vec2 disk;
in vec3 world;
in float opacity;
in float brightness;
out vec4 frag;
uniform sampler2D nearShadow;
void main(){
    vec2 pos=disk;
    float radial=1.-dot(pos,pos);
    if(radial<=0.) discard;
    vec3 q=(world-vec3(36.,4.,4.)*time)*vec3(.0018,.004,.003);
    vec2 n=texture(vapor,q).rg;
    vec2 e=texture(vapor,2.36*q+vec3(0.,.042*time,0.)).rg;
    float density=smoothstep(.27,.82,dot(n,vec2(.47,.33))+dot(e,vec2(.25,.15)));
    float shadow=texture(nearShadow,.5+world.xz/12294.).r;
    float lit=smoothstep(-18.,26.,world.y-shadow);
    float a=opacity*radial*radial*density*.59;
    float rim=exp((dot(normalize(world-eye),sun)-1.)*4.);
    vec3 light=ambient+beam*lit*(.16+.37*brightness+.81*rim);
    frag=packLight(light,a);
}
