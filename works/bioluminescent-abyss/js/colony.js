import {relax} from './constraints.js'
// A colonial swimmer. Pairs of swimming bells give way to much smaller feeding
// units. All attachments sample the same moving spine in world space.
import {gl, mesh, program, shared, blend, state, TAU} from './gl.js'

const {cos,sin,exp,pow}=Math
function spine(t,time){
  return [2.18-3.48*sin(t*6.04)-3.25*t+.33*sin(time*.71-7.*t),
          -46.17-t*5.42-1.41*pow(t,6)+.32*sin(12*t+time*.82)+.49*sin(13.4*t-.63),
          .18-1.71*cos(9*t+time*.49)]
}
function frame(t,time){
  const pos=spine(t,time)
  const q=spine(t+.001,time)
  const z=pos.map((v,i)=>q[i]-v)
  let len=Math.hypot(...z)
  const f=z.map(v=>v/len)
  const s=Math.hypot(f[0],f[1])
  const a=[f[1]/s,-f[0]/s,0]
  const b=[-f[2]*f[0]/s,-f[2]*f[1]/s,s]
  const twist=14*t+.57*cos(t*14-time)
  const c=cos(twist),d=sin(twist)
  const x=a.map((v,i)=>v*c+b[i]*d)
  const y=b.map((v,i)=>v*c-a[i]*d)
  return {pos,x,y,f}
}
const sacs=program(shared+`
layout(location=0) in vec3 point;
layout(location=1) in vec3 normal;
layout(location=2) in vec4 data;
out vec3 N,V;
out vec4 detail;
void main(){
  N=normal;
  V=eye-point;
  detail=data;
  gl_Position=project(point);
}`,shared+`
in vec3 N,V;
in vec4 detail;
out vec4 color;
void main(){
  float u=detail.x,v=detail.y,t=detail.z,k=detail.w;
  float g=abs(dot(normalize(N),normalize(V)));
  float rim=pow(1.-g,2.7);
  float fire=pow(.5+.5*cos(26.*t-2.5*time),3.);
  float stripes=pow(.5+.5*cos(10.*u+1.6*sin(v*5.)),9.);
  float band=bell((v-.78)*25.);
  float node=bell((v-.4)*6.);
  vec3 pearl=mix(vec3(.05,1.3,.76),vec3(.044,.29,1.46),.5+.5*cos(t*22.+v*3.+time*.92));
  vec3 ember=mix(vec3(1.4,.33,.064),vec3(1.21,.06,.48),.5+.5*cos(t*30.+time));
  float spots=smoothstep(.68,.9,texture(texNoise,vec2(u*.84,v*.77)).b);
  vec3 c=.54*spots*pearl+pearl*(.024+.43*rim+.17*stripes+.40*band)*(.51+.65*fire);
  c+=ember*(.07+fire*.72)*node*g;
  c+=mix(ember,pearl,.68)*k*(.088+.36*fire);
  color=vec4(c,.23+.46*rim);
}`)
const silk=program(shared+`
layout(location=0) in vec3 point;
layout(location=1) in vec3 data;
out vec3 info;
void main(){
  info=data;
  gl_Position=project(point);
}`,shared+`
in vec3 info;
out vec4 color;
void main(){
  float h=info.x;
  vec3 a=mix(vec3(.017,.73,1.),vec3(.52,.031,.53),info.y);
  float dots=pow(.5+.5*cos(h*156.+info.z),18.);
  float pulse=.5+.5*cos(9.*h-1.5*time+info.z*.23);
  color=vec4(a*(.07+.57*dots+.36*pulse)*(1.-h*h),.12);
}`)
const units=[],idx=[]
let vertexCount=0
function addUnit(t,side,r,w,n,m,axis=false){
  units.push({t,side,r,w,n,m,axis})
  for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
    const p=vertexCount++
    if(i<n&&j<m)idx.push(p,p+1,p+m+1,p+1,p+m+2,p+m+1)
  }
}
addUnit(.002,0,.33,.48,28,36)
for(let i=0;i<57;i++){
  let t=(i+.7)/58
  let radius=.315*exp(-t*3.5)+.05
  for(let side of [-1,1])addUnit(t,side,radius,.36*exp(-t*2.)+.04,14,22)
  addUnit(t,0,.049*exp(-t)+.014,.23,6,8,true)
}
const vertices=new Float32Array(vertexCount*10)
const zooids=mesh([3,3,4],vertices,idx,true)
const strands=[],links=[]
for(let i=0;i<86;i++){
  const n=51,t=.144+i*.009
  const p=new Float32Array(3*(n+1))
  strands.push({t,p,prev:p.slice(),n,len:.59+3.43*(.5+.5*sin(i*25.7))*(1.05-t)})
  for(let j=0;j<n;j++){
    const k=(i*(n+1)+j)*2
    links.push(k,k+1,k+2,k+1,k+3,k+2)
  }
}
const lines=new Float32Array(86*52*2*6)
const net=mesh([3,3],lines,links,true)
let last=-1,previousStep=0
function tentacles(time,dt){
  const init=last<0||Math.abs(time-last)>.25
  last=time
  let count=0
  const steps=Math.ceil(dt*60)
  const d=steps?dt/steps:0
  const damp=exp(-d*9)
  const ratio=previousStep?Math.min(1.8,d/previousStep):1
  previousStep=d
  strands.forEach(({t,p,prev,n,len},i)=>{
    const {pos,x}=frame(t,time)
    const off=(i%2?1:-1)*exp(-t*3.5)*.31
    const ds=len/n
    for(let k=0;k<(init?1:steps);k++){
      // Solve relative to the spine. Translation of the whole colony should
      // never inject an impulse into all the short, lightweight tethers.
      for(let j=0;j<3;j++)p[j]=off*x[j]
      for(let j=1;j<=n;j++){
        const a=j/n,b=a*len,u=time*.9-b*3.-t*13.
        const f=j*3
        const dx=b*(.25+.26*sin(u*.56))+.122*sin(u+i)*a
        const dz=b*.16*cos(i+u)
        for(let axis=0;axis<3;axis++){
          const g=f+axis
          const target=p[axis]+(axis===0?dx:axis===1?-b:dz)
          const old=p[g]
          p[g]=init?target:old+(old-prev[g])*damp*(k===0?ratio:1)+(target-old)*d*d*46
          prev[g]=init?target:old
        }
      }
      relax(p,prev,n,ds,init)
    }
    for(let j=0;j<=n;j++){
      for(let side of [-1,1]){
        lines[count++]=pos[0]+p[j*3]+side*.011*(1.-j/n*.87)
        lines[count++]=pos[1]+p[j*3+1]
        lines[count++]=pos[2]+p[j*3+2]
        lines[count++]=j/n
        lines[count++]=(i%5)*.23
        lines[count++]=i
      }
    }
  })
  net.update(lines)
  silk()
  net.draw()
}
export function colony(dt){
  if(state.layer<2.21)return
  const time=state.time
  let index=0
  for(const {t,side,r,w,n,m,axis} of units){
    const {pos,x,y,f}=frame(t,time)
    const phase=cos(t*26.-time*2.5)
    for(let j=0;j<=n;j++){
      const v=j/n,a=v*(side?2.35:Math.PI)
      for(let i=0;i<=m;i++){
        const u=TAU*i/m
        const nx=sin(a)*cos(u),ny=sin(a)*sin(u),nz=-cos(a)
        const rad=r*(1+.081*cos(10*u)+phase*.125*v+.09*sin(132*t+u*3))
        const spread=side*r*(.7+v*.91+.1*sin(97*t+1.1*time))
        for(let k=0;k<3;k++)vertices[index++]=pos[k]+x[k]*(nx*rad+spread)+y[k]*ny*rad+f[k]*nz*w
        for(let k=0;k<3;k++)vertices[index++]=x[k]*nx+y[k]*ny+f[k]*nz
        vertices[index++]=u
        vertices[index++]=v
        vertices[index++]=t
        vertices[index++]=axis?1:0
      }
    }
  }
  zooids.update(vertices)
  blend()
  tentacles(time,dt)
  sacs()
  zooids.draw()
}
