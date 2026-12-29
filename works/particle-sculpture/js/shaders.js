import { math } from './targets.js';

export const empty = `#version 300 es
precision highp float;
out vec4 frag;
void main() { frag=vec4(0.); }`;

// State is two vec4s. The fourth components carry pigment and radiance.
export const dynamics = `#version 300 es
precision highp float;
precision highp int;
${math}
layout(location=0) in vec4 position;
layout(location=1) in vec4 velocity;
layout(location=2) in vec4 start;
layout(location=3) in vec4 attrA;
layout(location=4) in vec4 endPos;
layout(location=5) in vec4 attrB;
uniform float time, delta, morph, turbulence, panX;
uniform int formA, formB;
uniform bool reset;
uniform mat3 camera;
uniform vec4 view;
uniform vec3 pointer;
out vec4 nextPos;
out vec4 nextVel;

// Analytic curl of three products of sine waves. For example, Ax is
// sin(k.y * y + phase.y) sin(k.z * z + phase.z). Different wave numbers
// and advection speeds break up symmetry while keeping divergence zero.
vec3 field(vec3 p, vec3 k, vec3 phase) {
    vec3 q = k*p + phase;
    vec3 sn = sin(q), dc = k*cos(q);
    return sn*(dc.yzx-dc.zxy);
}
vec3 curl(vec3 p, float t) {
    vec3 a = field(p,vec3(1.3,1.57,1.14),t*vec3(.43,-.55,.61));
    vec3 b = field(p,vec3(2.8,3.4,3.7),t*vec3(-.87,.55,.92)+vec3(2.,2.4,.35));
    vec3 c = field(p,vec3(6.8,7.8,5.1),t*vec3(.88,1.2,-1.4)+vec3(1.,4.,2.));
    return .48*a + .113*b + .025*c;
}

// Each destination keeps moving even while another is taking over.
vec3 animate(vec3 p, vec4 attr, int form) {
    if(form==0){
        p *= 1.+.019*sin(time*1.26+attr.z*.54);
        p.y += .052*sin(time*1.14 + p.x*1.9);
    } else if(form==1) {
        p.xy *= 1.+.052*sin(.82*time-.84*length(p));
        p.z += .15*sin(time*.82+.91*length(p));
        p.xy = turn(.16*sin(time*.40))*p.xy;
    } else if(form==2) {
        p.xy=turn(.24*time)*p.xy;
        p.yz=turn(.765+.082*sin(.6*time))*p.yz;
        p.xy=turn(.24)*p.xy;
        p.y -= .14;
        p *= vec3(1.23,1.025,.69);
    } else if(form==3) {
        p.z -= .46;
        p.xz = turn(attr.w*(.28+.28*sin(time*1.76-.38*p.y)))*p.xz;
        p.z += .46;
        p.y += .063*sin(time*1.76);
    } else if(form==4) {
        p.xy=turn(-.33)*p.xy;
        if(attr.w<.5) p.xz=turn(.21*time)*p.xz;
        p.yz=turn(.09*sin(time*.72))*p.yz;
        p.xy=turn(.33)*p.xy;
    } else if(form==5){
        float a = .68*sin(time*.83+p.x*.64);
        p.yz = turn(a)*p.yz;
        p.y += .33*sin(.94*time + p.x*1.3 + .4*p.z);
        p.y*=.835;
    }
    return p;
}

// Look along the view ray for an intervening ring or globe. Keeping a little
// transmission near the silhouette preserves the luminous, porous surface.
float orbitLight(vec3 p, float ring) {
    vec3 eye = transpose(camera)*vec3(0.,0.,view.w);
    vec3 ray = normalize(eye-p);
    vec3 key = normalize(vec3(-.76,.54,.34));
    if(ring>.5) {
        float closest = max(0.,-dot(p,ray));
        float visible = mix(.025,1.,smoothstep(1.85,2.23,length(p+ray*closest)));
        float shadow = length(p+key*max(0.,-dot(p,key)));
        float glint = pow(max(0.,dot(normalize(p),normalize(ray+key))),8.);
        return visible * (.20+.75*smoothstep(1.76,2.42,shadow)+.68*glint);
    }
    vec3 normal=vec3(0.,0.,1.);
    normal.yz=turn(1.245)*normal.yz;
    normal.xz=turn(.27)*normal.xz;
    normal.yz=turn(.09*sin(time*.72))*normal.yz;
    normal.xy=turn(.33)*normal.xy;
    float denom=dot(ray,normal);
    if(abs(denom)<.001) return 1.;
    float hit=-dot(p,normal)/denom;
    float r=length(p+ray*hit);
    float shade=smoothstep(2.39,2.67,r)*(1.-smoothstep(3.78,4.04,r));
    vec3 surface=normalize(p);
    float limb=pow(1.-abs(dot(surface,ray)),3.);
    float day=smoothstep(-.32,.84,dot(surface,key));
    float sun=.14+1.39*day+(1.44+1.52*day)*limb;
    return (1.-.82*shade*smoothstep(0.,.3,hit))*sun;
}

void main() {
    startRandom(0x31ab625du);
    vec4 id = rand4();
    vec3 a = animate(start.xyz,attrA,formA);
    vec3 b = formB==formA ? a : animate(endPos.xyz,attrB,formB);

    // Depart in waves along the original surface, keeping neighbouring
    // particles together until they have entered the travelling braid.
    vec2 st = morph>0. ? material().xy : vec2(0.);
    float delay = .14+.069*sin(TAU*st.x+.9*st.y)-.017*cos(TAU*st.y)+.009*(id.z*2.-1.);
    float t = smoothstep(delay,delay+.72,morph);
    float lift = smoothstep(.023,.325,min(t,1.-t));
    float free = mix(attrA.y,attrB.y,t);
    float dye = mix(start.w,endPos.w,t);
    float glint = 0.;
    vec3 goal = mix(a,b,smoothstep(.375,.625,t));
    if(lift>0.) {
        // Two opposing sails with narrow satellite filaments. Phase is shared
        // across a section so the stagger does not thicken the whole curve.
        float key = float(formB);
        float along = 2.*st.x-1.;
        float arm = floor(st.y*4.);
        float side = mod(arm,2.);
        float fine = step(2.,arm);
        float q = fract(st.y*4.);
        if(id.w<.14) q = step(.5,q)*.992+.004;
        else if(id.w<.65) q = (floor(q*25.)+.5+.05*id.z)/25.;
        float across = q-.5;
        float twist = (3.73+.36*sin(key))*along + (morph-.5)*3.95 + key*1.65 + .41;
        float arc = twist+side*PI+.58*fine + across*(1.07-.82*fine);
        float envelope = .24+.76*sqrt(max(0.,1.-along*along));
        float radius = (1.54+.16*sin(4.1*along+side*PI)+.29*fine
                       + across*(.71-.54*fine)*sin(4.7*along+arm))*envelope;
        vec3 bridge = vec3(3.83*along, circle(arc)*radius);
        bridge.x += .39*sin(arc+.42*key)*envelope;
        bridge.y += .35*sin(3.5*along-.43*key);
        bridge.xy = turn(.175*cos(key+1.))*bridge.xy;
        bridge += .047*curl(bridge,.7*time) + (id.zwx-.5)*(.014+.46*free);
        goal.xy = turn(.26*lift)*goal.xy;
        goal = mix(goal,bridge,lift);
        glint = (.27+2.16*pow(abs(across*2.),13.)+1.13*pow(abs(cos(q*PI*6.)),16.))
              * (.42+.58*envelope)*(1.-.39*fine)*(1.-.49*free)
              * (1.+2.65*smoothstep(.2,1.6,-bridge.z));
        dye = mix(dye,side*2.-1.+.36*sin(4.*along+arm),lift);
    }
    vec3 flow = curl(goal,time);
    float ripple = (.038+.16*free-.019*lift)*turbulence;
    if(formA==3 || formB==3) ripple*=1.-.58*mix(float(formA==3),float(formB==3),t);
    if(formA==4 || formB==4) ripple*=1.-.64*mix(float(formA==4),float(formB==4),t)*(1.-lift);
    goal += flow*ripple;

    // The force lives in the view plane and follows the projection at each depth.
    if(abs(pointer.z)>.001) {
        vec3 vp = camera*(reset?goal:position.xyz);
        vec2 xy = (pointer.xy-vec2(panX,view.z))/view.xy * (1.-vp.z/view.w);
        vec2 diff = vp.xy-xy;
        float d2=dot(diff,diff);
        float radius = pointer.z<0. ? 1.68 : 1.18;
        float influence = 1.-smoothstep(0.,radius*radius,d2);
        vec2 push = diff*(pointer.z<0. ? -1.4 : inversesqrt(.019+d2)*.92);
        push += vec2(-diff.y,diff.x)*(.44+.33*free);
        goal += transpose(camera)*vec3(push,.31*flow.z)*influence*abs(pointer.z);
    }

    // Exact critically damped spring for a piecewise constant target. Stable with
    // large steps and responsive when targets change in the middle of a morph.
    float speed = 17.5 - 7.5*free;
    float damp = exp(-speed*delta);
    vec3 offset = position.xyz-goal;
    vec3 stepV = velocity.xyz+speed*offset;
    vec3 p = goal + damp*(offset+delta*stepV);
    vec3 v = damp*(velocity.xyz-speed*delta*stepV);
    float luminanceA = formA<0 ? attrA.x : attrA.x*(.91+.29*sin(attrA.z-1.29*time));
    float luminanceB = attrB.x*(.91+.29*sin(attrB.z-1.29*time));
    float intensity = mix(mix(luminanceA,luminanceB,t),glint,lift);
    vec3 pos = reset ? goal : p;
    if(formA==3 || formB==3) {
        float wing = mix(abs(attrA.w)*float(formA==3),abs(attrB.w)*float(formB==3),t)*(1.-lift);
        vec3 vp = camera*pos;
        float flutes = formA==3 ? attrA.z : attrB.z;
        float glimmer = .5+.5*cos(flutes*1.69 + vp.x*.18 - .91*time);
        // A narrow reflection moves across both fans as the hinge turns.
        // Extra pigment beyond the usual +/-1 drives the pearly highlights.
        float incidence = abs(vp.x)-.21*vp.y+.46*vp.z;
        float streak = exp(-pow(abs(incidence-1.77-.71*sin(time*1.76-.72))*2.5,2.));
        intensity *= 1.+wing*(.71*glimmer*glimmer+.65*streak-.29);
        dye -= wing*smoothstep(.33,.9,-dye)*(.86*streak+.17*glimmer);
    }
    if(formA==4 || formB==4) {
        float orb = mix(float(formA==4),float(formB==4),t)*(1.-lift);
        intensity *= mix(1.,orbitLight(pos,formA==4?attrA.w:attrB.w),orb);
    }
    if(formA==0 || formB==0) {
        float braid = mix(float(formA==0),float(formB==0),t)*(1.-lift);
        vec3 vp = camera*pos;
        float back = (1.-smoothstep(-1.26,.14,vp.z))*(1.-smoothstep(1.34,2.69,length(vp.xy)));
        intensity *= 1.-.58*braid*back;
    }
    nextPos = vec4(pos, dye);
    nextVel = vec4(reset ? vec3(0.) : v, intensity);
    gl_Position = vec4(0.);
}`;

