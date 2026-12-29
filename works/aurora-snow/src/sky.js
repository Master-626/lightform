// The first pass stores a cross section of a volume, in azimuth / inverse range.
// Radius is measured in units of the mean lower boundary of the lights.
export const footprint = `
uniform float storm, moon;
vec2 twist(vec2 p, vec2 c, vec2 radius, float angle) {
    vec2 v = (p - c) / radius;
    float a = angle * exp(-dot(v,v));
    return c + mat2(cos(a),sin(a),-sin(a),cos(a))*v*radius;
}
void main() {
    float a = (uv.x-.5)*SPAN + yaw;
    float b = .048 + uv.y*.79;
    vec2 p = vec2(a,b);
    float f = time*.153 + phase;
    float cycle = loopTime*TAU/6.;
    float shear = loopTime < 0. ? 0. : .14*cos(cycle);
    float ripple=.36*sin(a*48.+2.4*f+shear*2.)+.23*sin(69.*a-1.3*f);
    p.y+=.011*ripple+.012*noise2(vec2(30.*a+.68*f, b*22.-.31*f)).g;
    // Broad folds shear in opposite directions. Shorter eddies break up their edges.
    float wave=.074*sin(a*4.+f*.65)+.087*cos(a*7.9-.6+f*.56);
    p.y -= wave*.45;
    p.y -= storm*(.136*sin(4.4*a+f*.44)-.12*a);
    p.y += moon*(.082*cos(a*4.3+f*.3)+.053*sin(7.*a-f*.58));
    p.x += .031*sin(f*.55 + b*17.)+.026*cos(f*.31+a*12.+b*25.);
    p = twist(p, vec2(.074+.061*sin(f*.61),.275+.031*cos(f)),vec2(.292,.114),-2.91-1.23*sin(f*.88));
    p = twist(p, vec2(-.451+.044*sin(f*.75),.409+.03*cos(f)),vec2(.203,.132),1.82+.69*cos(f));
    p = twist(p, vec2(.51,.368),vec2(.21,.134),-1.01+1.36*cos(f*.67));
    vec2 l = p*vec2(5.1,7.4);
    vec2 s = vec2(f*.34,-f*.24)+vec2(shear*.53,shear*.41);
    vec2 turbulence = noise2(l+s)*.078+noise2(l*2.3-s*.81)*.044;
    l += 3.*turbulence;
    turbulence += noise2(l*4.8+s)*.019 + noise2(l*10.3-s)*.0054;
    p += turbulence * vec2(1.,.94);
    // Tighter folds collect along the inside of each broad bend.
    p = twist(p,vec2(-.18+.054*cos(f*.7),.338),vec2(.124,.077),1.9+.58*sin(f));
    p = twist(p,vec2(.232+.024*sin(f*.45),.292),vec2(.123,.058),-1.8-.6*cos(f));
    float mid = .258 + .291*smoothstep(.0,.8,abs(p.x-.127+.106*sin(f*.47))) + .026*sin(p.x*9.1+f*.48);
    float d = p.y - mid;
    // A second, quieter filament winds out from the main fold and back into it.
    float curl = sin(13.*a+.94*f+6.*b+shear);
    float strand = d+.031+.03*curl;
    float e = p.y - (.208-.077*sin(5.8*p.x+f*.53+.8)+.047*cos(8.2*p.x+f*.53));
    float stripe = p.x*2.6 - p.y*.56;
    float flicker = noise2(vec2(a*105.+f*2.+shear*3.,b*9.-f*.33)).x
                  + noise2(vec2(a*323.-f*4.+shear*3.,b*16.+f)).x*.73
                  + noise2(vec2(a*692.+f*7.,b*20.-f)).x*.44*smoothstep(580.,1820.,1./dFdx(uv.x));
    float power = noise2(vec2(stripe*1.9+f*.42,p.y*8.1-f*.55)).r
                + .53*noise2(vec2(stripe*7.2-f,p.y*17.+f*.3)).r;
    float rays = exp(.76*flicker+1.46*power+.16*ripple);
    // Convolve each narrow emitter with the depth bin footprint near grazing folds.
    vec2 w = vec2(dFdy(d),dFdy(e));
    w = sqrt(w*w*.34+vec2(.00003,.00003));
    float core = (bell(d/w.x) + .21*bell((d-.022-.008*power)/w.x))*(.00695/w.x);
    float folds = core*rays + .042*bell(d/.032)*(.87+.61*power);
    float sw = sqrt(.000021+.34*dFdy(strand)*dFdy(strand));
    float strength=.00224*(1.-.81*bell((a-.24)/.121));
    folds+=strength/sw*bell(strand/sw)*exp(.66*flicker-.57*power);
    float behind = bell(e/w.y)*rays*.007/w.y + .13*bell(e/.028);
    float farVeil = bell((p.y-.132+.021*sin(9.*p.x+f*.6))/.027);
    float mask = .68+.43*bell((a-.12-.065*sin(f))/.448);
    float energy = (folds*mask + behind*(.18+.24*storm) + .028*farVeil);
    // Store the footprint, the length of each beam and its spectral variation.
    float height = clamp(.54+power*.27+flicker*.34,0.,1.);
    float color = .5+.36*sin(8.*a+f*.37+b*18.)+.28*power;
    #ifdef PACK_LIGHT
    energy=sqrt(energy)*.4;
    #endif
    frag = vec4(energy, height, color, 1.);
}`;

