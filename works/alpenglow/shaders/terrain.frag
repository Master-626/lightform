in vec3 position;
out vec4 frag;
uniform int n;
uniform float spacing;
uniform sampler2D relief;
uniform sampler2D visibility;

void main(){
    vec3 p=position;
    vec3 v=normalize(eye-p);
    vec2 uv=.5+p.xz/(spacing*float(n));
    vec4 data=texture(relief,uv,-.45);
    float light=texture(visibility,uv).r;
    float sky=data.b;
    vec2 tilt=data.rg*2.-1.;
    vec3 normal=vec3(tilt.x,sqrt(max(.018,1.-dot(tilt,tilt))),tilt.y);

    // Fold the grain along inclined layers in the cliff, and break up the
    // snow line on a different scale from the bands in the rock.
    vec4 fault=texture(grain,p.xz/1330.);
    vec2 layer=vec2(.81*p.x-.51*p.z+p.y*.22, p.y-.47*p.x+.09*p.z+fault.r*83.);
    vec4 slab=texture(grain,layer*vec2(.0015,.0023)+fault.gr*.055,-.38);
    vec4 bands=texture(grain,layer*vec2(.0032,.008)+slab.gr*.087,-.6);
    vec4 grit=texture(grain,(p.xz+p.y*vec2(.32,-.17))*.0034+bands.gr*.019,-.64);
    vec4 strata=texture(grain,layer*vec2(.008,.013)+grit.rg*.044,-.77);
    vec2 grainUV=vec2(p.x+.44*p.z,p.z+.71*p.y-.15*p.x)*.011;
    vec2 powder=texture(grain,grainUV,-.44).rg;
    float cavity=.5-data.a;
    float accum=normal.y+.16*cavity-.02*normal.x
        +.19*(fault.y-.5)+.18*(bands.x-.5)+.22*(grit.y-.5)+.15*(strata.y-.5)
        +.17*(slab.y-.5)+.2*(powder.x-.5);
    float line=.68-.19*smoothstep(2510.,4580.,p.y)-.15*smoothstep(4450.,4800.,p.y);
    float snow=smoothstep(line-.045,line+.045,accum);
    snow*=smoothstep(1390.,2330.,p.y+340.*(fault.x-.5));

    vec3 detail=vec3(grit.x-.5,bands.r-.5,grit.y-.5)+
        vec3(strata.z-.5,strata.y-.5,bands.g-.5)*.96+
        vec3(slab.g-.5,slab.r-.5,strata.r-.5)*.74+vec3(powder.y-.5,powder.x-.5,strata.x-.5)*.8;
    vec3 N=normalize(normal+detail*mix(1.28,.207,snow));
    float slopeLight=dot(N,sun);
    float cosine=max(0.,slopeLight);
    float shade=smoothstep(.05,.9,light);
    float seams=sat(.19+2.94*min(min(bands.g,slab.g),grit.x)-.43);
    float chips=mix(seams,1.,snow);
    float ao=sat((sky-.25)*1.8+.14*cavity);
    float diffuse=.15+.85*ao;
    float rockValue=.014+.078*sq(bands.g)+.084*sq(strata.x)+.061*sq(fault.g);
    vec3 rock=rockValue*vec3(.78,.83,.89)*(.31+.69*chips);
    vec3 ice=vec3(.9,.966,1.)*mix(.80,1.,grit.x)*(.86+.24*powder.x);
    vec3 albedo=mix(rock,ice,snow);
    vec3 skyFill=ambient*diffuse*(.46+.66*N.y)*(.85+.15*normal.z);
    vec3 bounced=vec3(.024,.009,.011)*smoothstep(3000.,4350.,p.y)*(.4+.6*ao);
    vec3 color=albedo*(skyFill+bounced);
    // In snow, a wider lobe for blue-green light and a soft shadow
    // boundary approximate light diffusing through the upper snowpack.
    float wrap=sq(sat((dot(normal,sun)+.43)/1.43));
    vec2 r=vec2(1.31/float(n),0.);
    float soft=.25*(texture(visibility,uv+r).r+texture(visibility,uv-r).r+
                      texture(visibility,uv+r.yx).r+texture(visibility,uv-r.yx).r);
    vec3 scattered=vec3(.66,.88,1.)*wrap*mix(vec3(light),vec3(soft),vec3(.34,.50,.65));
    float edge=pow(sat(1.-dot(v,N)),4.);
    color+=albedo*beam*(cosine*shade*chips*(1.-.33*snow)+snow*.39*scattered);
    vec3 halfV=normalize(sun+v);
    float gloss=pow(sat(dot(halfV,N)),34.)*(.026+.065*edge);
    color+=beam*shade*(gloss+.09*snow*edge*wrap);
    color+=ambient*snow*.11*edge*diffuse;

    // Valley shadow from deeper optical paths through the lower air.
    color*=mix(vec3(.68,.78,.88),vec3(1.),smoothstep(2380.,4100.,p.y));
    frag=packLight(color,1.);
}
