uniform highp sampler2D uRays;
uniform sampler2D uRandom, uGas, uSky, uHistory;
uniform float uSample;
uniform vec2 uResolution, uJitter;
uniform float uTime, uExposure, uStars, uBeaming;
uniform vec3 uSpectrum[3];
uniform vec4 uCam; // azimuth, elevation, roll, image scale
float trajectory(float col, float row) {
    vec2 tableSize = vec2(textureSize(uRays,0));
    vec2 texel = vec2(col * (tableSize.x-1.),row);
#ifdef MANUAL_FILTER
    ivec2 a = min(ivec2(texel),ivec2(tableSize)-2);
    vec2 f = texel - vec2(a);
    vec2 b = mix(vec2(texelFetch(uRays,a,0).r, texelFetch(uRays,a+ivec2(0,1),0).r),
                 vec2(texelFetch(uRays,a+ivec2(1,0),0).r,texelFetch(uRays,a+ivec2(1),0).r), f.x);
    return mix(b.x,b.y,f.y);
#else
    return textureLod(uRays,(texel+0.5)/tableSize,0.).r;
#endif
}

// An anisotropic footprint limits twinkle where the bending gradient is large.
vec3 starlight(vec2 p, vec2 dx, vec2 dy, float scale, float bright, int shift) {
    p *= scale;
    ivec2 cell = ivec2(floor(p));
    cell.x = (cell.x+int(scale)) % int(scale);
    vec4 r = texelFetch(uRandom, (cell + shift) & 511, 0);
    vec2 q = fract(p) - 0.15 - 0.7*r.xy;
    float power = r.w*r.w*r.w;
    float hot = pow(r.w, 16.);
    vec2 ax = scale*dx, ay = scale*dy;
    float sigma = (0.011 + 0.005 * power + 0.004*hot);
    vec2 size = min(vec2(0.25),sigma*sigma + 0.18*(ax*ax + ay*ay));
    float fall = dot(q*q,1./size);
    float peak = sigma*sigma*inversesqrt(size.x*size.y);
    float glint = exp(-0.5*fall)*peak;
    glint += hot*0.012*exp(-dot(q,q)*63.);
    glint *= 1.+2.4*pow(hot,8.);
    vec3 tint = mix(vec3(0.41,0.68,1.),vec3(1.,0.69,0.41),smoothstep(0.21,0.85,r.z));
    return tint*glint * bright*(0.016+0.38*power+hot*1.32);
}

vec3 heavens(vec3 d, float escaped) {
    vec2 c = vec2(atan(d.x,-d.z),asin(clamp(d.y,-1.,1.)))/(2.*PI);
    vec2 dx = dFdx(c), dy = dFdy(c);
    dx.x -= round(dx.x);
    dy.x -= round(dy.x);
    vec3 n = textureGrad(uSky,vec2(c.x,c.y*2.)+0.5,dx*vec2(1.,2.),dy*vec2(1.,2.)).rgb;
    n = n*n/0.24;
    vec3 stars = starlight(c,dx,dy,2690.,3.0,209)
               + starlight(c,dx,dy,1101.,3.04,94)
               + starlight(c,dx,dy,446.,2.30,52);
    vec3 light = vec3(0.0013,0.0019,0.0031);
    light += vec3(0.011,0.027,0.047)*n.r + vec3(0.030,0.018,0.015)*n.g
           + vec3(0.014,0.028,0.046)*n.b;
    light += stars*(0.63+0.82*n.r+0.5*n.g);
    return escaped * light * uStars;
}

// Optical palette in linear light. The red edge, continuum and hot center
// are mixed by a proxy for observed color temperature.
vec3 spectrum(float t) {
    vec3 base = mix(uSpectrum[0],uSpectrum[1],smoothstep(0.18,0.73,t));
    return mix(base,uSpectrum[2],smoothstep(0.69,1.24,t));
}

vec4 gasSample(vec2 p) {
    vec2 dx = dFdx(p), dy = dFdy(p);
    dx.x -= round(dx.x);
    dy.x -= round(dy.x);
    return textureGrad(uGas,p,dx*0.57,dy*0.57)-0.5;
}