// Preserve a moving source when a second selection interrupts a transition.
export const snapshot = `#version 300 es
precision highp float;
layout(location=0) in vec4 position;
layout(location=1) in vec4 velocity;
out vec4 destination;
out vec4 surface;
void main(){
    destination=position;
    surface=vec4(velocity.w,0.,0.,0.);
    gl_Position=vec4(0.);
}`;

const projection = `
uniform mat3 camera;
uniform vec4 view;
uniform float time, pixel, gain, aperture, panX;
uniform vec3 colors[4];
out vec3 energy;
out float softness;
out float rays;

vec3 pigment(float h,float hot) {
    float pearl=smoothstep(1.,1.84,abs(h));
    vec3 ice=mix(colors[0], colors[1], hot*(.75+.25*hot));
    ice=mix(ice,colors[1]+vec3(.10,.12,.03),pearl*.76);
    vec3 fire=mix(colors[2], colors[3], hot);
    return mix(ice,fire,smoothstep(-.36,.36,h));
}

void project(vec3 p, float size, float blur, vec3 color, float sparkle) {
    float perspective=view.w/max(1.,view.w-p.z);
    vec2 xy=p.xy*view.xy*perspective + vec2(panX,view.z);
    gl_Position=vec4(xy,0.,1.);
    float sharp = size*pixel*perspective;
    float diam = sqrt(sharp*sharp + blur*blur*pixel*pixel);
    float core=clamp(diam,2.,52.);
    rays=10.5*smoothstep(.58,1.,sparkle)*(1.-smoothstep(1.6,5.,blur));
    gl_PointSize=core*(1.+rays);
    softness=smoothstep(2.8,10.,blur);
    energy=color * gain * sharp*sharp / (core*core) * (1.-.47*softness);
}
`;

