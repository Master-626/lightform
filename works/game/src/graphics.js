// Shared uniforms, HDR rendering, and a small bloom pyramid.
import * as T from '../vendor/three.module.min.js';

export const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
export const mix = (a, b, t) => a + (b - a) * t;
export function smooth(x) {
  x = clamp(x);
  return x * x * (3 - 2 * x);
}
export const damp = (a, b, k, dt) => mix(a, b, 1 - Math.exp(-k * dt));
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (Math.imul(1664525, a) + 1013904223) >>> 0;
    return a / 4294967296;
  };
}
export const params = new URLSearchParams(location.search);
export const seed = Number(params.get('seed') || 340) | 0;
const requestedQuality = params.get('quality');
export const quality = ['low', 'high'].includes(requestedQuality) ? requestedQuality : 'auto';
export const U = {
  uTime: { value: 0 },
  uDist: { value: 0 },
  uBoost: { value: 0 },
  uSpeed: { value: 0 },
  uHit: { value: 0 },
  uPickup: { value: 0 },
  uRes: { value: new T.Vector2() },
  uNoise: { value: null },
  uShadow: { value: null },
  uNight: { value: 0 },
  uDark: { value: 0 },
};
{
  const data = new Uint8Array(256 * 256 * 4),
    r = rng(seed);
  for (let i = 0; i < data.length; i++) data[i] = r() * 256;
  const t = new T.DataTexture(data, 256, 256);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipMapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  U.uNoise.value = t;
}
export const common = /* glsl */ `
uniform float uTime,uDist,uBoost,uSpeed,uHit,uPickup,uNight,uDark;
uniform vec2 uRes;
uniform sampler2D uNoise;

float sq(float x){return x*x;}
float sat(float x){return clamp(x,0.,1.);}
float inv(float a, float b, float x){return 1.-smoothstep(a,b,x);}
// Unfiltered samples from our seeded texture, including at panel seams.
float rand(vec2 co){return texelFetch(uNoise,ivec2(mod(floor(co),256.)),0).g;}
float noise(vec2 p){return texture2D(uNoise,(p+.5)/256.).x;}
float fbm(vec2 p){return .56*noise(p)+.264*noise(p*2.16)+.122*noise(p*4.67)+.054*noise(p*10.3);}
// The hand-picked ramp stops are sRGB. Decode before HDR compositing.
vec3 toLinear(vec3 c){
  c=max(c,vec3(0.));
  return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));
}
const vec3 SUN=vec3(.266,.073,-.9611);
vec3 haze(vec3 c, vec3 p){
  vec3 ray=p-cameraPosition;
  float d=length(ray);
  float glow=pow(max(0., dot(ray/d,SUN)),10.);
  float dusty=inv(-4.,22.,p.y);
  vec3 mist=mix(vec3(.56,.39,.59),vec3(1.,.56,.39),glow);
  mist=mix(mist,vec3(1.,.70,.51),dusty*.41);
  mist=mix(mist,mix(vec3(.13,.158,.415),vec3(.562,.241,.614),glow),uNight);
  float fog=1.-exp(-max(0.,d-15.)*(.0033+dusty*.0019));
  fog=mix(fog,1.,smoothstep(275.,476.,d));
  vec3 v=mix(c,mist,fog);
  return v+mix(vec3(.46,.185,.065),vec3(.18,.084,.28),uNight)*pow(glow,15.)*sat(d*.009);
}
`;
const vertex = `varying vec2 vUv;
void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const down = `
uniform sampler2D source;
uniform vec2 pixel;
uniform float threshold;
varying vec2 vUv;
void main() {
  vec2 uv=vUv;
  vec2 p=pixel*.865;
  vec3 col=texture2D(source,uv).rgb*4.;
  col+=texture2D(source,uv+p).rgb+texture2D(source,uv-p).rgb;
  col+=texture2D(source,uv+vec2(p.x,-p.y)).rgb+texture2D(source,uv+vec2(-p.x,p.y)).rgb;
  col*=.125;
  float w=max(col.r,max(col.b,col.g));
  col*=mix(1.,smoothstep(.47,1.44,w),threshold);
  gl_FragColor=vec4(col,1.);
}`;
const up = `
uniform sampler2D source,detail;
uniform vec2 pixel, sunUV;
uniform float scatter;
varying vec2 vUv;
void main(){
  vec2 u=vUv, p=pixel;
  vec3 c=texture2D(source,u+vec2(-p.x,0)).rgb+texture2D(source,u+vec2(p.x,0)).rgb
        +texture2D(source,u+vec2(0,p.y)).rgb+texture2D(source,u+vec2(0,-p.y)).rgb;
  c+=2.*(texture2D(source,u+p*.5).rgb+texture2D(source,u-p*.5).rgb+
         texture2D(source,u-.5*vec2(p.x,-p.y)).rgb+texture2D(source,u+.5*vec2(p.x,-p.y)).rgb);
  c=c*(.72/12.)+texture2D(detail,u).rgb;
  // Integrate the visible part of the solar disc along the light ray.
  // Sampling the quarter-size bloom image lets rock and bridge silhouettes
  // break the shafts without another render target or full-size pass.
  if(scatter>0.){
    vec2 ray=u-sunUV;
    float d=length(ray*vec2(pixel.y/pixel.x,1.));
    if(d<.51){
      vec2 dir=ray/max(.02,d);
      float light=0.;
      for(int i=0;i<8;i++){
        vec2 tap=sunUV+dir*(.016+.006*float(i));
        light+=smoothstep(.59,3.8,texture2D(detail,tap).r);
      }
      float fade=1.-smoothstep(.01,.51,d);
      c+=vec3(1.,.465,.146)*scatter*light*fade*fade;
    }
  }
  gl_FragColor=vec4(c,1.);
}`;
const composite =
  common +
  /* glsl */ `
