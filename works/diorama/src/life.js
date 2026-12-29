import { T, Batch, PI, sin, cos, rand, reseed, cream, brass, navy } from './kit.js';
import { common, globals, params } from './light.js';
import { flameAt } from './architecture.js';

function spriteBatch(scene, count, init, vs, fs, extra = {}, additive = false) {
  const base = new T.PlaneGeometry(1, 1),
    geo = new T.InstancedBufferGeometry();
  geo.index = base.index;
  geo.setAttribute('position', base.attributes.position);
  geo.setAttribute('uv', base.attributes.uv);
  let values = [];
  for (let i = 0; i < count; i++) values.push(...init(i));
  geo.setAttribute('seed', new T.InstancedBufferAttribute(new Float32Array(values), 4));
  geo.instanceCount = count;
  let mat = new T.ShaderMaterial({
    uniforms: { ...globals, ...params(extra) },
    depthWrite: false,
    transparent: true,
    side: T.DoubleSide,
    blending: additive ? T.AdditiveBlending : T.NormalBlending,
    vertexShader:
      common +
      `
      attribute vec4 seed;
      varying vec2 vUv;
      varying float strength;
      void main(){vUv=uv;strength=1.;` +
      vs +
      `}`,
    fragmentShader:
      common +
      `
      varying vec2 vUv;
      varying float strength;
      void main(){` +
      fs +
      `}`,
  });
  let mesh = new T.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.layers.set(1);
  mesh.renderOrder = 3;
  scene.add(mesh);
  return mesh;
}

function funnelSmoke(scene, origins) {
  const n = 16;
  spriteBatch(
    scene,
    n * origins.length,
    (i) => [...origins[Math.floor(i / n)].toArray(), ((i % n) + rand(0.09, 0.91)) / n],
    `
    float age=fract(seed.w+uTime*.148+seed.x*.34);
    vec3 p=seed.xyz;
    float phase=seed.x+age*4.85+uTime*.731;
    p.x+=age*(.8+uRain*.918)-sin(phase)*age*.223;
    p.z+=age*(.28+cos(phase)*.124);
    p.y+=age*1.424;
    float diameter=.193+age*.678;
    strength=(1.-age)*(.231+uNight*.063)*(.9+.178*sin(phase));
    vec4 view=viewMatrix*vec4(p,1.);
    view.xy+=position.xy*diameter;
    gl_Position=projectionMatrix*view;
  `,
    `
    float d=length(vUv-.5);
    vec3 smoke=mix(vec3(.671,.568,.539),vec3(.397,.402,.538),uNight)+vec3(.443)*uDay;
    float alpha=strength*(1.-smoothstep(.147,.489,d));
    gl_FragColor=vec4(smoke,alpha);
  `
  );
}
function beaconLight(scene) {
  // A camera-facing longitudinal slice with falloff across the beam. The
  // projected length and width depend on its direction relative to the eye.
  let rays = spriteBatch(
    scene,
    1,
    () => [...flameAt, 0],
    `
    float angle=3.74159+uTime*.227;
    vec3 axis=normalize(vec3(cos(angle),.026,sin(angle)));
    vec3 eye=normalize(cameraPosition-seed.xyz);
    vec3 across=cross(eye,axis);
    strength=smoothstep(.09,.67,length(across))*(.684+.313*uRain);
    float t=uv.x;
    vec3 vert=seed.xyz+axis*(.44+9.22*t)+across/max(length(across),.001)*position.y*(.467+2.043*t);
    gl_Position=projectionMatrix*viewMatrix*vec4(vert,1.);
  `,
    `
    float fade=sq(1.-vUv.x);
    float band=1.-smoothstep(.24,.501,abs(vUv.y-.5));
    float mist=.842+.234*noise(vUv*vec2(17.,3.)+uTime*.266);
    gl_FragColor=vec4(1.,.599,.226,strength*band*fade*mist*uGlow*.524);
  `,
    {},
    true
  );
  rays.renderOrder = 4;
  spriteBatch(
    scene,
    1,
    () => [...flameAt, 0],
    `
    vec4 view=viewMatrix*vec4(seed.xyz,1.);
    view.z+=.625;
    view.xy+=position.xy*2.32;
    gl_Position=projectionMatrix*view;
  `,
    `
    float d=length(vUv-.5);
    float glow=pow(1.-smoothstep(.01,.474,d),3.);
    gl_FragColor=vec4(1.,.635,.277,.427*glow*uGlow);
  `,
    {},
    true
  );
}

