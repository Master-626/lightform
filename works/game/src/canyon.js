import * as T from '../vendor/three.module.min.js';
import { SunMap, sunGLSL } from './sun.js';
import { rng, seed, U, common } from './graphics.js';
import { Batch, solidVertex } from './mesh.js';

// Integer harmonics keep the road and its tangent continuous across section wraps.
const period = 1440,
  step = (Math.PI * 2) / period;
export function roadX(s) {
  const t = s * step;
  return (
    14 * (1 - Math.cos(3 * t)) +
    10 * (1 - Math.cos(6 * t)) +
    27 * Math.sin(t) ** 3 -
    7 * (1 - Math.cos(2 * t))
  );
}
export function roadY(s) {
  const t = s * step;
  return 2 * (Math.cos(2 * t) - 1) - 1.6 * Math.sin(4 * t) + 0.62 * (Math.cos(7 * t) - 1);
}
export const slope = (s) => (roadY(s + 2) - roadY(s - 2)) * 0.25;
export const bend = (s) => (roadX(s + 2) - roadX(s - 2)) * 0.25;

const highway = new T.ShaderMaterial({
  uniforms: U,
  side: T.DoubleSide,
  vertexShader: `
    varying vec2 vRoad;varying vec3 vPos;
    void main(){
      vRoad=uv;vec4 p=modelMatrix*vec4(position,1.);
      vPos=p.xyz;
      gl_Position=projectionMatrix*viewMatrix*p;
    }`,
  fragmentShader:
    common +
    sunGLSL +
    /* glsl */ `
  varying vec2 vRoad;varying vec3 vPos;
  // Filter both sides of a marking. A line much narrower than a pixel
  // should lose contrast instead of turning into a half-bright dash.
  float paint(float a,float w,float aa){
    return smoothstep(-aa,aa,w-abs(a))-smoothstep(-aa,aa,-w-abs(a));
  }
  float repeatDist(float a,float period){return abs(mod(a+period*.5,period)-period*.5);}
  void main(){
    float s=vRoad.y,x=vRoad.x, ax=abs(x);
    float d=length(vPos-cameraPosition);
    float aa=clamp(fwidth(ax)*.62,.001,1.);
    float sa=clamp(fwidth(s)*.63,.001,5.);
    vec3 dir=normalize(vPos-cameraPosition);
    float shadow=sunShadow(vPos);
    // Steel deck. Brushed grooves are mip-filtered to keep the surface still at speed.
    vec3 grain=texture2D(uNoise,vec2(x*1.5,s*.076)).rgb;
    vec3 grain2=texture2D(uNoise,vec2(x*.135,s*.0019)).rgb;
    float brush=dot(grain-.5,vec3(.024,.066,.08))+.09*(grain2.g-.5);
    float streak=noise(vec2(x*6.,s*.15));
    float panels=rand(vec2(floor((x+2.33)/4.66),floor((s+ax*.22)/11.)));
    float zone=smoothstep(-.52,.31,sin(s*.066-x*.083+.3)+.44*sin(s*.121+x*.053));
    float shine=pow(max(0.,dot(dir,normalize(vec3(SUN.x,-.117,SUN.z)))),42.);
    vec3 base=mix(vec3(.125,.142,.23),vec3(.265,.227,.31),zone);
    base+=(panels-.5)*.034+brush;
    base+=vec3(.63,.29,.128)*shine*mix(.15,1.,zone)*(.65+streak*.4+brush);
    base+=vec3(.20,.135,.092)*pow(sat(-dir.z),7.);
    base+=vec3(.1,.05,.073)*smoothstep(5.,10.,ax);
    base+=vec3(.23,.044,.004)*sat(.23+dir.x)*sat((x-2.)*.14)*(.58+streak);
    base*=1.-shadow*vec3(.44,.31,.15)*inv(48.,145.,d);
    vec3 night=base*vec3(.315,.408,.74)+vec3(.007,.013,.044);
    night+=vec3(.033,.104,.21)*exp(-abs(ax-10.34)*.84);
    night+=vec3(.085,.025,.122)*shine;
    base=mix(base,night,uNight);
    // The brushed metal stretches the sun along the deck. Break the
    // highlight into short facets where successive panels change angle.
    float sunLine=dir.x-SUN.x+.026*(panels-.5)+.045*(streak-.5);
    float mirror=exp(-sq(sunLine*17.))*smoothstep(.91,.997,-dir.z*.94+dir.x*.34);
    float facets=smoothstep(.35,.71,grain2.r+.42*(streak-.5));
    base+=vec3(1.,.72,.47)*mirror*(.051+.24*facets)*(.98-.86*shadow)*(1.-uNight);
    // Reflected strip lighting follows each bay of the canopy.
    if(s>556. && s<723.){
      float bay=repeatDist(s-566.,14.);
      float strip=exp(-sq((ax-7.9)*.91))*(.06+.28*facets);
      float lamp=exp(-sq(bay*.54))*(.27+.73*facets);
      float inside=smoothstep(556.,568.,s)*inv(708.,723.,s);
      base+=inside*(vec3(.045,.54,.84)*strip*(.73+lamp)
                   +vec3(.14,.195,.204)*lamp*inv(4.5,7.8,ax));
    }
    float slit=paint(repeatDist(x+2.333,4.666),.021,aa);
    float crossbar=paint(repeatDist(s+ax*.22,11.),.033,sa);
    float joint=paint(repeatDist(s-ax*.38,44.),.13,sa);
    base*=1.-.5*sat(slit+crossbar+joint)*inv(24.,100.,d);
    float inner=paint(repeatDist(ax-2.333,4.666),.058,aa)*paint(repeatDist(s,10.),1.8,sa);
    base+=mix(vec3(.44,.44,.45),vec3(.201,.338,.46),uNight)*inner*inv(9.6,9.8,ax);
    base+=vec3(.31,.31,.32)*paint(ax-8.9,.038,aa);
    if(ax>9.2){
      float shoulder=smoothstep(9.27,9.34,ax);
      base=mix(base,vec3(.12,.106,.19)+brush,shoulder*.8);
      base+=vec3(.94,.46,.12)*paint(ax-9.47,.11,aa)*.86;
      base+=vec3(.94,.54,.12)*paint(ax-9.79,.041,aa);
      base+=vec3(.47,.39,.37)*paint(ax-10.35,.32,aa)*paint(repeatDist(s-ax*.95,2.),.35,sa);
      base+=vec3(.26,.36,.5)*paint(ax-11.04,.08,aa);
    }
    float roadlight=exp(-abs(ax-11.86)*1.21)*(.66+.4*streak)*(.75+.25*sin(.7*s));
    base+=vec3(.08,.52,.9)*roadlight;
    if(ax>11.55){
      float bar=ax-11.55;
      float band=paint(bar-.6,.077,aa);
      float panel=paint(repeatDist(s,4.),.065,sa);
      base=mix(vec3(.12,.12,.19)+brush,vec3(.36,.31,.36)+brush,smoothstep(.6,.94,bar));
      base*=1.-.66*panel;
      float inset=paint(bar-.92,.16,aa)*paint(repeatDist(s-1.27,4.),.82,sa);
      base=mix(base,vec3(.06,.06,.12),inset);
      float stripes=paint(repeatDist(s+bar*.6, .43),.11,sa);
      base+=vec3(.97,.58,.19)*inset*mix(stripes,.51,smoothstep(.09,.27,sa));
      base*=1.-.65*paint(bar-.246,.049,aa);
      base+=vec3(.07,.18,.31)*paint(bar-.294,.016,aa);
      base+=band*vec3(.46,1.47,1.96);
      base+=vec3(.18,.29,.37)*exp(-abs(bar-.6)*6.);
      base+=vec3(.44,.46,.45)*paint(bar-1.19,.07,aa);
      base+=vec3(1.6,.63,.15)*paint(bar-1.5,.18,aa)*paint(repeatDist(s,8.),1.1,sa);
    }
    gl_FragColor=vec4(toLinear(haze(base,vPos)),1.);
  }`,
});

