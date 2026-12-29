// The simulation uses units of one short screen edge. +Y runs down the field.
// All FBOs keep this convention. Only the two screen draws flip Y.
const triangle = `#version 300 es
out vec2 uv;
void main(){
 vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 uv=p;
 gl_Position=vec4(p*2.-1.,0.,1.);
}`;
const header = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 uv;
out vec4 frag;
uniform sampler2D A, B, C, D;
uniform vec2 size, dx;
uniform float dt, t, strength;
`;
const advect = (dye) =>
  header +
  `
uniform int count;
uniform vec4 spot[10], pigment[10], push[10];
void main(){
 vec2 v=texture(A,uv).xy;
 vec2 last=uv-v*dt/size;
 vec3 field=texture(B,last).xyz*exp(-strength*dt);
 for(int i=0;i<10;++i){
  if(i>=count)break;
  vec2 d=uv*size-spot[i].xy;
  float r=spot[i].z;
  vec2 w=push[i].xy;
  float l=dot(d,d)/(r*r);
  float fall=exp(-l);
  ${
    dye
      ? `
  vec2 axis=w/(length(w)+.0001);
  float across=dot(d,vec2(axis.y,-axis.x))/r;
  float along=dot(d,axis)/r;
  across+=.26*sin(along*3.+t*.8+float(i)*1.37);
  // Inject a pair of folds into the wake so they can stretch with the flow.
  float vein=exp(-across*across*23.-along*along*.38);
  float seam=across+.53+.17*sin(along*4.+t*1.7);
  float lip=exp(-seam*seam*62.-along*along*.7);
  float jet=mix(fall,.26*fall+1.08*vein+.47*lip,smoothstep(.005,.07,length(w)));
  field+=pigment[i].rgb*jet;
  `
      : `
  vec2 impulse=w+(d*push[i].z+vec2(-d.y,d.x)*push[i].w)/r;
  field.xy+=impulse*fall;
  `
  }
 }
 ${dye ? 'frag=vec4(min(field,vec3(3.)),1.);' : 'frag=vec4(clamp(field.xy,vec2(-2.),vec2(2.)),0.,1.);'}
}`;
const stencil = `
 vec2 e=vec2(dx.x,0.), f=vec2(0.,dx.y);
 vec2 l=texture(A,uv-e).xy, r=texture(A,uv+e).xy;
 vec2 u=texture(A,uv-f).xy, d=texture(A,uv+f).xy;
`;
const curl =
  header +
  `void main(){${stencil}
 frag=vec4(.5*(r.y-l.y-d.x+u.x),0,0,1);
}`;
const confine =
  header +
  `void main(){${stencil}
 vec2 grad=vec2(abs(d.x)-abs(u.x),abs(l.x)-abs(r.x));
 vec2 a=texture(B,uv).xy;
 float spin=texture(A,uv).r;
 a+=strength*dt*spin*grad/(length(grad)+.00003);
 frag=vec4(a,0,1);
}`;
const divergence =
  header +
  `void main(){${stencil}
 vec2 middle=texture(A,uv).xy;
 if(uv.x<dx.x) l.x=-middle.x;
 if(uv.x>1.-dx.x) r.x=-middle.x;
 if(uv.y<dx.y) u.y=-middle.y;
 if(uv.y>1.-dx.y) d.y=-middle.y;
 frag=vec4(.5*(r.x-l.x+d.y-u.y),0,0,1);
}`;
// Pressure is stored divided by the cell spacing to cancel h in projection.
const pressure =
  header +
  `void main(){${stencil}
 frag=vec4(.25*(strength*(l.x+r.x+u.x+d.x)-texture(B,uv).r),0,0,1);
}`;
const subtract =
  header +
  `void main(){${stencil}
 vec2 vel=texture(B,uv).xy-.5*vec2(r.x-l.x,d.x-u.x);
 vec2 edge=min(uv,1.-uv)/dx;
 vel*=smoothstep(vec2(0.),vec2(1.4),edge);
 frag=vec4(vel,0,1);
}`;
const blur =
  header +
  `void main(){
 vec2 e=vec2(dx.x,dx.y),f=vec2(dx.x,-dx.y);
 vec3 blur=(texture(A,uv-e).rgb+texture(A,uv+e).rgb+texture(A,uv-f).rgb+texture(A,uv+f).rgb)*.25;
 frag=vec4(blur,1.);
}`;
const display =
  header +
  `
