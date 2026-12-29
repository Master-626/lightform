uniform sampler2D layer0;
uniform sampler2D layer1;
uniform sampler2D layer2;
uniform sampler2D layer3;
uniform sampler2D layer4;
uniform sampler2D layer5;
uniform sampler2D layer6;
uniform float enlargement;

float dither(vec2 x){
    vec3 p = fract(x.xyx * vec3(.1037,.1099,.1153));
    p += dot(p, p.zxy+17.67);
    return fract((p.x+p.y)*p.z);
}

vec3 film(vec3 c){
    // A soft shoulder with a little cross-channel highlight desaturation.
    c = max(c, vec3(0.));
    float peak = max(c.x,max(c.y,c.z));
    c = mix(c,vec3(peak),.16*smoothstep(1.4,8.,peak));
    return clamp((c*(2.44*c+.06))/(c*(2.36*c+.56)+.17),0.,1.);
}

void main(){
    vec4 center = getLight(layer0,uv);
    vec2 q = 2.*uv-1.;
    float r2 = dot(q,q);
    vec2 dx = 1./resolution;
    float coc = clamp(abs(1./max(1.,center.w)-.074)*4.1,0.,2.3)*resolution.y/900.;
    vec3 col = center.rgb * 3.;
    float w = 3.;
    vec2 v = vec2(.925,.38);
    for(int i=0;i<8;i++){
        float radius = max(.44,coc*sqrt((float(i)+.5)/8.));
        vec4 c = getLight(layer0,uv+v*dx*radius);
        float weight = 1.-.82*smoothstep(.6,1.5,coc)*smoothstep(.05,.65,(center.w-c.w)/max(center.w,1.));
        col += c.rgb*weight;
        w += weight;
        v = mat2(-.73737,.67549,-.67549,-.73737)*v;
    }
    col /= w;
    // When the browser magnifies an adaptive frame, its linear filter
    // already softens edges. Preserve a little more of the in-focus sample.
    float sharpen = smoothstep(1.,1.85,enlargement)*(1.-smoothstep(.51,1.36,coc));
    col = mix(col,center.rgb,.67*sharpen);
    vec2 fringe = dx*q*r2*.49;
    col.r = mix(col.r,getLight(layer0,uv+fringe).r,.2);
    col.b = mix(col.b,getLight(layer0,uv-fringe).b,.2);
    vec3 glow = getLight(layer1,uv).rgb*.07 + getLight(layer2,uv).rgb*.08
              + getLight(layer3,uv).rgb*.1 + getLight(layer4,uv).rgb*.088
              + getLight(layer5,uv).rgb*.096 + getLight(layer6,uv).rgb*.107;
    // Keep the full halo in the sky. Keep shadowed stone below the
    // shoulder of the curve, especially near the brightest fissures.
    float nearField = 1.-smoothstep(8.,38.,center.w);
    col += glow*(1.-.21*nearField);
    col *= 1.+.1*nearField;
    if(preset==0) col *= vec3(1.,1.015,1.05);
    if(preset==1) col *= vec3(.98,1.04,1.13);
    if(preset==2) col *= vec3(1.06,.975,1.08);
    col *= 1.035-.255*r2;
    col = film(col);
    col = pow(col,vec3(1./2.2));
    if(preset==0) {
        float y = dot(col, vec3(.26,.65,.09));
        col += vec3(-.023,.008,.023)*smoothstep(.0,.16,y)*(1.-smoothstep(.15,.47,y));
    }
    col=col*(.93+.095*smoothstep(.09,.51,col))+.007;
    col += vec3(.004,.009,.018)*(1.-col);
    float grain = dither(gl_FragCoord.xy+mod(floor(clock*15.),100.));
    col += (grain-.5)*.014;
    frag = vec4(col,1.);
}
