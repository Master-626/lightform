#version 300 es
precision highp float;
uniform int uPreset;
uniform vec2 uSize;
out vec4 result;
#include "scene.h"
#include "studio.glsl"
float sat(float x){return clamp(x,0.,1.);}
float box(vec2 uv,vec2 center,vec2 halfSize,float feather){
    vec2 f=abs(uv-center)-halfSize;
    return 1.-smoothstep(-feather,feather,max(f.x,f.y));
}
// Light cards seen in the specular lobe. Multiple layers model the bright
// tube at the center and the broader soft falloff of its diffuser.
vec3 glints(vec3 d){
    float keyDot=dot(d,KEY);
    float edgeDot=dot(d,RIM);
    vec3 color=sun*(3.6*pow(max(0.,keyDot),43.)+26.*smoothstep(.986,.999,keyDot)+78.*smoothstep(.9982,.99996,keyDot));
    // The low lantern is seen through a stripbox with a fabric skirt.
    vec2 slit=vec2(dot(d,normalize(vec3(RIM.z,0,-RIM.x))),d.y-RIM.y);
    slit.x+=slit.y*.19;
    float tube=exp(-dot(slit*vec2(24.,8.),slit*vec2(24.,8.)));
    color+=lantern*(2.4*pow(max(0.,edgeDot),31.)+20.*max(0.,edgeDot)*tube);
    vec2 uv=d.zy/max(abs(d.x),.001);
    if(d.x<0.){
        float feather=box(uv,vec2(.24,.47),vec2(.29,.93),.38);
        color+=mix(sun,vec3(1),.43)*feather*(2.1+.98*sat(uv.y));
        color+=vec3(1.,.955,.89)*36.*box(uv,vec2(.15,.50),vec2(.044,.93),.037);
        color+=vec3(1.,.78,.55)*11.*box(uv,vec2(.25,.55),vec2(.015,.86),.011);
        color+=sun*7.*box(uv,vec2(-.69,.43),vec2(.13,1.03),.10);
    }else{
        color+=vec3(.785,.876,1.)*17.*box(uv,vec2(-.76,.56),vec2(.029,1.15),.012);
        color+=vec3(.805,.89,1.)*6.*box(uv,vec2(-.98,.42),vec2(.092,1.13),.09);
        color+=lantern*2.3*box(uv,vec2(-.81,.50),vec2(.25,1.15),.32);
        vec2 ribbon=vec2(uv.x-.09*uv.y,uv.y);
        color+=vec3(.57,.85,1.)*19.*box(ribbon,vec2(-.19,.65),vec2(.034,.88),.034);
        color+=vec3(.28,.71,1.)*6.5*box(ribbon,vec2(-.30,.61),vec2(.023,.68),.019);
        color+=vec3(.29,.76,1.)*2.9*box(ribbon,vec2(-.27,.38),vec2(.17,.67),.22);
    }
    return color;
}
vec3 backdrop(vec3 d){
    float sky=smoothstep(-.05,.85,d.y);
    vec3 s=ambient*(.04+.95*sky)+sun*(.14*pow(max(0.,d.y),5.));
    if(d.z>.01){
        vec2 uv=d.xy/d.z;
        vec2 pane=vec2(uv.x+.04*uv.y,uv.y-.06*uv.x);
        float strip=box(pane,vec2(-1.94,1.3),vec2(.51,.80),.045);
        strip*=1.-.95*box(pane,vec2(-1.72,1.3),vec2(.023,1.05),.009);
        strip*=1.-.88*box(pane,vec2(-1.94,1.64),vec2(.69,.033),.014);
        s+=mix(sun,vec3(.95,.985,1.),.62)*(strip*19.*mix(.055,1.,sat(uv.y*.66)));
        s+=lantern*(6.*box(uv,vec2(1.59,.60),vec2(.035,.62),.055));
        s+=mix(sun,vec3(1),.75)*(.87*box(pane,vec2(-.57,.47),vec2(.68,.49),.23));
        s+=ambient*(3.3*box(uv,vec2(.76,.70),vec2(.22,.47),.17));
        s+=sun*2.6*box(uv,vec2(-.62,2.07),vec2(.73,.038),.036);
    }
    s+=vec3(.90,1.,1.19)*(.38*smoothstep(.85,.995,d.y));
    return s+glints(d);
}

void main(){
    lights();
    vec2 uv=gl_FragCoord.xy*2./uSize-1.;
    vec3 d=vec3(uv,1.-abs(uv.x)-abs(uv.y));
    if(d.z<0.)d.xy=(1.-abs(d.yx))*octSign(d.xy);
    d=normalize(d);
    vec3 value=backdrop(d);
    vec3 panel=glints(d);
    float cover=smoothstep(.01,.45,max(max(panel.r,panel.g),panel.b));
    result=vec4(value,cover);
}
