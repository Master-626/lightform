import { T, TAU, sin, cos, min } from './kit.js';
import { common, globals, shadowCode } from './light.js';

export const rx = 8.136,
  rz = 6.49;

// A shore-distance field projected on the x/z plane. The submerged part of
// each boulder contributes a disk. Foam follows both rock and pier footings.
function shoreline({ rocks, loops }) {
  const n = 512,
    cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const ctx = cv.getContext('2d');
  ctx.translate(n / 2, n / 2);
  ctx.scale(n / 18, n / 18);
  ctx.fillStyle = '#fff';
  for (let ring of loops) {
    ctx.beginPath();
    for (let [x, z] of ring) ctx.lineTo(x, z);
    ctx.closePath();
    ctx.fill();
  }
  for (let [x, z, r] of rocks) {
    ctx.beginPath();
    ctx.arc(x, z, r * 0.943, 0, TAU);
    ctx.fill();
  }
  const px = ctx.getImageData(0, 0, n, n).data;
  const d = new Float32Array(n * n);
  for (let i = 0; i < d.length; i++) d[i] = px[i * 4 + 3] > 128 ? 0 : 199;
  for (let i = n + 1; i < n * n - n - 1; i++)
    d[i] = min(d[i], d[i - n] + 1, d[i - 1] + 1, d[i - n - 1] + 1.414, d[i - n + 1] + 1.414);
  for (let i = n * n - n - 2; i > n; i--)
    d[i] = min(d[i], d[i + n] + 1, d[i + 1] + 1, d[i + n + 1] + 1.414, d[i + n - 1] + 1.414);
  const bytes = Uint8Array.from(d, (v) => min(255, v * 5.5));
  const tex = new T.DataTexture(bytes, n, n, T.RedFormat);
  tex.minFilter = tex.magFilter = T.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
function seaGeo() {
  let positions = [],
    index = [],
    aux = [];
  const segments = 216,
    rows = 74;
  let layers = [
    [0, -1.074, 2],
    [0.976, -1.074, 2],
    [0.994, -1.02, 2],
    [1, -0.957, 2],
    [1, -0.827, 2],
    [1, -0.737, 2],
    [1, -0.695, 2],
    [0.993, -0.69, 1],
    [0.999, -0.622, 1],
    [1, -0.041, 1],
    [1, 0, 1],
  ];
  for (let k = rows; k >= 0; k--) layers.push([k / rows, 0, 0]);
  for (let j = 0; j < layers.length; j++) {
    let [r, y, type] = layers[j];
    for (let i = 0; i < segments; i++) {
      let t = (TAU * i) / segments;
      positions.push(rx * r * cos(t), y, rz * r * sin(t));
      aux.push(type, r);
      if (j > 0) {
        let a = j * segments + i,
          b = j * segments + ((i + 1) % segments);
        index.push(a - segments, a, b - segments, b - segments, a, b);
      }
    }
  }
  let g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('profile', new T.Float32BufferAttribute(aux, 2));
  g.setIndex(index);
  return g;
}
const waves = `
  float wave(vec2 p){
    float t=uTime;
    return sin(p.x*2.2+p.y*3.76-.87*t)*.015+sin(p.y*6.+p.x*.871+1.27*t)*.009+cos(7.31*p.x-6.46*p.y+t)*.006;
  }
`;
export function sea(foam, reflection) {
  const mat = new T.ShaderMaterial({
    uniforms: { ...globals, shore: { value: shoreline(foam) }, mirror: { value: reflection.texture } },
    side: T.DoubleSide,
    vertexShader:
      common +
      waves +
      `
      attribute vec2 profile;
      varying vec3 vPos;
      varying vec2 vProfile;
      void main(){
        vPos=position;
        vProfile=profile;
        vPos.y+=wave(position.xz)*smoothstep(-.648,-.018,vPos.y);
        gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
      }
    `,
    fragmentShader:
      common +
      waves +
      shadowCode +
      `
      uniform sampler2D shore,mirror;
      varying vec3 vPos;
      varying vec2 vProfile;
      float rainRipple(vec2 p){
        vec2 grid=floor(p);
        float f=fract(uTime*1.458+hash(grid));
        float r=length(fract(p)-.5+vec2(hash(grid+.884),hash(grid+2.405))*.42-.21);
        return (1.-smoothstep(.002,.018,abs(r-.332*f)))*(1.-f);
      }
      void main(){
        vec2 p=vPos.xz;float t=uTime;
        vec3 V=normalize(cameraPosition-vPos);
        vec2 radial=p/vec2(8.136*8.136,6.49*6.49);
        vec2 seaNormal=radial/max(length(radial),.00001);
        float face=sat(abs(dot(seaNormal,V.xz/max(length(V.xz),.0001))));
        float edge=1.-vProfile.y;
        float day=.862+.507*uDay-.412*uNight;
        vec2 drift=vec2(.256,-.416)*t;
        float ripple=noise(p*vec2(4.,10.)+drift);
        float curls=fbm(p*vec2(2.421,4.9)-drift*.45);
        float shine=pow(1.-face,2.);
        float h=vPos.y;
        if(vProfile.x>1.57){
          vec3 edgeCol=mix(vec3(.018,.025,.071),vec3(.056,.086,.126),face);
          // Integrate the gold stripe over a pixel, even close to the ends
          // of the ellipse where its projected thickness goes below a pixel.
          float band=h+.873;
          float pixel=max(.013,fwidth(h));
          float trim=sat((min(.025,band+.5*pixel)-max(-.025,band-.5*pixel))/pixel);
          float polish=pow(sat(dot(seaNormal,vec2(.38,.925))),24.);
          vec3 brass=vec3(.71,.347,.095)*(.574+.59*face)+vec3(1.,.738,.391)*polish*.66;
          edgeCol=mix(edgeCol,brass,trim);
          edgeCol*=.44+.566*smoothstep(-1.074,-.691,h);
          edgeCol+=vec3(.024,.037,.053)*smoothstep(-.895,-.791,h);
          gl_FragColor=vec4(edgeCol*day,1.);return;
        }
        if(vProfile.x>.8){
          float level=sat((h-wave(p)+.695)*1.439);
          vec2 uv=p*.681+h*vec2(1.338,1.24);
          float streak=fbm(uv*5.+noise(uv*3.+drift*.334));
          float caustic=1.-smoothstep(.009,.091,abs(streak-.54));
          vec3 sea=mix(vec3(.008,.053,.147),vec3(.01,.307,.461),pow(level,1.62));
          sea+=vec3(.019,.182,.175)*(caustic*.693+shine+.442*curls)*level;
          sea+=vec3(.105,.546,.704)*smoothstep(.942,.998,level);
          sea+=vec3(.005,.194,.218)*(.5+.5*sin(22.*p.x+13.*p.y))*shine;
          gl_FragColor=vec4(day*sea,1.);return;
        }
        float d=texture2D(shore,p/18.+.5).r*1.629;
        vec2 toBoat=p-vec2(-2.5,4.26);
        float angle=-.271+.026*sin(t*.66);
        vec2 local=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*toBoat;
        float hull=(length(local*vec2(.369,1.))-.366);
        float buoy=min(min(length(p-vec2(-5.487,3.588)),length(p-vec2(5.001,3.971))),length(p-vec2(.011,5.52)))-.209;
        float floating=min(hull,buoy);
        float wavelet=.606*ripple+.394*curls;
        vec2 rnd=vec2(curls-.49,ripple-.506);
        float k=wave(p);
        vec2 slope=(vec2(wave(p+vec2(.03,0)),wave(p+vec2(0,.03)))-k)*26.;
        slope+=rnd*vec2(.212,.335)*(1.+.389*uRain);
        vec3 N=normalize(vec3(-slope.x,1.,-slope.y));
        float a=shade(vPos,vec3(0,1,0));
        float deep=smoothstep(.02,1.56,d+.27*rnd.y);
        float depth=clamp(.3+.46*deep+.21*sin(p.x*1.646+p.y)+.28*rnd.x,0.,1.);
        vec3 tint=mix(vec3(.021,.62,.566),vec3(.005,.154,.36),depth);
        tint*=.54+.488*a;
        tint*=.54+.49*smoothstep(.0,.391,d);
        tint+=vec3(.006,.083,.116)*curls;
        float fres=.118+.579*pow(1.-sat(dot(V,N)),3.);
        vec3 sky=mix(skyLow,skyMid,sat(.434+slope.y*3.+(p.y*.045)));
        vec2 uv=gl_FragCoord.xy/screen;
        vec2 mUV=vec2(uv.x,1.-uv.y)+vec2(slope.x*.023,slope.y*.103);
        vec4 refl=texture2D(mirror,mUV);
        vec3 col=day*tint;
        col=mix(col,sky,.078+.644*fres);
        col=col*(1.-.533*refl.a)+.667*refl.rgb;
        // A rippled pool of warm light below each pier lantern.
        vec2 offsets=vec2(distance(p,vec2(.966,5.021)),distance(p,vec2(4.061,4.191)));
        float spill=exp(-2.74*min(offsets.x,offsets.y));
        col+=vec3(1.,.418,.104)*spill*uGlow*(.34+3.32*smoothstep(.534,.86,ripple));
        vec3 R=reflect(-V,N);
        float sun=pow(sat(dot(R,keyDir)),78.);
        float specs=smoothstep(.775,.965,wavelet)*a;
        col+=keyColor*1.47*sun*a;
        col+=vec3(1.,.866,.591)*specs*(.397+1.766*uDusk+.67*uDay);
        float contact=1.-smoothstep(-.137,.429,floating);
        col*=mix(1.,.281,contact);
        col*=1.-.313*(1.-smoothstep(.37,.92,length((local+vec2(.16,-.086))*vec2(.342,1.))));
        float fx=fract(p.y*2.97+.23*t+.19*curls);
        float flecks=smoothstep(.903,.984,fx)*smoothstep(.681,.84,noise(p*vec2(3.6,1.36)+drift*.246));
        float breaking=smoothstep(.28,.68,ripple);
        float wiggle=d+.161*(curls-.63)+.079*(ripple-.48)+.031*sin(t*2.+p.y*2.);
        float foam=(1.-smoothstep(.007,.126,wiggle))*(.14+.72*breaking);
        foam+=.73*(1.-smoothstep(.005,.043,abs(wiggle-.198)))*smoothstep(.4,.622,curls);
        foam+=.27*(1.-smoothstep(.002,.029,abs(wiggle-.302)))*breaking;
        foam+=smoothstep(.681,.88,curls)*.387;
        foam+=.62*flecks;
        float pulse=.478+.383*sin(3.*t+p.x*5.);
        foam+=(1.-smoothstep(.005,.035,abs(floating+.046*rnd.y-.077-.164*pulse)))*.74*breaking;
        foam+=.62*(1.-smoothstep(.012,.065,abs(floating+.026*rnd.y-.022)))*wavelet;
        foam+=.478*(1.-smoothstep(.0,.006,edge));
        if(uRain>0.)foam+=.947*uRain*(rainRipple(p*1.467)+rainRipple(p*.971+5.56));
        vec3 froth=mix(vec3(.23,.646,.748),vec3(.739,1.,1.126),.58*a+.4*deep);
        col=mix(col,froth*day,sat(foam));
        gl_FragColor=vec4(col,1.);
      }
    `,
  });
  const mesh = new T.Mesh(seaGeo(), mat);
  mesh.layers.set(1);
  return mesh;
}
