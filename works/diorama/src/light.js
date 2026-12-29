import { T, C, tone, V, PI, sin, abs, clamp, max, min } from './kit.js';

export const params = (obj) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, { value: v }]));
export const globals = params({
  uTime: 0,
  uDay: 1,
  uDusk: 0,
  uNight: 0,
  uGlow: 0,
  uRain: 0,
  uSnow: 0,
  uAzimuth: 0,
  keyDir: V(),
  keyColor: C(0),
  ambient: C(0),
  sunset: C(0),
  uDensity: null,
  uShadow: null,
  uLightMap: null,
  biasMatrix: new T.Matrix4(),
  skyTop: C(0),
  skyMid: C(0),
  skyLow: C(0),
  skyFloor: C(0),
  aspect: 1,
  pxScale: 1,
  screen: new T.Vector2(),
});
export const common = `
uniform float uTime,uDay,uDusk,uNight,uGlow,uRain,uSnow,uAzimuth,aspect,pxScale;
uniform vec2 screen;
uniform vec3 keyDir,keyColor,ambient,sunset,skyTop,skyMid,skyLow,skyFloor;
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
float hash(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float fbm(vec2 p){
  mat2 m=mat2(1.7,1.2,-1.2,1.7);
  return noise(p)*.556+noise(m*p)*.29+noise(m*m*p)*.154;
}
`;

const smooth = (t, a, b) => {
  let k = clamp((t - a) / (b - a));
  return k * k * (3 - 2 * k);
};
// The sun and moon share one shadow frustum. Their colours and the diffuse
// sky term crossfade during civil twilight.
export function setLight({ hour, rain, snow, time, azimuth }) {
  let g = globals,
    elevation = sin(((hour - 6) * PI) / 12);
  let day = smooth(elevation, -0.23, 0.369),
    dusk = 1 - smooth(abs(elevation + 0.047), 0.043, 0.529);
  let night = 1 - smooth(elevation, -0.53, -0.034);
  let glow = 1 - smooth(elevation, -0.185, 0.285);
  let storm = rain + 0.81 * snow;
  g.uTime.value = time;
  g.uDay.value = day;
  g.uDusk.value = dusk;
  g.uNight.value = night;
  g.uGlow.value = clamp(glow + storm * 0.389);
  g.uRain.value = rain;
  g.uSnow.value = snow;
  g.uAzimuth.value = azimuth;
  let east = sin(((hour - 12) * PI) / 12);
  g.keyDir.value
    .set(
      -0.63 * night - (1 - night) * east,
      0.526 + max(0, elevation) * 0.988 + night * 0.49,
      0.461 + day * 0.174 - 0.969 * night
    )
    .normalize();
  g.keyColor.value
    .copy(C(0x98c8ff, 0.886))
    .lerp(C(0xffaa6e, 1.213), dusk)
    .lerp(C(0xffeed2, 1.836), day * (1 - dusk * 0.568))
    .multiplyScalar(1 - 0.74 * storm);
  g.ambient.value
    .copy(C(0x86adff, 0.523))
    .lerp(C(0xffddd7, 0.484), dusk)
    .lerp(C(0xe0efff, 0.704), day)
    .lerp(C(0xbbcfe6, 0.226 + 0.44 * day), storm * 0.667);
  g.sunset.value.copy(C(0xf27739, 1.38 * dusk));
  const sky = (nightColor, duskColor, dayColor, cloudy) => {
    let e = tone(nightColor, duskColor, dusk).lerp(C(dayColor), day * (1 - dusk * 0.763));
    return e.lerp(C(cloudy, 0.209 + 0.791 * day + 0.387 * dusk), storm * 0.881);
  };
  g.skyTop.value.copy(sky(0x101039, 0x272e60, 0x2a65ac, 0x48517b));
  g.skyMid.value.copy(sky(0x263e70, 0x877199, 0x72b7e1, 0x8882a0));
  g.skyLow.value.copy(sky(0x5762ab, 0xff9a75, 0xffebbd, 0xc3b5ba));
  g.skyFloor.value.copy(sky(0x151e46, 0x292a57, 0x6eabcf, 0x536681));
}

