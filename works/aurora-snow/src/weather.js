// Translucent volumes near the surface. Positions are shared by the reflected
// camera and the direct view. Drifting flakes are rendered only in the latter.
const vaporVertex = `
layout(location=0) in vec3 xyz;
layout(location=1) in vec3 attr;
out vec3 local, position;
void main(){
    position=xyz;local=attr;
    gl_Position=project(xyz);
    // Bring the glow just in front of the glass, leaving the casing visible.
    if(attr.z>3.5) gl_Position.z-=.0021;
}`;

const vaporFragment = `
in vec3 local, position;
uniform vec3 air;
uniform sampler2D bounce;
void main(){
    vec2 q=local.xy;
    if(local.z>3.5){
        vec2 r=q-vec2(0.,.5);
        float d=length(r);
        float halo=.132*bell(d/.14)+.036*bell(d/.285);
        float point=.36*bell(d/.049)+.064*bell(r.y/.007)*bell(r.x/.21);
        float flicker=.96+.048*sin(time*5.5+position.x*.1);
        frag=vec4(encodeLight(vec3(1.94,.59,.109)),(halo+point)*flicker*(1.-smoothstep(.33,.5,d)));
    }else if(local.z<.5){
        // Wind shear carries the top of the plume faster than the base.
        float h=q.y;
        float rise=h-time*.054;
        if(loopTime>=0.) rise=h-.054*24.95+.073*sin(h*7.-loopTime*TAU/6.);
        float w=.022+.174*h;
        float curve=.35*h*h+.064*h+.075*h*sin(rise*10.);
        vec2 p=vec2(q.x-curve,rise);
        float a=fractal(p*5.);
        float b=fractal(p*vec2(10.,7.)+a*.8+10.);
        float emission=bell((p.x+a*w)/w)*(.54+.73*b+.28*a);
        float fade=smoothstep(0.,.054,h)*(1.-smoothstep(.07,.94,h));
        vec3 ash=mix(vec3(.177,.158,.157),vec3(.09,.168,.216),h);
        ash+=vec3(.091,.028,.006)*exp(-h*8.);
        frag=vec4(encodeLight(ash),.67*fade*max(0.,emission));
    }else{
        // Shallow, broken banks of lake fog.
        float h=q.y;
        vec2 p=vec2(position.x*.10-time*.021,h*4.);
        float a=fractal(p+vec2(local.z*11.,local.z*8.));
        float b=fractal(p*vec2(.37,.57)+vec2(a,a*.06));
        float mist=saturate(.44+.9*a+.6*b);
        float height=bell((h-.144-.19*b)/.231);
        float streak=bell((h-.26-.136*a-.075*b)/.063);
        float u=(atan(position.x,position.z)-yaw)/SPAN+.5;
        vec3 fill=texture(bounce,vec2(u,.5)).rgb;
        vec3 fog=mix(vec3(.068,.146,.25),air,.37)+.33*fill;
        float opacity=local.z<1.5?.66:local.z<2.5?.45:.26;
        frag=vec4(encodeLight(fog),opacity*mist*(height+.47*streak)*smoothstep(.0,.085,h));
    }
}`;

const driftVertex = `
layout(location=0) in vec3 origin;
layout(location=1) in vec3 param;
out float intensity, soft;
void main(){
    float seed=param.x*37.;
    // Stagger the birth of every particle so none wraps in view.
    float age=mod(loopTime+param.x*6.,6.);
    float clock=loopTime<0.?time:21.95+age;
    float fall=clock*(.24+param.y*.34);
    vec3 p=origin;
    float span=p.z*2.75;
    float gust=.18*clock+.36*sin(.64*clock+seed)+.21*sin(p.z+.58*clock);
    p.x=mod(p.x+gust+span*.5,span)-span*.5;
    p.z+=.51*sin(seed+clock*.43);
    p.y=mod(p.y-fall+.27*cos(.74*clock+seed),18.);
    float d=distance(p,eye);
    float near=1.-smoothstep(1.,5.,d);
    float size=(.015+param.z*.039)*resolution.y*.53*zoom/max(1.,d);
    soft=near;
    intensity=(.36+.64*param.z)*(.69+.31*cos(clock*1.3+seed+p.y))*(1.-near*.79);
    intensity*=smoothstep(0.,.6,p.y)*(1.-smoothstep(14.,18.,p.y))*smoothstep(.8,2.5,d);
    intensity*=min(1.,size*.66)*smoothstep(.0,.1,.5-abs(p.x/span));
    if(loopTime>=0.) intensity*=smoothstep(0.,.95,min(age,6.-age));
    gl_PointSize=clamp(size,1.65,max(1.65,resolution.y*.019));
    gl_Position=project(p);
}`;
const driftFragment = `
in float intensity, soft;
void main(){
    vec2 p=gl_PointCoord*2.-1.;
    float r2=dot(p,p);
    float a=mix(exp(-r2*2.76),1.-smoothstep(.016,1.,r2),soft);
    a *= 1.-smoothstep(.55,1.,r2);
    frag=vec4(encodeLight(vec3(.61,.86,1.)),intensity*a);
}`;

// Far to near. Keep tree alpha and the corresponding fog in this order in both views.
export const layerDepths = [151, 87, 54, 37.4];
export function weather({ gl, mesh, program, shared }, rand) {
  const air = program(vaporFragment, vaporVertex);
  const flakes = program(driftFragment, driftVertex);
  const haze = [],
    snow = [];
  function panel(cloud,kind,cx,cy,z,width,height) {
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [1, 1],
      [0, 1],
      [0, 0],
    ])
      cloud.push(cx + (u - 0.5) * width, cy + v * height, z, u - 0.5, v, kind);
  }
  function layer(...args) {
    const cloud = [];
    panel(cloud,...args);
    haze.push(mesh(cloud,[3,3]));
  }
  layer(1, 0, 0.003, layerDepths[0], 470, 18.4);
  layer(2, 0, 0.006, layerDepths[1], 276, 8.6);
  layer(3, 0, 0.001, layerDepths[2], 177, 4.4);
  const cabinAir = [];
  panel(cabinAir,0,15.52,7.102,layerDepths[3],13.3,6.2);
  panel(cabinAir,4,11.59,1.158,36.736,3.4,3.4);
  panel(cabinAir,4,21.56,1.158,33.179,3.4,3.4);
  haze.push(mesh(cabinAir,[3,3]));
  for (let i = 0; i < 2320; i++) {
    const z = i < 155 ? 1.1 + rand() * 9 : 10 + rand() * 37;
    snow.push((rand() - 0.5) * z * 2.75, rand() * 18, z, rand(), rand(), rand());
  }
  const dust = mesh(snow, [3, 3], gl.POINTS);
  return (i) => {
    if (i < haze.length) air({}, haze[i]);
    else if (shared.flip === 1 && shared.snow) flakes({}, dust);
  };
}