const rockMat = new T.ShaderMaterial({
  uniforms: U,
  side: T.DoubleSide,
  vertexShader: solidVertex,
  fragmentShader:
    common +
    sunGLSL +
    /* glsl */ `
  varying vec3 vColor,vPos,vLocal;varying float vTone;
  void main(){
    vec3 n=normalize(cross(dFdx(vPos),dFdy(vPos)));
    vec3 p=vLocal;
    float h=p.y;
    float shadow=sunShadow(vPos);
    float high=smoothstep(-16.,17.,h);
    float overhead=max(n.y,0.);
    float hot=dot(n,normalize(vec3(-.56,.5,-.53)));
    float lit=smoothstep(-.1,.25,hot);
    float shelf=dot(p.xz,vec2(.73,.58));
    float band=h+.051*p.x+.027*p.z;
    float fold=noise(p.xz*.108);
    band+=fold*.253+noise(p.xz*.24)*.064;
    float chips=noise(vec2(shelf*.16,band*.58));
    float warp=noise(vec2(shelf*.64,band*1.87));
    float fissure=abs(fract(shelf*.34+fold*.4+warp*.063)-.5);
    float small=noise(vec2(shelf*.28,band*3.8));
    float cliff=noise(vec2(shelf*1.5,band*.14));
    float stripe=noise(vec2(band*.9+small*.14,1.));
    float veins=fbm(vec2(.039*shelf,.23*band));
    float sediment=noise(vec2(band*2.+veins*.8,.9));
    float striation=(stripe-.48)*.113+(sediment-.5)*.09+(small-.5)*.083+(cliff-.5)*.074;
    vec3 c=mix(vec3(.11,.075,.158),vec3(.511,.147,.182),high*.7+.21*veins);
    c+=vec3(.272,.081,.012)*(.55+veins)*max(0.,hot);
    c+=vec3(.434,.182,.062)*lit*(.36+.72*high);
    c+=vec3(.195,.13,.06)*overhead;
    c+=vec3(.12,.039,.006)*smoothstep(.52,.57,veins);
    c+=striation*vec3(1.,.68,.65)*(.42+.56*lit);
    c*=vColor*(.68+.32*vTone);
    float strata=fract((band+fold*.35)*.438);
    float fine=inv(.002,.074,strata)*smoothstep(.28,.62,chips);
    c*=1.-.12*smoothstep(.35,.4,strata)*inv(.86,.96,strata)*chips;
    c+=vec3(.133,.096,.043)*fine;
    c*=1.-.10*inv(.005,.036,fissure)*smoothstep(.38,.68,veins);
    c*=.83+.27*chips+.082*warp;
    c*=1.-shadow*vec3(.49,.41,.17);
    c+=vec3(.041,.038,.113)*shadow;
    c+=vec3(.045,.039,.085)*(1.-lit);
    c*=.64+.36*smoothstep(-14.,6.,p.y);
    vec3 cold=mix(vec3(.06,.06,.15),vec3(.28,.13,.435),c.r);
    cold+=vec3(.16,.396,.66)*overhead*.74;
    cold+=vec3(.044,.069,.131)*high*lit;
    cold+=vec3(.05,.016,.12)*fine+striation*vec3(.48,.46,.81);
    cold*=.68+.37*c.r;
    cold*=1.-.35*shadow;
    c=mix(c,cold,uNight);
    c=haze(c,vPos);
    gl_FragColor=vec4(toLinear(c),1.);
  }`,
});

