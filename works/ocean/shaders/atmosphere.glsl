const float PI = 3.14159265;
uniform sampler2D pattern, clouds, coast;
uniform vec2 cloudRotation;
uniform vec3 sun, zenith, horizon, cloudShade, lightColor;
uniform float t, day, dawn, night, storm, gold, sourcePower;
float sat(float x) {return clamp(x,0.,1.);}
float sq(float x) {return x*x;}

// Approximate optical path through the lower atmosphere, with Rayleigh and
// strongly forward-scattering aerosol lobes. Leave the disk out of reflections.
vec3 skyLight(vec3 d) {
    float y = max(0.,d.y);
    float mu = clamp(dot(d,sun),-1.,1.);
    float gamma2 = max(.0,2.-2.*mu);
    float rayleigh = .74 + .26*mu*mu;
    float air = exp(-pow(y*mix(11.6,7.,day),1.08));
    vec3 scatter = mix(zenith*(.72 + .48*exp(-y*2.)),horizon,air);
    float mie = .0115/pow(gamma2+.021,1.08) + .0013/(.0013+gamma2);
    float sunbelt = (1.-dawn)*(1.-day)*(1.-night)*(1.-storm);
    scatter += vec3(.14,.023,.006)*exp(-sq((y-.092)*10.7)) * sunbelt;
    scatter += vec3(.006,.011,.008) * sunbelt;
    scatter.g *= 1.-.12*sunbelt;
    scatter.b *= 1.-.59*air*sunbelt;
    scatter += dawn*vec3(.23,.023,.033)*exp(-sq(10.*(y-.062)));
    float intensity = (.72+.38*gold)*(1.-storm)*mix(1.,.16,night);
    vec3 color = scatter*rayleigh + lightColor*mie*intensity;
    color *= 1.-.39*sunbelt*smoothstep(.1,.49,y);
    return color;
}
vec2 cloudUV(vec3 d) {
    // Rotate the ray before taking the azimuth. The only cut is now at
    // the repeating edge of the cloud map, also for reflected directions.
    vec2 heading = mat2(cloudRotation.x,-cloudRotation.y,cloudRotation.y,cloudRotation.x)*d.xz;
    float a = atan(heading.x,heading.y)/PI;
    return vec2(.5+.5*(.52*a+.48*atan(4.*a)/atan(4.)), (sqrt(max(.0,d.y)+.04)-.2)/.75);
}
vec3 atmosphere(vec3 d, vec3 background, float detail, out float visibility) {
    float y = max(d.y,0.);
    float mu = sat(dot(sun,d));
    float corona = exp(-4.*length(sun-d));
    vec2 map = cloudUV(d);
    float detailNoise = 0.;
    if (detail>.5) {
        // Each noise layer spans whole tiles per turn, including the
        // offsets used to distort the storm layer. Keep LOD independent of U.
        float drift = .00023*t;
        vec4 erosion = textureLod(pattern,map*vec2(5.,1.52)+drift,0.);
        vec4 fine = textureLod(pattern,map*vec2(18.,1.52*3.57)+drift*vec2(3.6,3.57),0.);
        map += .0091*(erosion.rg-.5)*vec2(.39,1.) + .0025*(fine.rg-.5)*vec2(.39,1.);
        detailNoise = erosion.b*.51+erosion.g*.24+fine.b*.25-.5;
    }
    // An elongated two-tap footprint suppresses ray-march jitter while
    // preserving the small features that run along the horizon.
    vec2 tap = vec2(.81/float(textureSize(clouds,0).x),0.);
    vec4 layer = .5*(textureLod(clouds,map+tap,.39) + textureLod(clouds,map-tap,.39));
    if(detail < .5) layer = textureLod(clouds,map,2.32);
    float alpha = sat(layer.x + detailNoise*.79*layer.x*(1.-layer.x));
    float light = max(0.,layer.y / max(.01,layer.x)+detailNoise*.29);
    float height = layer.z / max(.01,alpha);
    float veil = smoothstep(.006,.105,y);

    vec3 base = cloudShade * (.34 + height*1.13);
    float strength = mix(.71,1.22,day)*mix(1.,.66,dawn) * (1.-.87*storm);
    vec3 direct = mix(lightColor,vec3(1.,.273,.076),.29*(1.-day)*(1.-night));
    vec3 radiance = direct * strength * (light*.84+.05*height);
    radiance *= (.49+.55*mu*mu+corona*2.17) * mix(1.,.17,night);
    radiance += lightColor * corona * 1.25 * sq(1.-alpha) * (1.-storm) * sourcePower;
    vec3 c = base + radiance;
    c *= (1. + .43*detailNoise);
    c *= 1.-(1.-night)*(1.-day)*smoothstep(.14,.57,y)*.54;
    float extinction = veil * mix(.69,1.,smoothstep(.0,.25,y));
    float cap = min(1.,alpha*(1.12+storm*.58));
    if(storm>.01) {
        // One complete turn, with a slower angular sweep over the bow.
        float az = map.x+.145+.085*sin(2.*PI*map.x);
        vec4 lower = textureLod(clouds,vec2(az,.25+.61*map.y),.6);
        float ceiling = smoothstep(.026,.235,y);
        float mass = sat(lower.r*.74+alpha*.38+detailNoise*.28);
        vec3 rain = mix(vec3(.109,.157,.198),vec3(.009,.015,.033),mass);
        c = mix(c,rain,storm*ceiling*.51);
        background = mix(background,rain,storm*ceiling);
        // A break in the low cloud lights the rain and its reflection.
        vec2 offset = (d.xz-sun.xz) * vec2(3.65,2.4);
        float opening = exp(-dot(offset,offset)-sq((y-.086)*10.));
        float beams = .72;
        if (detail>.5) {
            // Fine variations in scattering along a fan of light shafts.
            float ray = (d.x-sun.x)/max(.09,.47-y);
            vec4 curtain = textureLod(pattern,vec2(ray*.37+t*.002,1.17+y*.25),1.6);
            beams += .73*(curtain.r-.5)+.38*(curtain.g-.5);
        }
        vec3 silver = vec3(.68,.625,.537)*opening*storm*(1.-night);
        background += silver * beams * (1.04-.81*mass);
        c += silver * (.43-.39*mass);
    }
    c = mix(c, c*vec3(.96,1.06,1.19), storm);
    background = mix(background, cloudShade*1.12, storm*veil*.24);
    visibility = 1.-cap*veil;
    if (detail>.5) {
        // A second, thin wind-sheared layer above the cloud bank.
        vec2 p = d.xz / (y+.071) * vec2(.096,.107) + vec2(.163+t*.0007,.2);
        vec4 a = texture(pattern, mat2(.89,.47,-.47,.89)*p);
        vec4 b = texture(pattern, mat2(.91,.42,-.42,.91)*p*vec2(1.62,1.18) + a.rg*.192);
        float streak = smoothstep(.45,.84,.65*b.b+.35*a.g);
        vec3 tint = mix(cloudShade*1.31,lightColor*mix(vec3(1.,.66,.61),vec3(1.),day),.37+.25*mu*mu);
        background = mix(background,tint, .21*streak*veil*mix(1.,.16,night)*(1.-.87*storm));
    }
    vec3 weather = mix(background,c,cap*extinction);
    return mix(weather,vec3(.42,.264,.336),dawn*.25*exp(-y*5.));
}
vec3 headlands(vec3 d, vec3 background, float lod) {
    float x = atan(d.x,d.z)/(2.*PI)+.5;
    vec3 ridge = textureLod(coast, vec2(x,.5), lod).rgb * .1723;
    float edge = .0008 + lod*.00055;
    vec3 silhouette = smoothstep(vec3(d.y-edge),vec3(d.y+edge),ridge) * step(.0002,ridge);
    vec3 rock = mix(vec3(.017,.028,.056),vec3(.005,.013,.032),night);
    vec3 airlight = mix(horizon,zenith,.69) * .64;
    float fog = exp(-max(0.,d.y)*54.);
    vec4 stone = textureLod(pattern, vec2(x*18.,d.y*2.5)+ridge.gb, lod);
    rock *= .51+.91*stone.g;
    airlight *= .67+.23*stone.b+.63*fog;
    float distance = sat(dot(sun,d));
    vec3 light = lightColor * pow(distance,12.) * .19 * sourcePower;
    vec3 c = mix(background, rock + airlight*.95 + light, silhouette.r*.66);
    c = mix(c,rock + airlight*.33 + .34*light, silhouette.g*.79);
    c = mix(c,rock + airlight*.086 + .085*light, silhouette.b*.93);
    c = mix(c,background,dawn*.46);
    return mix(c,background,storm*.49);
}
