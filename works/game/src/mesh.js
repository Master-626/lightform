// A small flat-shaded mesh builder. Opaque parts of a model share one draw.
import * as T from '../vendor/three.module.min.js';
import { U, common } from './graphics.js';

const cache = new Map();
export function rgb(hex) {
  if (typeof hex !== 'number') return hex;
  if (!cache.has(hex))
    cache.set(hex, [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255]);
  return cache.get(hex);
}
const V = (a) => new T.Vector3(...a);
export class Batch {
  constructor() {
    this.xyz = [];
    this.colors = [];
    this.tones = [];
  }
  tri(a, b, c, color, k = 0) {
    const col = rgb(color);
    this.xyz.push(...a, ...b, ...c);
    this.colors.push(...col, ...col, ...col);
    this.tones.push(k, k, k);
  }
  quad(a, b, c, d, color, k = 0) {
    this.tri(a, b, c, color, k);
    this.tri(a, c, d, color, k);
  }
  join(a, b, color, k = 0) {
    for (let i = 0; i < a.length; i++) {
      let j = (i + 1) % a.length;
      this.quad(a[i], a[j], b[j], b[i], color, k);
    }
  }
  fan(vertices, col, k = 0) {
    for (let i = 1; i < vertices.length - 1; i++)
      this.tri(vertices[0], vertices[i], vertices[i + 1], col, k);
  }
  solid(a, b, color, k = 0) {
    this.fan(a, color, k);
    this.join(a, b, color, k);
    this.fan(b, color, k);
  }
  box(x, y, z, w, h, l, color, k = 0, rot = 0) {
    const s = Math.sin(rot),
      c = Math.cos(rot);
    const face = (sign) =>
      [
        [-w, -l],
        [w, -l],
        [w, l],
        [-w, l],
      ].map(([p, q]) => [x + (c * p + s * q) * 0.5, y + sign * h * 0.5, z + (c * q - s * p) * 0.5]);
    this.solid(face(-1), face(1), color, k);
  }
  pole(a, b, r, sides, col, k = 0, rEnd = r) {
    const n = V(b).sub(V(a)).normalize();
    const u = n
      .clone()
      .cross(Math.abs(n.y) > 0.97 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0))
      .normalize();
    const v = n.clone().cross(u);
    const ring = (center, size) =>
      Array.from({ length: sides }, (_, i) => {
        const t = ((i + 0.5) * 2 * Math.PI) / sides;
        return V(center)
          .addScaledVector(u, Math.cos(t) * size)
          .addScaledVector(v, Math.sin(t) * size)
          .toArray();
      });
    this.solid(ring(a, r), ring(b, rEnd), col, k);
  }
  geom() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.xyz, 3));
    g.setAttribute('paint', new T.Float32BufferAttribute(this.colors, 3));
    g.setAttribute('tone', new T.Float32BufferAttribute(this.tones, 1));
    g.computeBoundingSphere();
    return g;
  }
  mesh(material = solidMat) {
    return new T.Mesh(this.geom(), material);
  }
}

export const solidVertex = `
attribute vec3 paint; attribute float tone;
varying vec3 vColor,vPos,vLocal;varying float vTone;
void main(){
  vColor=paint;vTone=tone;vLocal=position;
  vec4 p=vec4(position,1.);
  #ifdef USE_INSTANCING
    p=instanceMatrix*p;
  #endif
  p=modelMatrix*p;
  vPos=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;
}`;
export const solidMat = new T.ShaderMaterial({
  uniforms: U,
  side: T.DoubleSide,
  vertexShader: solidVertex,
  fragmentShader:
    common +
    `
  varying vec3 vColor,vPos,vLocal;varying float vTone;
  void main(){
    vec3 n=normalize(cross(dFdx(vPos),dFdy(vPos)));
    vec3 view=normalize(cameraPosition-vPos);
    float l=max(0.,dot(n,normalize(vec3(-.64,.65,-.55))));
    float top=max(n.y,0.);
    float rim=1.-sat(dot(n,view));
    vec3 c=vColor*(vec3(.44,.42,.61)+vec3(.74,.5,.34)*l+vec3(.21,.25,.31)*top);
    c+=vec3(.18,.10,.12)*top+vec3(.14,.15,.22)*pow(rim,3.);
    c=mix(c,c*vec3(.39,.48,.68)+vec3(.02,.012,.046),uNight);
    if(vTone>.5)c=vColor*vTone;
    c=haze(c,vPos);
    gl_FragColor=vec4(toLinear(c),1.);
  }`,
});

// Textured light pools and contact shadows. Alpha masks are evaluated in UV space.
export function patch(w, h, color, amount = 1, add = true, soft = 1) {
  const mat = new T.ShaderMaterial({
    uniforms: {
      color: { value: new T.Vector3(...rgb(color)) },
      opacity: { value: amount },
      soft: { value: soft },
    },
    vertexShader: `varying vec2 vUv;
      void main(){vUv=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 vUv;
      uniform vec3 color;uniform float opacity,soft;
      void main(){float a=pow(max(0.,1.-dot(vUv,vUv)),soft);
        gl_FragColor=vec4(color*color,opacity*a);}`,
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
    blending: add ? T.AdditiveBlending : T.NormalBlending,
    forceSinglePass: true,
  });
  const m = new T.Mesh(new T.PlaneGeometry(w, h), mat);
  m.rotation.x = -Math.PI / 2;
  m.renderOrder = add ? 3 : 1;
  return m;
}

// Light on the brushed deck has a diffuse footprint and a narrower streak
// extending towards the viewer. Both fit on the original ground quad.
export function deckLight(w, h, color, amount, soft) {
  const m = patch(w, h, color, amount, true, soft);
  const mat = m.material;
  mat.uniforms.uNoise = U.uNoise;
  mat.vertexShader = `
    varying vec2 vUv;
    varying vec3 world;
    varying float skew;
    void main(){
      vUv=uv*2.-1.;
      world=(modelMatrix*vec4(position,1.)).xyz;
      vec2 eye=cameraPosition.xz-modelMatrix[3].xz;
      vec3 right=normalize(modelMatrix[0].xyz);
      vec3 back=-normalize(modelMatrix[1].xyz);
      skew=clamp(dot(eye,right.xz)/max(3.,dot(eye,back.xz)),-.55,.55);
      gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
    }`;
  mat.fragmentShader = `
    varying vec2 vUv;
    varying vec3 world;
    varying float skew;
    uniform vec3 color;
    uniform float opacity,soft;
    uniform sampler2D uNoise;
    void main(){
      float pool=pow(max(0.,1.-dot(vUv,vUv)),soft);
      vec2 grooves=texture2D(uNoise,world.xz*vec2(.062,.003)).rg;
      float x=vUv.x+vUv.y*skew+.063*(grooves.x-.5);
      float glint=exp(-x*x*24.)+.66*exp(-x*x*150.);
      float streak=glint*max(0.,1.-abs(vUv.y+.27)*1.38)*(1.-smoothstep(.7,1.,abs(vUv.x)));
      float facet=smoothstep(.28,.73,grooves.y);
      float a=pool*.74+streak*(.49+facet*.57);
      gl_FragColor=vec4(color*color*(1.+.24*facet*streak),opacity*a);
    }`;
  return m;
}