varying vec2 vUv;
uniform sampler2D source,bloom;
uniform float glowGain;
float luma(vec3 c){return dot(c,vec3(.25,.6,.15));}
vec3 resolveAA(vec2 uv,vec2 px){
  vec3 c=texture2D(source,uv).rgb;
  vec3 n=texture2D(source,uv+vec2(0.,px.y)).rgb;
  vec3 s=texture2D(source,uv-vec2(0.,px.y)).rgb;
  vec3 e=texture2D(source,uv+vec2(px.x,0.)).rgb;
  vec3 w=texture2D(source,uv-vec2(px.x,0.)).rgb;
  float l=luma(c), a=luma(n),b=luma(s),d=luma(e),f=luma(w);
  float lo=min(l,min(min(a,b),min(d,f))),hi=max(l,max(max(a,b),max(d,f)));
  if (hi-lo < max(.045,hi*.22))return c;
  vec2 tangent=vec2(b-a,d-f);
  tangent=tangent/(.0005+max(abs(tangent.x),abs(tangent.y)));
  vec2 stepv=tangent*px*.51;
  vec3 o=(texture2D(source,uv-stepv).rgb+texture2D(source,uv+stepv).rgb)*.5;
  return mix(o,(n+s+e+w)*.25,.18);
}
// A shoulder in linear light keeps the hot cores of lamps and the sky in gamut.
vec3 film(vec3 c){
  c=max(vec3(0.),c*1.04);
  vec3 hi=max(c-.67,vec3(0.));
  c=min(c,vec3(.67))+.34*hi/(hi+.34);
  return mix(12.92*c,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
}
void main(){
  vec2 uv=vUv, px=1./uRes;
  vec2 d=uv-.5;
  float r2=dot(d,d);
  vec3 c=resolveAA(uv,px);
  float grain=rand(gl_FragCoord.xy+floor(uTime*24.)*vec2(43.,29.));
  if(uBoost+uHit>.01 && r2>.042){
    // Taper the shutter, varying the sample phase per pixel so that
    // narrow highlights form a continuous trail instead of repeated edges.
    vec2 delta=d*r2*(.061*uBoost+.091*uHit);
    vec3 trail=vec3(0.);
    for(int i=0;i<6;i++){
      float t=(float(i)+.15+.7*grain)/6.;
      trail+=texture2D(source,uv-delta*t).rgb*(1.54-1.08*t);
    }
    c=mix(c,trail/6.,.8*smoothstep(.042,.43,r2));
  }
  c+=texture2D(bloom,uv).rgb*glowGain;
  c*=1.-smoothstep(.06,.59,r2)*.46;
  c=film(c);
  c=c*1.066-.046;
  c=mix(vec3(luma(c)),c,1.055);
  c=vec3(.015,.015,.036)+c*vec3(1.,1.,.987);
  float edge=smoothstep(.09,.5,r2);
  c+=uBoost*edge*vec3(-.05,.09,.19);
  c+=uPickup*vec3(.02,.24,.30)*(.12+edge);
  c=mix(c,vec3(1.,.085,.02),uHit*edge*.8)+uHit*vec3(.43,.2,.08);
  c*=(1.-.25*uDark);
  c+=(grain-.5)*.012;
  gl_FragColor=vec4(c,1.);
}`;

export class Display {
  static create(canvas) {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      powerPreference: 'high-performance',
    });
    return gl ? new Display(canvas, gl) : null;
  }
  constructor(canvas, gl) {
    const r = (this.renderer = new T.WebGLRenderer({
      canvas,
      context: gl,
      alpha: false,
      antialias: false,
    }));
    this.scene = new T.Scene();
    // Keep enough depth precision for the illuminated faces on distant signs.
    this.camera = new T.PerspectiveCamera(56, 1, 0.95, 850);
    this.camera.rotation.order = 'YXZ';
    this.type = r.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType;
    const target = (depth = false) =>
      new T.WebGLRenderTarget(2, 2, { type: this.type, depthBuffer: depth, stencilBuffer: false });
    this.buffer = target(true);
    const levels = quality === 'low' ? 3 : 5;
    this.smalls = Array.from({ length: levels }, () => target());
    this.large = Array.from({ length: levels - 1 }, () => target());
    const effect = (shader) =>
      new T.ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: shader,
        depthWrite: false,
        depthTest: false,
        uniforms: {
          ...U,
          source: { value: null },
          detail: { value: null },
          bloom: { value: null },
          threshold: { value: 0 },
          pixel: { value: new T.Vector2() },
          glowGain: { value: this.type === T.HalfFloatType ? 0.17 : 0.37 },
        },
      });
    this.reduce = effect(down);
    this.grow = effect(up);
    this.sunDirection = new T.Vector3();
    this.grow.uniforms.sunUV = { value: new T.Vector2() };
    this.grow.uniforms.scatter = { value: 0 };
    this.final = effect(composite);
    this.flat = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new T.Mesh(new T.PlaneGeometry(2, 2), this.final);
    this.quad.frustumCulled = false;
    this.scale = 1;
    this.resize();
  }
  setScale(scale) {
    if (this.scale === scale) return;
    this.scale = scale;
    this.resize();
  }
  releaseTargets() {
    // Detach the old context's disposal listeners before Three rebuilds its
    // caches. The first draw after restoration allocates fresh attachments.
    this.buffer.dispose();
    for (const t of this.smalls) t.dispose();
    for (const t of this.large) t.dispose();
  }
  resize() {
    const w = Math.max(1, window.innerWidth),
      h = Math.max(1, window.innerHeight);
    const limit = quality === 'high' ? 8300000 : quality === 'low' ? 830000 : 2400000;
    const ratio =
      Math.min(
        quality === 'high' ? Math.max(devicePixelRatio, 1.45) : devicePixelRatio,
        2,
        Math.sqrt(limit / (w * h)),
      ) * this.scale;
    const W = Math.max(1, Math.round(w * ratio)),
      H = Math.max(1, Math.round(h * ratio));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(W, H, false);
    U.uRes.value.set(W, H);
    this.buffer.setSize(W, H);
    this.smalls.forEach((t, i) => {
      t.setSize(Math.max(1, W >> (i + 1)), Math.max(1, H >> (i + 1)));
      this.large[i]?.setSize(t.width, t.height);
    });
  }
  pass(mat, src, dst) {
    this.quad.material = mat;
    mat.uniforms.source.value = src.texture;
    mat.uniforms.pixel.value.set(1 / src.width, 1 / src.height);
    this.renderer.setRenderTarget(dst);
    this.renderer.render(this.quad, this.flat);
  }
  draw() {
    const r = this.renderer;
    r.setRenderTarget(this.buffer);
    r.render(this.scene, this.camera);
    const sun = this.sunDirection.set(0.266, 0.073, -0.9611)
      .transformDirection(this.camera.matrixWorldInverse).applyMatrix4(this.camera.projectionMatrix);
    this.grow.uniforms.sunUV.value.set(0.5 + sun.x * 0.5, 0.5 + sun.y * 0.5);
    let src = this.buffer;
    for (const t of this.smalls) {
      this.reduce.uniforms.threshold.value = +(src === this.buffer);
      this.pass(this.reduce, src, t);
      src = t;
    }
    for (let i = this.large.length - 1; i >= 0; i--) {
      this.grow.uniforms.scatter.value =
        i === 1 && this.type === T.HalfFloatType && quality !== 'low' ? 0.126 * (1 - U.uNight.value) : 0;
      this.grow.uniforms.detail.value = this.smalls[i].texture;
      this.pass(this.grow, src, this.large[i]);
      src = this.large[i];
    }
    this.final.uniforms.bloom.value = src.texture;
    this.pass(this.final, this.buffer, null);
  }
}

export function sky(scene) {
  const shader = new T.ShaderMaterial({
    depthWrite: false,
    depthTest: true,
    uniforms: U,
    vertexShader: `
    varying vec3 direction;
    void main(){
      vec2 p=position.xy;
      direction=vec3(p.x/projectionMatrix[0][0],p.y/projectionMatrix[1][1],-1.)*mat3(viewMatrix);
      gl_Position=vec4(p,1.,1.);
    }`,
    fragmentShader:
      common +
      /* glsl */ `
    varying vec3 direction;
    vec3 world(vec3 c,vec3 d){
      // Project a tilted gas giant and its elliptical ring plane.
      vec3 centre=normalize(vec3(.521,.135,-1.));
      vec3 x=normalize(cross(centre,vec3(0,1,0)));
      vec3 y=cross(x,centre);
      vec2 p=vec2(dot(d,x),dot(d,y))/.157;
      p=mat2(.971,.239,-.239,.971)*p;
      float r=length(p);
      if (r>4.3) return c;
      float h=sqrt(max(0.,1.-r*r));
      vec3 n=vec3(p,h);
      float lit=max(.0,dot(n,normalize(vec3(-.86,.25,.06))));
      // Sheared cloud belts wrap over the limb. A vortex distorts both
      // frequencies around the same eye, just above the ring plane.
      float lat=p.y*.956+h*.281;
      vec2 storm=(vec2(p.x,lat)-vec2(.134,.664))*vec2(3.7,8.7);
      float radius=length(storm);
      float spin=3.6*exp(-radius*radius);
      vec2 swirl=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*storm;
      lat+=(swirl.y-storm.y)*.095;
      float eddies=fbm(vec2(p.x*10.,lat*25.));
      lat+=.039*(eddies-.5)+.012*sin(17.*p.x+lat*28.);
      float band=fbm(vec2(3.4*p.x,lat*31.+noise(p*4.)*.65));
      float detail=noise(vec2(p.x*4.,lat*113.));
      float whorl=sin(lat*24.+band*.7);
      float stripe=.44*band+.19*detail+.154*whorl-.04;
      stripe+=.23*exp(-sq(3.8*(radius-.69)))-.19*exp(-radius*radius*4.);
      vec3 a=mix(vec3(.71,.21,.32),vec3(1.1,.65,.29),stripe+.26);
      vec3 pc=mix(vec3(.21,.19,.41),a,.24+.82*pow(lit,.65));
      pc=mix(pc,vec3(1.19,.74,.45),pow(lit,2.)*.77);
      pc+=vec3(.43,.32,.37)*pow(1.-h,4.);
      vec3 dark=mix(vec3(.048,.069,.276),vec3(.43,.23,.66),stripe*1.45+lit*.35);
      dark=mix(dark,vec3(.2,.78,1.),pow(lit,2.6));
      dark+=vec3(.46,.82,1.)*pow(1.-h,3.3);
      pc=mix(pc,dark,uNight);
      pc+=vec3(.18,.125,.13)*(detail-.5)*(.48+h*.45);
      pc*=1.-.185*smoothstep(-.05,.49,p.x)*h;
      pc+=vec3(.24,.15,.1)*pow(1.-h,2.3)*lit;
      pc=mix(pc,c,clamp(.085+.40*inv(-.04,.19,d.y),0.,.7));
      c+=mix(vec3(.47,.25,.17),vec3(.18,.41,1.05),uNight)*exp(-abs(r-1.)*7.5);
      c=mix(c,pc,inv(.995,1.005,r));
      c+=mix(vec3(.8,.49,.25),vec3(.71,.94,1.6),uNight)*exp(-abs(r-1.)*110.)*sat(.7-p.x);
      float disk=length(p*vec2(1.,4.22));
      float rings=smoothstep(1.31,1.4,disk)*inv(2.42,2.72,disk);
      rings*=.42+.43*noise(vec2(disk*93.,0.))+.098*sin(disk*132.);
      rings*=.68+.32*smoothstep(1.51,1.77,disk);
      rings*=1.-.49*inv(.01,.034,abs(disk-1.69));
      rings*=1.-.88*inv(.025,.04,abs(disk-2.12));
      rings+=inv(.0,.022,abs(disk-2.82))*.55+inv(.0,.017,abs(disk-1.21))*.63;
      rings+=.105*inv(2.4,3.48,disk)*smoothstep(2.2,2.48,disk);
      rings*=mix(1.,.35,smoothstep(.67,1.,p.x)*inv(.08,.26,abs(p.y-.14)));
      rings*=max(step(0.,-p.y),smoothstep(.99,1.01,r));
      vec3 ringcol=mix(vec3(1.,.69,.43),vec3(.87,.59,.55),sat(p.x*.28+.36));
      ringcol=mix(ringcol,mix(vec3(.88,.52,.99),vec3(.32,.72,1.2),sat(.5+p.x*.22)),uNight);
      c=mix(c,ringcol,rings*.86);
      return c;
    }
    float stars(vec2 p){
      vec2 q=floor(p);
      vec4 r=textureLod(uNoise,(q+.5)/256.,0.);
      float s=smoothstep(.953,1.,r.x);
      float a=length(fract(p)-.14-r.yz*.72);
      return s*inv(.0,.04+r.w*.066,a);
    }
    void main(){
      vec3 d=normalize(direction);
      float h=d.y;
      vec2 p=d.xy/max(.1,-d.z);
      float sd=length(d-SUN);
      vec3 c=mix(vec3(1.12,.64,.42),vec3(.94,.50,.45),smoothstep(-.03,.105,h));
      c=mix(c,vec3(.255,.395,.66),smoothstep(.02,.265,h));
      c=mix(c,vec3(.015,.087,.265),smoothstep(.12,.36,h));
      c=mix(c,vec3(.018,.045,.15),smoothstep(.43,.85,h));
      float f=fbm(p*vec2(3.3,5.1));
      vec3 night=mix(vec3(.80,.21,.42),vec3(.198,.145,.471),smoothstep(-.02,.13,h));
      night=mix(night,vec3(.021,.047,.186),smoothstep(.04,.275,h));
      night=mix(night,vec3(.01,.024,.11),smoothstep(.24,.55,h));
      if(uNight>0.){
        float wave=sin(p.x*3.6+uTime*.24);
        float b=h-.31-.057*wave-(f-.5)*.37;
        float arc=exp(-b*b*51.)*smoothstep(-.045,.045,b+.043);
        float ray=fbm(vec2(p.x*84.+h*11.+uTime*.43,p.y*3.));
        night+=vec3(.028,.45,.669)*arc*ray*(.46+.5*cos(p.x*11.+h*4.));
        float curl=b+.035*sin(8.*p.x+.5*uTime)+.038;
        float fringe=exp(-abs(curl)*23.)*smoothstep(-.025,.013,curl);
        night+=vec3(.064,.56,.64)*fringe*(.27+ray)*(.45+.44*cos(11.*p.x+1.4));
        night+=vec3(.21,.058,.4)*pow(f,2.)*inv(.21,.67,h);
      }
      c=mix(c,night,uNight);
      float cirrus=fbm(vec2(p.x*5.,h*104.+f*8.-p.x*3.));
      c+=vec3(.17,.095,.054)*smoothstep(.49,.78,cirrus)*inv(.165,.365,h)*(1.-uNight);
      c+=vec3(.12,.12,.2)*(f-.48);
      c+=smoothstep(.10,.32,h)*(1.27*stars(p*47.)+.65*stars(p*102.))*(1.+uNight*1.64);
      float moon=length(p-vec2(-.184,.225));
      c+=.32*vec3(1.,.71,.61)*exp(-moon*34.);
      c=mix(c,vec3(1.,.86,.69),inv(.024,.025,moon)*smoothstep(.019,.026,length(p-vec2(-.177,.221))));
      c=world(c,d);
      vec2 q=p*vec2(1.,1.)+vec2(uTime*.002,0.);
      float streak=fbm(vec2(q.x*4.,q.y*63.+q.x*4.+f*5.));
      float clouds=smoothstep(.49,.76,streak+f*.25-.123)*inv(.09,.34,h);
      c=mix(c,mix(vec3(1.,.71,.57),vec3(.32,.22,.53),uNight)+.12*streak,clouds*.62);
      c+=mix(vec3(.51,.235,.082),vec3(.31,.12,.34),uNight)*exp(-sd*7.1);
      c+=mix(vec3(1.,.7,.34),vec3(.27,.14,.5),uNight)*(.007/(.022+sd*sd*4.2)+.56*exp(-sd*26.));
      c+=vec3(2.65,2.33,1.88)*inv(.04,.0415,sd)*(1.-uNight);
      gl_FragColor=vec4(toLinear(c),1.);
    }`,
  });
  const dome = new T.Mesh(new T.PlaneGeometry(2, 2), shader);
  dome.frustumCulled = false;
  dome.renderOrder = 100;
  scene.add(dome);
}
