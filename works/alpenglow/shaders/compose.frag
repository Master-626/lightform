in vec2 uv;
out vec4 frag;
uniform sampler2D scene;
uniform sampler2D mist;
uniform sampler2D depth;
void main(){
    vec3 color=unpackLight(texture(scene,uv));
    float d=depthAt(texture(depth,uv).r);
    vec3 dir=ray(uv);
    float dist=d/dot(dir,basis[2]);
    if(d<far*.99){
        vec3 p=eye+dir*dist;
        float sunward=sat(.52+.48*dot(dir,sun));
        float falloff=max(0.,dist-1200.);
        float mist=1.-exp(-falloff*(.000012+.000034*exp(-(p.y-2200.)*.0014)));
        vec3 scatter=mix(vec3(.072,.115,.22),vec3(.38,.179,.158),sunward*sunward);
        scatter=mix(vec3(.21,.33,.55),scatter,warmth);
        scatter=mix(scatter,vec3(.055,.09,.201),dusk);
        color=mix(color,scatter,mist);
        vec3 horizon=mix(vec3(.39,.444,.61),vec3(.59,.212,.142),warmth);
        horizon=mix(horizon,vec3(.117,.077,.175),dusk);
        color=mix(color,horizon,smoothstep(10000.,28500.,dist)*.78);
    }
    vec4 fog=texture(mist,uv);
    color=color*fog.a+unpackLight(fog);
    frag=packLight(color,1.);
}