// An eighth-resolution optical thickness map. Each channel counts light
// blockers in a different depth interval, with interpolation between slices.
const layers = `
const vec4 depths = vec4(-.20,.72,1.64,2.56);
`;
export const thickness = `#version 300 es
precision highp float;
layout(location=0) in vec4 position;
layout(location=1) in vec4 velocity;
uniform mat3 camera;
uniform vec4 view;
uniform float panX, weight;
out vec4 volume;
${layers}
void main(){
    vec3 p = camera*position.xyz;
    float lens = view.w / max(1.,view.w-p.z);
    gl_Position=vec4(p.xy*view.xy*lens + vec2(panX,view.z),0.,1.);
    gl_PointSize=4.;
    vec4 bands = max(vec4(0.),1.-abs(min(p.z,depths.w)-depths)/.92);
    volume = weight*bands*smoothstep(.015,.51,velocity.w);
}`;

export const thicknessFrag = `#version 300 es
precision highp float;
in vec4 volume;
out vec4 frag;
void main() {
    vec2 d=gl_PointCoord*2.-1.;
    float falloff=max(0.,1.-dot(d,d));
    frag=volume*falloff*falloff;
}`;

export const dots = `#version 300 es
precision highp float;
precision highp int;
${math}
${projection}
layout(location=0) in vec4 position;
layout(location=1) in vec4 velocity;
uniform float density, absorption;
uniform highp sampler2D blockers;
${layers}
void main(){
    startRandom(0x6b4158c7u);
    vec4 a=rand4();
    vec4 b=rand4();
    vec3 p = camera*position.xyz;
    float lens = abs(p.z-.56);
    float blur = aperture*max(0.,lens-.41)*(1.18+.91*b.x);
    float shade = smoothstep(-1.97,1.12,p.z);
    float spark = pow(b.z,157.)*(.22+.78*pow(abs(sin(time*1.52+31.*a.z)),5.));
    float luster = clamp(.022 + .21*b.x + .21*velocity.w + .32*shade + .72*spark,0.,1.);
    vec3 dye = pigment(position.w,luster*luster);
    float light=(.112+1.08*shade)*velocity.w*(.30+1.95*b.y*b.y);
    float size = 1.90 + 1.42*b.w + 3.14*spark;
    // Only separated layers attenuate one another. A sheet cannot
    // extinguish its own lit edge, even at very high sample density.
    if (absorption>0.) {
        vec2 uv = .5+.5*(p.xy*view.xy*(view.w/max(1.,view.w-p.z))+vec2(panX,view.z));
        vec4 cover = textureLod(blockers,uv,0.);
        vec4 ahead = smoothstep(vec4(.46),vec4(1.27),depths-p.z);
        float tau = dot(cover,ahead);
        light *= .095+.905*exp(-absorption*tau);
    }
    // A few hot grains reach the white point of the film.
    dye += vec3(.40,.35,.31)*spark*spark;
    project(p, size, blur, dye*light*(1.+spark*9.)*density,spark);
}`;

