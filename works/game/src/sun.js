// A light-space height field for the full course, rasterized once at startup.
// The first axis repeats along the circuit. Both axes are sheared by height
// so every sample looks down the same sloping ray, even at the wrap point.
import * as T from '../vendor/three.module.min.js';

const W = 4096,
  H = 1024;
export class SunMap {
  constructor() {
    this.depth = new Uint8Array(W * H);
  }
  accumulate(g) {
    const p = g.attributes.position.array;
    const d = this.depth;
    for (let k = 0; k < p.length; k += 9) {
      const a = p[k + 1],
        b = p[k + 4],
        c = p[k + 7];
      if (a < -0.5 && b < -0.5 && c < -0.5) continue;
      const x0 = ((-p[k + 2] - a * 1.09) * W) / 1440 - 0.5,
        x1 = ((-p[k + 5] - b * 1.09) * W) / 1440 - 0.5,
        x2 = ((-p[k + 8] - c * 1.09) * W) / 1440 - 0.5;
      const y0 = ((p[k] + a * 0.94 + 114) * H) / 268 - 0.5,
        y1 = ((p[k + 3] + b * 0.94 + 114) * H) / 268 - 0.5,
        y2 = ((p[k + 6] + c * 0.94 + 114) * H) / 268 - 0.5;
      const ux = x1 - x0,
        uy = y1 - y0,
        vx = x2 - x0,
        vy = y2 - y0;
      const area = ux * vy - uy * vx;
      if (Math.abs(area) < 0.01) continue;
      const startX = Math.ceil(Math.min(x0, x1, x2)),
        endX = Math.floor(Math.max(x0, x1, x2));
      const startY = Math.max(0, Math.ceil(Math.min(y0, y1, y2))),
        endY = Math.min(H - 1, Math.floor(Math.max(y0, y1, y2)));
      const du = vy / area,
        dv = -uy / area;
      for (let j = startY; j <= endY; j++) {
        let u = (startX - x0) * du - ((j - y0) * vx) / area;
        let v = (startX - x0) * dv + ((j - y0) * ux) / area;
        const row = j * W;
        for (let i = startX; i <= endX; i++) {
          if (u >= 0 && v >= 0 && u + v <= 1) {
            const height = (a + (b - a) * u + (c - a) * v + 20) * 2.5;
            const id = row + (i & (W - 1));
            if (d[id] < height) d[id] = Math.min(height, 255);
          }
          u += du;
          v += dv;
        }
      }
    }
  }
  texture() {
    const t = new T.DataTexture(this.depth, W, H, T.RedFormat);
    t.wrapS = T.RepeatWrapping;
    t.minFilter = t.magFilter = T.LinearFilter;
    t.needsUpdate = true;
    return t;
  }
}
export const sunGLSL = `
uniform sampler2D uShadow;
float contact(vec2 p,float y){
  float h=texture2D(uShadow,p).r*102.-20.;
  return smoothstep(y+.57,y+2.33,h);
}
float sunShadow(vec3 world){
  vec2 projected=vec2((-world.z-world.y*1.09)/1440.,(world.x+.94*world.y+114.)/268.);
  vec2 px=vec2(.41/4096.,.41/1024.);
  float s=contact(projected+px,world.y)+contact(projected-px,world.y);
  px.x=-px.x;
  s+=contact(projected+px,world.y)+contact(projected-px,world.y);
  return s*.25;
}
`;
