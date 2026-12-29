import {relax} from './constraints.js'
import {gl, state, blend, mesh, quadGrid, program, shared, random, TAU} from './gl.js'

const common=shared+`
uniform vec3 anchor, tint, fire;
uniform mat3 body;
uniform float size, beat, life, phase;
float fold(float a,float v) {
  return (cos(16.*a+v*.6)*.024+cos(32.*a)*.007+sin(8.*a)*.019)*v*v;
}
vec3 world(vec3 q){return anchor+body*q*size;}
`
const halo=program(common+`
out vec2 delta;
void main(){
  delta=vec2(gl_VertexID%2,gl_VertexID/2)*2.-1.;
  gl_Position=project(anchor+size*2.3*(basis[0]*delta.x+basis[1]*delta.y));
}`,common+`
in vec2 delta;
out vec4 color;
void main(){
  float d2=dot(delta,delta);
  float haze=.078*exp(-d2*8.)+.013*exp(-d2*3.);
  color=vec4((.76*tint+.24*fire)*haze*(.74+.39*beat)*life*trans(max(0.,length(anchor-eye)-7.)),0.);
}`)
const hood=program(common+`
layout(location=0) in vec2 polar;
out vec3 wp, norm;
out vec2 st;
uniform float inside;
void main(){
  float a=polar.x*TAU, v=polar.y;
  float ripple=sin(2.*a+phase)*.034+cos(5.*a-time*.7)*.014;
  float lip=v*v*v;
  float lobe=fold(a,v);
  float arc=v*(1.73+.14*beat);
  float frill=.014*sin(48.*a+3.*cos(16.*a+phase));
  float r=sin(arc)*(.994-.119*beat*lip+lobe+.021*sin(4.*a+phase)*v);
  float h=cos(arc)*(.816+.09*beat)+(lobe*1.48+ripple)*lip;
  h+=.022*cos(phase-8.*v)*v+frill*lip*lip;
  if(inside>.5){
    arc=v*2.14;
    r=(.325+.119*cos(4.*a+.43*sin(phase))+.037*sin(16.*a+v*2.))*sin(arc);
    h=cos(arc)*.456+.108+sin(8.*a)*.103*v;
  }
  vec2 d=vec2(cos(a),sin(a));
  vec3 local=vec3(r*d.x,h,r*d.y);
  vec2 dn=d+vec2(-d.y,d.x)*(.087*sin(a*16.)+.044*sin(32.*a))*v;
  norm=body*vec3(sin(arc)*dn.x,cos(arc),sin(arc)*dn.y);
  wp=world(local);
  st=vec2(a,v);
  gl_Position=project(wp);
}`,common+`
in vec3 wp,norm;
in vec2 st;
out vec4 color;
uniform float inside;
float line(float s,float width){
  float f=max(fwidth(s),.0004);
  return (1.-smoothstep(width*.4,width+f*.68,abs(s)))*min(1.,width*2.3/f);
}
void main(){
  vec3 N=normalize(norm);
  vec3 V=normalize(eye-wp);
  float d=length(eye-wp);
  float a=st.x, v=st.y;
  float nd=dot(V,N);
  float rim=pow(1.-abs(nd),2.2);
  vec2 disc=vec2(cos(a),sin(a))*v;
  vec4 noise=texture(texNoise,disc*.83+time*.009);
  vec4 fine=texture(texNoise,disc*2.35);
  float swell=sin(v*7.-phase*1.19+.42*sin(4.*a));
  float wave=pow(.5+.5*swell,7.);
  float canopy=sin(PI*v);
  float part=a*8.+.32*sin(v*6.+a*4.)+.33*(noise.r-.5);
  float ray=cos(part);
  float primary=line(sin(part*.5),.046);
  float minor=line(sin(part*2.+.6*sin(part)+.15*noise.g),.08);
  float fork=abs(sin(part*2.))+sin(v*25.+a*8.)*.24+noise.g*.28;
  float braid=line(sin(12.*v+3.*fork+4.*noise.r),.095);
  float tissue=sin(part*5.+noise.r*8.+v*7.)*.5+.5;
  float edge=line(1.-v,.008);
  // Narrow channels diverge from the main ribs and merge at the margin.
  float knots=sin(part*2.+noise.g*.49);
  float branch=line(abs(knots)-(.15+.66*smoothstep(.37,.75,v)+.12*sin(14.*v+3.*noise.b)),.036);
  float lace=line(sin(a*48.+v*46.+noise.r*17.+2.*noise.g),.14);
  float skirt=smoothstep(.73,.93,v);
  float granules=smoothstep(.69,.98,fine.a)*smoothstep(.38,.72,noise.g);
  float wall=.26+.74*sqrt(max(.0,1.-v*v));
  float backlight=pow(.5+.5*dot(N,normalize(vec3(-.72,.84,-.43))),3.);
  vec3 scatter=(1.-exp(-vec3(1.93,2.2,3.3)*wall))*(tint*.52+vec3(.12,.26,.71));
  
  float seam=bell((v-.94)*24.);
  float band=bell((v-.842-.043*cos(a*16.)-.018*noise.g)*105.);
  // Tiny photophores in jittered rings, measured in units of the hood.
  vec2 p=vec2(st.x/TAU*88.,v*19.);
  vec2 cell=floor(p);
  vec4 jitter=textureLod(texNoise,(cell+.5)*.064,0.);
  vec2 b=fract(p)-.2-jitter.ba*.6;
  float dotRadius=.027+.167*jitter.r;
  float aa=max(fwidth(p.y),fwidth(p.x));
  float spots=(1.-smoothstep(dotRadius*.35,dotRadius+.48*aa,length(b)))
              *smoothstep(.42,.71,jitter.g)*min(1.,.32/max(.001,aa));
  vec3 ice=mix(tint,vec3(.19,.82,1.),.31+.19*sin(8.*nd+4.*v));
  vec3 pearl=mix(tint,fire,.34+.31*cos(nd*6.+v*5.+noise.g*.8));
  float alpha=.19+rim*.42+.07*ray+.16*canopy;
  vec3 c;
  if(inside<.5){
    float coat=.031+.03*ray+.017*noise.g+.021*tissue+.066*wave;
    c=pearl*coat*(.38+noise.r);
    c+=ice*(.58+wave*.55)*rim*rim*(.6+noise.g);
    c+=scatter*(.037+backlight*.171)*(1.24-.64*noise.g);
    c+=ice*(.16*branch*canopy+.24*lace*skirt+.33*granules)*(1.+wave);
    c+=mix(fire,ice,v)*(.34*primary+.123*minor+.061*braid)*smoothstep(.03,.33,v);
    c+=fire*(.06+.26*wave)*bell(v*3.5);
    c+=mix(fire,tint,.28)*(band*.31+seam*.26)*(.44+noise.g+.36*ray);
    c+=ice*(edge*2.4+spots*(1.25+wave*2.)*smoothstep(.13,.65,v));
    c+=mix(fire,ice,.59)*(.48*pow(noise.b,4.)+.42*pow(fine.b,4.))*(.12+seam+rim);
    float sheen=pow(sat(dot(reflect(-V,N),normalize(vec3(-.55,.7,.42)))),18.);
    c+=vec3(.24,.74,1.)*sheen*pow(.33+.71*noise.g,2.)*(.31+day());
    c*=nd<0.?.22:1.;
    alpha+=.13*edge;
  }else{
    float pleat=.5+.5*sin(a*32.+v*11.+noise.r*6.);
    c=mix(fire,tint,.041+.23*v)*(.11+pleat*.22+.19*wave+rim*.69+spots*.61+edge*.79)*(.38+.83*noise.g+.26*ray);
    alpha=.38;
  }
  vec3 filterColor=trans(max(0.,d-9.)*1.7)*life;
  color=vec4(c*filterColor,alpha*life*exp(-max(d-9.,0.)*.09));
}`)
const large=quadGrid(208,48,(u,v)=>[u,v])
const small=quadGrid(56,19,(u,v)=>[u,v])