vec4 disk(float u, float az, float lz, float order) {
    float r = clamp(1./max(u,0.0001),2.15,18.);
    float x = log(r/3.);
    float omega = inversesqrt(2.*r*r*r);
    // Frequencies of circular emitters as measured by a static observer.
    float g = clamp(sqrt((1.-1.5/r)/(1.-1./observer))/max(0.4,1.+omega*lz*uBeaming),0.3,1.64);
    float y = x*0.47 + 0.08;
    // Crossfade two shearing sheets, so differential rotation never winds
    // the filaments down to a subpixel width.
    float t = uTime * 0.055;
    float phase = fract(t);
    float alt = fract(t+0.5);
    float s = az/(2.*PI) + x*0.123;
    float q = s-(phase-0.5)*5.7*omega;
    float k = s-(alt-0.5)*5.7*omega+0.42;
    float blend = 0.5+0.5*cos(phase*2.*PI);
    vec4 curl = mix(gasSample(vec2(q*4. + 0.035*x,1.17*y)),gasSample(vec2(k*5.-0.089*x,1.1*y)),blend);
    vec4 churn = mix(gasSample(vec2(q*11.,0.96*y)),gasSample(vec2(k*13.,0.91*y)),blend);
    float projected = cos(az-uCam.x)*cos(uCam.y);
    float facing = smoothstep(0.88,1.,projected);
    // Broad, shearing eddies and smaller wisps resolved in the magnified
    // image of the far side. Both repeat at the time and azimuth seams.
    vec2 swath = vec2(5.*az/(2.*PI)+0.028*x,y*1.15+0.12);
    vec4 eddy = mix(gasSample(swath-vec2(0.29*phase,0.)),
                    gasSample(swath-vec2(0.29*alt,0.31)),blend);
    vec4 wake = gasSample(vec2(az/(2.*PI)-t+0.86*x+0.017*curl.r,y*0.37+0.012*curl.r));
    float breakup = (1.-0.83*facing)*(0.77+0.61*smoothstep(0.,0.55,x));
    float magnified = smoothstep(0.62,1.,abs(projected));
    float plume = mix(0.86*wake.r+0.42*curl.r,0.83*eddy.a+0.31*wake.r,magnified);
    y += (0.014*curl.r + 0.003*curl.g + 0.005*churn.r)*(0.55+smoothstep(0.,0.7,x))
       + (0.013*plume + 0.003*eddy.r)*breakup;
    vec4 a = gasSample(vec2(q,y));
    vec4 b = gasSample(vec2(k,y));
    vec4 n = mix(a,b,blend);
    vec4 strands = gasSample(vec2(s*3.-t-0.39*x,y*0.75+0.133));
    float froth = 1.8*curl.r+0.87*curl.g+0.36*curl.a+1.85*churn.r+0.41*churn.g;
    float structure = 2.12*n.r+2.08*n.g+0.83*n.b+0.56*strands.b+0.74*strands.r
                    + 0.86*froth + breakup*(1.48*plume + 0.71*eddy.r);
    float density = exp(clamp(structure,-2.6,2.1));
    float edge = smoothstep(2.16,3.2,r)*(1.-smoothstep(9.,17.,r));
    float hotEdge = x - 0.036*plume*breakup;
    float flux = 1.92*exp(-3.41*max(x,0.))*(1.+3.05*exp(-abs(hotEdge-0.018)*15.));
    float thin = exp(-pow(abs(hotEdge-0.006)*34.,2.));
    density = mix(density,1.,0.06+0.22*thin);
    flux *= 1. + (1.4*thin+0.69)*facing;
    flux += 0.63 * thin;
    float luminance = density * flux * g*g*g;
    luminance = 6.*(1.-exp(-luminance/6.));
    float temp = 0.94*g*exp(-0.78*abs(x)) + 0.112*structure + 0.22*thin;
    vec3 color = spectrum(temp)*luminance * (1.-0.85*order);
    float opacity = edge*(0.50+0.50*smoothstep(0.0,1.,luminance*6.+(8.-r)*0.37));
    return vec4(color*edge,opacity*smoothstep(0.,0.35,uExposure));
}

