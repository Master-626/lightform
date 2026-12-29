export const common = `
precision highp float;
precision highp int;
precision highp sampler2D;
uniform vec2 resolution;
uniform vec3 eye;
uniform mat3 basis;
uniform float time, yaw, phase, zoom, aspect, flip;
uniform sampler2D randomMap;
const float SPAN=2.45;
uniform float loopTime;
const float TAU = 6.28318530718;
// On byte targets, square-root encoding keeps detail in the dark banks
// while leaving headroom for the lamp filaments and the moon.
#ifdef PACK_LIGHT
vec3 encodeLight(vec3 c){return sqrt(max(vec3(0.), c)) / 2.5;}
vec3 decodeLight(vec3 c){return c*c*6.25;}
#else
vec3 encodeLight(vec3 c){return c;}
vec3 decodeLight(vec3 c){return c;}
#endif
vec3 sampleLight(sampler2D src, vec2 st){return decodeLight(texture(src,st).rgb);}
float bell(float x){return exp(-x*x);}
float saturate(float x){return clamp(x,0.,1.);}
vec3 ray(vec2 st){
    vec2 screen=(st*2.-1.)*vec2(aspect,1.)/zoom;
    return normalize(basis*vec3(screen,1.));
}
vec4 project(vec3 v){
    vec3 p = (v*vec3(1.,flip,1.)-eye)*basis;
    return vec4(p.xy*vec2(zoom/aspect,zoom),1.0004*p.z-.20,p.z);
}
vec2 noise2(vec2 p){
    vec2 f=fract(p);
    vec2 c=f*f*(3.-2.*f);
    return textureLod(randomMap, (floor(p)+c+.5)/256.,0.).xy-.5;
}
float fractal(vec2 p){
    mat2 turn=mat2(1.71,1.28,-1.28,1.71);
    float v=noise2(p).x;p=turn*p;
    v+=noise2(p).x*.54;p=turn*p;
    v+=noise2(p).y*.29;p=turn*p;
    v+=noise2(p).y*.16;p=turn*p;
    v+=noise2(p).x*.09;
    return v;
}
float dither(vec2 p){
    return fract(52.931*fract(dot(p,vec2(.067123,.005832))));
}
`;

export const screenVertex = `
out vec2 uv;
void main(){
    uv = vec2((gl_VertexID << 1) & 2,gl_VertexID & 2);
    gl_Position=vec4(2.*uv-1.,0.,1.);
}`;

export const ice = `
uniform sampler2D view;
uniform sampler2D bounce;
// Ice is milkier where wind-blown powder collects along the shallow banks.
float shoal(vec2 p,vec2 center,vec2 axes) {
    return 1.-smoothstep(.98,1.16,length((p-center)/axes));
}
float fracture(vec2 p) {
    vec2 tile=floor(p), here=fract(p);
    vec2 nearest=vec2(10.);
    for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
        vec2 offset=vec2(i,j);
        vec2 rel=offset+texelFetch(randomMap,ivec2(tile+offset)&255,0).zw-here;
        float dist=dot(rel,rel);
        nearest=vec2(min(nearest.x,dist),min(nearest.y,max(nearest.x,dist)));
    }
    return sqrt(nearest.y)-sqrt(nearest.x);
}
void main(){
    vec3 dir=ray(uv);
    vec3 col=sampleLight(view,uv);
    if(dir.y<-.0001) {
        float t=eye.y/(-dir.y);
        vec2 p=eye.xz+dir.xz*t;
        vec2 grain=p*vec2(1.6,6.);
        vec2 v=noise2(p*.73)+.43*noise2(grain)+.28*noise2(grain*4.83)+.14*noise2(grain*11.);
        float patches=fractal(p*.3+.24*v);
        float frost=fractal(vec2(.43,2.1)*p+v*.39)+patches*.67;
        float frostline=max(shoal(p,vec2(21.,42.),vec2(12.8,12.9)),
                       max(shoal(p,vec2(-12.,8.5),vec2(8.1,5.8)),
                           shoal(p,vec2(17.,13.),vec2(6.5,8.))));
        float dust=smoothstep(.31,.98,frost+.42*frostline);
        vec2 bend=v*vec2(.0027,.012)*(.86+patches+.52*frostline)*smoothstep(.0,.08,-dir.y);
        vec2 tap = uv + bend;
        vec2 blur=vec2(.00053,.0025)*(.59+dust*1.8)*smoothstep(.0,.055,-dir.y);
        vec3 reflection=(sampleLight(view,tap+blur)+sampleLight(view,tap-blur)
                      +sampleLight(view,tap+vec2(blur.x,-blur.y)*2.13)
                      +sampleLight(view,tap+vec2(-blur.x,blur.y)*2.13)
                      +sampleLight(view,tap)*2.)/6.;
        // Soft streaks from the cabin on patches of brushed ice.
        vec3 streak = vec3(0.);
        for(int i=-3;i<=3;i++) {
            float sy=tap.y+(float(i)+v.y)*.007;
            float horizon=.5-.5*zoom*basis[2].y/basis[1].y;
            if(sy<.5/resolution.y || sy>=horizon) continue;
            vec3 hit=sampleLight(view,vec2(tap.x,sy));
            streak+=hit*smoothstep(.32,1.1,hit.r);
        }
        reflection+=streak*(.069+.065*v.g);
        float fresnel = pow(1.+dir.y,3.);
        col=mix(vec3(.003,.012,.026),reflection*vec3(.85,.97,1.),.46+.37*fresnel-.27*dust);
        col+=vec3(.027,.054,.085)*(dust+.14*v.x+.07);
        if(t<65.){
            float dist=fracture(p*.102+.065*noise2(p*.64)+.013*v);
            // The fracture face catches light below a finer surface fissure.
            float width=max(.0018,.52*fwidth(dist));
            float face=bell((dist-.009+.003*v.x)/.007);
            float edge=bell(dist/width)*(.0017/width)+.21*face+.074*bell(dist/.027);
            float crystal=noise2(p*41.).x*(1.-smoothstep(.032,.24,length(fwidth(p))));
            vec2 brushed=vec2(p.x-.32*p.y,p.y+.18*p.x)*vec2(1.5,17.);
            float scratch=noise2(brushed+.63*v).y+.46*noise2(brushed*3.27).x;
            float sheet=smoothstep(.41,.89,patches+.21*v.y+.21*crystal+.15*scratch);
            float close=1.-smoothstep(25.,65.,t);
            float wind=smoothstep(.23,.83,frost+.56*scratch+.69*frostline);
            vec3 illum=texture(bounce,vec2((atan(dir.x,dir.z)-yaw)/SPAN+.5,.5)).rgb;
            vec3 rime=vec3(.072,.136,.207)+illum*.29;
            col+=rime*(edge*max(0.,.58+patches+.26*scratch)+sheet*.41+.035*crystal)*close;
            col+=rime*(wind*(.23+.24*scratch+.54*frostline))*close;
            float glint=smoothstep(.465,.5,crystal)*max(frost,.0)*(.12+.15*sin(crystal*400.+p.x+time*1.8));
            col+=vec3(.64,.83,1.)*glint*close;
        }
    }
    frag=vec4(encodeLight(max(col,vec3(0.))),1.);
}`;