uniform sampler2D bg;
uniform float art, mode, exposure;
float density(vec2 p){
 return log(1.+length(texture(A,p).rgb));
}
void main(){
 vec2 p=vec2(uv.x,1.-uv.y);
 vec2 c=(p-.5)*size;
 vec2 v=texture(D,p).xy;
 float speed=length(v);
 vec3 ink=texture(A,p).rgb;
 vec3 nearLight=texture(B,p).rgb;
 vec3 glow=texture(C,p).rgb;
 float hi=length(ink);
 float height=log(1.+hi);
 float zen=step(1.5,mode);
 // A central difference on optical depth gives a bevel that stays finite
 // in dense dye. Two lights pick up opposite sides of each rolling fold.
 vec2 e=vec2(dx.x,0.), f=vec2(0.,dx.y);
 vec2 slope=vec2(density(p+e)-density(p-e),density(p+f)-density(p-f));
 vec3 n=normalize(vec3(-slope*7.5,1.));
 float key=max(0.,dot(n,vec3(-.47,-.58,.665)));
 float fill=max(0.,dot(n,vec3(.68,.24,.691)));
 float spec=pow(key,17.)+.52*pow(fill,22.);
 float crease=height-log(1.+length(nearLight));
 float fringe=.5+.5*cos(17.*height+speed*2.);
 float edge=clamp(1.-n.z,0.,1.);
 float filament=pow(fringe,7.)*(.28+.72*edge);
 // Thin cyan and pink ink falls into blue and violet respectively.
 // The opaque crest keeps its team hue, including after a pulse.
 vec3 hue=ink/(hi+.001);
 vec3 tint=mix(vec3(.20,.41,1.26),vec3(1.),smoothstep(.0,.78,height));
 tint=mix(tint,vec3(1.),max(zen,smoothstep(.25,.61,hue.x)));
 float body=(.35+.52*fringe+filament+1.7*crease+edge*.89);
 vec3 tone=tint*hue*max(.13,body)*height*(1.16+zen*.42);
 tone+=(nearLight*.19+glow*.13)*tint;
 tone+=hue*min(1.,hi)*(edge*.83+.27*speed);
 // Small, colored glints ride the contour rather than lighting the whole pool.
 float caustic=pow(.5+.5*sin(36.*height-2.8*speed),10.)*min(1.,.09+edge);
 tone+=min(hi*3.,1.)*(hue+.16)*caustic*.83;
 tone+=(vec3(.6,.76,1.)+hue*.84)*spec*smoothstep(.015,.59,hi)*1.28;
 vec3 base=vec3(.007,.01,.057)+vec3(.018,.018,.071)*exp(-dot(c,c)*3.);
 vec2 offset=v*.022+.0035*vec2(sin(c.y*18.+t),cos(c.x*19.-t));
 vec3 streams=texture(bg,p+offset/size).rgb;
 float fade=art>.4?1.:smoothstep(.35,.69,max(abs(c.x)/size.x,abs(c.y)/size.y)+.18);
 vec3 col=base+streams*art*fade+1.-exp(-tone*exposure);
 col+=vec3(.26,.4,.74)*min(.4,speed)*.13;
 frag=vec4(col,1.);
}`;
// Position, fractional age and a stable random seed travel together.
const move =
  header +
  `
uniform vec3 origin;
vec2 random2(vec2 p){
 vec3 a=fract(vec3(p.xyx)*vec3(.137,.127,.119));
 a+=dot(a,a.yzx+19.52);
 return fract((a.xx+a.yz)*a.zy);
}
void main(){
 vec4 s=texture(A,uv);
 vec2 v=texture(B,s.xy).xy;
 vec2 pos=s.xy+dt*(v*(.65+s.w*.82)+vec2(.004,-.009))/size;
 float age=s.z+dt*(.16+.33*s.w);
 if(age>1.||min(pos.x,pos.y)<0.||max(pos.x,pos.y)>1.){
  vec2 r=random2(gl_FragCoord.xy+t);
  pos=r;
  if(s.w>.68&&origin.z>0.)pos=(origin.xy+(r-.5)*origin.z)/size;
  age=0.;
 }
 frag=vec4(pos,age,s.w);
}`;
const pointVertex = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D A,B;
uniform float scale,t,level;
out vec3 tint;
void main(){
 int w=textureSize(A,0).x;
 vec4 s=texelFetch(A,ivec2(gl_VertexID%w,gl_VertexID/w),0);
 vec3 dye=texture(B,s.xy).rgb;
 gl_Position=vec4(s.x*2.-1.,1.-s.y*2.,0.,1.);
 float envelope=smoothstep(0.,.1,min(s.z,1.-s.z));
 float large=s.w*s.w*s.w*s.w*s.w*s.w;
 gl_PointSize=max(1.,(.48+large*1.54)*scale);
 tint=(min(dye*2.,vec3(.85))+vec3(.3,.48,.98)*.27)*level*(.1+large*1.2)*envelope;
}`;
const pointFragment = `#version 300 es
precision highp float;
in vec3 tint;
out vec4 frag;
void main(){
 vec2 q=gl_PointCoord-.5;
 frag=vec4(tint*max(0.,1.-4.*dot(q,q)),1.);
}`;