// Each field keeps its own fixed velocity, size and drift for its entire
// lifetime. Weather changes only affect the opacity of the two fields.
function weatherField(scene, flakes) {
  const particles = spriteBatch(
    scene,
    2450,
    () => [rand(-10, 10), rand(0, 1), rand(-9, 9), rand()],
    `
    const float snow=${flakes ? '1.' : '0.'};
    float fall=mix(11.3,1.016,snow);
    float age=fract(seed.y+uTime*fall*(.739+seed.w*.434)/12.);
    float height=10.881-age*12.;
    vec3 p=vec3(seed.x+age*mix(2.643,4.687,snow),height,seed.z);
    p.x+=snow*(sin(age*7.62+seed.z)*.698+sin(uTime+seed.x)*.419);
    p.z+=sin(uTime*1.147+seed.y*3.)*snow*.442;
    vec4 view=viewMatrix*vec4(p,1.);
    float scale=.59+seed.w*.787;
    float r=max(.036,6./screen.y)*scale;
    view.xy+=mix(vec2(position.x*.033-position.y*.05,position.y*.246)*scale,position.xy*r*1.72,snow);
    strength=smoothstep(-1.,.442,p.y)*(1.-smoothstep(6.1,10.,abs(p.x)))*mix(uRain*.176,uSnow*.944,snow);
    strength*=smoothstep(0.,.061,age)*(1.-smoothstep(.916,.984,age));
    gl_Position=projectionMatrix*view;
  `,
    `
    float distance=length(vUv-.5);
    float alpha=(1.-smoothstep(.129,.489,distance))*strength;
    gl_FragColor=vec4(${flakes ? 'vec3(.915,1.,1.176)' : 'vec3(.541,.659,.955)'},alpha);
  `
  );
  particles.renderOrder = 6;
  return particles;
}
function wing(b) {
  // Two surfaces share a curved leading edge. Dark outer flight feathers.
  const strips = [
    [0, 0.041, -0.059, 0.068],
    [0.125, 0.125, -0.075, 0.042],
    [0.243, 0.128, -0.052, 0.045],
    [0.326, 0.086, -0.004, 0.067],
    [0.406, 0.019, 0.081, 0.085],
  ];
  for (let i = 0; i < strips.length - 1; i++) {
    let [x, y, a, z] = strips[i],
      [u, v, c, w] = strips[i + 1];
    b.quad([x, y, a], [x, y, z], [u, v, w], [u, v, c], i === 3 ? navy : 0xfff5d3);
    b.quad([x, y, a], [u, v, c], [u, v - 0.015, c], [x, y - 0.015, a], cream);
  }
}
function gulls(scene, material) {
  let b = new Batch();
  b.exposure = 0;
  b.ball(0, 0, 0, 0.057, 0.062, 0.148, 0xfffae0, 8);
  b.ball(0, 0.042, -0.127, 0.047, 0.052, 0.051, 0xfffae0, 7);
  b.beam([0, 0.031, -0.136], [0, 0.031, -0.214], 0.022, brass, 5, 0.004);
  b.tri([-0.058, 0.017, 0.183], [0.058, 0.017, 0.183], [0, 0, 0.035], cream);
  for (let k of [-1, 1]) b.ball(k * 0.043, 0.054, -0.142, 0.008, 0.008, 0.008, navy, 0);
  let bird = b.build(material);
  let a = new Batch();
  a.exposure = 0;
  wing(a);
  const feather = a.build(material);
  const flock = [
    [-5.744, 5.12, 0.239, 0.946, 1.1],
    [-6.723, 4.601, -0.015, 0.846, 0.7],
    [-6.012, 3.69, -1.13, 0.702, 1.4],
    [3.67, 4.641, -2.726, 0.733, -1.5],
    [4.841, 4.389, -2.436, 0.97, -1.9],
  ].map(([x, y, z, s, yaw], i) => {
    let body = bird.clone(),
      wings = [feather.clone(), feather.clone()];
    wings[1].scale.x = -1;
    body.add(...wings);
    body.scale.setScalar(s);
    body.traverse((mesh) => mesh.layers.set(2));
    scene.add(body);
    return (t) => {
      let a = t * 0.171 * (yaw > 0 ? 1 : -1);
      let dx = x * cos(a) + z * sin(a),
        dz = z * cos(a) - x * sin(a);
      body.position.set(dx, y + 0.213 * sin(t * 0.865 + i), dz);
      body.rotation.set(
        0.107 * cos(t * 0.817 + i),
        Math.atan2(-dz, dx) + (yaw > 0 ? 0 : PI),
        0.21 * sin(i + t * 0.733),
        'YXZ'
      );
      let flap = 0.503 * sin(t * 5.67 + i * 2.72) * (0.664 + 0.336 * sin(t * 1.159 + i));
      wings[0].rotation.z = flap;
      wings[1].rotation.z = -flap;
    };
  });
  return (time) => flock.forEach((move) => move(time));
}

export function life(scene, material, smoke) {
  reseed(83913);
  funnelSmoke(scene, smoke);
  beaconLight(scene);
  const drops = weatherField(scene, false),
    flakes = weatherField(scene, true),
    birds = gulls(scene, material);
  return (state) => {
    drops.visible = state.rain > 0;
    flakes.visible = state.snow > 0;
    birds(state.time);
  };
}