// Integrate in order of decreasing radius, along the line of sight.
// Sorting the samples by their apparent lower elevation keeps thin folds coherent.
export const integrate = `
uniform sampler2D field;
uniform vec3 lowColor, middleColor, highColor;
uniform float storm;
void main(){
    float elevation = uv.y*1.32;
    vec3 glow = vec3(0.);
    int samples=textureSize(field,0).y;
    float db = .79/float(samples);
    for(int i=0; i<STEPS; ++i) {
        float b = .048 + (float(i)+.5)*db;
        if(i>=samples || b > elevation*1.1) break;
        if(b*3.45 < elevation) continue;
        vec3 aur = texelFetch(field,ivec2(int(gl_FragCoord.x),i),0).rgb;
        #ifdef PACK_LIGHT
        aur.x=aur.x*aur.x*6.25;
        #endif
        float h = elevation/b-1.;
        float bottom = smoothstep(-.036,.034,h);
        float beam = bottom*aur.x*exp2(-max(h,0.)*(7.69-4.79*aur.y));
        float tip = smoothstep(.072,.74-.34*storm,h+.19*aur.z);
        // The pink lower fringe is narrowest under the tallest green rays.
        float fringe = (.09+.56*aur.z-.14*storm)*bell((h+.015)*27.);
        float oxygen = smoothstep(.237,.86,h+.22*aur.z);
        vec3 tint = mix(lowColor,middleColor,tip);
        tint = mix(tint,highColor,oxygen*.94)+fringe*vec3(.95,.07,.46);
        glow += tint*beam;
    }
    frag=vec4(encodeLight(glow*db*26.*smoothstep(.07,.24,elevation)),1.);
}`;

// A low-frequency estimate of the incoming light from a broad patch of sky.
// A strip is enough because the vertical integral is shared along each azimuth.
export const irradiance = `
uniform sampler2D lights;
void main(){
    vec3 sum=vec3(0.);
    for(int x=-8; x<=8; ++x)for(int y=0;y<22;++y){
        vec2 p=vec2(uv.x+float(x)*.012,.113+.017*float(y));
        sum+=decodeLight(textureLod(lights,p,0.).rgb);
    }
    frag=vec4(min(vec3(.5),sum*(1.37/374.)),1.);
}`;