function makeRoad(start, end) {
  const path = [
    [-14, -1],
    [-13.2, 1.22],
    [-12.74, 1.28],
    [-12.45, 1.19],
    [-12.32, 0.88],
    [-11.83, 0.41],
    [-11.55, 0],
    [0, 0],
    [11.55, 0],
    [11.83, 0.41],
    [12.32, 0.88],
    [12.45, 1.19],
    [12.74, 1.28],
    [13.2, 1.22],
    [14, -1],
  ];
  const xyz = [],
    uv = [],
    index = [];
  for (let s = start; s <= end; s += 2) {
    const row = xyz.length / 3;
    path.forEach(([w, h], i) => {
      xyz.push(roadX(s) + w, roadY(s) + h, -s);
      uv.push(w, s);
      if (s === start || i === 0) return;
      let j = row + i,
        k = j - path.length;
      index.push(k - 1, k, j, j, j - 1, k - 1);
    });
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(xyz, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return new T.Mesh(g, highway);
}

const farm = [
  [351, -1, 37, 36, 0.94],
  [402, 1, 46, 46, 1.26],
  [441, -1, 52, 48, 1.27],
  [457, 1, 28, 32, 1],
  [490, -1, 39, 34, 1],
  [529, -1, 72, 54, 1.2],
  [854, 1, 41, 39, 1.1],
  [911, 1, 29, 42, 1.16],
  [968, 1, 43, 33, 0.8],
  [940, -1, 39, 45, 1.08],
  [1002, -1, 35, 28, 0.77],
];
// Eroded sandstone formed by irregular rings of vertices and overhanging ledges.
function mesa(b, ran, x, z, w, depth, height, detail, base = -19) {
  // Keep the full swept area of a rotor above the near ledges.
  for (const [s, side, span, h, size] of farm) {
    if (
      Math.abs(-z - s) < depth * 1.36 + 7 &&
      Math.abs(x - roadX(s) - side * span) < w * 1.34 + 16.8 * size
    )
      height = Math.min(height, h - 17 * size - 3);
  }
  const sides = detail ? 16 : 9;
  const shape = [],
    tint = 0.74 + ran() * 0.32;
  const flatness = ran() * 0.7 + 0.2;
  const skew = ran() * 0.17 - 0.085;
  for (let i = 0; i < sides; i++) {
    const a = ((i + ran() * 0.36) * Math.PI * 2) / sides;
    const sx = Math.sin(a),
      sz = Math.cos(a);
    const size = 0.9 + ran() * 0.22;
    shape.push([
      Math.sign(sx) * Math.pow(Math.abs(sx), 0.67) * size,
      Math.sign(sz) * Math.pow(Math.abs(sz), 0.67) * size,
      ran() * flatness,
    ]);
  }
  const color = [tint, tint, tint * (1 + ran() * 0.09)];
  let prev;
  function band(h, r, occ) {
    const ring = shape.map(([p, q, jitter]) => {
      const fac = r * (0.93 + ran() * 0.134);
      return [
        x + p * w * fac + skew * h,
        h + (jitter - 0.35) * 0.036 * (height - base) + ran() * 0.49,
        z + q * depth * fac,
      ];
    });
    if (prev) b.join(prev, ring, color, occ);
    prev = ring;
  }
  const top = 0.51 + ran() * 0.29;
  band(base, 1.38, 0.6);
  band(base + (height - base) * 0.29, 1, 0.74);
  const n = detail ? Math.floor(2 + ran() * 3) : 1;
  let w2;
  for (let i = 0; i < n; i++) {
    const t = (i + 1) / n;
    const h = base + (0.29 + t * 0.71) * (height - base);
    w2 = 1 + (top - 1) * t;
    if (detail) band(h - 0.061 * (height - base), w2 * 0.98, 0.9);
    band(h - 0.029 * (height - base), w2 + 0.025, 0.64);
    band(h, w2 + 0.022, 1.19);
    if (i + 1 < n && detail) band(h + 0.006 * (height - base), w2 * 0.94, 1.09);
  }
  band(height + 0.37, w2 * 0.83, 1.15);
  b.fan(prev, color, 1.3);
}
const steel = 0x262339,
  pale = 0x8a6b67;
function signs(b, s, side, num = 3) {
  const ax = roadX(s) + side * 14.47,
    y = roadY(s) + 2.62,
    z = -s;
  const a = -side * 1.09;
  const c = Math.cos(a),
    q = Math.sin(a);
  const v = (x, h, d) => [ax + x * c + q * d, y + h, z - x * q + d * c];
  const width = num * 2.18 + 0.45;
  b.box(ax, y, z, width, 2.61, 0.29, steel, 0, a);
  for (const d of [-1, 1]) {
    const u = v(d * width * 0.376, -1.73, 0);
    b.box(...u, 0.24, 1.54, 0.27, steel, 0, a);
    b.box(...v(0, d * 1.25, 0.152), width, 0.068, 0.055, pale, 0.96, a);
  }
  for (let i = 0; i < num; i++) {
    const mid = (i - (num - 1) * 0.5) * 2.18;
    const p = (x, h) => v(mid - x * side, h, 0.185);
    for (let flip of [-1, 1])
      b.quad(p(-0.92, flip), p(0.08, flip), p(0.97, 0), p(-0.04, 0), 0xffae31, 1.36);
  }
}

function beacon(b, s, side, height) {
  if (s > 552 && s < 719) return;
  const x = roadX(s) + side * 14.2,
    y = roadY(s) - 0.5,
    z = -s;
  const pts = (dx, h) => [x + side * dx, y + h, z];
  b.box(x, y + 1.31, z, 1.44, 4.02, 1.88, steel);
  b.box(x, y + 3.26, z, 1.53, 0.266, 1.93, pale);
  for (let i = 0; i < 4; i++) b.box(x, y + 1.3 + i * 0.27, z + 0.955, 1.08, 0.11, 0.11, 0x121223);
  b.box(x + side * 0.29, y + 2.6, z + 0.988, 0.58, 0.442, 0.12, 0xee4920);
  b.pole(pts(0.1, 1.9), pts(1.45, height), 0.61, 4, steel, 0, 0.41);
  b.pole(pts(-0.49, 2.94), pts(0.96, height), 0.17, 4, 0xfcae3b, 1.65, 0.12);
  b.box(x + side * 1.43, y + height, z, 0.88, 0.29, 1.08, 0xff5322, 1.64);
  b.box(x - side * 0.423, y + 2.52, z + 0.98, 0.192, 1.122, 0.07, 0x78faff, 1.42);
}
// The cables need fractional coverage once they approach a pixel in width.
// Keep them out of the depth-writing solids so a faded wire can't cut the sky.
const cableMat = new T.ShaderMaterial({
  uniforms: U,
  transparent: true,
  side: T.DoubleSide,
  forceSinglePass: true,
  depthWrite: false,
  vertexShader: `
    uniform vec2 uRes;
    varying vec3 vPos;
    varying float coverage;
    void main(){
      vPos=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
      float pixels=.054*uRes.y*projectionMatrix[1][1]/max(gl_Position.w,.1);
      coverage=.7*smoothstep(.55,1.65,pixels);
    }`,
  fragmentShader: common + `
    varying vec3 vPos;
    varying float coverage;
    void main(){
      gl_FragColor=vec4(toLinear(haze(vec3(.105,.095,.17),vPos)),coverage);
    }`,
});
function mast(b, cables, s, side, height) {
  const x = roadX(s) + side * 17,
    y = roadY(s),
    z = -s;
  b.box(x, y + height * 0.41 - 3, z, 1.4, height * 0.82 + 6, 2.25, steel);
  for (let k of [-1, 1]) b.box(x + k * 0.71, y + height * 0.41, z, 0.225, height * 0.87, 2.3, pale);
  b.box(x, y + height * 0.84, z, 2.12, 1, 2.6, 0xb67653);
  b.pole([x, y + height * 0.81, z], [x, y + height * 1.13, z], 0.22, 5, steel, 0, 0.09);
  b.box(x, y + height * 1.13, z, 0.24, 0.33, 0.24, 0xff3920, 2);
  b.box(x, y + height * 0.65, z + 1.14, 0.9, height * 0.26, 0.04, 0xff751e, 1.24);
  for (let j = 0; j < 3; j++)
    b.box(x, y + height * 0.41 + j * 0.6, z + 1.14, 0.99, 0.29, 0.08, 0x7cf9ff, 1.2);
  for (let j of [0, 2]) {
    let last;
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const v = [
        x + side * 42 * t,
        y + height * (1.03 - 0.46 * Math.sin(t * 2.6) - 0.94 * t * t) - 0.62 * j,
        z + 22 * t,
      ];
      if (i) cables.pole(last, v, 0.054, 3, steel);
      last = v;
    }
  }
}
function overpass(b, s) {
  const x = roadX(s),
    y = roadY(s),
    z = -s;
  for (let side of [-1, 1]) {
    const a = x + side * 15.04;
    b.box(a, y - 4, z, 3.5, 34, 5, steel);
    b.pole([a, y + 8, z], [x + side * 7, y + 14, z], 2, 4, pale);
    for (let j = 0; j < 4; j++) b.box(a, y + 4 + j * 1.43, z + 2.51, 3.2, 0.44, 0.08, 0xfe9625, 1.5);
  }
  b.box(x, y + 14.5, z, 116, 3, 6, steel);
  b.box(x, y + 15.9, z, 118, 0.6, 7, pale);
  b.box(x, y + 13.29, z + 3.05, 83, 0.15, 0.2, 0xff8716, 1.5);
  for (let i = -20; i <= 20; i++) {
    b.box(x + i * 2, y + 16.77, z + 2.89, 0.125, 1.36, 0.17, steel);
    b.box(x + i * 2, y + 14.5, z + 3.03, 0.83, 1.57, 0.11, 0x654653);
  }
  b.box(x, y + 17.33, z + 2.89, 82, 0.115, 0.17, steel);
  for (let i = -1; i <= 1; i++) {
    const f = x + i * 4;
    b.box(f, y + 12, z, 3.68, 2, 0.34, steel);
    b.quad(
      [f - 1.42, y + 12.8, z + 0.24],
      [f, y + 12, z + 0.24],
      [f, y + 11.3, z + 0.24],
      [f - 1.42, y + 12.1, z + 0.24],
      0x63faff,
      1.71,
    );
    b.quad(
      [f + 1.42, y + 12.8, z + 0.24],
      [f, y + 12, z + 0.24],
      [f, y + 11.3, z + 0.24],
      [f + 1.42, y + 12.1, z + 0.24],
      0x63faff,
      1.71,
    );
  }
}

// A partial canopy leaves the route ahead readable against the light.
function gallery(b, start, end) {
  const metal = 0x343048,
    shell = 0xb4938b,
    beam = 0x201e38;
  const point = (s, x, h) => [roadX(s) + x, roadY(s) + h, -s];
  for (let s = start; s <= end; s += 14) {
    const outer = s === start || s === end;
    const frame = (x, h) => point(s, x, h);
    const bar = (x0, h0, x1, h1, w, col, k = 0, z = 0, l = 1.7) => {
      const d = Math.hypot(x1 - x0, h1 - h0);
      const dx = ((w * (h0 - h1)) / d) * 0.5,
        dh = ((w * (x1 - x0)) / d) * 0.5;
      function face(f) {
        return [
          [x0 + dx, h0 + dh],
          [x0 - dx, h0 - dh],
          [x1 - dx, h1 - dh],
          [x1 + dx, h1 + dh],
        ].map(([x, h]) => {
          let p = frame(x, h);
          p[2] += f;
          return p;
        });
      }
      b.solid(face(z - l * 0.5), face(z + l * 0.5), col, k);
    };
    bar(-9, 12.7, 9, 12.7, 2, metal);
    bar(-9.5, 13.55, 9.5, 13.55, 0.29, shell, 0, 0, 2.3);
    bar(-6.8, 11.61, 6.8, 11.61, 0.24, beam, 0, 0, 2.32);
    bar(-5.8, 11.45, 5.8, 11.45, 0.082, 0xb7faff, 1.24, 0.06, 1.54);
    for (const dir of [-1, 1]) {
      const part = (a, y, c, h, r, col, k, z, len) => bar(dir * a, y, dir * c, h, r, col, k, z, len);
      part(13.86, -1, 13.86, 8.14, 2.1, metal);
      part(13.76, 7.19, 8.15, 12.92, 2.24, metal);
      part(14.49, 7.95, 8.64, 13.85, 0.36, shell, 0, 0, 2.33);
      part(12.32, 7.61, 8.26, 11.65, 0.52, beam, 0, 0, 2.43);
      part(12, 7.599, 8.267, 11.32, 0.22, 0x22caff, 1.71, 0, 1.73);
      part(12.76, 0.43, 12.76, 7.46, 0.36, beam, 0, 0.14, 2.02);
      part(12.53, 1.39, 12.53, 7.43, 0.11, 0x28cdff, 1.6, 0, 1.17);
      part(12.714, 7.724, 8.48, 12.11, 0.114, 0x89f3ff, 1.34, 0.984, 0.2);
      part(12.94, 1.33, 12.94, 7.517, 0.146, 0x60ecff, 1.41, 0.973, 0.22);
      part(1.4, 12.114, 7.52, 12.114, 0.11, 0xefd8d0, 1.27, 0.865, 0.06);
      for (let i = 0; i < 4; i++)
        part(13.39, 2.51 + 0.88 * i, 14.32, 3.04 + 0.88 * i, 0.34, 0xff7713, 1.35, 0.875, 0.1);
      if (outer) {
        part(14.5, -1, 14.5, 7.16, 1.3, shell, 0, -0.48, 3.57);
        part(1, 12.86, 8.12, 12.86, 0.72, 0xff982c, 1.14, 0.904, 0.19);
        for (let j = 0; j < 4; j++)
          part(4.31 + j * 0.91, 12.45, 4.698 + j * 0.91, 13.235, 0.42, 0x232539, 0, 1.021, 0.058);
      }
      if (s === end) continue;
      const link = (x, h, r, col, k = 0) => {
        const a = point(s, x * dir, h),
          d = point(s + 14, x * dir, h);
        b.pole(a, d, r, 6, col, k);
      };
      link(13.57, 4.4, 0.53, beam);
      link(13.046, 4.635, 0.088, 0xff5c16, 1.44);
      link(9.14, 12.3, 0.58, metal);
      link(8.761, 11.86, 0.12, 0x41ccff, 1.45);
      link(9.69, 11.811, 0.084, 0xffae39, 1.36);
      link(2.33, 13.45, 0.51, beam);
      b.pole(point(s, dir * 14.35, 1), point(s + 14, dir * 14.35, 7.6), 0.67, 5, metal);
    }
  }
}

function blades() {
  const b = new Batch();
  for (let j = 0; j < 3; j++) {
    const angle = (j * 2 * Math.PI) / 3,
      si = Math.sin(angle),
      co = Math.cos(angle);
    const at = (x, y, z) => [co * x - si * y, si * x + co * y, z];
    const strip = (lo, hi, x0, x1, w0, w1, c) => {
      const a = (z) => [at(x0 - w0, lo, z), at(x0 + w0, lo, z), at(x1 + w1, hi, z), at(x1 - w1, hi, z)];
      b.solid(a(-0.103), a(0.103), c);
    };
    strip(0.55, 3, 0, 0.32, 0.3, 0.94, 0xbbb3bb);
    strip(3, 13.6, 0.32, -0.3, 0.94, 0.28, 0xffeadb);
    strip(13.6, 14.5, -0.3, -0.34, 0.28, 0.236, 0xff3f15, 1.06);
    strip(14.5, 16.2, -0.34, -0.46, 0.236, 0.107, 0xfff2de);
  }
  b.pole([0, 0, -0.34], [0, 0, 1.42], 1.31, 9, 0xffeddc, 0, 0.45);
  b.pole([0, 0, 1.41], [0, 0, 1.6], 0.427, 7, 0xff663a, 1.56);
  return b.mesh();
}
function turbine(b, parent, rotors, blade, s, side, span, height, size) {
  const x = roadX(s) + side * span;
  b.pole([x, -12, -s], [x, height, -s], 2.44 * size, 8, 0xf6ded0, 0, 0.826 * size);
  b.pole([x, height, -s - 2.2], [x, height, -s + 1.26], 1.34 * size, 8, 0xe9d5c9);
  b.pole([x, height - 5, -s], [x, height - 4, -s], 1.09 * size, 8, 0xff6014, 1);
  b.box(x, height + 1.34 * size, -s, 0.3, 0.4, 0.3, 0xff3211, 1.73);
  const rotor = blade.clone();
  rotor.scale.setScalar(size);
  rotor.position.set(x, height, -s + 1.5);
  rotor.rotation.y = -0.18 * side;
  parent.add(rotor);
  rotors.push(rotor);
}

// Reserve sign approaches before placing tall props. At a crossing the
// middle board sits 15 m before the piers, facing the approaching racer.
function placeSigns(trim, start, index, bridge) {
  const boards = [];
  for (let j = 0; j < 3; j++) {
    const bendAt = start + j * 40 + 24;
    if ((index + j) % 3 === 1 || index + j === 0 || (bendAt >= 554 && bendAt <= 710)) continue;
    const side = bend(bendAt + 22) > bend(bendAt - 22) ? -1 : 1;
    const s = bridge && j === 1 ? bridge - 15 : bendAt;
    boards.push({ s, side });
    signs(trim, s, side);
  }
  return boards;
}

export class Canyon {
  constructor(scene) {
    const length = 120,
      r = rng(seed + 51);
    this.sections = [];
    const map = new SunMap(),
      blade = blades();
    this.rotors = [];
    for (let i = 0; i < period / length; i++) {
      const start = i * length;
      const group = new T.Group();
      const rock = new Batch(),
        cables = new Batch(),
        trim = new Batch();
      const bridge = i % 3 === 1 && i !== 4 ? start + 61 : null;
      const boards = placeSigns(trim, start, i, bridge);
      group.add(makeRoad(start, start + length));
      for (const side of [-1, 1]) {
        for (let j = 0; j < 6; j++) {
          const s = start + 20 * j + 8;
          if (j % 2 === 1) {
            // Sample even omitted beacons to preserve the seeded canyon.
            const height = (5.9 + r() * 4.4) * (i === 0 && j === 1 ? 0.68 : 1);
            // The inside beacon and the distant arrows share a sightline
            // from the starting grid. Bring that beacon nearer the racer.
            const post = i === 0 && side === 1 && j === 3 ? 53 : s - 3;
            const obscures = boards.some((b) => b.side === side && post > b.s - 28 && post < b.s + 8);
            if (!obscures && (!bridge || Math.abs(post - bridge) > 9)) beacon(trim, post, side, height);
          }
          if (boards.some((b) => b.side === side && Math.abs(s - b.s) < 5)) continue;
          const x = roadX(s) + side * 12.66,
            y = roadY(s),
            z = -s;
          trim.box(x, y + 1.35, z, 1.05, 0.32, 1.26, steel);
          trim.box(x, y + 1.43, z + 0.65, 0.91, 0.16, 0.09, 0xfde8ae, 1.72);
        }
        for (let j = 0; j < 9; j++) {
          const s = start + r() * length;
          const rs = 2 + r() * 6;
          mesa(
            rock,
            r,
            roadX(s) + side * (15 + rs + r() * 4),
            -s,
            rs,
            rs * 0.95,
            roadY(s) + r() * 5 - 1,
            false,
          );
        }
        for (let j = 0; j < 4; j++) {
          const s = start + (j + r() * 0.82) * 30;
          const width = r() * 9 + 7;
          const height =
            (6 + Math.pow(r(), 1.35) * 24) * (side > 0 && s < 124 ? 0.31 : side < 0 && s < 125 ? 1.3 : 1);
          const x = roadX(s) + side * (width + 17 + r() * 9);
          mesa(rock, r, x, -s, width, width * 1.09, height, true);
          if (r() > 0.38)
            mesa(
              rock,
              r,
              x - side * width * 0.6,
              -s + width * 0.9,
              width * 0.36,
              width * 0.46,
              height * (0.52 + r() * 0.54),
              true,
            );
        }
        for (let j = 0; j < 6; j++) {
          const s = start + length * r(),
            w = 12 + r() * 20;
          const x = roadX(s) + side * (w + 31 + r() * 60);
          const h = (r() * 31 + 13) * (side > 0 && s < 191 ? 0.43 : 1);
          mesa(rock, r, x, -s, w * 0.89, w * 1.2, h, false);
          if (r() > 0.34)
            mesa(rock, r, x - side * w, -s + 5, w * 0.35, w * 0.35, h * (0.79 + r() * 0.68), false);
        }
      }
      for (let side of [-1, 1]) {
        const h = 7 + 8 * r();
        if (i !== 5 && (i !== 0 || side < 0)) mast(trim, cables, start + (side > 0 ? 38 : 75), side, h);
      }
      if (cables.xyz.length) group.add(cables.mesh(cableMat));
      for (const entry of farm)
        if (entry[0] >= start && entry[0] < start + length)
          turbine(trim, group, this.rotors, blade, ...entry);
      if (i === 5) gallery(trim, 568, 708);
      if (bridge) overpass(trim, bridge);
      rock.quad(
        [-300, -15, -start],
        [300, -15, -start],
        [300, -15, -start - length],
        [-300, -15, -start - length],
        0xb28382,
        1,
      );
      const fixtures = trim.mesh(),
        cliffs = rock.mesh(rockMat);
      group.add(fixtures, cliffs);
      scene.add(group);
      map.accumulate(fixtures.geometry);
      map.accumulate(cliffs.geometry);
      this.sections.push({ group, start });
    }
    U.uShadow.value = map.texture();
  }
  update(s) {
    for (let i = 0; i < this.rotors.length; i++) {
      this.rotors[i].rotation.z = i * 1.024 + U.uTime.value * (0.37 + (i % 3) * 0.094);
    }
    for (let i = 0; i < this.sections.length; i++) {
      const { group, start } = this.sections[i];
      const shift = period * Math.round((s + 110 - start) / period);
      group.position.z = -shift;
      const z = start + shift - s;
      group.visible = z > -230 && z < 490;
    }
  }
}
