uniform sampler2D scene;
in vec3 tint;
in float distanceFromEye;
in float focus;
void main(){
    float depth = getLight(scene,gl_FragCoord.xy/resolution).w;
    float visible = smoothstep(-.055,.22,depth-distanceFromEye)*(1.-.87*smoothstep(35.,92.,depth));
    float r=length(2.*gl_PointCoord-1.);
    float core = mix(.27*(1.-smoothstep(.3,.8,r)),exp(-22.*r*r),focus);
    vec3 light=tint*(core+.082*exp(-6.*r*r))*visible;
#ifdef BYTE_TARGET
    frag=vec4(light/3.,0.);
#else
    frag=vec4(light,0.);
#endif
}
