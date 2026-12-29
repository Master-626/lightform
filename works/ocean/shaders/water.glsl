#include <atmosphere>
#include <ripples>
uniform sampler2D slope0, slope1, slope2;
uniform sampler2D reflectMap, bubbles;
uniform vec2 boat, lens;
uniform mat3 basis;
uniform int boatEnabled;
uniform vec3 tiles, eye, foamColor, oceanColor;
uniform float wind, scale, foam, gridSize;
in vec3 world;
in vec2 material;
in float largeHeight;
out vec4 color;

uniform float pixelAngle;
float width;
vec4 band(sampler2D tex,float lengthScale) {
    float lod = max(.0,log2(width*gridSize/lengthScale));
    return textureLod(tex,material/lengthScale+.5/gridSize,lod);
}
float fresnel(float n) {
    float a = 1.-sat(n);
    return .0204+.9796*a*a*a*a*a;
}
float whitewater(vec4 a,vec4 b,vec4 c,float trail) {
    vec2 p = material + vec2(.048,.11)*t;
    vec4 variation = textureLod(pattern,p/13.,max(0.,log2(width*72.)));
    vec4 flecks = textureLod(pattern,p/2.6+variation.rg*.073,max(0.,log2(width*334.)));
    vec4 small = textureLod(pattern,p*.86+flecks.rg*.031,max(0.,log2(width*620.)));
    float lace = (variation.g-.5)*.36 + (variation.b-.5)*.26 + (flecks.b-.5)*.58 +
                 (flecks.r-.5)*.31 + (small.b-.5)*.82 + (small.g-.5)*.34;
    float compression = a.z*.93 + b.z*.74 + c.z*.26;
    float breaker = smoothstep(.47-foam*.29,.75-foam*.24,compression);
    float history = max(a.w, b.w*.84) * (.52+.47*sat(.73+compression));
    float area = max(max(breaker,history),trail);
    float filaments = smoothstep(.06,.22,variation.g-.27*flecks.g-.16*small.r-.26);
    area = sat(area + filaments*.11*smoothstep(.0,.28,compression));
    vec4 fizz = textureLod(bubbles, p/4.18+variation.rg*.059, max(0.,log2(width*151.)));
    float thread = (fizz.r-.26)*.25 + (fizz.g-.23)*.14;
    float clusters = smoothstep(.31,.88,lace*1.07+area*.82+thread);
    float mottling = .38+.43*small.r+.29*fizz.b+.15*fizz.g;
    float residual = fizz.r * smoothstep(.13,.61,area+lace*.28) * .24;
    float wisps = smoothstep(.12,.55,area+lace*.62);
    return sat((.128*wisps*sqrt(area)+clusters*mottling+residual) * min(foam*1.78,1.));
}
void main() {
    vec3 toward = eye-world;
    float range = length(toward);
    vec3 V = toward/range;
    width = pixelAngle * range * mix(1.2,3.7,smoothstep(6.,55.,range));
    vec4 a = band(slope0,tiles.x);
    // A footprint has no orientation. Using a signed cosine here turned
    // the entire reverse face of a steep fold into a grazing-angle sample.
    float footprint = pixelAngle * range;
    float incidence = sqrt(.0049 + sq(dot(vec3(a.x,1.,a.y),V)));
    float span = footprint/incidence;
    width = max(width,span*.54);
    vec2 stretch = V.xz*span*.34;
    float aLod = max(0.,log2(width*gridSize/tiles.x));
    vec2 center = material/tiles.x+.5/gridSize;
    a = .5*a + .25*(textureLod(slope0,center+stretch/tiles.x,aLod)
                     + textureLod(slope0,center-stretch/tiles.x,aLod));
    vec4 b = band(slope1,tiles.y);
    incidence = sqrt(.0036+sq(dot(vec3(a.x+.53*b.x,1.,a.y+.53*b.y),V)));
    float major = footprint / incidence;
    width = max(width,major*.55);
    vec2 bTilt = V.xz*max(span,major)*.32/tiles.y;
    float bLod = max(0.,log2(width*gridSize/tiles.y));
    center = material/tiles.y+.5/gridSize;
    b = .38*b + .31*(textureLod(slope1,center+bTilt,bLod)
                      +textureLod(slope1,center-bTilt,bLod));
    vec2 tilt = V.xz*major*.26;
    float lod = max(0.,log2(width*gridSize/tiles.z));
    vec4 c = .5*(textureLod(slope2,(material+tilt)/tiles.z+.5/gridSize,lod)
            +textureLod(slope2,(material-tilt)/tiles.z+.5/gridSize,lod));
    vec4 impulse = ripple(world.xz);
    vec2 micro = textureLod(slope2,material*.76+vec2(.028,.14)*t,max(0.,log2(width*gridSize*.76))).rg;
    vec2 broad = a.xy + b.xy*.69;
    float gust = textureLod(pattern,material*.033+.001*t,1.).g;
    vec2 slope = a.xy + .9*b.xy + (.97*c.xy+.47*micro)*(.43+1.27*gust+clamp(a.z+b.z,-.25,.21)) + impulse.yz;
    vec3 N = normalize(vec3(slope.x,1.,slope.y));
    vec3 waveNormal = normalize(vec3(broad.x,1.,broad.y));
    float nv = max(.02,dot(V,N));
    float nl = sat(dot(N,sun));
    vec3 softN = normalize(mix(N,waveNormal,.16+.42*smoothstep(7.,55.,range)));
    vec3 R = reflect(-V,softN);
    float visibleSky = smoothstep(-.35,.28,R.y);
    R.y = sqrt(.004+R.y*R.y);
    R = normalize(R);
    float transmission;
    vec3 env = atmosphere(R,skyLight(R),0.,transmission);
    if (R.y<.18) env = headlands(R,env,3.);
    env = mix(zenith*.49,env,visibleSky);
    // Light reflected from the sky occluded by an adjacent wave face.
    env *= 1. - .19 * smoothstep(.39,.91, R.y);
    float averaging = smoothstep(16.,168.,range);
    env = mix(env,skyLight(normalize(vec3(R.x,.17,R.z)))*.82,averaging*.46);

    if (boatEnabled != 0 && range<136.) {
        vec3 planar = (vec3(world.x,0.,world.z)-eye)*basis;
        vec2 uv = planar.xy / (planar.z*lens)*.5+.5;
        vec2 offset = vec2(dot(slope,basis[0].xz),dot(slope,basis[2].xz));
        float weight = clamp(length(world.xz-boat)*.014,.038,.33);
        vec4 mirror = textureLod(reflectMap,uv+offset*vec2(.24,.73)*weight,0.);
        env = env*(1.-mirror.a) + mirror.rgb;
    }

    // Refracted light loses red fastest. Raised, back-lit faces transmit
    // more turquoise light than troughs under the same patch of sky.
    float wave = (largeHeight*.66+world.y*.34)/max(.45,scale);
    float crest = smoothstep(-.34,1.01,wave+dot(broad,-sun.xz)*.68 + b.z*.52 + c.z*.39);
    float face = max(.0,dot(waveNormal,sun));
    float depth = max(.6,5.6-3.1*crest-1.5*face)/(.68+.32*nv);
    vec3 absorption = exp(-vec3(.56,.15,.107)*depth);
    vec3 body = oceanColor * (absorption*1.55 + .14) * (.5+.53*crest + .19*nl);
    float backlit = pow(sat(dot(-V,sun)),3.);
    vec3 sss = mix(vec3(.003,.094,.071),vec3(.001,.185,.185),day);
    body += sss*crest*crest * (.24+.76*backlit) * (.16+sat(-dot(slope,sun.xz))*1.02) *
        mix(1.,.25,storm) * (1.-.89*night);
    float visibility = mix(.7,1.,smoothstep(-.1,.2,dot(N,V)));
    float f = fresnel(mix(nv,max(.08,dot(waveNormal,V)),.33))*visibility * (.62+.33*smoothstep(.0,.38,nv));
    // Ambient light caught by the small ripples that face away from the sun.
    vec3 indirect = mix(vec3(.018,.047,.082),vec3(.009,.043,.069),day);
    body += indirect * (1.-.93*night) * (.18+.85*sat(slope.y+.56)) * smoothstep(.19,.88,nv);
    // The slight change in transmitted light with thickness gives the small
    // wind waves structure even on the shaded side of a swell.
    float thickness = 1. + .46*b.z + .68*c.z + .26*micro.x;
    body *= clamp(thickness,.45,1.76);
    vec3 col = mix(body, env, f);
    col += night * vec3(.0023,.0056,.0094) * (1.-f*.65);
    float rim = pow(sat(1.0 - abs(nv-.16)),3.8);
    col += (1.-.93*night) * rim * (.34+.66*sat((a.z+b.z)*1.8)) * mix(vec3(.043,.056,.086),vec3(.138,.204,.241),day);

    // A narrow microfacet lobe for solar glitter. Increase the width with
    // pixel footprint so the unresolved facets contribute to the horizon.
    vec3 H = normalize(sun+V);
    float nh = sat(dot(N,H));
    float roughSq = .00023 + .00073*smoothstep(.012,.086,width)+.0029*smoothstep(15.,137.,range);
    float spec = roughSq / (PI*sq(max(.0001, 1.-nh*nh*(1.-roughSq))));
    float shadow = smoothstep(-.18,.2,dot(waveNormal,sun)+wave*.21);
    float sunPath = spec*fresnel(dot(V,H))*.415 / (nv+.12);
    col += lightColor * min(26.,sunPath) * smoothstep(0.,.07,nl) * sourcePower * shadow * (1.-storm);

    float spark = pow(sat(dot(R,sun)),58.) * pow(sat(1.-abs(nv-.19)),2.);
    col += lightColor * spark * .165*sourcePower*(1.-storm);
    float froth = whitewater(a,b,c,impulse.w);
    vec3 white = foamColor*(.46+nl*.64+sat(wave)*.23);
    white += lightColor * (.062+nl*.48) * sourcePower*(1.-storm);
    white *= 1.+.14*clamp(c.z*3.,-1.,1.);
    col = mix(col,white,froth);
    float haze = 1.-exp(-range*(mix(.00164,.0061,storm)+.0021*dawn));
    vec3 mist = mix(zenith,horizon,.56)*.64 + lightColor*.32*backlit*sourcePower*(1.-storm);
    mist = mix(mist, vec3(.343,.19,.225),dawn*.64);
    if (storm>.01) {
        vec2 offset = (V.xz+sun.xz)*vec2(3.65,2.4);
        float opening = storm*(1.-night)*exp(-dot(offset,offset));
        // Let the silver break in the sky reach the far water and catch
        // broken facets, leaving the foreground troughs in cloud shadow.
        mist += storm*horizon*.17 + opening*vec3(.188,.187,.158);
        float sheen = pow(sat(dot(R,sun)),19.) * pow(sat(1.-abs(nv-.18)),3.);
        col += vec3(.48,.501,.452) * opening * sheen * smoothstep(7.,44.,range);
    }
    // A small patch of churn and occlusion where the hull meets the water.
    if(boatEnabled != 0 && range > 69.) {
        vec2 p = mat2(.924,-.382,.382,.924)*(world.xz-boat);
        float contact = length(p*vec2(.142,.36));
        float shade = exp(-.36*contact*contact);
        col *= 1.-.57*shade;
        float wake = exp(-sq(1.4*(contact-.95)))*smoothstep(-.26,.4,b.z+c.z+.12);
        col += wake*foamColor*.69*min(1.,foam*1.62);
    }
    color = vec4(mix(col,mist,haze),-range);
}
