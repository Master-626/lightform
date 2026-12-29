import {gl, state, mesh, program, blend, quadGrid, screen, shared, target, bind, pass, random, hdr} from './gl.js'

// Tileable noise with two separate fractal fields and two band-limited fields.
function noiseAtlas(){
  const S=512, data=new Uint8Array(S*S*4)
  const rng=random(74)
  function octave(n,weight,field){
    const grid=Float32Array.from({length:n*n},rng)
    const ease=x=>x*x*(3-2*x)
    const mix=(a,b,t)=>a+(b-a)*t
    for(let y=0;y<S;y++){
      const f=y*n/S, a=Math.floor(f)*n, b=(a+n)%(n*n), v=ease(f%1)
      for(let x=0;x<S;x++){
        const g=x*n/S, c=Math.floor(g), d=(c+1)%n, u=ease(g%1)
        const s=mix(mix(grid[a+c],grid[a+d],u),mix(grid[b+c],grid[b+d],u),v)
        data[4*(S*y+x)+field]+=Math.round(s*weight)
      }
    }
  }
  ;[106,67,40,21,11,5,2].forEach((w,i)=>octave(4<<i,w,0))
  ;[117,71,37,18,9].forEach((w,i)=>octave(16<<i,w,1))
  octave(12,255,2)
  octave(46,255,3)
  bind(0,gl.createTexture())
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,S,S,0,gl.RGBA,gl.UNSIGNED_BYTE,data)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
}
noiseAtlas()

