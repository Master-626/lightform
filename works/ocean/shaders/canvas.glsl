in vec3 panel, position;
in float distanceToEye;
uniform vec3 sun, zenith, lightColor, horizon;
uniform float day, night, storm, sourcePower;
out vec4 color;

void main() {
    vec3 normal = normalize(cross(dFdx(position),dFdy(position)));
    float incidence = abs(dot(sun,normal));
    vec3 c = vec3(.009,.011,.016);
    if(panel.x>1.5) c = mix(vec3(.075,.04,.026),vec3(.29,.29,.256),day);
    if(panel.x>2.5) {
        float u = panel.y, v = panel.z;
        float shade = mix(.06,1.,smoothstep(0.,.72,v+.26*u));
        float rim = smoothstep(.75,1.,u) + (1.-smoothstep(.0,.07,u));
        float seam = smoothstep(.378,.5,abs(fract(v*7.+.14*u*(1.-u))-.5));
        vec3 transmission = mix(vec3(.29,.113,.056),vec3(.49,.49,.40),day);
        float strength = (.27+.46*shade+.32*incidence)*mix(1.,1.21,step(3.5,panel.x));
        c = transmission*strength + lightColor*(.0+.29*incidence+.12*shade)*sourcePower*(1.-storm);
        c *= (1.-seam*.114-rim*.32) * (.35+.65*smoothstep(-.35,.64,u)) * (.39+.66*shade);
        c += lightColor*.16*sourcePower*(1.-storm)*smoothstep(.92,1.,u);
        c += lightColor*.056*sourcePower*max(0.,rim-.3);
    }
    c *= (1.-.94*night)*(1.-.49*storm);
    if (panel.x>4.5) c = vec3(.63,.018,.007)*(.3+.7*sourcePower);
    if (panel.x>5.5) c = mix(vec3(.23,.13,.06),vec3(11.,4.,.7),night);
    if (panel.x>6.5) c = mix(vec3(.005,.007,.015),vec3(5.8,2.17,.404),night*night);
    if (panel.x>2.5 && panel.x<4.5) {
        float bounce = pow(max(0.,1.-panel.z),4.);
        c = mix(c,vec3(.016,.037,.069)*(.31+.77*incidence)+vec3(.087,.027,.007)*bounce,night);
    }
    vec3 fog = mix(zenith,horizon,.31)*.44;
    float coverage = 1.;
    if (abs(panel.x-1.)<.1) {
        // Approximate subpixel line coverage with a normalized soft kernel.
        float sigma = sqrt(.246+.0833*panel.z*panel.z);
        coverage = min(.91,.48*panel.z/sigma)*exp(-.5*panel.y*panel.y/(sigma*sigma));
        if(coverage<.006) discard;
    }
    color = vec4(mix(c, fog, 1.-exp(-distanceToEye*mix(.00135,.005,storm))),coverage);
}