export class Ink {
  constructor(canvas) {
    this.canvas = canvas;
    this.queue = [];
    const gl = (this.gl = canvas.getContext('webgl2', {
      antialias: false,
      depth: false,
      alpha: false,
      powerPreference: 'high-performance',
    }));
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) return;
    const shader = (kind, src) => {
      let ob = gl.createShader(kind);
      gl.shaderSource(ob, src);
      gl.compileShader(ob);
      return ob;
    };
    const vs = shader(gl.VERTEX_SHADER, triangle);
    const build = (fs, vertex = vs) => {
      const p = gl.createProgram();
      gl.attachShader(p, vertex);
      const f = shader(gl.FRAGMENT_SHADER, fs);
      gl.attachShader(p, f);
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS))
        throw Error(gl.getProgramInfoLog(p) + gl.getShaderInfoLog(f));
      const u = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
        let key = gl.getActiveUniform(p, i).name.replace('[0]', '');
        u[key] = gl.getUniformLocation(p, key);
      }
      gl.deleteShader(f);
      gl.useProgram(p);
      ['A', 'B', 'C', 'D', 'bg'].forEach((k, i) => {
        if (u[k]) gl.uniform1i(u[k], i);
      });
      return { p, u };
    };
    this.programs = [
      advect(false),
      curl,
      confine,
      divergence,
      pressure,
      subtract,
      advect(true),
      blur,
      display,
      move,
    ].map((s) => build(s));
    this.specks = build(pointFragment, shader(gl.VERTEX_SHADER, pointVertex));
    this.bg = gl.createTexture();
    this.arrays = [0, 1, 2].map(() => new Float32Array(40));
    this.resources = [];
    this.ready = true;
  }
  resize(w, h, dpr, backdrop) {
    if (!this.ready) return;
    const gl = this.gl;
    for (let b of this.resources) {
      gl.deleteFramebuffer(b.f);
      gl.deleteTexture(b.tex);
    }
    this.resources = [];
    this.short = Math.min(w, h);
    this.size = [w / this.short, h / this.short];
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    gl.bindTexture(gl.TEXTURE_2D, this.bg);
    this.options(gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, backdrop);
    const make = (s, format = gl.RGBA16F) => {
      const positions = format === gl.RGBA32F;
      const [w, h] = positions ? [s, s] : this.size.map((n) => Math.round(n * s));
      let tex = gl.createTexture(),
        f = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      this.options(positions ? gl.NEAREST : gl.LINEAR);
      gl.texStorage2D(gl.TEXTURE_2D, 1, format, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
        throw Error('Incomplete fluid buffer');
      const target = { w, h, tex, f };
      this.resources.push(target);
      return target;
    };
    const pair = (...args) => ({
      r: make(...args),
      w: make(...args),
      swap() {
        [this.r, this.w] = [this.w, this.r];
      },
    });
    const compact = this.short < 650;
    const sim = compact ? 128 : 162,
      dye = compact ? 340 : 472;
    this.v = pair(sim, gl.RG16F);
    this.p = pair(sim, gl.R16F);
    this.temp = make(sim, gl.R16F);
    this.dye = pair(dye);
    this.blur1 = make(Math.round(dye / 4));
    this.blur2 = make(Math.round(dye / 14));
    this.particles = pair(compact ? 192 : 224, gl.RGBA32F);
    const state = new Float32Array(this.particles.r.w ** 2 * 4);
    for (let i = 0; i < state.length; i++) state[i] = Math.random();
    gl.bindTexture(gl.TEXTURE_2D, this.particles.r.tex);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      0,
      this.particles.r.w,
      this.particles.r.h,
      gl.RGBA,
      gl.FLOAT,
      state
    );
    this.queue.length = 0;
    this.lastOrigin = [0, 0, -1];
  }
  options(filter) {
    const g = this.gl;
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, filter);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, filter);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
  }
  clear() {
    this.queue.length = 0;
    if (!this.ready) return;
    const gl = this.gl;
    for (const b of [this.dye.r, this.v.r, this.p.r]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, b.f);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
  }
  splash(x, y, r, rgb, power, vx = 0, vy = 0, burst = 0, spin = 0) {
    if (this.queue.length >= 10) return;
    this.queue.push({ x, y, r, rgb, power, vx, vy, burst, spin });
  }
  bind(p, images) {
    const g = this.gl;
    g.useProgram(p.p);
    images.forEach((b, i) => {
      g.activeTexture(g.TEXTURE0 + i);
      g.bindTexture(g.TEXTURE_2D, b.tex);
    });
    return p.u;
  }
  step(dt, t, mode) {
    if (!this.ready) return;
    const { gl: g, v, p, temp, dye, blur1, blur2, particles, programs, arrays, size, short } = this;
    const title = mode === 'title',
      zen = mode === 'zen';
    this.queue.forEach(({ x, y, r, rgb, power, vx, vy, burst, spin }, i) => {
      arrays[0].set([x / short, y / short, r / short, 0], i * 4);
      arrays[1].set([rgb[0] * power, rgb[1] * power, rgb[2] * power, 1], i * 4);
      arrays[2].set([vx, vy, burst, spin], i * 4);
      if (i === Math.floor(t * 15) % this.queue.length)
        this.lastOrigin = [x / short, y / short, (4 * r) / short];
    });
    if (!this.queue.length) this.lastOrigin[2] = -1;
    const draw = (id, to, inputs, strength = 1) => {
      const u = this.bind(programs[id], inputs);
      g.bindFramebuffer(g.FRAMEBUFFER, to?.f || null);
      g.viewport(0, 0, to?.w || g.drawingBufferWidth, to?.h || g.drawingBufferHeight);
      if (u.dx) g.uniform2f(u.dx, (id === 7 ? 1.35 : 1) / inputs[0].w, (id === 7 ? 1.35 : 1) / inputs[0].h);
      if (u.size) g.uniform2f(u.size, ...size);
      if (u.dt) g.uniform1f(u.dt, dt);
      if (u.t) g.uniform1f(u.t, t);
      if (u.strength) g.uniform1f(u.strength, strength);
      if (u.origin) g.uniform3f(u.origin, ...this.lastOrigin);
      if (u.count) {
        g.uniform1i(u.count, this.queue.length);
        for (let i = 0; i < 3; i++) {
          const loc = u[['spot', 'pigment', 'push'][i]];
          if (loc) g.uniform4fv(loc, arrays[i]);
        }
      }
      if (id === 8) {
        g.uniform1f(u.art, title ? 1 : zen ? 0 : 0.28);
        g.uniform1f(u.mode, zen ? 2 : 0);
        g.uniform1f(u.exposure, title ? 0.44 : zen ? 1.62 : 1.42);
      }
      g.drawArrays(g.TRIANGLES, 0, 3);
    };
    draw(0, v.w, [v.r, v.r], zen ? 0.28 : 0.81);
    v.swap();
    draw(1, temp, [v.r]);
    draw(2, v.w, [temp, v.r], zen ? 6.7 : 6);
    v.swap();
    draw(3, temp, [v.r]);
    for (let i = 0; i < 12; i++) {
      draw(4, p.w, [p.r, temp], i === 0 ? 0.73 : 1);
      p.swap();
    }
    draw(5, v.w, [p.r, v.r]);
    v.swap();
    draw(6, dye.w, [v.r, dye.r], zen ? 0.23 : title ? 1.38 : 1.16);
    dye.swap();
    draw(7, blur1, [dye.r]);
    draw(7, blur2, [blur1]);
    draw(9, particles.w, [particles.r, v.r]);
    particles.swap();
    draw(8, null, [dye.r, blur1, blur2, v.r, { tex: this.bg }]);
    const u = this.bind(this.specks, [particles.r, dye.r]);
    g.uniform1f(u.scale, Math.min(g.drawingBufferWidth, g.drawingBufferHeight) / 520);
    g.uniform1f(u.level, title ? 0.73 : 0.86);
    g.enable(g.BLEND);
    g.blendFunc(g.ONE, g.ONE);
    g.drawArrays(g.POINTS, 0, particles.r.w ** 2);
    g.disable(g.BLEND);
    this.queue.length = 0;
  }
}
