uniform sampler2D source;
uniform sampler2D detail;
uniform vec2 pixel;
void main(){
    vec2 dx = vec2(.71,0.)*pixel;
    vec2 dy = vec2(0.,.71)*pixel;
    vec3 glow = decode(texture(source,uv-dx-dy))+decode(texture(source,uv+dx+dy))
               +decode(texture(source,uv+dx-dy))+decode(texture(source,uv-dx+dy));
    frag = encode(.24*glow+.24*decode(texture(detail,uv)));
}