// Each fluted ribbon grows on the centerline of one constrained strand.
// Hairline widths use a coverage factor so fine tendrils survive downsampling.
const trailing=program(common+`
layout(location=0) in vec3 point;
layout(location=1) in vec3 tangent;
layout(location=2) in vec4 attrs;
out vec4 detail;
out float strength, distanceToEye;
void main(){
  float u=attrs.x, t=attrs.y, id=attrs.z, width=attrs.w;
  bool fan=id<5.;
  float along=t*(16.+2.*id)+time*.92+id*7.;
  vec3 base=world(point);
  vec3 normal=normalize(body*tangent);
  vec3 side=normalize(cross(normal,normalize(eye-base)));
  vec3 other=cross(normal,side);
  vec3 off;
  float pixel=2.*length(eye-base)/(resolution.y*focus);
  if(fan){
    float w=width*(1.-t*t)*(.83+.25*sin(along*.86)+.12*sin(along*3.6));
    vec3 R=side*cos(along)+other*sin(along);
    vec3 B=side*sin(along)-other*cos(along);
    off=(u*R+B*(.39*sin(u*5.+along*1.54)+.44*cos(along*4.+u)*u))*w*size;
    strength=1.;
  }else{
    float gems=pow(.5+.5*sin(t*(157.+mod(id,5.)*27.)-phase*2.),4.);
    float strand=width*(1.-pow(t,3.))*size*(.82+.53*gems);
    float w=max(pixel*.76,strand);
    off=w*side*u;
    strength=min(strand/(pixel*.76),1.);
  }
  vec3 p=base+off;
  detail=vec4(u,t,id,along);
  distanceToEye=length(eye-p);
  gl_Position=project(p);
}`,common+`
in vec4 detail;
in float strength, distanceToEye;
out vec4 color;
void main(){
  float u=detail.x,t=detail.y,id=detail.z,w=detail.w;
  float pulse=pow(.5+.5*cos(11.*t-phase+id*4.),4.);
  float fade=1.-smoothstep(.64,1.,t);
  float k,alpha;
  vec3 c;
  if(id<5.){
    float edge=pow(abs(u),3.);
    float ruffle=.5+.5*sin(t*171.+w*.74+u*3.+3.*sin(w*2.4));
    float fibre=pow(.5+.5*sin(u*25.+w*.8+ruffle*3.),4.);
    float tex=texture(texNoise,vec2(t*2.4,id+.12*u)).g;
    c=mix(fire,tint,sat(.14+.93*t+.2*sin(w*.6)));
    k=(.03+.123*ruffle+.135*fibre+edge*(.13+.66*ruffle)+.1*pulse)*(.23+tex);
    alpha=.31+.33*edge;
  }else{
    float bead=pow(.5+.5*sin(t*(157.+mod(id,5.)*27.)-phase*2.),14.);
    float x=fract(id*.382);
    c=mix(tint,fire,smoothstep(.38,.92,x));
    c=mix(c,vec3(.66,.91,1.),.1+.23*pulse);
    k=(.184+.154*x+.28*pulse+bead*1.27)*(1.-u*u)*strength;
    alpha=.29*strength*(1.-u*u);
  }
  float dist=max(0.,distanceToEye-9.);
  color=vec4(k*c*trans(dist*1.48),alpha*exp(-dist*.09))*life*fade;
}`)

