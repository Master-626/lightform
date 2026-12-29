in vec2 uv;
out vec4 frag;
uniform sampler2D depth;
uniform sampler2D nearShadow;
uniform sampler2D farShadow;
uniform int samples;
uniform float cloudLine;
uniform float seed;

float ceiling(vec2 p){
    if(max(abs(p.x),abs(p.y))<6144.)
        return textureLod(nearShadow,.5+p/12294.,0.).r;
    return textureLod(farShadow,.5+p/49200.,0.).r;
}
float plume(vec3 p) {
    vec3 q=(p-vec3(29.,.6,6.)*time)*vec3(.000205,.00042,.000265);
    vec2 n=textureLod(vapor,q,0.).rg;
    vec2 w=textureLod(vapor,q*3.61+time*vec3(-.004,.002,.003),0.).gr;
    return .88*(n.r-.5)+.52*(n.g-.5)+.26*(w.r-.5)+.16*(w.g-.5);
}
float densityAt(vec3 p){
    return plume(p)-(p.y-cloudLine)*.00087;
}
void main(){
    vec3 dir=ray(uv);
    float end=min(19800.,depthAt(texture(depth,uv).r)/dot(basis[2],dir));
    float lo=cloudLine-1050., hi=cloudLine+690.;
    float a=(lo-eye.y)/dir.y, b=(hi-eye.y)/dir.y;
    float start=max(0.,min(a,b));
    end=min(end,max(a,b));
    if(start>=end){frag=vec4(0.,0.,0.,1.);return;}
    float stride=(end-start)/float(samples);
    vec3 hash=fract(gl_FragCoord.xyx*vec3(.1031,.1073,.1099));
    hash+=dot(hash,hash.yzx+33.33);
    float off=fract((hash.x+hash.y)*hash.z+seed);
    float transmit=1.;
    vec3 light=vec3(0.);
    float mu=dot(dir,sun);
    float phase=.35+.48*sq(.5+.5*mu)+1.6*exp(6.*(mu-1.));
    for(int i=0;i<56;i++) {
        if(i>=samples||transmit<.01) break;
        float d=start+stride*(float(i)+off);
        vec3 p=eye+dir*d;
        float altitude=(p.y-cloudLine)*.00087;
        float v=densityAt(p);
        float density=smoothstep(-.095,.29,v);
        float haze=.000095*sat(.59-altitude);
        float ext=density*.0037+haze;
        float absorbed=1.-exp(-stride*ext);
        float lit=smoothstep(-68.,80.,p.y-ceiling(p.xz));
        float silver=exp(-max(0.,v+.06)*4.);
        float occlusion=0.;
        if(density>.01 && lit>.02){
            float n=sat(densityAt(p+sun*115.)*3.8+.39);
            float f=sat(densityAt(p+sun*375.)*3.8+.39);
            occlusion=1.66*n+1.18*f;
        }
        vec3 fill=ambient*(.19+.36*sat(.62+altitude)+.32*silver);
        vec3 sunlight=beam*phase*(.024+.61*exp(-occlusion)*silver);
        vec3 radiance=fill+lit*sunlight;
        light+=transmit*absorbed*radiance;
        transmit*=1.-absorbed;
    }
    frag=packLight(light,transmit);
}