// Precompute a continuous field of warm bounce light. One trilinear lookup
// replaces dozens of per-fragment light loops on the detailed geometry.
export function lampField(lights) {
  let nx = 136,
    ny = 80,
    nz = 112,
    data = new Float32Array(nx * ny * nz);
  for (let [p, power, r] of lights) {
    let cx = (p.x + 8.5) * 8 - 0.5,
      cy = (p.y + 1) * 8 - 0.5,
      cz = (p.z + 7) * 8 - 0.5,
      R = 8 * r;
    for (let k = max(0, Math.floor(cz - R)); k <= min(nz - 1, cz + R); k++)
      for (let j = max(0, Math.floor(cy - R)); j <= min(ny - 1, cy + R); j++)
        for (let i = max(0, Math.floor(cx - R)); i <= min(nx - 1, cx + R); i++) {
          let d = Math.hypot(i - cx, j - cy, k - cz) / R;
          if (d < 1) data[i + j * nx + k * nx * ny] += (power * (1 - d) ** 2) / (0.394 + 3 * d * d);
        }
  }
  let bytes = new Uint8Array(data.length);
  for (let i = 0; i < data.length; i++) bytes[i] = Math.round(124 * Math.sqrt(min(4, data[i])));
  let tex = new T.Data3DTexture(bytes, nx, ny, nz);
  tex.format = T.RedFormat;
  tex.type = T.UnsignedByteType;
  tex.minFilter = tex.magFilter = T.LinearFilter;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  globals.uLightMap.value = tex;
}

export function createShadow(renderer, scene, res) {
  const depthTexture = new T.DepthTexture(res, res, T.UnsignedIntType);
  depthTexture.magFilter = depthTexture.minFilter = T.LinearFilter;
  depthTexture.compareFunction = T.LessEqualCompare;
  const target = new T.WebGLRenderTarget(res, res, { depthTexture });
  const cam = new T.OrthographicCamera(-9, 9, 9, -9, 1, 38);
  const depthMat = new T.MeshDepthMaterial({ side: T.DoubleSide });
  globals.uShadow.value = depthTexture;
  let last = V();
  return function shadow(force = false) {
    const dir = globals.keyDir.value;
    if (!force && last.distanceTo(dir) < 0.002) return;
    last.copy(dir);
    cam.position.copy(dir).multiplyScalar(20);
    cam.position.y += 2;
    cam.lookAt(0, 2, 0);
    cam.updateMatrixWorld();
    globals.biasMatrix.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    scene.overrideMaterial = depthMat;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, cam);
    scene.overrideMaterial = null;
  };
}

