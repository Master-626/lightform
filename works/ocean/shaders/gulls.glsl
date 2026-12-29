// Little ribbons along a tapered wing. The tips lag the inner wings on each
// downstroke. Changing bank and heading breaks up the silhouettes.
uniform float t;
uniform vec2 lens;
uniform mat3 basis;
out float opacity;

const vec4 flock[7] = vec4[7](
    vec4(-.243,.207,.034,-.28),
    vec4(-.186,.181,.022,.19),
    vec4(-.157,.235,.019,.27),
    vec4(-.106,.201,.013,-.1),
    vec4(-.272,.15,.017,-.32),
    vec4(-.028,.149,.011,.12),
    vec4(.002,.13,.014,-.09)
);
void main() {
    int idx = gl_InstanceID;
    float i = float(idx);
    vec4 bird = flock[idx];
    float clock = t-12.5;
    float az = bird.x+.036*clock + .031*sin(clock*.32+i*3.)+.016*cos(t*.426+i);
    float alt = bird.y + .016*sin(az*7.+i*.821)+.024*sin(clock*.27+.74*i);
    float side = (gl_VertexID & 1)==0 ? -1. : 1.;
    float x = float(gl_VertexID/2)/10.-1.;
    float span = abs(x);
    float phase = clock*(4.6+.18*i) + i*2.;
    float flap = sin(phase-1.16*span)*.32*smoothstep(-.4,.7,sin(phase*.28));
    float width = (1.-span) * (.045+.072*sin(span*3.14159)+.136*exp(-span*28.));
    float y = (.37+flap)*span + .07*sin(4.*span)-.28*span*span*span + side*width;
    float roll = bird.w+.24*sin(.8*t+i);
    vec2 wing = mat2(cos(roll),sin(roll),-sin(roll),cos(roll))*vec2(x,y);
    vec3 ray = vec3(sin(az),alt,cos(az)) + vec3(wing.x*cos(az),wing.y,-wing.x*sin(az))*.5*bird.z;
    vec3 camera = ray*basis;
    gl_Position = vec4(camera.xy/lens,.999*camera.z,camera.z);
    opacity = .54 + .32*smoothstep(.012,.032,bird.z);
}