export const down = `
uniform sampler2D frame;
uniform int first;
void main() {
    vec2 px=1./vec2(textureSize(frame,0));
    vec3 c=.25*sampleLight(frame,uv);
    for(int j=-1;j<=1;j+=2)for(int i=-1;i<=1;i+=2){
        vec2 d=vec2(i,j)*px;
        c+=.125*sampleLight(frame,uv+d*.94);
        c+=.0625*sampleLight(frame,uv+d*2.12);
    }
    if(first==1) c*=smoothstep(.048,.37,max(c.g,max(c.r,c.b)));
    frag=vec4(encodeLight(c),1.);
}`;

// Recombine from coarse to fine with a tent filter at each level.
export const up = `
uniform sampler2D level, smaller;
uniform float weight, gain;
void main(){
    vec2 d=.65/vec2(textureSize(smaller,0));
    vec3 glow=.25*(sampleLight(smaller,uv+d)+sampleLight(smaller,uv-d)
                +sampleLight(smaller,uv+vec2(d.x,-d.y))+sampleLight(smaller,uv+vec2(-d.x,d.y)));
    frag=vec4(encodeLight(sampleLight(level,uv)*weight+glow*gain),1.);
}`;

export const finish = `
uniform sampler2D frame, bloom;
uniform float exposure;
float luma(vec3 c) {return dot(c,vec3(.235,.6,.165));}
vec3 aa(){
    vec2 px=1./resolution;
    vec3 c=sampleLight(frame,uv);
    vec3 l=sampleLight(frame,uv-vec2(px.x,0));
    vec3 r=sampleLight(frame,uv+vec2(px.x,0));
    vec3 t=sampleLight(frame,uv+vec2(0,px.y));
    vec3 b=sampleLight(frame,uv-vec2(0,px.y));
    vec2 tangent=vec2(luma(t-b),luma(l-r));
    float grad=length(tangent);
    vec2 d=.64*px*tangent/(grad+.0001);
    float edge=smoothstep(.018,.09,grad);
    vec3 blur=.5*(sampleLight(frame,uv+d)+sampleLight(frame,uv-d));
    return mix(c,blur,.67*edge);
}
vec3 tonemap(vec3 c){
    vec3 aces=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);
    return mix(12.92*aces,1.055*pow(aces,vec3(1./2.4))-.055,step(vec3(.0031308),aces));
}
void main() {
    vec3 col=aa();
    vec3 glow=sampleLight(bloom,uv);
    vec2 p=uv-.5;
    // Soft halation around the highlights, with a little local contrast
    // retained in the lit branches and the striations of the aurora.
    col=(col+glow*vec3(1.04,.91,.98))*exposure*(1.-.85*dot(p,p));
    col=tonemap(max(vec3(0.),col));
    float value=luma(col);
    col=mix(vec3(value),col,1.042);
    col+=.085*(col-.45)*col*(1.-col);
    col+=vec3(.01,.015,.034)*(1.-col)*(1.-col);
    float grain = dither(gl_FragCoord.xy+vec2(17.,31.)*floor(time*15.))-.5;
    frag=vec4(col+.014*grain,1.);
}`;