const colors=[
  [[.009,.55,1.18],[1.42,.066,.30]], // cyan / coral
  [[.14,.46,1.53],[1.45,.14,.85]],
  [[.015,1.06,.98],[.13,.34,1.58]],
  [[1.04,.028,.36],[1.57,.32,.025]],
  [[.31,.16,1.55],[.034,1.06,1.43]],
  [[1.03,.28,.073],[1.92,.53,.12]]
]

const rng=random(385)
const bodies=[]
class Medusa{
  constructor(x,y,z,size,tilt,pitch,palette,offset,flow=0){
    Object.assign(this,{x,y,z,size,tilt,pitch,palette,offset,flow})
    this.major=size>1
    this.strands=[]
    const hairs=this.major?32:(size>.5?16:8)
    const arms=this.major?5:3
    const segments=this.major?72:25
    const idx=[]
    let count=0
    for(let j=-arms;j<hairs;j++){
      const arm=j<0
      const id=arm?j+arms:j+5
      const a=TAU*(arm?id/arms:j/hairs)
      const n=segments*(arm?(this.major?4:2):1)
      const span=(arm?1.56+rng()*1.19:1.4+rng()*2.22)*(this.major?1:1.15)
      const r=arm?.13+rng()*.11:.71+rng()*.26
      const width=arm?.142+rng()*.074:.0035+.009*rng()**2
      const cols=arm?(this.major?10:4):1
      const q=new Float32Array(3*(n+1))
      for(let i=0;i<=n;i++){
        for(let k=0;k<=cols;k++){
          if(i<n&&k<cols) idx.push(count,count+1,count+cols+1,count+1,count+cols+2,count+cols+1)
          count++
        }
      }
      this.strands.push({a,id,n,arm,span,r,width,cols,q,prev:q.slice()})
    }
    this.data=new Float32Array(count*10)
    this.mesh=mesh([3,3,4],this.data,idx,true)
  }
  simulate(t,beat,dt){
    const {sin,cos}=Math
    const steps=Math.min(5,Math.ceil(dt*60))
    const delta=steps?dt/steps:0
    const reset=this.last===undefined||Math.abs(this.last-t)>.28
    const stepRatio=this.prevStep?Math.min(1.8,delta/this.prevStep):1
    this.prevStep=delta
    this.last=t
    let cursor=0
    const data=this.data
    for(const s of this.strands){
      const {a,arm,r,span,q,prev,n,id,cols,width}=s
      const reach=r*(arm?1:.97-.145*beat)
      const x0=cos(a)*reach, z0=sin(a)*reach, y0=arm?.04:-.14-.143*beat
      const len=span/n
      // Drag towards a travelling current, with inertia and stretch constraints.
      for(let iter=0;iter<(reset?1:steps);iter++){
        q[0]=x0;q[1]=y0;q[2]=z0
        const damping=Math.exp(-delta*7.5)*(iter===0?stepRatio:1)
        const force=delta*delta*43
        for(let i=1;i<=n;i++){
          const v=i/n, f=3*i, k=v*span, w=k*3.7-t*1.37
          const pull=1-Math.exp(-k*1.8)
          const wave=sin(w*.63+this.offset)*.21+sin(w*(1.12+.16*sin(id))+a)*.147
          const turn=w*.84+id*3.9+.58*sin(w+id)
          const flutter=(arm?.141:.108)*sin(turn)+.044*cos(3.*turn)
          const drift=this.flow*k*.23+.104*sin(t*.58+this.offset-k)*k+.058*sin(k*4.+a)*k
          const tx=x0*(1.-.31*pull)+drift+(wave+flutter)*pull
          const ty=y0-k*(arm?.87:.91)
          const tz=z0*(1.-.4*pull)+pull*(.20*cos(t*.89+a-k*2.6)+.1*sin(turn))
          if(reset){
            q[f]=prev[f]=tx;q[f+1]=prev[f+1]=ty;q[f+2]=prev[f+2]=tz
          }else{
            for(let j=0;j<3;j++){
              const at=f+j,old=q[at]
              const goal=j===0?tx:j===1?ty:tz
              q[at]=old+(old-prev[at])*damping+(goal-old)*force
              prev[at]=old
            }
          }
        }
        relax(q,prev,n,len,reset)
      }
      for(let i=0;i<=n;i++){
        const at=i*3, lo=Math.max(at-3,0), hi=Math.min(at+3,n*3)
        for(let k=0;k<=cols;k++){
          data[cursor++]=q[at];data[cursor++]=q[at+1];data[cursor++]=q[at+2]
          data[cursor++]=q[hi]-q[lo];data[cursor++]=q[hi+1]-q[lo+1];data[cursor++]=q[hi+2]-q[lo+2]
          data[cursor++]=2*k/cols-1;data[cursor++]=i/n;data[cursor++]=id;data[cursor++]=width
        }
      }
    }
    this.mesh.update(data)
  }
  draw(t,dt,life){
    const {sin,cos}=Math
    const {x,y,z,size,tilt,pitch,palette,offset}=this
    const phase=t*(1.57+offset*.073)+offset
    const beat=(.5+.5*sin(phase))**1.44
    const anchor=[x+size*.17*sin(t*.42+offset),y+size*(.107*sin(t*.71+offset)-.074*cos(phase)),z+.28*sin(t*.36+offset)]
    const angle=tilt+.091*sin(t*.55+offset)
    const ax=pitch+.077*cos(t*.47+offset)
    const c=cos(angle),s=sin(angle),u=cos(ax),v=sin(ax)
    const body=[c,s,0,-s*u,c*u,v,s*v,-c*v,u]
    const [tint,fire]=colors[palette]
    const uniforms={anchor,size,body,tint,fire,phase,beat,life}
    const dome=this.major?large:small
    this.simulate(t,beat,dt)
    gl.bindVertexArray(null)
    halo(uniforms)
    gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
    gl.enable(gl.CULL_FACE)
    gl.cullFace(gl.BACK)
    hood({...uniforms,inside:0})
    dome.draw()
    gl.cullFace(gl.FRONT)
    hood.set({inside:1})
    small.draw()
    gl.disable(gl.CULL_FACE)
    trailing(uniforms)
    this.mesh.draw()
    gl.enable(gl.CULL_FACE)
    gl.cullFace(gl.FRONT)
    hood({inside:0})
    dome.draw()
    gl.disable(gl.CULL_FACE)
  }
}
const groups=[
  [
    [1.38,.73,0,1.64,-.365,-.17,0,.2,-.55],
    [-3.38,.36,-3.9,.84,.33,-.25,1,4,.32],
    [4.07,-.96,-2.6,.55,-.37,.13,2,3.1],
    [-1.95,3.22,-9.3,.56,.42,.14,2,1],
    [-2.23,-2.4,-6.3,.33,.29,-.2,4,5],
    [8.31,3.65,-7.8,.45,-.42,-.12,1,.8]
  ],[
    [-.96,.79,.2,1.90,.32,-.165,3,2,.32],
    [3.86,-.06,-1.65,.83,-.43,-.4,4,1,-.3],
    [-4.46,-.64,-2.9,.61,.27,.13,1,4],
    [3.64,2.96,-5,.59,.16,.26,0,1.1],
    [6.85,-1.78,-6.2,.43,-.43,-.14,3,4],
    [-5.46,3.36,-5.3,.59,.12,-.1,4,3],
    [-3.56,-2.96,-7.4,.36,-.26,-.29,1,3.7],
    [6.9,4.52,-9,.33,.15,.2,1,2]
  ],[
    [2.4,1.22,-.5,1.21,-.24,-.35,0,5,-.53],
    [.11,2.15,-4.4,.5,.28,-.38,5,1.9],
    [-.93,-1.23,-5.91,.39,-.21,.05,2,1.7]
  ],[
    [4.72,.65,-1.93,.58,-.32,-.12,4,4.6],
    [-5.24,1.17,-3,.56,.37,-.3,1,3.2],
    [-5.03,4.54,-7,.46,.24,.13,4,2.3],
    [7.61,3.39,-6,.39,-.37,-.2,0,2.8]
  ]
]
groups.forEach((items,i)=>items.forEach(([x,y,...rest])=>bodies.push(new Medusa(x,y-16*i,...rest))))
// Sparse swimmers in the vertical gaps keep the eye moving on a long dive.
for(let level=0;level<3;level++){
  let s=level===1?1:-1
  bodies.push(new Medusa(s*2.11,-16*level-8,-1.6,.82,-s*.4,-.24,2+level,2.16))
  bodies.push(new Medusa(-s*1.55,-16*level-6.65,-3.3,.48,s*.32,-.15,1,3.9))
  bodies.push(new Medusa(-s*3.45,-16*level-9.86,-2.6,.37,s*.2,-.21,0,1.82))
}
export function medusae(dt){
  gl.depthMask(false)
  blend()
  const eye=state.eye
  const distance=b=>(b.x-eye[0])**2+(b.y-eye[1])**2+(b.z-eye[2])**2
  bodies.sort((a,b)=>distance(b)-distance(a))
  for(const b of bodies){
    const delta=b.y+16*state.layer
    const life=Math.min(1,(13-Math.abs(delta))*.21)
    const q=state.basis,e=state.eye
    const viewDepth=q[6]*(b.x-e[0])+q[7]*(b.y-e[1])+q[8]*(b.z-e[2])
    const vertical=q[3]*(b.x-e[0])+q[4]*(b.y-e[1])+q[5]*(b.z-e[2])
    if(viewDepth < -4*b.size || Math.abs(vertical)>Math.max(0,viewDepth)/state.focus+4.5*b.size) continue
    if(life>.001) b.draw(state.time,dt,life)
  }
}
