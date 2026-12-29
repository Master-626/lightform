uniform sampler2D stagesTex, field;
uniform int axis, stage, n;
out vec4 value;
void main() {
    ivec2 p = ivec2(gl_FragCoord.xy);
    int index = (axis == 0 ? p.x : p.y) & (n-1);
    vec4 pair = texelFetch(stagesTex, ivec2(index,stage), 0);
    ivec2 stepDir = axis == 0 ? ivec2(1,0) : ivec2(0,1);
    vec4 a = texelFetch(field, p + (int(pair.x)-index)*stepDir, 0);
    vec4 b = texelFetch(field, p + (int(pair.y)-index)*stepDir, 0);
    value = a + b * pair.z + b.yxwz * vec4(-1,1,-1,1) * pair.w;
}
