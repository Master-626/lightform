// One vertex per destination. These shaders run only when a new form is needed.
export const math = `
const float PI = 3.14159265359;
const float TAU = 6.28318530718;

mat2 turn(float a) {
    float c = cos(a), s = sin(a);
    return mat2(c,s,-s,c);
}
vec2 circle(float a) { return vec2(cos(a),sin(a)); }

// A deterministic sequence of decorrelated values per vertex.
uniform uint seed;
uvec4 stream;
void startRandom(uint domain) {
    // Independent domains keep geometry decisions out of light and motion.
    // Domain zero retains the original destination samples.
    uint base = 28u*6173u*4u + (seed-28u)*0x6d2b79f5u + domain;
    stream = uint(gl_VertexID)*4u + base + uvec4(0,1,2,3);
}
vec4 rand4() {
    stream += 0x9e3779b9u;
    uvec4 n = stream;
    n = (n ^ (n >> 16u)) * 0x7feb352du;
    n = (n ^ (n >> 15u)) * 0x846ca68bu;
    n = n ^ (n >> 16u);
    return vec4(n >> 8u) / 16777216.;
}

// Material coordinates stay attached to the same particle across every
// surface and the bridge. Lighting and dynamics have their own streams.
vec4 material() {
    startRandom(0u);
    return rand4();
}
`;

