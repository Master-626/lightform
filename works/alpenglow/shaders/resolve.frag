in vec2 uv;
out vec4 frag;
uniform sampler2D currentMap;
uniform sampler2D historyMap;
uniform sampler2D depth;
uniform mat3 oldBasis;
uniform vec3 oldEye;
uniform vec2 oldLens;
uniform float historyWeight;
uniform float still;

vec3 sampleColor(vec2 p) {return unpackLight(texture(currentMap,p));}

void main(){
    vec3 now=sampleColor(uv);
    float z=depthAt(texture(depth,uv).r);
    vec3 velDir=basis*vec3((2.*uv-1.)*lens,1.);
    vec3 prev=(velDir*z+(eye-oldEye)*step(z,far*.99))*oldBasis;
    vec2 pos=.5+.5*prev.xy/(max(prev.z,.01)*oldLens);
    float f=historyWeight;
    if(any(greaterThan(abs(pos-.5),vec2(.5)))||prev.z<near) f=0.;
    vec4 h=texture(historyMap,pos);
    vec3 old=unpackLight(h);
    if(still<.5) {
        // Limit old light to the current local colour range. Test depth
        // separately so a newly revealed edge loses its history quickly.
        vec2 r=1./size;
        vec3 a=sampleColor(uv+vec2(r.x,0.)), b=sampleColor(uv-vec2(r.x,0.));
        vec3 c=sampleColor(uv+vec2(0.,r.y)), d=sampleColor(uv-vec2(0.,r.y));
        vec3 low=min(now,min(min(a,b),min(c,d)));
        vec3 high=max(now,max(max(a,b),max(c,d)));
        vec3 slack=.084*(high-low)+.005;
        old=clamp(old,low-slack,high+slack);
        float movement=length((pos-uv)*size);
        f*=1.-.86*smoothstep(.022,.18,abs(h.a-prev.z/far));
        float relief=1.-smoothstep(8800.,13000.,z);
        f*=1.-relief*.33*smoothstep(.05,.7,movement);
        f*=1.-.68*smoothstep(3.,23.,movement);
    }
    frag=packLight(mix(now,old,f),z/far);
}
