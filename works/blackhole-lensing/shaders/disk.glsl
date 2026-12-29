uniform sampler2D matter;
uniform vec2 resolution;
uniform float time;
uniform float temperature;
uniform float jets;
uniform float yaw;
uniform float pitch;

const float PI = 3.14159265, TAU = PI*2.;
const float inner = 5.75, outer = 32.0;
const float thickness = 0.023;
const float spin = .52, aa = spin*spin;

vec2 rotate(vec2 v, float a){
    float s = sin(a), c = cos(a);
    return mat2(c,s,-s,c)*v;
}

// Three samples of the thermal spectrum, normalized to the red response.
// The last two factors set the white point of the camera.
vec3 blackbody(float kelvin){
    vec3 b = 1./(exp(vec3(21800.,26800.,32700.)/kelvin)-1.);
    return b*vec3(1.,2.22,5.58)/b.r;
}

// Advect two overlapping fields, recycling each when its weight is zero.
// This limits differential shear, even if the page stays open for hours.
vec4 flow(vec2 uv, float rate, float lod){
    float phase = time/7.;
    float f = fract(phase), g = fract(phase+.5);
    vec2 a = vec2((f-.5)*rate,0.);
    vec2 b = vec2((g-.5)*rate,0.);
    return mix(textureLod(matter, uv-b+.5,lod),textureLod(matter, uv-a,lod),1.-abs(2.*f-1.));
}

void plasma(inout vec4 light, vec4 point, float azimuth, float lambda, float stepLength, float lod){
    float u = point.w;
    float r = 1./u;
    float z = point.z/thickness;
    float angle = (atan(point.y,point.x)+azimuth)/TAU;
    float lr = log(r/inner);
    float rate = 7.*.75/(pow(r/inner,1.5)+.04)/TAU;
    // Keep the broad spiral, fine shearing sheets and rolling surface
    // on different scales. Integer azimuthal frequencies close the seam.
    vec2 coord = vec2(angle*3.+.64*lr,lr*.64);
    vec4 eddy = flow(coord,3.*rate,lod);
    vec2 warp = .088*(eddy.zw-.5);
    vec4 strand = flow(vec2(angle*6.+1.45*lr,lr*2.15)+warp+vec2(z*.024,z*.034),6.*rate,lod+.25);
    // A slow, high azimuthal frequency keeps foreshortened arcs from
    // turning into uninterrupted lines at grazing angles.
    float alongPlane = 1.-smoothstep(.10,.38,abs(sin(pitch)));
    vec2 cell = vec2(26.*angle-time*.26+lr*.47, lr*.86+z*.027);
    // Fade the smallest plumes where a single sample spans a long
    // chord across the foreground. This keeps the rim stable in motion.
    float chord = smoothstep(.045,.24,stepLength);
    vec4 froth = textureLod(matter,cell+warp*1.5,lod+.29+chord*.88);
    float plume = ((froth.x-.5)*1.25 + (froth.y-.5)*.65)*alongPlane;
    float filaments = (eddy.x-.5)*1.12+(eddy.y-.5)*.82+(strand.y-.5)*1.17+(strand.x-.5)*.74;
    float spiral = sin(3.*TAU*angle + 12.*lr - time*.66 + eddy.w*2.25);
    float heat = exp2(filaments*3.95 + (1.58-.50*alongPlane)*spiral+plume*(4.1-1.83*chord));
    float rim = exp2(-16.*(lr-.173)*(lr-.173));
    float height = z - .42*(eddy.z-.5) - .27*alongPlane*(froth.w-.5);
    float depth = height / (.34+eddy.w*.48);
    float cloud = exp2(-3.3*depth*depth)*(1.-smoothstep(.68,1.,abs(z)));
    float edge = smoothstep(inner,inner+.92,r+.63*(eddy.x-.5)+plume*.53)*smoothstep(inner,inner+.2,r) * (1.-smoothstep(13.,outer,r));
    float tau = 1.-exp(-(.15*cloud+.675*exp2(-79.*height*height))*edge*stepLength*50.*(.47+.52*heat));

    float omega = u*sqrt(u);
    float shift = sqrt(1.-3.*u+2.*spin*omega)/(1.+(spin-lambda)*omega);
    float radial = exp(-lr*3.08);
    float kelvin = temperature * pow(radial,.204) * pow(shift,1.16) * (1.+filaments*.29+plume*.16);
    vec3 emission = blackbody(clamp(kelvin,1150.,14000.));
    emission *= mix(vec3(1.),vec3(.175,.69,2.26),smoothstep(1.02,1.36,shift));
    emission *= (1.65+1.48*rim) * radial * pow(shift,2.14) * heat / (1.+.085*heat);
    light.rgb += light.a*tau*emission;
    light.a *= 1.-tau;
}