// The disk has a thin atmosphere. Trace two constant-latitude surfaces
// bracketing the dense mid-plane, with softer, broken-up emissivity.
vec3 haze(float u, float az, float lz, float layer) {
    float r = clamp(1./max(u,0.01),2.35,18.);
    float x = log(r/3.);
    float omega = inversesqrt(2.*r*r*r);
    float angle = az/(2.*PI)-uTime*(0.055/3.) + 0.4*layer;
    vec4 h = gasSample(vec2(angle*6.+0.9*x,0.41*x+0.23));
    vec4 smoke = gasSample(vec2(angle*12.-0.5*x,0.42*x+0.19+0.013*h.g));
    float l = exp(2.36*h.r + 1.48*smoke.r + 0.79*smoke.a + 0.52*h.a);
    float g = sqrt(1.-1.5/r)/max(0.42,1.+omega*lz*uBeaming);
    float flux = smoothstep(2.35,3.02,r)*(1.-smoothstep(9.,18.,r))*exp(-3.36*max(x,0.));
    return spectrum(0.73*g-0.29*x+0.12*h.b)*flux*l*g*g;
}

void main() {
    float tall = smoothstep(1.05,1.8,uResolution.y/uResolution.x);
    vec2 p = (gl_FragCoord.xy+uJitter-uResolution*vec2(0.5,0.485+0.052*tall))/uResolution.y;
    float sr = sin(uCam.z), cr = cos(uCam.z);
    p = mat2(cr,-sr,sr,cr)*p;
    float radius = max(length(p),1e-6);
    vec2 tangent = p/radius;
    float sa = sin(uCam.x), ca = cos(uCam.x), se = sin(uCam.y), ce = cos(uCam.y);
    vec3 outwards = vec3(sa*ce,se,ca*ce);
    vec3 right = vec3(ca,0.,-sa);
    vec3 up = vec3(-sa*se,ce,-ca*se);
    vec3 lateral = right*tangent.x + up*tangent.y;
    float slope = radius * 0.32 / uCam.w;
    float b = bMax * slope * inversesqrt(1.+slope*slope);
    float col = 0.2 + (b < critical ? -0.2 : 0.8) *
        sqrt(abs(b-critical) / (b < critical ? critical : (bMax-critical)));

    // At infinity, the orbit angle completely specifies the apparent sky.
    float angle = trajectory(col,3.*stepsPerPi+1.);
    vec3 d = outwards * cos(angle) + lateral * sin(angle);
    vec3 light = heavens(d,step(0.05,angle));
    // The intersection line of the orbit and disk planes repeats every π.
    float a = atan(se,-lateral.y);
    vec3 point = outwards*cos(a)+lateral*sin(a);
    float az = atan(point.x,point.z);
    float lz = b*tangent.x*ce;
    float row = a*stepsPerPi/PI;
    vec4 farSide = disk(trajectory(col,row+stepsPerPi),az+PI,lz,1.);
    vec4 nearSide = disk(trajectory(col,row),az,lz,0.);
    float delta = asin(0.022/length(vec2(se,lateral.y)));
    vec3 above = outwards*cos(a-delta)+lateral*sin(a-delta);
    vec3 below = outwards*cos(a+delta)+lateral*sin(a+delta);
    vec3 mist = haze(trajectory(col, row-delta*stepsPerPi/PI),atan(above.x,above.z),lz,0.)
              + haze(trajectory(col, row+delta*stepsPerPi/PI),atan(below.x,below.z),lz,1.);
    float px = max(0.0001, length(vec2(dFdx(b), dFdy(b))));
    float w = max(0.005,px*0.69);
    float ring = exp(-0.5*pow(abs(b-critical-0.004)/w,2.))*0.010/w;
    vec3 corona = spectrum(0.96-0.24*tangent.x*ce*uBeaming) * (ring*1.15+0.041*exp(-19.*abs(b-critical)));
    farSide *= smoothstep(0.01,0.061,abs(b-critical));
    light = (1.-farSide.a)*light + uExposure*(farSide.rgb + corona);
    light = (1.-nearSide.a)*light + uExposure*(nearSide.rgb + mist*0.27);
    if (uSample > 1.) {
        vec3 history = decode(texelFetch(uHistory,ivec2(gl_FragCoord.xy),0));
        light = mix(history,light,1./uSample);
    }
    fragColor = encode(light);
}
