#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 uv;
uniform sampler2D uLight,uImage,uGlow1,uGlow2,uGlow3,uGlow4;
uniform vec2 uPixel;
uniform float uAspect,uExposure,uSequence,uElevation;
out vec4 result;

vec3 aces(vec3 c) {
    return clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);
}
float noise(vec2 p) {
    vec3 v=fract(vec3(p.xyx)*vec3(.11369,.12891,.13787));
    v+=dot(v,v.yzx+25.2);
    return fract((v.x+v.y)*v.z);
}
void main(){
    vec3 c=texture(uImage,uv).rgb;
    vec2 dx=vec2(uPixel.x,0.),dy=vec2(0.,uPixel.y);
    vec3 avg=(texture(uImage,uv+dx).rgb+texture(uImage,uv-dx).rgb+
        texture(uImage,uv+dy).rgb+texture(uImage,uv-dy).rgb)*.25;
    // Local contrast on two scales. Limit the wider correction relative
    // to the cloud itself so a hot rim cannot draw a dark contour in sky.
    vec2 span=uPixel*clamp(.006/uPixel.y,2.5,7.);
    vec3 broad=texture(uImage,uv+span).rgb+texture(uImage,uv-span).rgb;
    span.x=-span.x;
    broad+=texture(uImage,uv+span).rgb+texture(uImage,uv-span).rgb;
    c+=.29*clamp(c-avg,-c*.36,c*.65)+.17*clamp(c-broad*.25,-c*.38,c*.79);
    vec3 bloom=texture(uGlow1,uv).rgb*.17+texture(uGlow2,uv).rgb*.22
        +texture(uGlow3,uv).rgb*.27+texture(uGlow4,uv).rgb*.34;
    float day=smoothstep(.09,.46,uElevation);
    c+=bloom*mix(vec3(.164,.135,.129),vec3(.079,.086,.092),day);
    vec2 d=1./vec2(textureSize(uLight,0));
    vec2 a=d*vec2(.76,.39), b=d*vec2(-.39,.76);
    c+=(texture(uLight,uv+a).rgb+texture(uLight,uv-a).rgb+
        texture(uLight,uv+b).rgb+texture(uLight,uv-b).rgb)*.25;
    vec2 offset=(uv-.5)*vec2(1.,.88);
    c*=uExposure*(1.-.83*dot(offset,offset));
    // Hold the cool recesses against the illuminated tops at low sun.
    float warm=smoothstep(-.03,.06,uElevation)*(1.-day);
    c*=mix(vec3(1.),vec3(1.046,1.026,1.018),warm);
    c=aces(c*(.749-.061*day));
    c=c*(1.09-.09*c);
    float gray=dot(c,vec3(.2126,.7152,.0722));
    c=mix(vec3(gray),c,1.115+.034*warm+.035*day);
    c=pow(clamp(c,0.,1.),vec3(.477,.463,.463));
    c=mix(c,c*c*(3.-2.*c),.16+.076*warm+.041*day);
    float grain=(noise(gl_FragCoord.xy+uSequence)-.5)*.011;
    result=vec4(c+vec3(.009,.008,.019)*(1.-gray)+grain,1.);
}
