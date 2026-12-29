// The racer is built from bevelled cross-sections, with separate inset panels,
// canopy, stabilizers, engine nacelles, running lamps and exhaust optics.
import * as T from '../vendor/three.module.min.js';
import { Batch, deckLight, solidVertex, patch } from './mesh.js';
import { U, common } from './graphics.js';
import { sunGLSL } from './sun.js';

const ivory = 0xfff4df,
  white = 0xf5f5ee,
  red = 0xff3914,
  red2 = 0xf84b16,
  red3 = 0xb81517;
const gold = 0xffb310,
  navy = 0x151c30,
  rubber = 0x111121,
  carbon = 0x26263a,
  steel = 0x55566a,
  silver = 0xb5b4bf;
const glass = 0x0e2448;
const mat = new T.ShaderMaterial({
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
    vec3 eye=normalize(cameraPosition-vPos);
    vec3 l=normalize(vec3(-.69,.79,-.42));
    float diff=max(0.,dot(n,l));
    float top=smoothstep(-.3,1.,n.y);
    float side=smoothstep(-.2,1.,-n.x);
    float fres=pow(1.-sat(dot(eye,n)),3.);
    vec3 refl=reflect(-eye,n);
    vec3 skylight=mix(vec3(.94,.46,.32),vec3(.18,.26,.48),smoothstep(.06,.66,refl.y));
    skylight=mix(vec3(.13,.11,.18),skylight,smoothstep(-.15,.06,refl.y));
    float gleam=pow(max(dot(l,refl),0.),64.);
    float strip=inv(.01,.085,abs(refl.y-.14))*inv(.52,.99,abs(refl.x));
    vec3 lighting=vec3(.26,.31,.445)+vec3(.58,.43,.29)*diff+vec3(.20,.21,.25)*top;
    vec3 c=vColor*lighting;
    c+=skylight*(.14+.29*fres)+vec3(1.,.67,.38)*gleam*.73;
    c+=vec3(.94,.38,.11)*side*.078;
    c+=vec3(.16,.25,.38)*top*.10;
    float x=abs(vLocal.x),h=vLocal.y,z=vLocal.z;
    // Contact around the cockpit seal, nacelle joints and the recessed tail.
    float well=exp(-sq((x-1.06)*3.3))*smoothstep(-3.,.4,z)*inv(.19,.65,h);
    float recess=inv(-.31,.35,h)*inv(.65,1.15,x)*smoothstep(.8,2.26,z);
    float aero=exp(-sq((x-2.15)*5.))*smoothstep(.1,1.25,z);
    float seal=inv(.7,.86,x)*inv(.29,.62,h)*smoothstep(-2.65,-1.35,z)*inv(.4,1.64,z);
    c*=1.-.49*well-.18*recess-.19*aero-.31*seal;
    float panel=inv(.001,.011,abs(z-1.393+x*.171))*smoothstep(1.15,1.51,x);
    panel+=inv(.003,.014,abs(z+1.397-x*.226))*smoothstep(.73,1.2,x);
    panel+=inv(.003,.014,abs(z-2.24))*smoothstep(1.13,1.5,x)*inv(1.94,2.23,x);
    c*=1.-panel*.48;
    // Cool reflected light skims the sides just above the rail. Let the
    // clear coat pick up a warmer, narrower line on the upper bevels.
    float rail=inv(.0,.105,abs(refl.y+.115))*smoothstep(.31,.94,abs(refl.x));
    c+=vec3(.06,.42,.72)*rail*(.34+.55*fres);
    c+=vec3(.95,.52,.25)*strip*(.10+.32*fres);
    c+=vec3(.59,.29,.087)*pow(sat(dot(refl,SUN)),52.);
    c+=pow(sat(dot(refl,normalize(vec3(.03,.7,-.93)))),22.)*vec3(1.,.58,.34)*.24;
    c+=fres*top*vec3(.27,.12,.08);
    c+=vec3(.05,.65,1.)*smoothstep(.95,2.8,vLocal.z)*inv(-.5,.01,vLocal.y)*.32;
    if(vTone<-.5){
      c=vec3(.013,.048,.132)+skylight*(.14+fres*.42);
      float reflection=smoothstep(.2,.52,refl.y);
      c+=reflection*vec3(.046,.26,.36)*(.45+.45*noise(vec2(refl.x*3.,refl.y*19.)));
      c+=vec3(.78,.39,.22)*inv(.01,.11,abs(refl.y-.18));
      c+=vec3(.36,.21,.13)*pow(sat(dot(refl,normalize(vec3(-.18,.23,-1.)))),18.);
      c*=.73+.27*smoothstep(.22,.86,h);
      c+=vec3(.9,.74,.65)*strip*.7+gleam*vec3(1.2,.87,.69);
      c+=vec3(.2,.5,.75)*pow(1.-abs(n.y),3.)*.64;
      c+=vec3(.0,.36,.75)*.13*sin(refl.x*4.);
      // The curved tint rises from the canopy sill to the reflected sky.
      float tint=smoothstep(.49,1.06,h-.08*z);
      c+=mix(vec3(.035,.26,.45),vec3(.22,.16,.51),uNight)*tint;
      float horizon=h-.74-.081*z-.05*x;
      c+=vec3(.31,.68,1.)*exp(-abs(horizon)*64.)*smoothstep(.38,.76,x);
      float skyband=refl.y-.42+.15*refl.x;
      c+=vec3(.067,.49,.78)*exp(-abs(skyband)*7.);
      c+=vec3(.34,.81,1.)*exp(-abs(skyband+.156)*93.);
      c+=vec3(.52,.21,.095)*pow(sat(dot(refl,normalize(vec3(-.6,.65,.47)))),26.);
    }
    c*=1.-sunShadow(vPos)*vec3(.24,.18,.04)*(1.-uNight);
    c=mix(c,c*vec3(.62,.696,.92)+vec3(.064,.118,.231)*fres,uNight);
    // Roll the highlight down each panel as it passes under a light arch.
    float s=mod(-vPos.z,1440.);
    float bay=mod(s-568.+7.+refl.z*2.3,14.)-7.;
    float under=smoothstep(559.,568.,s)*inv(708.,717.,s);
    c+=vec3(.24,.66,.86)*under*(.055+.32*exp(-bay*bay*.29))*(.23+fres+top*.48);
    c+=vec3(.01,.29,.45)*uPickup*(.27+fres)*smoothstep(.14,.72,top);
    if(vTone>.5) c=vColor*vTone;
    c+=uHit*vec3(.7,.12,.03);
    gl_FragColor=vec4(toLinear(c),1.);
  }`,
});

function model() {
  const b = new Batch();
  // A station is [z, centre x, centre y, half width, half height, bevel].
  function station([z, x, y, w, h, k = 0.28]) {
    const a = w * (1 - k),
      t = h * (1 - k * 1.33);
    return [
      [x - a, y + h, z],
      [x + a, y + h, z],
      [x + w, y + t, z],
      [x + w, y - t, z],
      [x + a, y - h, z],
      [x - a, y - h, z],
      [x - w, y - t, z],
      [x - w, y + t, z],
    ];
  }
  function loft(sections, col, tone = 0) {
    let prev;
    for (let i = 0; i < sections.length; i++) {
      const face = station(sections[i]);
      if (!prev) b.fan(face, col, tone);
      else b.join(prev, face, col, tone);
      prev = face;
    }
    b.fan(prev, col, tone);
  }
  function deck(points, h, col, tone = 0) {
    b.solid(
      points,
      points.map(([x, y, z]) => [x, y - h, z]),
      col,
      tone,
    );
  }
  function plate(points, t, col, tone = 0) {
    b.solid(
      points,
      points.map(([x, y, z]) => [x + t, y, z]),
      col,
      tone,
    );
  }
  // Carbon keel and ceramic fairing.
  loft(
    [
      [-4.42, 0, -0.22, 0.17, 0.072],
      [-2.5, 0, -0.13, 0.74, 0.32],
      [0.46, 0, -0.05, 1.25, 0.55],
      [1.92, 0, -0.07, 1.07, 0.5],
      [2.54, 0, -0.03, 0.78, 0.34],
    ],
    navy,
  );
  loft(
    [
      [-4.55, 0, -0.17, 0.19, 0.108],
      [-3.7, 0, -0.035, 0.47, 0.16],
      [-1.55, 0, 0.135, 0.94, 0.39],
      [0.36, 0, 0.24, 1.18, 0.5],
      [1.67, 0, 0.15, 1.02, 0.43],
      [2.24, 0, 0.18, 0.74, 0.28],
    ],
    ivory,
  );
  loft(
    [
      [-4.58, 0, -0.18, 0.096, 0.12],
      [-3.7, 0, 0, 0.15, 0.145],
      [-1.6, 0, 0.157, 0.28, 0.387],
      [0.38, 0, 0.27, 0.36, 0.501],
      [1.67, 0, 0.195, 0.28, 0.42],
      [2.26, 0, 0.21, 0.21, 0.28],
    ],
    red,
  );
  loft(
    [
      [-2.77, 0, 0.258, 0.25, 0.057],
      [-1.32, 0, 0.507, 0.76, 0.31],
      [-0.22, 0, 0.62, 0.83, 0.49],
      [0.53, 0, 0.72, 0.78, 0.435],
      [1.23, 0, 0.6, 0.57, 0.237],
      [1.62, 0, 0.45, 0.52, 0.21],
    ],
    carbon,
  );
  loft(
    [
      [-2.58, 0, 0.323, 0.21, 0.052, 0.42],
      [-1.4, 0, 0.559, 0.672, 0.272, 0.45],
      [-0.22, 0, 0.733, 0.771, 0.427, 0.48],
      [0.58, 0, 0.77, 0.715, 0.449, 0.49],
      [1.19, 0, 0.683, 0.48, 0.192, 0.4],
    ],
    glass,
    -1,
  );
  // A structural roll hoop behind the canopy.
  loft(
    [
      [0.45, 0, 0.77, 0.765, 0.457, 0.47],
      [0.6, 0, 0.77, 0.761, 0.469, 0.47],
      [1.12, 0, 0.676, 0.615, 0.31, 0.4],
      [1.62, 0, 0.576, 0.49, 0.18],
    ],
    ivory,
  );
  loft(
    [
      [0.48, 0, 0.835, 0.106, 0.413, 0.18],
      [0.64, 0, 0.815, 0.12, 0.419],
      [1.65, 0, 0.628, 0.107, 0.166],
      [2.27, 0, 0.402, 0.087, 0.112],
    ],
    red,
  );
  // Rear diffuser and lamp cluster.
  loft(
    [
      [1.88, 0, 0.046, 0.83, 0.489],
      [2.495, 0, 0.114, 0.765, 0.403],
      [2.71, 0, 0.09, 0.705, 0.32],
    ],
    rubber,
  );
  loft(
    [
      [2.7, 0, 0.14, 0.66, 0.204],
      [2.735, 0, 0.14, 0.657, 0.202],
    ],
    steel,
  );
  loft(
    [
      [2.735, 0, 0.14, 0.601, 0.156],
      [2.754, 0, 0.14, 0.59, 0.145],
    ],
    rubber,
  );
  for (let i = -4; i <= 4; i++) b.box(i * 0.115, 0.103, 2.759, 0.038, 0.204, 0.022, carbon);
  b.box(0, 0.279, 2.777, 1.12, 0.046, 0.035, 0xff1b06, 2.35);
  for (let i = -3; i <= 3; i++) b.box(i * 0.163, -0.294, 2.53, 0.047, 0.226, 0.447, carbon);
  for (let i = 0; i < 4; i++) {
    const z = 1.19 + i * 0.217;
    b.box(0, 0.98 - 0.114 * i, z, 0.83, 0.072, 0.157, navy);
    b.box(0, 0.995 - 0.114 * i, z + 0.079, 0.78, 0.022, 0.018, steel);
  }
  for (const sign of [-1, 1]) {
    const p = (x, y, z) => [sign * x, y, z];
    const box = (x, y, z, w, h, l, color, tone) => b.box(sign * x, y, z, w, h, l, color, tone);
    const pod = (sections, col, tone) =>
      loft(
        sections.map((row) => [row[0], row[1] * sign, ...row.slice(2)]),
        col,
        tone,
      );
    deck(
      [
        p(0.54, 0.05, -2.71),
        p(1.69, 0, -1.44),
        p(2.89, 0.05, 1.72),
        p(1.4, 0.05, 2.41),
        p(0.67, 0.05, 1.58),
      ],
      0.33,
      navy,
    );
    // Wing spars, two diagonal fins per side.
    deck(
      [
        p(0.92, 0.005, -1.86),
        p(1.69, 0.085, -1.5),
        p(3.28, 0.274, 2.33),
        p(2.66, 0.233, 2.71),
        p(0.61, 0.006, 0.99),
      ],
      0.17,
      red3,
    );
    deck(
      [p(1.05, 0.093, -1.43), p(1.64, 0.135, -1.47), p(3.21, 0.33, 2.36), p(2.43, 0.26, 2.28)],
      0.136,
      ivory,
    );
    deck(
      [p(1.14, -0.04, -2.58), p(1.71, -0.17, -2.02), p(2.19, -0.14, -0.18), p(0.62, -0.12, -0.56)],
      0.116,
      carbon,
    );
    // Engine metal, mount and runner.
    pod(
      [
        [-2.55, 1.14, -0.22, 0.154, 0.12],
        [-0.83, 1.42, -0.11, 0.422, 0.34],
        [1.57, 1.664, -0.04, 0.6, 0.52],
        [2.52, 1.66, -0.03, 0.562, 0.48],
        [2.93, 1.66, -0.048, 0.526, 0.42],
      ],
      carbon,
    );
    pod(
      [
        [-2.96, 1.11, -0.118, 0.104, 0.074],
        [-1.6, 1.303, -0.1, 0.344, 0.274],
        [-0.48, 1.426, 0.023, 0.463, 0.419],
        [1.56, 1.648, 0.037, 0.625, 0.56],
        [2.44, 1.66, 0.053, 0.589, 0.475],
      ],
      ivory,
    );
    pod(
      [
        [-3.08, 1.09, -0.102, 0.072, 0.08],
        [-1.64, 1.263, -0.018, 0.205, 0.212],
        [-0.4, 1.414, 0.16, 0.288, 0.34],
        [1.75, 1.595, 0.166, 0.379, 0.5],
        [2.44, 1.64, 0.164, 0.363, 0.403],
      ],
      red,
    );
    pod(
      [
        [0.01, 1.64, 0.391, 0.067, 0.06],
        [1.55, 1.88, 0.508, 0.096, 0.127],
        [2.42, 1.915, 0.434, 0.12, 0.109],
      ],
      gold,
    );
    pod(
      [
        [2.45, 1.66, 0.034, 0.566, 0.46],
        [2.584, 1.66, 0.03, 0.598, 0.462],
        [2.68, 1.66, 0.016, 0.56, 0.422],
      ],
      rubber,
    );
    // Intakes, vents and striping.
    for (let i = 0; i < 5; i++) {
      const t = i * 0.125;
      deck(
        [
          p(1.204 + t * 0.13, 0.537 + t * 0.095, -0.08 + t),
          p(1.588 + t * 0.13, 0.537 + t * 0.095, 0.01 + t),
          p(1.59 + t * 0.13, 0.552 + t * 0.095, 0.07 + t),
          p(1.21 + t * 0.13, 0.552 + t * 0.095, -0.02 + t),
        ],
        0.047,
        carbon,
      );
    }
    for (let j = 0; j < 2; j++) {
      const z = 1.69 + j * 0.266,
        h = 0.681 - j * 0.032;
      deck(
        [
          p(1.282, h, z),
          p(1.93, h, z - 0.145),
          p(1.93, h - 0.019, z + 0.037),
          p(1.28, h - 0.019, z + 0.18),
        ],
        0.05,
        j ? white : navy,
      );
    }
    pod(
      [
        [-1.36, 0.907, 0.287, 0.14, 0.123],
        [0.53, 0.972, 0.489, 0.168, 0.169],
        [1.65, 1.11, 0.415, 0.155, 0.151],
      ],
      navy,
    );
    // Warm navigation bars, gasket, panel latches and small aft vanes.
    b.pole(p(0.32, 0.411, -2.42), p(0.72, 0.674, -1.18), 0.022, 5, gold);
    b.pole(p(0.72, 0.674, -1.18), p(0.77, 0.872, 0.42), 0.019, 5, silver);
    b.pole(p(0.19, 0.422, -2.36), p(0.463, 0.814, -1.32), 0.025, 5, navy);
    b.pole(p(0.463, 0.814, -1.32), p(0.465, 1.155, 0.246), 0.023, 5, navy);
    b.pole(p(0.465, 1.155, 0.246), p(0.702, 0.946, 0.52), 0.023, 5, navy);
    deck(
      [p(0.54, 0.856, 0.68), p(0.76, 0.773, 0.72), p(0.806, 0.568, 1.55), p(0.495, 0.694, 1.72)],
      0.073,
      red,
    );
    for (let k = 0; k < 5; k++) {
      const y = 0.787 - k * 0.029,
        z = 0.774 + k * 0.137;
      deck(
        [
          p(0.594, y, z),
          p(0.735, y - 0.019, z),
          p(0.739, y - 0.028, z + 0.063),
          p(0.6, y - 0.013, z + 0.063),
        ],
        0.042,
        rubber,
      );
    }
    b.pole(p(0.85, 0.377, -1.76), p(1.126, 0.628, 1.4), 0.038, 5, 0xff7315, 1.3);
    // Outer blade and swept stabilizer with contrast tip.
    deck(
      [p(1.76, 0.077, -0.72), p(2.29, 0.174, -0.25), p(3.26, 0.412, 2.53), p(2.48, 0.346, 2.21)],
      0.185,
      red2,
    );
    deck(
      [p(2.052, 0.235, 0.62), p(2.418, 0.293, 0.32), p(3.194, 0.464, 2.39), p(2.47, 0.414, 2.098)],
      0.081,
      ivory,
    );
    const fin = (z, y) => p(2.14 + 0.335 * (y - 0.22) + 0.17 * (z - 0.22), y, z);
    const blade = (pts, col, k = 0, offset = 0) =>
      plate(
        pts.map(([z, y]) => {
          const f = fin(z, y);
          f[0] += offset * sign;
          return f;
        }),
        (offset > 0.155 || offset < 0 ? 0.012 : 0.074) * sign,
        col,
        k,
      );
    blade(
      [
        [-0.38, 0.16],
        [1.32, 1.21],
        [2.92, 1.44],
        [2.455, 0.21],
        [1.55, 0.09],
      ],
      navy,
    );
    blade(
      [
        [-0.196, 0.203],
        [1.44, 1.19],
        [2.8, 1.34],
        [2.48, 0.407],
        [1.41, 0.228],
      ],
      ivory,
      0,
      0.078,
    );
    blade(
      [
        [0.48, 0.617],
        [1.338, 1.204],
        [2.91, 1.44],
        [2.808, 1.151],
        [1.61, 1.024],
      ],
      red,
      0,
      0.083,
    );
    blade(
      [
        [2.6, 0.58],
        [2.8, 1.143],
        [2.93, 1.159],
        [2.724, 0.564],
      ],
      gold,
      0,
      0.119,
    );
    blade(
      [
        [-0.2, 0.143],
        [0.36, 0.392],
        [2.56, 0.402],
        [2.512, 0.297],
      ],
      carbon,
      0,
      0.132,
    );
    blade(
      [
        [0.32, 0.476],
        [0.59, 0.62],
        [1.02, 0.546],
        [0.94, 0.45],
      ],
      red,
      0,
      0.171,
    );
    for (let j = 0; j < 3; j++) {
      let z = 1.16 - j * 0.114;
      blade(
        [
          [z, 0.774 - j * 0.052],
          [z + 0.057, 0.802 - j * 0.052],
          [z - 0.034, 0.53 - j * 0.01],
          [z - 0.103, 0.522 - j * 0.01],
        ],
        navy,
        0,
        0.164,
      );
    }
    blade(
      [
        [1.043, 0.488],
        [1.11, 0.66],
        [2.57, 0.77],
        [2.504, 0.61],
      ],
      red,
      0,
      -0.076,
    );
    blade(
      [
        [0.51, 0.588],
        [1.341, 1.19],
        [2.91, 1.41],
        [2.88, 1.298],
        [1.367, 1.099],
      ],
      red2,
      0,
      -0.066,
    );
    for (let i = 0; i < 3; i++) {
      const z = 1.21 + i * 0.19;
      blade(
        [
          [z, 0.35],
          [z + 0.06, 0.35],
          [z + 0.206, 0.559],
          [z + 0.14, 0.559],
        ],
        gold,
        0,
        -0.105,
      );
    }
    blade(
      [
        [1.268, 0.718],
        [1.397, 0.879],
        [2.68, 1.017],
        [2.6, 0.857],
      ],
      ivory,
      0,
      -0.076,
    );
    // Stencilled 07 on each exposed outer panel.
    const digit = (a, h, c, d, dy = 0.069) => {
      blade(
        [
          [a, h],
          [c, d],
          [c - 0.017, d - dy],
          [a - 0.017, h - dy],
        ],
        navy,
        0,
        0.16,
      );
    };
    digit(1.371, 0.93, 1.766, 0.977);
    digit(1.28, 0.521, 1.656, 0.568);
    blade(
      [
        [1.37, 0.93],
        [1.46, 0.943],
        [1.36, 0.507],
        [1.268, 0.457],
      ],
      navy,
      0,
      0.16,
    );
    blade(
      [
        [1.68, 0.935],
        [1.77, 0.965],
        [1.655, 0.502],
        [1.56, 0.492],
      ],
      navy,
      0,
      0.16,
    );
    digit(1.867, 0.989, 2.283, 1.039, 0.091);
    blade(
      [
        [2.19, 0.971],
        [2.265, 0.95],
        [1.966, 0.532],
        [1.853, 0.517],
      ],
      navy,
      0,
      0.16,
    );
    // Knife-edge rear wing, tip light, exposed hydraulic ram.
    deck(
      [p(1.99, 0.174, 1.53), p(2.57, 0.24, 1.67), p(3.26, 0.387, 2.622), p(2.295, 0.243, 2.55)],
      0.145,
      navy,
    );
    deck(
      [p(2.13, 0.17, 1.765), p(3.088, 0.374, 2.46), p(3.182, 0.367, 2.558), p(2.13, 0.182, 2.378)],
      0.104,
      red,
    );
    b.pole(p(2.361, 0.147, 2.588), p(3.141, 0.299, 2.642), 0.046, 5, 0xff3014, 2.21);
    b.pole(p(0.55, -0.12, 2.22), p(1.466, -0.25, 2.75), 0.142, 7, silver);
    b.pole(p(0.83, 0.19, 2.24), p(1.27, 0.164, 2.64), 0.108, 6, rubber);
    for (let k = 0; k < 3; k++) {
      box(0.839, 0.147 + k * 0.081, 2.417, 0.214, 0.034, 0.144, 0xff8c22, 1.5);
      box(0.839, 0.147 + k * 0.081, 2.463, 0.212, 0.034, 0.068, 0xff5114, 1.51);
    }
    b.pole(p(2.042, 0.175, 2.762), p(2.231, 0.103, 2.338), 0.039, 5, steel);
    // Layered hexagonal exhausts.
    const jet = (z, w, h, k = 0.31) => [z, 1.66, -0.032, w, h, k];
    pod([jet(2.63, 0.501, 0.39), jet(2.833, 0.582, 0.449), jet(2.963, 0.569, 0.44)], steel);
    pod([jet(2.828, 0.592, 0.467), jet(2.89, 0.591, 0.453)], silver);
    pod([jet(2.959, 0.542, 0.42), jet(3.052, 0.515, 0.38)], rubber);
    pod([jet(3.052, 0.464, 0.322), jet(3.065, 0.452, 0.307)], 0x007fff, 2.14);
    pod([jet(3.065, 0.38, 0.255), jet(3.081, 0.358, 0.244)], 0x35dfff, 2.25);
    pod([jet(3.081, 0.314, 0.197), jet(3.087, 0.261, 0.154)], 0xdbffff, 2.7);
    for (let j of [-1, 1]) {
      box(1.657 + j * 0.466, 0.412, 2.782, 0.092, 0.07, 0.14, 0xff5224, 2.14);
      box(1.657 + j * 0.47, -0.45, 2.797, 0.121, 0.065, 0.15, carbon);
    }
  }
  return b.mesh(mat);
}

const trailVert = `
  varying vec2 vUv;
  void main(){
    vUv=uv;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`;
const streamFrag =
  common +
  `
  varying vec2 vUv;
  void main(){
    float z=1.-vUv.y;
    float w=(vUv.x*2.-1.)/(1.-.56*z);
    w+=.041*sin(31.*z-uTime*24.)*z;
    float fall=pow(1.-z,1.49);
    float swirl=noise(vec2(w*12.,z*3.-uTime*13.));
    vec3 c=mix(vec3(.006,.206,1.26),vec3(.045,.73,1.8),uBoost);
    float core=exp(-w*w*32.)*pow(1.-z,3.45);
    float edge=exp(-abs(abs(w)-.392)*35.);
    float a=exp(-w*w*6.9)*(.14+swirl*.72);
    float shock=pow(.5+.5*cos(34.*sqrt(z+.013)-uTime*9.),4.);
    c=c*(1.13*a+.88*edge)*fall+vec3(.09,.58,1.7)*core*2.43;
    c+=vec3(.076,.55,1.2)*shock*exp(-w*w*12.)*fall;
    gl_FragColor=vec4(c,1.);
  }`;

// Enclose metre-long slices of the mesh separately. A single box would
// considerably overestimate the nose width in three-quarter views.
function profile(geometry) {
  const positions = geometry.getAttribute('position');
  const p = new T.Vector3(), slices = new Map(), points = [];
  for (let i = 0; i < positions.count; i++) {
    p.fromBufferAttribute(positions, i);
    const z = Math.floor(p.z);
    if (!slices.has(z)) slices.set(z, new T.Box3());
    slices.get(z).expandByPoint(p);
  }
  for (const { min, max } of slices.values()) {
    for (const x of [min.x, max.x])
      for (const y of [min.y, max.y])
        for (const z of [min.z, max.z]) points.push(new T.Vector3(x, y, z));
  }
  return points;
}

// Ease in over the last half metre without letting the bounds lag a reversal.
function easeLimit(m) {
  return m <= -0.5 ? 0 : m >= 0.5 ? m : 0.5 * (m + 0.5) ** 2;
}

export class Racer {
  constructor(scene) {
    this.root = new T.Group();
    this.body = model();
    this.profile = profile(this.body.geometry);
    this.toView = new T.Matrix4();
    this.root.add(this.body);
    scene.add(this.root);
    this.shadow = patch(8.1, 11.3, 0x030521, 0.982, false, 1.32);
    scene.add(this.shadow);
    this.pools = [];
    this.trails = [];
    this.flares = [];
    const geo = new T.PlaneGeometry(1.65, 1, 1, 1);
    geo.translate(0, -0.5, 0);
    geo.rotateX(-Math.PI / 2);
    const plume = new T.ShaderMaterial({
      vertexShader: trailVert,
      fragmentShader: streamFrag,
      uniforms: U,
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
      forceSinglePass: true,
    });
    const lamp = patch(2.54, 2.54, 0x138fff, .88, true, 4.2);
    const m2 = patch(5.3, 0.24, 0x28acff, 0.6, true, 3);
    for (let side of [-1, 1]) {
      const pool = deckLight(4.1, 10.8, 0x007bff, 0.53, 2.8);
      scene.add(pool);
      this.pools.push(pool);
      const engine = new T.Group();
      engine.position.set(side * 1.66, -0.032, 3.083);
      this.root.add(engine);
      const trail = new T.Mesh(geo, plume);
      const trailY = new T.Mesh(geo, plume);
      trailY.rotation.z = Math.PI * 0.5;
      trailY.scale.x = 0.49;
      trail.renderOrder = trailY.renderOrder = 6;
      const flare = new T.Group();
      for (let l of [lamp, m2]) {
        const m = l.clone();
        m.rotation.x = 0;
        m.renderOrder = 7;
        flare.add(m);
      }
      flare.position.z = 0.108;
      engine.add(trail, trailY, flare);
      this.flares.push(flare);
      this.trails.push(trail, trailY);
    }
    this.local = new T.Quaternion();
    this.temp = new T.Vector3();
  }
  keepInFrame(camera) {
    this.root.updateMatrix();
    camera.updateMatrixWorld();
    this.toView.multiplyMatrices(camera.matrixWorldInverse, this.root.matrix);
    // Plane constraints at each point's depth, leaving 5% at the edges.
    // Only pull back for a wide silhouette or a low wing in a steep bank.
    const spread = 0.9 / camera.projectionMatrix.elements[0];
    const rise = spread / camera.aspect;
    let right = -Infinity, left = -Infinity, bottom = -Infinity;
    for (const p of this.profile) {
      const { x, y, z } = this.temp.copy(p).applyMatrix4(this.toView);
      right = Math.max(right, x + z * spread);
      left = Math.max(left, -x + z * spread);
      bottom = Math.max(bottom, -y + z * rise);
    }
    const room = Math.max(easeLimit((left + right) * 0.5), easeLimit(bottom) * camera.aspect);
    camera.translateZ(room / spread);
    camera.translateX(easeLimit(right - room) - easeLimit(left - room));
  }
  update(camera, x, y, z, pitch, yaw, roll, ground, grade, boost, time, title) {
    this.root.scale.setScalar(0.93 + 0.07 * title);
    this.root.position.set(x, y, z);
    this.root.rotation.set(pitch, yaw, roll, 'YXZ');
    this.shadow.position.set(x - 0.406, ground + 0.074, z + 0.5);
    this.shadow.rotation.set(-Math.PI * 0.5 + grade, yaw, 0, 'YXZ');
    this.local.copy(this.root.quaternion).invert().multiply(camera.quaternion);
    this.flares.forEach((f) => {
      f.quaternion.copy(this.local);
      f.scale.setScalar(1.01 + boost * 0.51 + 0.08 * Math.sin(time * 62));
    });
    for (let trail of this.trails)
      trail.scale.z = 7.1 + boost * 5.2 - title * 2.08 + Math.sin(time * 45) * 0.28;
    for (let i = 0; i < 2; i++) {
      const m = this.pools[i];
      this.temp.set((2 * i - 1) * 1.66, 0, 4.39).applyAxisAngle(T.Object3D.DEFAULT_UP, yaw);
      m.position.set(x + this.temp.x, ground + 0.093 - grade * this.temp.z, z + this.temp.z);
      m.rotation.copy(this.shadow.rotation);
      m.material.uniforms.opacity.value = 0.34 + boost * 0.46 + 0.034 * Math.sin(time * 31);
    }
  }
}
