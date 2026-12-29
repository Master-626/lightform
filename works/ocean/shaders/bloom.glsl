uniform sampler2D source;
uniform int extract;
in vec2 uv;
out vec4 color;
void main() {
    vec2 d = 1./vec2(textureSize(source,0));
    vec3 sum = texture(source,uv).rgb*4.;
    sum += texture(source,uv + d).rgb + texture(source,uv - d).rgb;
    sum += texture(source,uv + d*vec2(-1,1)).rgb + texture(source,uv + d*vec2(1,-1)).rgb;
    sum *= .125;
    float peak = max(sum.r, max(sum.g,sum.b));
    if(extract==1) sum *= smoothstep(.34,1.78,peak);
    color = vec4(sum,1.);
}