// Sparse foreground bokeh and distant grains have their own parallax.
export const atmosphere = `#version 300 es
precision highp float;
precision highp int;
${math}
${projection}
void main(){
    startRandom(0xc3e91a2fu);
    vec4 a=rand4(), b=rand4();
    vec3 p = (a.xyz-.5)*vec3(21.,12.,14.8);
    p.xy+=.16*circle(time*.17+12.*a.w)+.29*vec2(sin(time*.115),cos(time*.11));
    p = mix(p,camera*p,.36);
    float blur = (.26+aperture)*pow(abs(p.z)*.27,2.75)*(1.+7.*pow(b.x,3.));
    float power = (.007+.51*pow(b.y,10.))*(.69+.31*sin(b.z*24.+time*.77));
    float size = 1.41+2.*pow(a.w,3.)+1.65*pow(b.w,26.);
    if(gl_VertexID<210) {
        p.xy*=.52;
        p.z=4.5+2.23*a.z;
        blur=aperture*(10.+31.*b.w*b.w);
        power=(.058+1.19*pow(b.y,3.))*(.69+.31*sin(b.z*24.+time*.53));
        size=3.04;
    }
    // Illuminate grains suspended under a high, raking key light.
    float shaft = p.x-.44*p.y+2.9;
    power*=.82+.72*exp(-.36*shaft*shaft);
    vec3 dye=pigment(a.w-.55,.36+.63*b.x);
    project(p, size, min(blur,45.), dye*power,0.);
}`;