export const sky = `
uniform sampler2D mountains, lights, bounce;
uniform vec3 air;
uniform float moon, lunarAzimuth;
float stars(vec2 p, float n, out float warmth) {
    vec2 grid = p*n;
    vec2 cell = floor(grid);
    vec3 seed = texelFetch(randomMap,ivec2(cell)&255,0).rgb;
    vec2 delta = fract(grid)-.16-.68*seed.rg;
    float dist = length(delta)/n;
    float intensity = seed.b*seed.b;
    intensity = intensity*intensity*intensity*intensity;
    float px = 1.08/(resolution.y*zoom);
    float radius = max(.00052,px);
    float core = bell(dist/radius)*(.00055*.00055/(radius*radius));
    float aura = .038*bell(dist/.00166) + .006*bell(dist/.004);
    if(n<50. && seed.b>.992 && seed.g>.475) {
        intensity*=2.36;
        vec2 h=delta/n;
        aura+=.091*bell(h.x/.00044)*bell(h.y/.0048)+.089*bell(h.y/.00044)*bell(h.x/.0058);
    }
    warmth = fract(seed.y*8.3);
    return intensity*(core+aura);
}
vec3 galaxy(vec2 p) {
    // The dust lane runs obliquely through a diffuse bank of unresolved stars.
    vec2 g = mat2(.79,.613,-.613,.79)*(p-vec2(-.35,.46));
    g.y+=.085*g.x*g.x;
    float cloud = fractal(g*vec2(7.,11.)+18.);
    float dust = fractal(g*vec2(16.,24.)+8.*cloud);
    float clumps = fractal(g*vec2(39.,51.)-44.);
    float fine = noise2(g*650.).x;
    float lane = bell((g.y+.084*cloud)/.021)*(.83+.58*dust);
    float bright = bell(g.y/.124)*(.61+.65*cloud+.6*dust+.46*clumps+.33*fine);
    float broad = bell(g.y/.27)*(.81+.68*cloud);
    vec3 light = vec3(.009,.012,.028)*broad;
    light += vec3(.084,.064,.087)*max(0.,bright-lane*.48)*max(0.,.63+cloud);
    light *= (1.-.74*clamp(lane,0.,1.));
    return light;
}
vec3 starlight(vec2 p) {
    float w, v, s;
    float a=stars(mat2(.91,-.415,.415,.91)*p,45.,w);
    float b=stars(p+12.16,94.,v);
    float c=stars(mat2(.75,.661,-.661,.75)*p+53.27,174.,s);
    float shimmer = .95+.09*sin(w*55.+time*1.8);
    vec3 stars = (a*1.33*shimmer+b*.27+c*.082)*mix(vec3(.57,.78,1.),vec3(1.,.84,.66),w);
    return stars;
}
vec3 moonlight(vec3 dir,vec3 sky) {
    float rise=mix(.331,.276,smoothstep(.03,.33,lunarAzimuth));
    vec3 center=normalize(vec3(sin(lunarAzimuth),rise,cos(lunarAzimuth)));
    vec3 right=normalize(cross(vec3(0.,1.,0.),center));
    vec3 up=cross(center,right);
    vec2 xy=vec2(dot(dir,right),dot(dir,up))/.0204;
    float dist=length(xy);
    float pix=max(.019,fwidth(dist)*.66);
    float disk=1.-smoothstep(1.-pix,1.+pix,dist);
    vec3 normal=vec3(xy,sqrt(max(0.,1.-dot(xy,xy))));
    vec3 sunDir=normalize(vec3(-.51,-.43,-.73));
    float diffuse=dot(normal,sunDir);
    float sun=smoothstep(-pix,pix,diffuse)*(.77+.4*max(0.,diffuse));
    float earth=.76+.16*fractal(xy*9.);
    vec3 fill=vec3(.052,.054,.135)*earth+vec3(2.56,2.52,2.35)*sun;
    vec3 aureole=vec3(.19,.26,.44)*(.15*bell(dist/1.88)+.096*bell(dist/5.05));
    float facing=smoothstep(-.2,.68,dot(xy,sunDir.xy));
    return mix(sky,fill,moon*disk)+moon*aureole*facing;
}
vec3 atmosphere(vec2 p,vec3 dir) {
    float a=p.x, y=p.y;
    float horizon = exp(-4.55*y);
    float haze = exp(-10.*y) * (.8+.24*sin(7.*a));
    vec3 sky = vec3(.002,.003,.014) + vec3(.011,.034,.106)*horizon;
    sky += air*(haze+.22*bell((y-.15)/.17));
    sky += vec3(.113,.039,.085)*bell((a+.55)/.54)*exp(-7.*y);
    float cloud=fractal(vec2(5.*a-time*.012,y*18.)+72.);
    sky += vec3(.006,.008,.021)*(.41+cloud);
    sky += (galaxy(p) + starlight(p))*smoothstep(.112,.36,y);
    if(moon>0.)sky=moonlight(dir,sky);
    // Field lines converge towards a slightly tilted magnetic zenith.
    vec2 base = dir.xz - dir.y*vec2(.166,.198);
    vec2 coords = vec2((atan(base.x,base.y)-yaw)/SPAN+.5,dir.y/(1.32*length(base)));
    vec3 radiance = sampleLight(lights,coords)*(1.-smoothstep(.89,1.,coords.y));
    // A short meteor on a long cycle. Its tail fades towards the radiant.
    float meteor=loopTime<0.?mod(time+10.,34.):loopTime-1.65;
    float pass=loopTime<0.?floor((time+10.)/34.)-1.:0.;
    if(meteor>=0. && meteor<2.35){
        vec2 q=p-vec2(.613+.23*sin(7.7*pass),.429+.053*sin(5.1*pass));
        float angle=.474+.141*sin(pass*13.9);
        vec2 axis=vec2(cos(angle),sin(angle));
        vec2 trail=vec2(dot(q,axis),dot(q,vec2(-axis.y,axis.x)));
        float head=trail.x+.235*meteor;
        float life=smoothstep(.0,.37,meteor)*(1.-smoothstep(.94,2.35,meteor));
        float tail=bell((head-.001)/.088)*smoothstep(-.002,.004,head);
        float px=max(.00069,.88/(resolution.y*zoom));
        float shine=(.31*tail+2.2*bell(head/.0017))*bell(trail.y/px)*.00069/px;
        sky+=vec3(.83,.96,1.)*life*(shine+.07*bell(trail.y/.0021)*tail);
    }
    return sky+radiance;
}
void main(){
    vec3 dir = ray(uv);
    dir.y=abs(dir.y);
    float slope=dir.y/length(dir.xz);
    float azimuth=atan(dir.x,dir.z);
    vec2 p=vec2(azimuth,slope);
    vec3 fill=texture(bounce,vec2((azimuth-yaw)/SPAN+.5,.5)).rgb;
    vec3 col = atmosphere(p,dir)+fill*(.22*exp(-4.4*slope));
    vec4 m=texture(mountains,p/vec2(3.5,.5)+vec2(.5,0.));
    if(m.a>.001) {
        vec3 light=m.rgb/m.a;
        float d=light.z;
        vec3 shade=vec3(.002,.006,.02)+light.r*vec3(.042,.085,.153)+light.g*vec3(.326,.425,.524);
        shade+=fill*(light.r*.28+light.g*.55);
        float valley=exp(-slope*16.);
        float mist=.13*fractal(p*vec2(8.,56.)-time*.009);
        float fog=clamp(d*d*1.34+valley*(.45+mist+d*.39),0.,1.);
        vec3 haze=mix(vec3(.041,.074,.151),air*1.27, .54*valley);
        haze+=vec3(.09,.077,.093)*bell((azimuth+.12)/.34)*valley;
        haze+=fill*(.166+.221*valley);
        col=mix(col,mix(shade,haze,fog),m.a);
    }
    frag=vec4(encodeLight(col),1.);
}`;