// Focused light per unit area. An oversized domain keeps folds crossing tile edges.
const rays = quadGrid(210,210,(x,y)=>[x*1.2-.1,y*1.2-.1])
const focusRays = program(shared+`
layout(location=0) in vec2 pos;
out vec2 rest;
vec2 slopes(vec2 p) {
  vec2 h=vec2(.008,0);
  return vec2(texture(texNoise,p+h.xy).b-texture(texNoise,p-h.xy).b,
              texture(texNoise,p+h.yx).b-texture(texNoise,p-h.yx).b);
}
void main(){
  rest=pos;
  vec2 drift=time*vec2(.009,-.006);
  vec2 s=slopes(pos+drift)+slopes(pos.yx-drift*.85).yx*.72;
  vec2 tip=pos+.086*s+.006*vec2(sin(44.*pos.y+time),cos(44.*pos.x-time));
  gl_Position=vec4(tip*2.-1.,0.,1.);
}`,`
in vec2 rest;
out vec4 color;
void main(){
  float gain=abs(determinant(mat2(dFdx(rest),dFdy(rest))))*512.*512.;
  color=vec4(min(gain*.14,1.));
}`)
const map=target(512,512,false,true,false)
// Smooth distance to folded cell boundaries fills the spaces between sharp
// caustic cusps. Both are animated in the same repeating light coordinates.
const webs=program(screen,shared+`
uniform sampler2D src;
in vec2 uv;
out vec4 color;
void main(){
  vec2 drift=vec2(.011,-.008)*time;
  vec2 w=texture(texNoise,uv*.999+drift).rg-.5;
  vec2 p=uv*8.+w*vec2(1.24,.63)+.3*(texture(texNoise,uv.yx-drift).rb-.5);
  vec2 f=fract(p);
  vec2 closest=vec2(8.);
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
    vec2 d=vec2(i,j);
    vec2 cell=mod(floor(p)+d,8.);
    vec2 tip=.5+.34*sin(time*.58+TAU*textureLod(texNoise,(cell+.5)/8.,0.).ba);
    vec2 v=d+tip-f;
    float dist=dot(v,v);
    if(dist<closest.x)closest=vec2(dist,closest.x);
    else closest.y=min(closest.y,dist);
  }
  float gap=sqrt(closest.y)-sqrt(closest.x);
  float focus=texture(src,uv).r;
  float web=.21*bell(gap*5.)+.68*bell(gap*22.);
  color=vec4(web*(.61+focus*1.3)+focus*.65);
}`)
const caustics=target(512,512,false,true,false)
const column=program(screen,shared+`
in vec2 uv;
out vec4 color;
uniform int steps;
float waves(vec2 p) {
  vec2 t=vec2(time*.019,-time*.011);
  vec2 w=texture(texNoise,p*.36-t*.3).rg-.5;
  vec4 a=texture(texNoise,p+w*.12+t);
  vec4 b=texture(texNoise,p*1.84+w*.18-t);
  return .5*a.r+.23*a.g+.1*b.g+.14*b.r+.03*b.a;
}
void main(){
  vec3 dir=normalize(basis*vec3((uv*2.-1.)*vec2(aspect,1.),focus));
  vec3 sun=normalize(vec3(-.58,.79,-1.12));
  float phase=max(dot(sun,dir),0.);
  float up=dir.y+.035;
  float sky=exp(3.4*up);
  float side=exp(-1.5*sq(dir.x+.23));
  float sunlit=day();
  float night=pow(sat(layer-2.),2.);
  float blue=exp(-sq((layer-1.)*2.4));
  vec3 sea=mix(vec3(.002,.022,.061),vec3(.003,.064,.113),sunlit);
  vec3 zen=mix(vec3(.0007,.022,.060),vec3(.004,.093,.14),sunlit);
  sea=mix(sea,vec3(.008,.009,.054),blue);
  zen=mix(zen,vec3(.009,.016,.093),blue);
  sea=mix(sea,vec3(.001,.012,.028),night);
  zen=mix(zen,vec3(.0003,.029,.038),night);
  vec3 col=sea*(.05+side*.34)*(.5+.5*sat(up*2.+.65));
  col+=zen*sky*(.02+side*.17);
  vec2 q=dir.xy/max(.28,-dir.z);
  // Azimuth projects a continuous band of shafts through the camera.
  float angle=atan(q.x+.66,.84-q.y);
  vec2 drift=vec2(time*.006,-time*.004);
  float ca=0.;
  float limit=clamp((8.-eye.y)/max(.15,dir.y),8.,26.);
  for(int i=0;i<18;i++){
    if(i>=steps)break;
    float d=(float(i)+.5)*limit/float(steps);
    vec3 p=eye+dir*d;
    vec2 hit=p.xz+sun.xz*(8.-p.y)/sun.y;
    float beam=texture(texNoise,hit*.028+drift).b;
    float flash=texture(lightMap,hit*.035).r;
    ca+=beam*(beam+flash*sunlit*.72)*exp(-.048*d+.08*(p.y-eye.y));
  }
  ca/=float(steps);
  vec4 a=texture(texNoise,vec2(angle*.85+.02*eye.x,.36)+drift*.65);
  vec4 b=texture(texNoise,vec2(angle*2.7,.2)-drift);
  vec4 c=texture(texNoise,vec2(angle*6.4,.4)+drift*1.5);
  float shafts=pow(a.r*.16+a.g*.22+a.b*.37+b.g*.08+b.b*.11+c.g*.06,5.);
  float light=(shafts*13.7+ca*.45)*pow(phase,4.4)*sky*.4;
  vec3 lightColor=mix(vec3(.012,.078,.16),vec3(.073,.48,.59),sunlit);
  lightColor=mix(lightColor,vec3(.05,.05,.26),blue);
  col+=lightColor*light*mix(.74,.16,night)*mix(1.,.38,vent());
  col+=vec3(.16,1.,.88)*pow(phase,27.)*sunlit*.67;
  col+=vec3(.001,.023,.034)*vent()*bell(1.8*dir.x)*bell(2.*dir.y);
  // Dappled ceiling seen at a grazing angle.
  if(dir.y>.23 && sunlit>.012){
    vec2 p=(eye.xz+dir.xz*(8.-eye.y)/dir.y)*.081;
    float h=waves(p);
    float ridge=1.-smoothstep(.006,.082,abs(h-.5));
    float caustic=texture(lightMap,p).r;
    float glint=smoothstep(.54,.72,h);
    float window=smoothstep(.23,.54,dir.y)*sunlit;
    vec3 surface=vec3(.023,.34,.42)*(.057+ridge*.47+h*h*.55+glint*.85+.19*caustic);
    surface+=vec3(.64,1.4,1.42)*(.05+ridge*.65+glint*1.35+.49*caustic)*pow(phase,12.);
    col=mix(col,surface,window*.94);
  }
  color=vec4(col,1.);
}`)
const blit=program(screen,`
uniform sampler2D src;
in vec2 uv;
out vec4 color;
void main(){ color=texture(src,uv); }`)
const down=program(screen,`
uniform sampler2D src;
uniform float first;
in vec2 uv;
out vec4 color;
void main(){
  vec2 t=1./vec2(textureSize(src,0));
  vec3 x=texture(src,uv).rgb*4.;
  x+=texture(src,uv+t).rgb+texture(src,uv-t).rgb;
  x+=texture(src,uv+t*vec2(1,-1)).rgb+texture(src,uv+t*vec2(-1,1)).rgb;
  x*=.125;
  float peak=max(max(x.r,x.g),x.b);
  color=vec4(x*mix(1.,smoothstep(.08,.72,peak),first),1.);
}`)
const up=program(screen,`
uniform sampler2D src;
in vec2 uv;
out vec4 color;
void main(){
  vec2 t=1./vec2(textureSize(src,0));
  vec3 x=texture(src,uv).rgb*4.;
  x+=texture(src,uv+t.xy).rgb+texture(src,uv-t.xy).rgb;
  x+=texture(src,uv+t*vec2(1,-1)).rgb+texture(src,uv+t*vec2(-1,1)).rgb;
  x+=(texture(src,uv+t*vec2(0,1)).rgb+texture(src,uv-t*vec2(0,1)).rgb
    +texture(src,uv+t*vec2(1,0)).rgb+texture(src,uv-t*vec2(1,0)).rgb)*2.;
  color=vec4(x*.057,1.);
}`)
const finish=program(screen,shared+`
uniform sampler2D src, glow;
in vec2 uv;
out vec4 color;
vec3 film(vec3 x){
  return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);
}
float value(vec3 c){return dot(c,vec3(.22,.67,.11));}
void main(){
  vec2 t=1./resolution;
  vec3 center=texture(src,uv).rgb;
  vec3 n=texture(src,uv+vec2(0,t.y)).rgb, s=texture(src,uv-vec2(0,t.y)).rgb;
  vec3 e=texture(src,uv+vec2(t.x,0)).rgb, w=texture(src,uv-vec2(t.x,0)).rgb;
  vec2 slope=vec2(value(n-s),value(w-e));
  float contrast=length(slope);
  vec2 along=.65*t*slope/max(.001,contrast);
  vec3 pair=.5*(texture(src,uv+along).rgb+texture(src,uv-along).rgb);
  vec3 c=mix(center,pair,.48*smoothstep(.028,.34,contrast));
  vec3 bloom=texture(glow,uv).rgb;
  c+=bloom*mix(.15,.105,day());
  vec2 v=uv*2.-1.;
  c*=1.-.26*dot(v,v);
  c=pow(film(max(c,vec3(.0))),vec3(.4545));
  vec3 seed=fract(vec3(gl_FragCoord.xyx)*.1031+fract(time*12.));
  seed+=dot(seed,seed.yzx+33.33);
  c+=(fract((seed.x+seed.y)*seed.z)-.5)*.025;
  color=vec4(c+vec3(.002,.008,.019),1.);
}`)
let sky,main,levels
export function resize(w,h,low){
  if(sky) [sky,main,...levels].forEach(f=>f.destroy())
  const scale=low?.45:.7
  sky=target(w*scale,h*scale)
  main=target(w,h,true)
  levels=Array.from({length:low?4:5},(_,i)=>target(w>>(i+1),h>>(i+1)))
  state.resolution=[w,h]
  state.steps=low?7:16
}
export function begin(){
  gl.disable(gl.DEPTH_TEST)
  gl.disable(gl.BLEND)
  if(state.layer<1.25){
    map.use()
    gl.clearColor(0,0,0,0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    blend(true)
    focusRays()
    rays.draw()
    gl.disable(gl.BLEND)
    pass(caustics,webs,map)
  }
  bind(2,caustics.texture)
  pass(sky,column)
  bind(1,sky.texture)
  pass(main,blit,sky)
  gl.depthMask(true)
  gl.clear(gl.DEPTH_BUFFER_BIT)
  gl.enable(gl.DEPTH_TEST)
  return main
}
export function end(){
  gl.disable(gl.DEPTH_TEST)
  gl.disable(gl.BLEND)
  levels.forEach((dst,i)=>pass(dst,down,i?levels[i-1]:main,{first:i===0?1:0}))
  blend(true)
  for(let i=levels.length-1;i>0;i--) pass(levels[i-1],up,levels[i])
  gl.disable(gl.BLEND)
  bind(4,levels[0].texture)
  pass(null,finish,main)
}
