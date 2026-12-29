import { common } from './light.js';
import { T, TAU, rand, sin, reseed } from './kit.js';

// Pack a row of overlapping cottony silhouettes into a panoramic texture.
// A second, offset sample in the shader lights the upper edges of each bank.
export function cloudStrip() {
  reseed(29177);
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = 768;
  const ctx = canvas.getContext('2d');
  ctx.translate(1024, 768);
  ctx.scale(1024, -1024);
  ctx.fillStyle = '#fff';
  function ellipse(x, y, rx, ry) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
    ctx.fill();
  }
  function bank(x, y, s) {
    for (let offset of [-2, 0, 2]) {
      if (Math.abs(x + offset) > 1 + s * 1.5) continue;
      let x0 = x + offset;
      ellipse(x0, y, s, 0.082 * s);
      for (let i = 0; i < 13; i++) {
        let f = i / 12,
          dx = (2 * f - 1) * 0.95 * s,
          r = rand(0.166, 0.51) * s * (1 - Math.abs(f - 0.5) * 1.61);
        let dy = rand(0.032, 0.113) * s;
        ellipse(x0 + dx, y + dy, r * 1.31, r * 0.883);
        for (let j = 0; j < 9; j++) {
          let t = j * 0.35,
            k = rand(0.093, 0.247) * r;
          ellipse(x0 + dx + r * Math.cos(t) * 1.193, y + dy + 0.8 * r * sin(t), k * 1.63, k);
        }
      }
      for (let i = 0; i < 19; i++)
        ellipse(
          x0 + rand(-1.118, 1.118) * s,
          y + rand(-0.078, 0.089) * s,
          s * rand(0.031, 0.32),
          s * rand(0.009, 0.049)
        );
    }
  }
  for (let i = -4; i < 4; i++) bank(i * 0.25 + rand(-0.03, 0.04), rand(0.289, 0.39), rand(0.206, 0.33));
  bank(-0.808, 0.538, 0.258);
  bank(0.774, 0.495, 0.293);
  bank(-0.488, 0.476, 0.09);
  bank(0.451, 0.599, 0.108);
  bank(-0.883, 0.683, 0.085);
  for (let i = 0; i < 50; i++) ellipse(rand(-1, 1), rand(0.405, 0.719), rand(0.011, 0.079), rand(0.001, 0.005));
  const tex = new T.CanvasTexture(canvas);
  tex.wrapS = T.RepeatWrapping;
  return tex;
}

export const skyFragment =
  common +
  `
varying vec2 vUv;
uniform sampler2D clouds;
float stars(vec2 p,float k){
  vec2 a=floor(p),b=fract(p)-.5;
  float mag=hash(a*1.687+k);
  vec2 point=b+.552*(vec2(hash(a+.07),hash(a+.481))-.5);
  float d=length(point);
  float glow=exp(-1760.*d*d)+.068*exp(-24.*d);
  if(mag>.985){
    vec2 stretch=abs(point);
    glow+=.746*exp(-16.*max(stretch.x,stretch.y)-133.*min(stretch.x,stretch.y));
  }
  return smoothstep(.6,.997,mag)*glow*(1.13+.432*sin(1.721*uTime+mag*94.))*(1.-smoothstep(.157,.22,d));
}
void main(){
  vec2 p=(vUv-.5)*vec2(aspect,1.)+vec2(0,.5);
  float y=p.y;
  float weather=1.-.76*uRain-.74*uSnow;
  vec2 skyUV=p+vec2(sin(uAzimuth)*.373,0.);
  float w=fbm(skyUV*vec2(4.,13.)+uTime*.005);
  float horizon=.465+.031*(w-.5)-.027*p.x;
  vec3 col=mix(skyFloor,skyLow,smoothstep(.007,horizon+.046,y));
  col=mix(col,skyMid,smoothstep(horizon-.046,.723,y));
  col=mix(col,skyTop,smoothstep(.586,1.034,y));
  col+=skyMid*(w-.49)*.097;
  float skyGlow=exp(-length((p-vec2(-.491,.517))*vec2(2.98,8.)));
  col+=sunset*skyGlow*.705*weather;
  // The afterglow is warmer to the west, cooler on the moonward side.
  float afterglow=uDusk*weather;
  col+=vec3(.188,.062,.012)*afterglow*exp(-sq((y-.593)*6.1))*sat(.6-p.x);
  col*=1.-vec3(.16,.099,.011)*afterglow*smoothstep(-.18,.82,p.x);
  float s=stars(skyUV*15.,1.4)*3.+stars(skyUV*32.,.73)*2.;
  float corner=smoothstep(.218,.391,vUv.x)+(1.-smoothstep(.808,.899,y));
  float nightSky=sat(uDusk+uNight-uDay*.99);
  col+=s*vec3(1.,.923,.846)*(.352*uDusk+uNight)*nightSky*smoothstep(.529,.827,y)*weather*sat(corner);
  vec2 moon=p-vec2(.293*aspect,.77);
  float r=length(moon);
  float mask=(1.-smoothstep(.031,.0322,r))*smoothstep(.0323,.0334,length(moon-vec2(.013,.012)));
  col+=(vec3(1.,.744,.374)*mask*2.11+vec3(.981,.448,.273)*exp(-r*18.)*.243)*nightSky*nightSky*weather;
  vec2 sun=p-vec2(-.264*aspect,.702);
  col+=vec3(1.,.79,.46)*((1.-smoothstep(.037,.038,length(sun)))*1.653+.52*exp(-12.*length(sun)))*max(0.,uDay-uDusk)*weather;

  float n=fbm(p*vec2(29.,76.)+uTime*.025);
  vec2 coord=vec2(.5+(skyUV.x+uTime*.0054)*.5,(p.y+.016*(w-.5)+.008*(n-.5))/.75);
  float cloud=texture2D(clouds,coord,1.79).a;
  float upper=texture2D(clouds,coord+vec2(-.009,.023+.037*w),2.8).a;
  float edge=texture2D(clouds,coord+vec2(-.002,.006),1.93).a;
  vec3 c=mix(skyMid,skyFloor,.37);
  c=mix(c,skyLow,clamp(.836-.636*upper+.357*w,0.,1.));
  c+=skyLow*.533*(1.-edge);
  c+=vec3(.336,.125,.059)*(1.-upper)*afterglow;
  col=mix(col,c,cloud*smoothstep(.19,.55,y)*(.48+.059*uRain));
  col=mix(col,skyFloor,.951*(1.-smoothstep(.014,.414,y)));
  float floorShade=length((p-vec2(0.,.183))*vec2(2.11,8.45));
  col*=1.-.728*exp(-floorShade*floorShade);
  gl_FragColor=vec4(col,1.);
}
`;
