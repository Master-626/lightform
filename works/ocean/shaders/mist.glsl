uniform vec3 foamColor, lightColor;
uniform float sourcePower,storm;
in float opacity, dust;
out vec4 color;
void main() {
    vec2 q = gl_PointCoord*2.-1.;
    float alpha = 1.-smoothstep(.015,1.,dot(q,q));
    vec3 c = foamColor*1.12+lightColor*.8*(1.-storm)*sourcePower;
    color = vec4(c,alpha*opacity);
}