export const shadowCode = `
uniform highp sampler2DShadow uShadow;
uniform mat4 biasMatrix;
float shade(vec3 w,vec3 n){
  vec3 coord=(biasMatrix*vec4(w+n*.015+keyDir*.009,1.)).xyz*.5+.5;
  vec2 dir=vec2(.00079,.000223);
  float s=texture(uShadow,coord);
  for(int i=0;i<10;i++){
    s+=texture(uShadow,coord+vec3(dir,0.));
    dir=mat2(-.817,.746,-.746,-.817)*dir;
  }
  return s*.090909;
}
`;
export function solidMaterial() {
  return new T.ShaderMaterial({
    uniforms: globals,
    side: T.DoubleSide,
    vertexShader:
      common +
      `
      attribute vec3 paint;
      attribute vec4 surface;
      varying vec3 vPaint,vN,vWorld;
      varying vec4 vProps;
      void main(){
        vec3 world=(modelMatrix*vec4(position,1.)).xyz;
        float f=uTime*1.773+world.x*.98+world.z*.756;
        float wind=(sin(f)+.365*cos(2.94*f))*(1.+2.*uRain+.57*uSnow);
        if(surface.x<=1.)world.xz+=surface.y*vec2(wind,.391*sin(f*1.76));
        vWorld=world;vN=mat3(modelMatrix)*normal;vPaint=paint;vProps=surface;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }
    `,
    fragmentShader:
      common +
      shadowCode +
      `
      uniform highp sampler3D uLightMap;
      uniform highp sampler3D uDensity;
      float volumeOcclusion(vec3 p,vec3 n){
        vec3 dim=vec3(15.,9.,13.);
        vec3 base=p+vec3(7.5,.5,6.5);
        float nearD=textureLod(uDensity,(base+n*.166)/dim,0.).r;
        float farD=textureLod(uDensity,(base+n*.349)/dim,2.65).r;
        float density=max(0.,nearD-.061)+max(0.,farD-.024)*1.045;
        return .302+.698*exp(-2.462*density);
      }
      varying vec3 vPaint,vN,vWorld;
      varying vec4 vProps;
      void main(){
        vec3 N=normalize(vN),V=normalize(cameraPosition-vWorld);
        if(!gl_FrontFacing) N*=-1.;
        float light=sq(texture(uLightMap,(vWorld+vec3(8.5,1.,7.))/vec3(17.,10.,14.)).r*2.056);
        float lit=max(dot(N,keyDir),0.);
        float shadow=shade(vWorld,N);
        float facing=sat(dot(N,V)),rim=pow(1.-facing,3.6);
        float detail=1.-.79*smoothstep(.82,1.,vProps.z);
        rim*=detail;
        float grain=noise((vWorld.xz+vec2(.359,.95)*vWorld.y)*35.);
        vec3 base=vPaint*(.95+grain*.085);
        float up=sat(N.y*.78+.406);
        float space=volumeOcclusion(vWorld,N);
        float exposure=vProps.x>1. ? 0. : vProps.w;
        float snow=smoothstep(.28,.675,N.y+(noise(vWorld.xz*5.874+vWorld.y)-.5)*.153)*uSnow*exposure;
        snow*=.76+.24*smoothstep(.28,.88,space);
        base=mix(base,vec3(.81,.898,1.03),snow);
        float wet=uRain*up;
        float ao=mix(.527,1.,smoothstep(0.,.465,vWorld.y));
        ao*=space;
        vec3 bounce=mix(vec3(.32,.224,.296),vec3(.59,.781,1.19),up);
        vec3 fill=bounce*ambient*ao + vec3(.014,.017,.046);
        vec3 key=keyColor*shadow*(.024+.976*lit);
        vec3 back=mix(vec3(1.,.604,.289),vec3(.239,.689,1.),uNight)*max(dot(N,normalize(vec3(.74,.593,-.72))),0.)*(.152+.23*uDusk+.184*uNight)*ao;
        vec3 lamps=vec3(1.,.29,.057)*light*(.046+.98*uGlow);
        vec3 col=base*(key+fill+back+lamps*mix(.379,1.,space))*(1.-wet*.26);
        col*=mix(.604,1.,space);
        col+=rim*space*(back+key*.316)*.597;
        vec3 halfV=normalize(keyDir+V);
        float rough=mix(vProps.z,.238,wet);
        float f=pow(max(0.,dot(halfV,N)),mix(111.,12.,rough));
        col+=keyColor*f*shadow*(.029+.066*(1.-rough)+.32*wet)*smoothstep(0.,.12,lit)*detail;
        col+=rim*(.073+.29*wet)*(skyMid+keyColor*.157+lamps*.39);
        col+=lamps*.056+mix(skyMid,skyLow,.443)*wet*(.112+.41*rim);
        if(uRain>.01){
          vec3 refl=reflect(-V,N);
          vec3 environment=mix(skyFloor,skyLow,smoothstep(-.09,.13,refl.y));
          float glaze=.018+.22*rim+.28*smoothstep(.455,.92,dot(refl,normalize(vec3(.72,.31,-.49))));
          col+=environment*glaze*space*uRain*(.951+grain*.29);
        }
        if(vProps.x>1.){
          // Sky reflected in blue glass gives way to a warm room at twilight.
          vec2 uv=vProps.yw;
          float slash=abs(uv.x-.52*uv.y+.21);
          float sheen=1.-smoothstep(.025,.094,slash);
          float height=sat(.5+uv.y);
          vec3 reflected=mix(vec3(.016,.054,.093),skyMid*.61,height)*(.81+.32*lit);
          reflected+=skyLow*(.075+.14*sheen+.34*rim)*(.5+.5*shadow);
          float curtain=smoothstep(.29,.49,abs(uv.x)+.22*uv.y);
          float lightFalloff=mix(1.,1.09-.68*curtain-.34*uv.y,1.-step(3.,vProps.x));
          float warm=smoothstep(.01,.49,uGlow);
          col=mix(reflected,col,warm)+vPaint*vec3(1.73,.77,.47)*vProps.x*uGlow*lightFalloff;
        }else if(vProps.x>0.)col+=vPaint*(.045+1.047*uGlow)*vProps.x*vec3(1.72,.794,.492);
        gl_FragColor=vec4(max(col,vec3(0.)),1.);
      }`,
  });
}