export const dotFrag = `#version 300 es
precision highp float;
in vec3 energy;
in float softness;
in float rays;
out vec4 frag;
void main() {
    vec2 d = (gl_PointCoord*2.-1.)*(1.+rays);
    float r2 = dot(d,d);
    float rim = 1.-smoothstep(.64-.5*softness,1.,r2);
    float aperture = .65+.42*smoothstep(.23,.72,r2);
    float profile = mix(exp(-3.8*r2),aperture,softness);
    float value = profile*rim;
    if (rays>.001) {
        vec2 q=abs(mat2(.997,-.077,.077,.997)*d);
        float streak=exp(-8.*q.y-.49*q.x)+.62*exp(-9.*q.x-.83*q.y);
        float falloff=1.-smoothstep(.35,1.,r2/((1.+rays)*(1.+rays)));
        value+=(streak+.024*exp(-.52*sqrt(r2)))*rays*.057*falloff;
    }
    frag=vec4(energy*value,0.);
}`;

export const fullscreen = `#version 300 es
out vec2 uv;
void main(){
    uv=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
    gl_Position=vec4(uv*2.-1.,0.,1.);
}`;

export const filter = `#version 300 es
precision highp float;
uniform highp sampler2D source;
uniform vec2 offset;
uniform float amount;
in vec2 uv;
out vec4 frag;
void main() {
    vec2 d=offset;
    vec2 e=vec2(-d.x,d.y);
    vec3 c=texture(source,uv).rgb*4.;
    c+=texture(source,uv-d).rgb;
    c+=texture(source,uv+d).rgb;
    c+=texture(source,uv-e).rgb;
    c+=texture(source,uv+e).rgb;
    frag=vec4(c*(.125*amount),0.);
}`;

export const composite = `#version 300 es
precision highp float;
in vec2 uv;
uniform highp sampler2D source, halo, fog;
uniform float exposure, bloom, aspect, time;
uniform vec3 colors[4];
out vec4 frag;

// Fitted ACES curve and linear-light to sRGB transfer.
vec3 curve(vec3 x) {
    return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);
}
vec3 srgb(vec3 x){
    return mix(12.92*x,1.055*pow(x,vec3(1./2.4))-.055,step(.0031308,x));
}
float grain(vec2 x) {
    vec3 v = fract(x.xyx*vec3(.103,.097,.115));
    v += dot(v,v.yxz+33.7);
    return fract((v.x+v.y)*v.z)-.5;
}
void main() {
    vec3 base = texture(source,uv).rgb;
    vec3 aura = texture(halo,uv).rgb;
    vec3 veil = texture(fog,uv).rgb;
    vec2 q = uv-.5;
    float vignette = 1.-.64*smoothstep(.08,.60,dot(q,q));
    q.x*=aspect;
    // Faint shafts fan out from the key. The long, low return on the
    // opposite side takes the color of the second half of the palette.
    float ray=(q.x+.19-.43*q.y)/(1.5-q.y);
    float bands=.51+.13*cos(21.*ray+time*.046)+.079*sin(46.*ray)+.048*sin(91.*ray);
    vec2 key=vec2((ray+.08)*3.,(q.y-.44)*1.78);
    vec2 bounce=(q-vec2(.39,.025))*vec2(1.98,3.8);
    vec3 sky = vec3(.002,.003,.008) + vec3(.003,.005,.016)*exp(-4.*dot(q,q));
    sky += (.017*colors[1]+.046*colors[0])*exp(-dot(key,key))*bands;
    sky += (.006*colors[2]+.009*colors[0])*exp(-dot(bounce,bounce));
    // Wide, low-intensity optical scatter. Keep the narrow core crisp.
    vec2 flare = vec2(.066/aspect,0.);
    vec3 scatter = texture(fog,uv+flare).rgb+texture(fog,uv-flare).rgb;
    vec3 glow = .174*aura+.146*veil+.065*scatter;
    vec3 col = (base*1.14 + bloom*glow)*exposure;
    col = curve((col+sky)*vignette);
    col = srgb(col);
    col += grain(gl_FragCoord.xy)*.011;
    frag = vec4(col,1.);
}`;