export const targets = `#version 300 es
precision highp float;
precision highp int;
${math}
uniform int form;
out vec4 destination;
out vec4 surface;

// Local coordinates of a strand, amounts of scattered dust and reflected light.
float u, v, mist, hue, light, phase, part;
vec3 p;
vec4 r, s, w;

float ridge(float x, float width) {
    float q = abs(fract(x+.5)-.5) / width;
    return exp(-q*q);
}

// A closed braid. Several folded sheets spiral around its local tangent.
void trefoil() {
    float a = TAU*u;
    vec3 center = vec3(sin(a)+2.*sin(2.*a), cos(a)-2.*cos(2.*a)+.53, -1.07*sin(3.*a));
    vec3 tangent = normalize(vec3(cos(a)+4.*cos(2.*a), -sin(a)+4.*sin(2.*a), -3.21*cos(3.*a)));
    vec3 N = normalize(cross(tangent,vec3(0.,0.,1.)));
    vec3 B = cross(tangent,N);
    // The spacing between fibres opens and closes along the way.
    float x = v * 3.;
    float sheet = floor(x);
    float y = fract(x);
    bool thread = s.y < .215;
    if (thread) {
        y = .5+.5*cos(floor(y*5.)*PI/4.);
        mist *= .02;
    } else if (s.y < .70) y = (floor(y*26.)+.5 + .065*(s.z-.5))/26.;
    float arc = (sheet + .16 + .68*y)*TAU/3.;
    float b = arc + 4.*a + .35*sin(3.*a + 2.*arc) + .19*sin(6.*a - arc);
    float folds = sin(2.*arc+3.*a) + .38*sin(8.*arc-3.*a) + .12*sin(23.*arc+3.*a);
    float rad = .531 + .143*folds + .097*cos(3.*a+.8) + .048*sin(4.*arc+6.*a);
    rad *= .88 + .15*sin(PI*y);
    rad += (s.x-.5)*(.02+.25*mist);
    if(s.y > .955) rad *= .25 + s.z*.7;
    vec3 normal = cos(b)*N + sin(b)*B;
    p = center + rad * normal;
    p *= vec3(1.13,.763,.96);
    p.xy = turn(.086)*p.xy;
    p.y-=.294;
    phase = a*6. - arc*1.2;
    float edge = pow(abs(2.*y-1.),11.);
    float shine = .5+.5*cos(5.*a+2.*arc+.7);
    float ribs = ridge(9.*y+.14*sin(3.*a+arc),.068);
    light = (.23 + 1.25*shine*shine + 1.89*edge + 1.84*ribs) * (.67+.56*normal.z);
    if (thread) light = (.36+1.39*shine*shine+1.33*edge)*(.87+.28*normal.z);
    light += .66*ridge(4.*y,.08)*pow(abs(cos(3.*a+arc)),6.);
    light *= 1. - .50*smoothstep(.93,.99,s.y);
    hue = tanh(-1.04*p.x - .82*p.y + 1.56*sin(arc*2.+3.*a+1.2) - .64);
    hue += .17*sin(phase*1.5);
}

// Radial fans of cupped petals with curling edges, seams and stamens.
void bloom() {
    float tier = r.z<.49 ? 0. : r.z<.78 ? 1. : r.z<.929 ? 2. : 3.;
    float count = 8.-tier;
    float petal = floor(u*count);
    float angle = (petal+.19)*TAU/count + .42*tier;
    float t = sqrt(fract(u*count));
    float k = v*2.-1.;
    if(s.y<.56) k = (floor(k*24.)+.5+.065*(s.x-.5))/24.;
    // Fine radial pleats flow from the heart to the outer rim.
    if(s.y>.9) k = sign(k)*(.997-.001*s.x);
    else if(s.y>.83) k = .021*k;
    float a = angle + .44*t + .055*sin(angle*3.+t*4.);
    float flute = abs(k);
    float lengthBase = 2.97-.72*tier;
    float len = lengthBase*(.99+.056*sin(angle*5.+tier));
    float width = (.747-.116*tier)*pow(max(0.,sin(PI*pow(t,1.46))),.64);
    float curl = .11*sin(4.*angle+5.*t)+.095*sin(4.*k+t*6.);
    float h = -.53+.10*tier+(.67+.125*tier)*sin(t*2.96)+.32*tier*t
            + (.50*k*k+.051*sin(17.*k+7.*t)+curl)*sin(t*2.48);
    float dist = (.06+len*t)*(1.-.11*k*k);
    p = vec3(turn(a)*vec2(dist,width*k),h);
    float ribs = ridge(k*5.+.255*sin(t*6.+k),.063);
    float edge = pow(flute,14.) + pow(t,22.);
    phase = angle*2.+t*7.;
    float seam = exp(-abs(k)*54.)*sin(PI*t);
    float pleat = ridge(7.*flute+2.3*t,.076)*sin(PI*t);
    light = .064 + 1.63*edge + .63*ribs + .17*pow(abs(cos(k*8.+t*4.)),4.);
    light += .55*seam+.89*ridge((1.-flute)*2.5+.09*sin(7.*t),.055)*t+.58*pleat;
    light *= (.63 + .27*cos(angle*5.))*(.36+.93*t);
    hue = tanh(1.72 - 4.84*t + .77*tier + .32*sin(angle + k*3.) + 1.83*pow(flute,9.));
    if(r.z>.963) {
        float stalk = floor(u*142.);
        float a0 = stalk*2.39996;
        float l0 = sqrt(stalk/142.);
        float j = pow(v,.46);
        p = vec3(circle(a0)*(.07+.36*j*j)*l0, j*(1.27-l0*l0*.34)-.11);
        light = .068+3.63*pow(j,19.);
        hue = 1.;
    }
    p.yz = turn(-.14)*p.yz;
    p.y += .159;
    p.x *= 1.15;
    p.y *= .895;
}

// Three logarithmic arms branch into thinner lanes of stars as they unwind.
void galaxy() {
    float id = floor(v*3.);
    float arm = fract(v*3.)*2.-1.;
    float f = pow(u,.725);
    float radius = 3.43*f;
    float scatter = w.x+w.y+w.z-1.5;
    float swirl = -3.38*log(f+.21);
    float a = id*TAU/3. + swirl + .092*sin(swirl*2.+id);
    // Resolved spiral lanes, knots of stars and a diffuse population.
    float lane = .046*sin(12.*radius+id)+.013*sin(21.*radius+arm);
    a += .153*arm + .095*scatter*(.47+mist+f*.47) + lane;
    if (s.y>.71) a += .50-.032*arm+.19*cos(id+radius*1.75);
    if (s.y>.90) a += 1.27*scatter;
    // A finer stream on the leading edge arches away from each arm.
    if (s.y<.27) a -= .31+.17*cos(2.6*radius+id)+.098*arm;
    float thickness = .084+.145*f+.46*exp(-f*6.);
    float z = (r.z+s.z+s.x-1.5)*thickness*(s.y>.8 ? 1.46 : .51) + .051*sin(2.*a-radius*2.);
    radius += (r.w-.5)*(.056+.43*pow(f,6.));
    p = vec3(circle(a)*radius,z);
    phase = a - 2.*radius;
    float lobe = .47+.53*pow(abs(sin(radius*3.+id*2.)),2.);
    float cloud = .55+.45*sin(radius*16.-arm*3.+id)*cos(7.*radius+arm*4.);
    float dust = ridge(.88*arm+.13*sin(radius*5.+id),.116);
    light = (.34+.61*ridge(arm*2.,.15)+.25*arm)*lobe;
    light *= 1.30*(1.-smoothstep(.73,1.08,f))*(s.y<.71 ? 1. : .56);
    light *= (1.-.96*dust)*(.36+1.44*cloud);
    // Compact clusters of young stars alternate with the dust lanes.
    float cluster = ridge(3.6*radius+.11*arm+id*.34,.125)*ridge(arm-.3,.18);
    light += 1.2*pow(cloud,6.)*(1.-f)+4.7*cluster*(1.-f*f);
    light *= .62+.38*smoothstep(.13,.39,f);
    hue = tanh(2.1 - 5.93*f + .48*sin(id*4.+4.7*radius)+.74*arm-cluster);
    if (s.y<.11) {
        float h = 2.*v-1.;
        p = vec3(circle(u*TAU)*sqrt(1.-h*h),h)*(.043+pow(s.x,1.50)*1.19);
        hue = 1.-s.x*s.x;
        light = .27 + 2.24*pow(1.-s.x,5.);
    }
    part = id;
}

// A pair of upper sails and two trailing wings. Map the fan coordinate
// into cells. Concentrate samples on their boundaries to describe veins.
void butterfly() {
    float side = u<.5 ? -1. : 1.;
    float wing = fract(u*2.);
    bool upper = wing<.59;
    float x = upper ? wing/.59 : (wing-.59)/.41;
    float cells = upper ? 9. : 7.;
    float branch = floor(x*cells);
    float b = fract(x*cells);
    if (s.x<.175) b = .5 + .5*sign(b-.5)*(1.-pow(1.-abs(b*2.-1.),5.));
    if (s.x>.65 && s.x<.92) b=(floor(b*16.)+.5+.063*(s.z-.5))/16.;
    float t = sqrt(v);
    // Lay extra grains on the engraved lines. Each eye has its own tilt
    // and scale, with the largest ones near the ends of the two wings.
    float cell = (branch+.5)/cells;
    float scale = .74+.31*exp(-pow(abs(cell-(upper?.39:.69))*4.6,2.));
    float center = .844+.016*cos(19.*cell);
    float slope = .041*sin(5.*cell+.62);
    if (s.y<.102) t = 1.-.046*pow(s.z,2.);
    else if (s.y<.21) {
        vec2 ring = circle(v*TAU)*scale*(s.z<.66 ? .82 : .53);
        b = .5+ring.y*.386;
        t = center+ring.x*.083+slope*(b-.5);
    } else if(s.y<.246) {
        b = .5+.28*(s.z-.5);
        t = .965+.015*(v-.5);
    } else if(s.y<.298) {
        float arc = pow(max(0.,sin(b*PI)),.65);
        t = .50+.172*arc+.026*sin(16.*cell)+.006*(s.z-.5);
    }
    x = (branch+b)/cells;
    float a = upper ? mix(1.30,-.17,x) : mix(-.135,-1.42,x);
    a += .13*(1.-t)*sin(PI*x)+.078*sin(PI*t);
    float cusp = pow(max(0.,sin(b*PI)),.65);
    float len = upper ?
        1.05+1.32*sin(x*PI)+1.15*exp(-pow(abs(x-.33)*5.,2.))+.129*cusp :
        1.39+1.06*sin(PI*x)+.175*cusp+.85*exp(-pow(abs(x-.766)*24.,2.));
    vec2 xy = circle(a)*(t*len);
    xy.y += upper ? .21*t : .026;
    xy.x = (.08+.118*t*t+xy.x)*1.153;
    if(upper) xy.x += .19*pow(t,3.)*exp(-pow(abs(x-.364)*9.,2.));
    float z = -.45*xy.x+.23*sin(5.*x)*t+.12*cusp*t;
    p = vec3(xy.x*side,xy.y-.10,z+.39);
    p.y *= .895;
    part = side;
    phase = t*7.+x*4.;
    float vein = exp(-min(b,1.-b)*29.);
    vec2 iris = vec2((t-center-slope*(b-.5))/.083,(b-.5)/.386)/scale;
    float d = length(iris);
    float eye = exp(-abs(d-.82)*18.)*(.83-.46*iris.x);
    float gem = exp(-abs(d-.53)*22.)*(.74+.43*iris.x);
    float bead = exp(-pow(abs(t-.965)*104.,2.)-pow(abs(b-.5)*10.,2.));
    // The inner fan branches into a sequence of lancets. Keep a dark
    // gap between the pale arch and the gold on the outer scallop.
    float gate = .50+.172*cusp+.026*sin(16.*cell);
    float arch = exp(-abs(t-gate)*123.);
    float fork = abs(abs(b-.5)-(.51-.42*smoothstep(.24,.71,t)));
    float lace = exp(-fork*51.)*smoothstep(.27,.46,t)*(1.-smoothstep(.67,.75,t));
    float rim = pow(t,54.);
    float fringe = exp(-abs(t-.931-.012*cusp)*178.);
    float filament = ridge(5.*b+1.47*sin(t*5.5+b),.07);
    float silk = pow(abs(sin(10.*t+x*2.2+.92*cusp)),2.);
    float window = smoothstep(.01,.16,t)*(1.-smoothstep(gate-.17,gate,t));
    light = .014 + window*(.081+.31*silk+.29*filament+.82*lace);
    light += .91*vein + .52*arch + .72*eye + .85*gem + .68*bead + .29*fringe;
    light += (.57+.61*pow(cusp,9.))*rim;
    light *= .62+.62*silk;
    light *= .89+.23*sin(18.*x+1.3);
    hue = tanh(-.79+2.*sin(5.8*t+.75+x*.66)+1.62*vein + 1.05*lace +
               3.7*eye+3.24*rim+2.87*fringe+4.6*bead - 3.2*gem - .76*arch);
    // The small flutes across each wing catch a moving band of grazing light.
    phase += .68*cusp;
    p.z += .089*sin(PI*t)*cos(2.*PI*b);
    if(r.z<.048){
        // Taper both axes of each cross-section, including the head.
        float shell = (.82+.086*cos(x*56.))*pow(max(0.,sin(PI*pow(x,1.27))),.76);
        float thorax = .46*exp(-pow(abs(x-.74)*12.,2.));
        vec2 section = (.074*shell+.074*thorax)*circle(v*TAU);
        p = vec3(section.x*side,(x-.5)*1.63,.47+.91*section.y);
        if (r.z<.010) {
            float h = x*2.-1.;
            vec2 head = .076*sqrt(max(0.,1.-h*h))*circle(v*TAU);
            p = vec3(head.x,.72+.09*h,.48+head.y);
        }
        float stripe = abs(cos(TAU*v));
        light=.061+.38*pow(abs(cos(x*28.)),12.)+.34*pow(stripe,9.);
        light+=.45*exp(-abs(stripe-.48)*23.)+.16*thorax;
        hue=tanh(1.3-2.6*exp(-abs(stripe-.26)*5.));
        mist*=.45;
        if (r.z<.007) {
            float tip=smoothstep(.925,1.,x);
            p = vec3((.035+.55*x*x)*side,.755+.82*x-.275*pow(x,6.),.5+.30*x);
            p.yz += (.004+.016*tip)*circle(v*TAU);
            light=.44+1.81*tip;
            hue=.84;
            mist*=.43;
        }
        part=0.;
    }
}

// A shell of magnetic field lines encircled by a tilted band of debris.
void orbit() {
    float a = u*TAU;
    float f = 2.*v-1.;
    if(s.y<.5) f = (floor(f*83.)+.5+.084*(s.x-.5))/83.;
    float h = f + (.076*sin(3.*a + f*8.)+.028*sin(a*7.-f*9.))*(1.-f*f);
    float phi = a+.52*sin(3.2*f) + .4*sin(7.*f);
    float width = sqrt(max(0.,1.-h*h));
    float radius = 1.98 + .037*sin(phi*7.+h*23.)*width + .018*cos(42.*f+phi*4.)*width;
    p = vec3(width*cos(phi),h,width*sin(phi))*radius;
    float lace = ridge(f*6.+.25*sin(a*2.+f*7.),.080);
    phase = a*4. + f*10.;
    hue = tanh(1.52*f-1.1+ .41*sin(phase*.5) - .28*p.x);
    float storm = ridge(3.41*f-.21*cos(2.*a),.104);
    light = .15+1.13*lace + .49*pow(abs(cos(12.*f+a)),6.)+.41*storm;
    if(r.z>.69) {
        // Broad belts alternate with dark gaps and thin resonant rings.
        if(s.y<.34) v=(floor(v*13.)+.5+.034*(s.x-.5))/13.;
        float ring = 2.38 + 1.29*v;
        ring += .011*sin(a*5.+v*5.);
        p = vec3(circle(a)*ring, (s.x-.5)*(.02+.33*mist));
        p.yz = turn(1.245)*p.yz;
        p.xz = turn(.27)*p.xz;
        hue = tanh(.94+1.22*cos(v*9.) + .18*cos(a));
        float belt = .24+.76*pow(abs(cos(v*9.+.5)),.7);
        light = (.23 + 1.76*ridge(v*4.-.2,.065)+.86*ridge(v*13.-.5,.06))*belt;
        light += .76*ridge(v,.012);
        if(v>.384 && v<.44) light*=.21;
        if(v>.782 && v<.866) light*=.035;
        mist*=.61;
        part = 1.;
    }
    p.xy=turn(.33)*p.xy;
    p*=1.09;
}

void wave() {
    float band = floor(v*3.);
    float q = fract(v*3.);
    if(s.y<.24){
        q=(floor(q*8.)+.5)/8.;
        mist*=.02;
    } else if(s.y<.64) q = (floor(q*67.)+.5+.16*(s.x-.5))/67.;
    float x = (u-.5)*7.65;
    float a = x*1.05+band*TAU/3.+q*2.3;
    float y = 1.12*sin(a)+.58*sin(x*1.68+q*3.3)+.24*sin(q*6.+x*2.);
    float z = 1.23*cos(a)-.91+q*1.82+.27*cos(x*2.+q*4.);
    p = vec3(x+.56*sin(a+q*2.)+.41*y, y+.47*sin(x*.96), z);
    p.xy = turn(.138)*p.xy;
    phase = a*2.+q*4.;
    float sheen = pow(abs(sin(.88*x+band+.91*q)),6.);
    light = (.23 + 1.12*ridge(q*12.,.059)+2.95*pow(q,16.)+1.96*pow(1.-q,13.))*pow(max(0.,sin(u*PI)),.62);
    light *= .81+.92*sheen;
    hue = tanh(.52*y-.72*x + .84*cos(q*3.+band*5.+x*.87));
    if(s.y<.24) light*=1.68;
    part = a;
}

void main(){
    r = material();
    s = rand4();
    w = rand4();
    u=r.x; v=r.y;
    mist=pow(rand4().x,6.);
    part=0.;
    if(form==0) trefoil();
    else if(form==1) bloom();
    else if(form==2) galaxy();
    else if(form==3) butterfly();
    else if(form==4) orbit();
    else wave();

    // A tight core, loose spray from the surface, and a few distant sparks.
    vec3 jitter = rand4().xyz + rand4().xyz + rand4().xyz - 1.5;
    float spread = .007 + .353*mist + 1.92*pow(mist,7.);
    if(form==1 || form==2) spread *= .55;
    if(form==0 || form==5) spread *= .76;
    if(form==3) spread *= .52;
    p += jitter*spread;
    light *= (.92 + 1.26*w.w*w.w) * (1.-.16*mist);
    hue += (rand4().x-.5)*.21;
    destination = vec4(p,clamp(hue,-1.,1.));
    surface = vec4(max(.01,light),mist,phase,part);
    gl_Position=vec4(0.);
}
`;
