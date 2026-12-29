import { T } from './kit.js';
import { params, globals, common } from './light.js';
import { skyFragment, cloudStrip } from './sky.js';

const vert = `
  varying vec2 vUv;
  void main(){
    gl_Position=vec4(position.xy,0.,1.);
    vUv=.5+.5*position.xy;
  }
`;
const aoFragment = `
  varying vec2 vUv;
  uniform sampler2D zbuffer;
  uniform float span;
  uniform vec2 screen;
  float dep(vec2 p){return texture2D(zbuffer,p).r*63.9;}
  void main(){
    float z=dep(vUv);
    if(z>62.){gl_FragColor=vec4(1.);return;}
    float pixel=span/screen.y;
    vec2 d=1./screen;
    float hx=dep(vUv+vec2(d.x,0))-z;
    float hy=dep(vUv+vec2(0,d.y))-z;
    float lx=z-dep(vUv-vec2(d.x,0));
    float ly=z-dep(vUv-vec2(0,d.y));
    vec2 grad=vec2(abs(hx)<abs(lx)?hx:lx,abs(hy)<abs(ly)?hy:ly);
    vec3 N=normalize(vec3(grad,pixel));
    float seed=6.283*fract(52.983*fract(.06711*gl_FragCoord.x+.005837*gl_FragCoord.y));
    vec2 rot=vec2(cos(seed),sin(seed));
    float occ=0.;
    for(int i=0;i<16;i++){
      float r=.024+.468*pow((float(i)+.5)/16.,1.679);
      vec2 uv=rot*r;
      float diff=z-dep(vUv+uv/(screen*pixel));
      vec3 delta=vec3(uv,diff);
      float len=length(delta);
      occ+=max(0.,(dot(N,delta)-.006)/len-.046)*(1.-smoothstep(.09,.73,len));
      rot=mat2(-.73734,.67549,-.67549,-.73734)*rot;
    }
    gl_FragColor=vec4(clamp(1.-occ*.131,.322,1.),0.,0.,1.);
  }
`;
const blurFragment = `
  varying vec2 vUv;
  uniform sampler2D source;
  uniform vec2 texel;
  uniform float threshold;
  vec3 getCol(vec2 o){
    vec3 c=texture2D(source,vUv+o*texel).rgb;
    float bright=max(max(c.r,c.g),c.b);
    return c*smoothstep(threshold*.49,threshold+.016,bright);
  }
  void main(){
    vec3 sum=getCol(vec2(0.))*4.;
    sum+=(getCol(vec2(-1.37,0.))+getCol(vec2(1.37,0.))+getCol(vec2(0.,-1.37))+getCol(vec2(0.,1.37)))*2.;
    sum+=getCol(vec2(1.44,1.44))+getCol(vec2(-1.44,1.44))+getCol(vec2(1.44,-1.44))+getCol(vec2(-1.44,-1.44));
    gl_FragColor=vec4(sum/16.,1.);
  }
`;
const compose =
  common +
  `
  varying vec2 vUv;
  uniform sampler2D source,zbuffer,ao;
  uniform sampler2D b0,b1,b2,b3;
  uniform float focusDist,span;
  vec3 aces(vec3 v){
    return clamp((v*(2.51*v+.03))/(v*(2.43*v+.59)+.14),0.,1.);
  }
  void main(){
    float depth=texture2D(zbuffer,vUv).r*63.9+.1;
    float f=abs(depth-focusDist);
    float tilt=smoothstep(.263,.532,abs(vUv.y-.496));
    float coc=(smoothstep(.179,.61,f/span)*1.67+1.056*tilt)*pxScale;
    if(depth>63.)coc=0.;
    vec3 col=texture2D(source,vUv).rgb;
    float occ=texture2D(ao,vUv).r;
    if(coc>.34){
      vec3 sum=col;
      vec2 dir=vec2(1.,0.);
      for(int i=0;i<13;i++){
        vec2 q=vUv+dir*(sqrt((float(i)+.5)/13.)*coc)/screen;
        sum+=texture2D(source,q).rgb;
        dir=mat2(-.73734,.67549,-.67549,-.73734)*dir;
      }
      col=mix(col,sum/14.,smoothstep(.33,.821,coc));
    }
    vec2 o=1.6/screen;
    occ=(occ+texture2D(ao,vUv+o).r+texture2D(ao,vUv-o).r+texture2D(ao,vUv+vec2(o.x,-o.y)).r+texture2D(ao,vUv+vec2(-o.x,o.y)).r)/5.;
    if(depth<63.)col*=pow(vec3(occ),vec3(1.312,1.39,1.14));
    vec3 bloom=texture2D(b0,vUv).rgb*.193+texture2D(b1,vUv).rgb*.246+texture2D(b2,vUv).rgb*.304+texture2D(b3,vUv).rgb*.417;
    col+=bloom*(.15+.135*uGlow);
    vec2 radial=(vUv-.5)*vec2(1.07,1.);
    col*=1.-.629*dot(radial,radial);
    float lum=dot(col,vec3(.2126,.7152,.0722));
    col=mix(vec3(lum),col,1.019);
    col=aces(max(col,vec3(0.))*.876);
    col=pow(col,vec3(1./2.2));
    col=col*.983+vec3(.015,.007,.023);
    col+=vec3((hash(gl_FragCoord.xy)-.5)*.013);
    gl_FragColor=vec4(col,1.);
  }
`;
export function post(renderer, quality) {
  const hdr = renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType;
  const main = new T.WebGLRenderTarget(1, 1, {
    type: hdr,
    samples: quality === 'low' ? 2 : 4,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  });
  const reflection = new T.WebGLRenderTarget(1, 1, { type: hdr });
  const occ = new T.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const glow = [0, 1, 2, 3].map(() => new T.WebGLRenderTarget(1, 1, { type: hdr, depthBuffer: false }));
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const screenCam = new T.Camera();
  const pass = (fragmentShader, uniforms = {}) =>
    new T.ShaderMaterial({
      uniforms: { ...globals, ...params(uniforms) },
      vertexShader: vert,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
    });
  const sky = pass(skyFragment, { clouds: cloudStrip() });
  const ssao = pass(aoFragment, { zbuffer: main.depthTexture, span: 1 });
  const blur = pass(blurFragment, { source: main.texture, texel: new T.Vector2(), threshold: 0 });
  const final = pass(compose, {
    source: main.texture,
    zbuffer: main.depthTexture,
    ao: occ.texture,
    b0: glow[0].texture,
    b1: glow[1].texture,
    b2: glow[2].texture,
    b3: glow[3].texture,
    focusDist: 0,
    span: 1,
  });
  function draw(mat, dst) {
    renderer.setRenderTarget(dst);
    quad.material = mat;
    renderer.render(quad, screenCam);
  }
  function resize(w, h) {
    globals.screen.value.set(w, h);
    globals.aspect.value = w / h;
    globals.pxScale.value = h / 876;
    main.setSize(w, h);
    let q = quality === 'low' ? 0.29 : 0.5;
    reflection.setSize(Math.floor(w * q), Math.floor(h * q));
    occ.setSize(Math.ceil(w * 0.5), Math.ceil(h * 0.5));
    glow.forEach((t, i) => t.setSize(Math.ceil(w / 2 ** (i + 1)), Math.ceil(h / 2 ** (i + 1))));
  }
  function render(scene, camera, mirror, span, dist, refresh = true) {
    if (refresh) {
      renderer.setRenderTarget(reflection);
      renderer.clear();
      renderer.render(scene, mirror);
    }
    renderer.setRenderTarget(main);
    renderer.clear();
    draw(sky, main);
    renderer.render(scene, camera);
    ssao.uniforms.span.value = span;
    draw(ssao, occ);
    let src = main;
    for (let i = 0; i < glow.length; i++) {
      blur.uniforms.source.value = src.texture;
      blur.uniforms.texel.value.set(1 / src.width, 1 / src.height);
      blur.uniforms.threshold.value = i === 0 ? 1.47 : 0;
      draw(blur, glow[i]);
      src = glow[i];
    }
    final.uniforms.focusDist.value = dist;
    final.uniforms.span.value = span;
    draw(final, null);
  }
  return { resize, render, reflection };
}
