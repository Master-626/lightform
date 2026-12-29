#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 uv;
uniform sampler2D uNow, uPrev;
uniform mat3 uBasis, uPrevious;
uniform vec2 uPixel;
uniform float uHistory, uFov, uPreviousFov, uAspect, uStep;
uniform vec3 uDelta;
uniform int uFreeze;
out vec4 result;

void main() {
    vec4 center=texture(uNow,uv);
    vec2 dx=vec2(uPixel.x,0.),dy=vec2(0.,uPixel.y);
    vec4 l=texture(uNow,uv-dx),r=texture(uNow,uv+dx);
    vec4 t=texture(uNow,uv+dy),b=texture(uNow,uv-dy);
    vec4 nearMin=min(min(l,r),min(t,b));
    vec4 nearMax=max(max(l,r),max(t,b));
    vec3 low=nearMin.rgb,high=nearMax.rgb;
    vec3 avg=(l+r+t+b).rgb*.25;
    // Get a larger estimate only where visibility changes abruptly. The
    // diagonals help distinguish a one-pixel spark from a continuous rim.
    float flicker=length((avg-center.rgb)/(.14+avg+center.rgb));
    float depthSpan=max(nearMax.a,center.a)-min(nearMin.a,center.a);
    // The longer strides in Auto, Medium and Low need extra smoothing on
    // both sides of a silhouette. Keep the higher-quality traces sharp.
    float coarse=smoothstep(.52,1.6,uStep);
    float fringe=smoothstep(.8,6.,depthSpan);
    float grain=smoothstep(.048,.36,flicker);
    if(fringe>0. || (grain>0. && center.a<23.95)) {
        vec4 corners=.25*(textureLod(uNow,uv+dx+dy,0.)+textureLod(uNow,uv+dx-dy,0.)+
                          textureLod(uNow,uv-dx+dy,0.)+textureLod(uNow,uv-dx-dy,0.));
        // Exclude the two extreme neighbours when estimating local color.
        // This preserves a continuous ridge but stops a single hot sample
        // bleeding into adjacent pixels and surviving in the history.
        vec3 trimmed=(4.*avg-low-high)*.5;
        float isolated=smoothstep(.12,.55,length((trimmed-center.rgb)/(.14+trimmed+center.rgb)));
        vec3 clipped=clamp(center.rgb,min(low,corners.rgb),max(high,corners.rgb));
        center.rgb=mix(center.rgb,clipped,isolated*(.57+.33*coarse));
        avg=mix(avg,mix(trimmed,corners.rgb,.52),.78*max(fringe,grain));
        // Reproject partially transmitting edges at a more stable depth.
        if(uFreeze==0) center.a=mix(center.a,.16*(l.a+r.a+t.a+b.a)+.36*corners.a,.47*fringe);
    }
    low=min(low,center.rgb);
    high=max(high,center.rgb);
    float blur=.05+.16*coarse+(.31+.22*coarse)*max(fringe,grain);
    center.rgb=mix(center.rgb,avg,uFreeze==2?.23*fringe:blur);
    if(uFreeze!=0){
        result=mix(center,texture(uPrev,uv),uHistory);
        return;
    }
    if(uHistory==0.) {result=center;return;}
    vec2 extent=vec2(uAspect,1.)*uFov;
    vec3 ray=normalize(uBasis*vec3((uv*2.-1.)*extent,1.));
    vec3 old=transpose(uPrevious)*(ray*center.a+uDelta);
    vec2 last=old.xy/(max(.001,old.z)*uPreviousFov*vec2(uAspect,1.))*.5+.5;
    if(old.z<.001||any(greaterThan(abs(last-.5),vec2(.4999)))) {
        result=center;return;
    }
    vec4 hist=texture(uPrev,last);
    vec3 margin=.13*(high-low)+.014;
    hist.rgb=clamp(hist.rgb,low-margin,high+margin);
    float reject=smoothstep(.06,.38,abs(hist.a-length(old))/max(center.a,.3));
    result=vec4(mix(center.rgb,hist.rgb,uHistory*(1.-reject*.4)),center.a);
}
