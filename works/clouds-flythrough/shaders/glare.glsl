#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 uv;
uniform vec3 uDisc;
uniform float uAspect, uElevation;
uniform sampler2D uImage,uBlue;
out vec4 result;

float trans(vec2 p){
    float edge=max(abs(p.x-.5),abs(p.y-.5));
    return smoothstep(12.,23.8,texture(uImage,p).a)*(1.-smoothstep(.47,.5,edge));
}
void main(){
    vec2 delta=uDisc.xy-uv;
    vec2 stretch=vec2(uAspect,1.);
    vec2 diff=delta*stretch;
    float dist=length(diff);
    float power=smoothstep(-.045,.051,uElevation)*smoothstep(.18,.84,uDisc.z)*(1.-smoothstep(.42,.91,dist));
    power*=1.-smoothstep(.47,.73,max(abs(uDisc.x-.5),abs(uDisc.y-.5)));
    if(power<.001) { result=vec4(0.);return; }
    // A finite aperture: compare a narrow sky sample with a wider region on
    // the same ring. This accents the directional changes in aerial scattering.
    vec2 perp=vec2(-diff.y,diff.x)/stretch;
    vec2 side=perp*.152;
    float amount=0., avg=0.;
    float j=texelFetch(uBlue,ivec2(gl_FragCoord.xy)%128,0).r;
    for(int i=0;i<32;++i){
        float t=(float(i)+j)/32.;
        vec2 sampleUV=uDisc.xy-delta*t;
        amount+=trans(sampleUV);
        vec2 d=side*t*(.3+1.5*fract(float(i)*.754));
        avg+=trans(sampleUV+d)+trans(sampleUV-d);
    }
    float open=smoothstep(12.,23.8,texture(uImage,uv).a);
    float gap=(amount-.5*avg)/32.;
    float ray=max(0.,1.73*gap+.107*amount/32.);
    float beam=ray*exp(-2.05*dist)*power*(1.-.87*open);
    // Sample across the aperture. An edge moving over the solar disc
    // dims diffraction progressively instead of switching at the center.
    vec2 tap=.0075/stretch;
    float core=texture(uImage,uDisc.xy).r*2.;
    core+=texture(uImage,uDisc.xy+tap).r+texture(uImage,uDisc.xy-tap).r;
    tap.x=-tap.x;
    core+=texture(uImage,uDisc.xy+tap).r+texture(uImage,uDisc.xy-tap).r;
    float strength=smoothstep(2.8,14.,core/6.)*power;
    vec2 p=(uv-.5)*stretch;
    vec2 axis=(uDisc.xy-.5)*stretch;
    float ring=length(p+axis*1.55);
    vec3 ghost=vec3(.62,.25,.105)*.02*exp(-abs(ring-.158)*76.);
    ghost+=vec3(.096,.47,.39)*.056*exp(-25.*length(p+axis*.77));
    ghost+=vec3(.49,.12,.035)*.21*exp(-13.*length(p+axis*2.3));
    float a=atan(diff.y,diff.x+.00001);
    float glint=pow(abs(cos(5.*a+.37)),38.)*.86;
    glint+=pow(abs(cos(7.*a)),58.)*.44;
    ghost+=vec3(1.,.76,.39)*glint*exp(-16.*dist);
    ghost+=vec3(1.,.79,.52)*(.96*exp(-28.*dist)+.076*exp(-6.*dist));
    vec3 shafts=mix(vec3(1.,.45,.23),vec3(1.,.69,.34),smoothstep(.0,.09,uElevation));
    result=vec4(beam*shafts*1.52+ghost*strength,1.);
}
