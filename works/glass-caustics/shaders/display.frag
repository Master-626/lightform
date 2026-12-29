#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D uHistory;
uniform vec2 uSize, uView;
uniform float uCount, uExposure;
uniform bool uMoving;
out vec4 result;

float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}

// A joint filter on radiance and signed first-hit distance. Never put
// the spatially filtered result back into the accumulation textures.
vec3 clean(vec2 uv){
    vec4 center=textureLod(uHistory,uv,0.);
    vec3 sum=center.rgb;
    vec3 surround=vec3(0);
    vec3 meanRoot=vec3(0), largest=vec3(0), runnerUp=vec3(0);
    vec2 gradient=vec2(0);
    float weight=1.;
    float range=1./(.12+luma(sum));
    float power=inversesqrt(1.+.083*uCount);
    for(int i=-1;i<=1;i++){
        for(int j=-1;j<=1;j++){
            if(i==0 && j==0)continue;
            vec2 delta=vec2(i,j);
            vec4 sampleValue=textureLod(uHistory,uv+delta/uSize,0.);
            vec3 diff=(sampleValue.rgb-center.rgb)*range;
            float w=exp2(-dot(delta,delta)*1.14-dot(diff,diff)*(1.85+.10*uCount));
            w*=step(abs(abs(center.a)-abs(sampleValue.a)),.09)*power;
            sum+=w*sampleValue.rgb;
            weight+=w;
            surround+=sampleValue.rgb*.125;
            meanRoot+=sqrt(sampleValue.rgb)*.125;
            runnerUp=max(runnerUp,min(largest,sampleValue.rgb));
            largest=max(largest,sampleValue.rgb);
            gradient+=delta*sqrt(luma(sampleValue.rgb));
        }
    }
    vec3 average=mix(sum/weight,surround,.058*power);
    // Along a hard edge, interpolate along its tangent until the jittered
    // samples have had time to resolve subpixel coverage.
    float edge=dot(gradient,gradient);
    if(uCount<14. && edge>.006){
        vec2 axis=normalize(vec2(-gradient.y,gradient.x))/uSize;
        vec3 along=(textureLod(uHistory,uv+.78*axis,0.).rgb+textureLod(uHistory,uv-.78*axis,0.).rgb)*.5;
        if(uCount<=1.){
            vec3 outer=(textureLod(uHistory,uv+1.54*axis,0.).rgb+textureLod(uHistory,uv-1.54*axis,0.).rgb)*.5;
            along=mix(along,outer,.32);
        }
        average=mix(average,along,.86*smoothstep(.006,.044,edge)/(1.+uCount*.32));
    }
    // Clip isolated peaks in perceptual RGB, where a blue sample has the
    // same influence as a red one. Lines supported by adjacent texels
    // survive the bound. The extrema never feed the running means.
    // A moving preview interpolates signed depths across the silhouette.
    // Fade the filter there so its strength also varies continuously.
    float glass=uMoving?1.-smoothstep(-6.,6.,center.a):float(center.a<0.);
    if(glass>0.){
        vec3 base=average;
        vec3 sigma=sqrt(max(vec3(0.),surround-meanRoot*meanRoot));
        vec3 ceiling=meanRoot+1.85*sigma+.032;
        vec3 bound=min(ceiling*ceiling,1.25*runnerUp+.044+.24*surround);
        vec3 excess=max(vec3(0.),average-bound);
        float strength=smoothstep(.001,.055,dot(excess,excess));
        average-=excess*mix(.33,.988,strength);
        vec3 root=sqrt(max(vec3(0),average));
        vec3 diff=root-meanRoot;
        float noise=length(diff-vec3(dot(diff,vec3(.333333))));
        float k=smoothstep(.034,.17,noise)*power;
        root=mix(root,meanRoot,.72*k);
        // A glint smaller than the sampling footprint comes and goes during
        // orbit. Roll off its contrast in perceptual space before upscaling.
        if(uCount<=1.){
            float sparkle=smoothstep(.043,.38,length(sigma));
            root=mix(root,meanRoot,sparkle*(uMoving?.36:.23));
        }
        average=mix(base,root*root,glass);
    }
    return average;
}
vec3 film(vec3 c){
    // Compress the shoulder more gently in saturated glass. Cross-fade
    // toward neutral only as the film starts to run out of latitude.
    c=mix(c,vec3(luma(c)),.018+.058*smoothstep(.6,3.,luma(c)));
    vec3 y=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
    y=mix(y,vec3(luma(y)),-.052);
    y*=.90+.10*smoothstep(.00,.37,luma(y));
    return clamp(y,0.,1.);
}
float grain(vec2 px){
    uvec2 q=uvec2(px);
    uint n=q.x*0x19fe1bu+q.y*0x8da6b343u;
    n^=n>>13u;
    n*=0x679a1b87u;
    return float(n^(n>>16u))*(1./4294967296.)-.5;
}
void main(){
    vec2 uv=gl_FragCoord.xy/uView;
    vec2 centered=uv-.5;
    vec3 rgb=clean(uv);
    vec3 bloom=vec3(0);
    vec3 soft=textureLod(uHistory,uv,3.).rgb;
    float contrast=(luma(rgb)-luma(soft))/(.11+luma(soft)+luma(rgb));
    rgb*=1.+contrast*.27;
    float radius=clamp(uSize.y/780.,.65,2.);
    for(int i=0;i<6;i++){
        float a=6.2831853*float(i)/6.;
        vec2 off=vec2(cos(a),sin(a));
        vec3 blur=textureLod(uHistory,uv+off*5.*radius/uSize,3.).rgb;
        vec3 haze=textureLod(uHistory,uv+off*21.*radius/uSize,5.).rgb;
        bloom+=max(vec3(0.),blur-.56)*.035+haze*.003;
        bloom+=max(vec3(0.),haze-.39)*vec3(.018,.011,.008);
    }
    // Short crossed diffraction tails only around the hottest specular glints.
    vec2 axis=vec2(.936,.352);
    if(luma(textureLod(uHistory,uv,4.).rgb)>.15){
        for(int i=0;i<4;i++){
            for(int j=1;j<=6;j++){
                float r=float(j)*1.96;
                vec2 p=uv+axis*(r*radius)/uSize;
                vec3 hot=textureLod(uHistory,p,1.15).rgb;
                bloom+=max(hot-vec3(1.46),vec3(0))*(.018-.00124*r);
            }
            axis=vec2(-axis.y,axis.x);
        }
    }
    float falloff=1.-1.40*dot(centered,centered);
    rgb=film((rgb+bloom)*uExposure*max(.28,falloff));
    rgb=pow(rgb,vec3(.454545));
    rgb+=vec3(.012,.015,.028)*(1.-rgb)*(1.-rgb);
    rgb+=grain(gl_FragCoord.xy)*.012;
    result=vec4(rgb,1.);
}