// Clip the geodesic segment to the flared slab before integrating density.
// A quadratic correction returns each sub-sample to the curved ray.
void illuminate(inout vec4 light, vec4 a, vec4 b, vec4 bend, float phi, float turn,
                float h, float angularSpeed, float lambda){
    if (min(a.w,b.w)>1./inner || max(a.w,b.w)<1./outer ||
        min(a.z,b.z)>thickness || max(a.z,b.z)<-thickness) return;
    vec2 delta = b.zw-a.zw;
    vec2 inv = 1./(delta + vec2(1.e-9));
    vec2 first = (vec2(-thickness,1./outer)-a.zw)*inv;
    vec2 last = (vec2(thickness,1./inner)-a.zw)*inv;
    vec2 mn = min(first,last), mx = max(first,last);
    float lo = max(0.,max(mn.x,mn.y)), hi = min(1.,min(mx.x,mx.y));
    if(hi<=lo) return;
    // Keep the quadrature nodes attached to the emitting material. At
    // grazing angles use path length within a segment to avoid undersampling.
    float inclination = abs(delta.x)/(h*angularSpeed);
    bool grazing = inclination < .036;
    float n = 9.;
    float dz = 2.*thickness/n;
    float index = max(-4.,ceil(a.z*sign(delta.x)/dz));
    float dt = grazing ? (hi-lo)/6. : dz/abs(delta.x);
    float start = grazing ? lo+.5*dt : (index*dz*sign(delta.x)-a.z)/delta.x;
    for(int j=0;j<9;j++){
        float t = start+dt*float(j);
        if(t>=1. || light.a<.006 || (grazing ? t>hi : index+float(j)>4.)) break;
        if(!grazing) t += bend.z*t*(1.-t)/delta.x;
        vec4 p = mix(a,b,t) - bend*t*(1.-t);
        if (p.w<=1./outer || p.w>=1./inner) continue;
        float path = h*dt/p.w;
        float lod = clamp(log2(1.+path*29.+820./resolution.y),0.,4.);
        plasma(light,p,phi+turn*t,lambda,path,lod);
    }
}

// Scattering by diffuse clouds above and below the bright midplane.
void corona(inout vec4 light, vec4 p, float phi, float dt, float lambda){
    if (abs(p.z)>.145 || p.w<1./outer || p.w>1./inner) return;
    float r = 1./p.w;
    float omega = pow(p.w,1.5);
    vec3 v = vec3(rotate(p.xy,phi-.14*time),p.z);
    vec3 gas = v*r*vec3(1.24,1.24,3.5);
    float vapor = mist(gas);
    float warm = exp2(14.*(vapor-.60));
    float a = exp2(-331.*p.z*p.z)*(1.-smoothstep(.09,.145,abs(p.z)));
    float edge = smoothstep(inner,7.1,r)*(1.-smoothstep(13.,outer,r));
    float depth = min(.54,dt*r)*a*edge*warm;
    vec3 tint = mix(vec3(1.,.21,.038),vec3(.50,.68,1.),smoothstep(-.16,.27,lambda*omega));
    light.rgb += light.a*.33*depth*tint*pow(6./r,2.);
}
void jet(inout vec4 light, vec4 p, float phi, float dt){
    float axis = length(p.xy);
    if(axis>.25 || p.w<.009 || p.w>.35) return;
    float r = 1./p.w;
    // A narrow white spine, moving knots and a dimmer
    // twisted sheath. All radii are local to the ray, including the far jet.
    vec2 jetXY = rotate(p.xy,phi) / (.041+.38*p.w);
    float s = r - time*4.2;
    float turn = s*.73+time*.6 + 2.31*sign(p.z);
    float mech = mist(vec3(jetXY*1.2,s*.46));
    float knot = pow(.5+.5*cos(turn+mech*3.),4.);
    float x = length(jetXY)*(1.+.25*cos(turn));
    float braid = length(jetXY-vec2(cos(turn),sin(turn))*.46);
    float beam = exp2(-15.*x*x)*(1.+1.7*knot);
    float sheath = .36*exp2(-17.*braid*braid)+.17*exp2(-2.*x*x)+.025*exp2(-.21*x*x);
    vec3 emission = vec3(.45,.93,1.6)*beam + vec3(.18,.39,1.5)*sheath;
    float fade = smoothstep(3.3,6.,r)*(1.-smoothstep(34.,105.,r));
    light.rgb += light.a * emission*jets*fade*dt*r*(5.1+sign(p.z)*1.1)*exp2(9.*(mech-.59));
}
