// Umbra | The winding cut
uniform vec2 look;
uniform vec2 angles;
uniform vec2 pan;
uniform float station;
uniform float zoom;
const float HORIZON = 110.;
uniform vec2 viewport;
uniform vec2 jitter;

vec3 disk, keyDir, sun, ember, fill, mist, zenith, river;
float radius;
void palette(){
    disk = normalize(vec3(-.021,.28,1.));
    radius = .119;
    keyDir = normalize(vec3(.27,.49,.94));
    sun = vec3(1.,.413,.135);
    ember = vec3(1.,.126,.009);
    fill = vec3(.067,.248,.35);
    mist = vec3(.051,.125,.18);
    zenith = vec3(.019,.054,.128);
    river = vec3(.001,.043,.06);
    if(preset==1) {
        keyDir = normalize(vec3(-.32,.53,.94));
        sun = vec3(.23,.59,1.);
        ember = vec3(.018,.73,.76);
        fill = vec3(.105,.18,.37);
        mist = vec3(.046,.094,.241);
        zenith = vec3(.035,.016,.115);
        disk=normalize(vec3(-.015,.309,1.));
        radius=.142;
        river = vec3(.008,.07,.11);
    }
    if(preset==2) {
        keyDir = normalize(vec3(.18,.43,.94));
        sun = vec3(1.,.184,.108);
        ember = vec3(1.,.098,.016);
        fill = vec3(.22,.152,.285);
        mist = vec3(.155,.062,.128);
        zenith = vec3(.103,.02,.101);
        disk=normalize(vec3(-.071,.253,1.));
        radius=.143;
        river = vec3(.046,.018,.041);
    }
}

mat2 spin(float a) {
    float c=cos(a), s=sin(a);
    return mat2(c,s,-s,c);
}
vec4 randomField(vec2 p) {
    return textureLod(noiseTex, (p+.5)/256., 0.);
}
vec4 noise4(vec2 p) {
    vec2 f = fract(p);
    return randomField(p + f*(1.-f)*(2.*f-1.));
}
float noise(vec2 p) { return noise4(p).x; }
const mat2 turn = mat2(.8,.6,-.6,.8);
float fbm(vec2 p) {
    float f = 0.;
    float amp = .51;
    for (int i=0;i<6;i++) {
        f += noise(p)*amp;
        amp *= .5;
        p = turn * p * 2.06 + vec2(9.3,31.);
    }
    return f;
}

// The full camera rig stays inside this curved strip.
float course(float z) {
    return 3.2*sin(z*.058) + 1.32*sin(z*.131-.8) + 4.5*sin(z*.021+.4);
}

mat3 pose(float z, vec2 aim, vec2 tilt, vec2 shift, out vec3 eye){
    float drift = .74*sin(z*.107-1.)+.25*cos(z*.29);
    float lift = 2.55+.8*sin(.115*z)+.41*sin(.21*z-.4);
    float low = tilt.x;
    float high = tilt.y;
    lift = mix(lift,.84+.25*cos(z*.114),low);
    lift += high*(3.9+1.2*cos(z*.11));
    eye = vec3(course(z)+drift+shift.x,max(.45,lift+shift.y),z);
    float yaw = atan((course(z+23.)-eye.x)/27.)+.023*sin(z*.147)+aim.x;
    float pitch = .018-.028*sin(z*.1)-.049*high+.052*low+aim.y;
    if(preset==1) pitch+=.068;
    if(preset==2) pitch+=.021;
    float bank = -.046*sin(z*.1)-.012*sin(.21*z+.9);
    vec3 forward = vec3(sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch));
    vec3 side = vec3(cos(yaw),0.,-sin(yaw));
    vec3 up = cross(forward,side);
    return mat3(side*cos(bank)+up*sin(bank),up*cos(bank)-side*sin(bank),forward);
}

mat3 flight(out vec3 eye) {
    return pose(station,look,angles,pan,eye);
}

float bevel(float a,float b,float k) {
    return max(a,b)+sq(max(0.,k-abs(a-b)))*.25/k;
}

// Project onto a sloping guide that bends with the bedding planes.
// The guide coordinates, rim and all six folds stay constant along each
// such line. Both distances in the final bevel decrease into the bank,
// so even the smallest crag has solid rock behind it down to the river.
float cliff(vec3 p, out vec3 trap) {
    float lateral = p.x-course(p.z);
    float x = abs(lateral);
    float z = p.z + (lateral<0. ? 45.7 : 0.);
    float y = p.y;
    float bend = sin(z*.29+.3);
    float bed = y+.69*sin(.83*y+1.3*bend)+.21*sin(1.82*y+.43*z);
    float h = (bed+1.92*(x-6.-1.25*bend))/1.816;
    float bank = 6.+.425*h+1.25*bend;
    vec4 land = noise4(vec2(z*.073,bank*.062+2.));
    vec4 shear = noise4(vec2(z*.17+h*.027,h*.035+5.1));
    vec4 crag = noise4(vec2(z*.51+.06*h,h*.17));
    float rim = 8.7+land.r*12.5+(shear.z-.5)*6.+2.*sin(z*.25)+4.2*(crag.y-.5);
    float width = 5.2+land.y*3.1+3.4*(shear.x-.5)+.365*y+1.5*bend;
    width += 1.05*smoothstep(3.,10.,y);
    width -= 1.7*exp(-.48*max(y,0.));
    vec3 b = vec3(bank+.11*h, h-.22*bank+.13*z, z+.14*h+1.1*land.x);
    b += (shear.xzw-.5)*vec3(1.7,.83,.65)+(crag.zwx-.5)*vec3(.98,1.,.51);
    b *= vec3(.113,.085,.171);
    b.xz = turn*b.xz;
    float size = 4.8;
    float relief = 0.;
    trap = vec3(1.);
    for (int i=0;i<6;++i) {
        vec3 f = abs(fract(b)*2.-1.);
        float ridge = max(f.x,max(f.z*.89, .76*f.y));
        relief += size * (ridge-.651);
        if(i<4) trap = min(trap,vec3(abs(f.z-.64+.11*f.x),abs(f.x+.16*f.z-.4),abs(f.y-.12)));
        b.xz = mat2(.91,.415,-.415,.91)*f.xz;
        b.y = f.y;
        b.yz = mat2(.977,.213,-.213,.977)*b.yz;
        b = b * 1.195 + vec3(.213,.072,.431);
        // The fold frequency grows by 2.39. Decay the gradients too.
        size *= .403;
    }
    // Ease into a second, lower-relief bank at the narrowest ledges.
    // Its minimum width is 2.35, including in the troughs of the folds.
    float shore = 2.35+.29*land.w+.4*crag.x+.47*sat(.5+.46*relief);
    float crest = smoothstep(rim-3.,rim+1.,h);
    float wall = bevel(width+relief*(1.-.32*crest),shore,2.);
    float d = bevel(wall-x,y-rim+1.05*relief,2.3);
    // Don't take a long step from one bank's field into the other.
    return min(d,3.1+x+.37*max(0.,y));
}
float field(vec3 p) {
    vec3 unused;
    return cliff(p,unused);
}


const vec2 SPAN = vec2(88.,120.);
vec2 mapCorner() {
    // Move 12 texel rows at once so the light map can be reused between steps.
    return vec2(preset==1?-38.:-50.,4.*floor(station*.25)-47.);
}
vec3 viewRay(mat3 rig, vec2 coord) {
    vec2 screen = ((coord-.5)*viewport+jitter)/min(viewport.y,viewport.x*1.27);
    return rig*normalize(vec3(screen*1.13,zoom));
}
