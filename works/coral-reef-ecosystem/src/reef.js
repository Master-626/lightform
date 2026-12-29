import {gl, mesh, rng, unit, cross, dot, add, PI, TAU, clamp, program, cameraGLSL} from './gl.js'
import {waterGLSL} from './tides.js'

const {sin,cos,pow,abs,sqrt}=Math
const scale=(a,f)=>[a[0]*f,a[1]*f,a[2]*f]
const mix=(a,b,f)=>add(scale(a,1-f),b,f)
const white=[1.25,1.14,.86]
const limestone=[[.21,.21,.15],[.14,.19,.17],[.25,.168,.126],[.24,.25,.164],[.16,.11,.15]]
const acropora=[[1.18,.26,.064],[1.25,.077,.115],[.78,.18,.45],[1.16,.61,.125],[.18,.38,.8],[.52,.21,.67],[.88,.55,.32]]
const fans=[[1.26,.045,.017],[1.43,.18,.023],[.88,.03,.14],[.71,.15,.4]]
const plates=[[.76,.122,.094],[.47,.102,.36],[.59,.26,.146],[.685,.375,.092],[.29,.48,.245]]
const tubes=[[.86,.065,.025],[.38,.08,.55],[1.3,.43,.015],[.94,.17,.032]]
const brains=[[.4,.57,.095],[.067,.61,.42],[.79,.45,.105],[.23,.55,.115]]
const greens=[[.04,.3,.146],[.115,.415,.082],[.042,.36,.285],[.315,.435,.06]]
const sand=(x,z)=>.16*sin(x*1.1+z*.37)+.15*sin(z*.83)+.17*sin(x*.7-z*.51)+.016*cos(z*11+x*2)
const random=rng(273441),bud=rng(77865)
const range=(a,b)=>a+(b-a)*random()
const pick=p=>p[Math.floor(random()*p.length)]
const color=c=>scale(pick(c),range(.67,1.15))

// Site centers, footprint radius, height. The channel snakes between raised ledges.
export const sites=[
 [-5.2,3.25,2.64,2.34],[5.1,2.7,2.62,1.82],[-2.8,5.39,1.52,.92],[3.15,5.79,1.45,.76],
 [-6.5,-1.33,3.04,3.74],[6.9,-2.15,3.72,3.22],[-3.35,-3.7,1.86,1.06],
 [3.96,-6.8,2.48,1.96],[-8.6,-7.4,3.1,4.55],[-5.33,-9.2,2.7,2.12],
 [9.5,-9.5,3.65,5.54],[.35,-13.7,3.06,1.14],[-10.4,6.7,3.56,3.52],[10.4,5.43,3.43,3.06],
 [-4.4,12,2.4,2.1],[3.4,12.5,2.53,2.6],[-.2,16,4,1.15]
]

export function garden(){
  const data=[],idx=[],chunks=[]
  const frond=rng(8515)
  let start=0
  const vertex=(p,n,c,mat,sway=0)=>{
    data.push(p[0],p[1],p[2],n[0],n[1],n[2],c[0],c[1],c[2],mat,sway)
  }
  const stitch=(base,n,wrap=true)=>{
    for(let i=0;i<(wrap?n:n-1);i++){
      const a=base+i,b=base+(i+1)%n
      idx.push(a,b,a+n,b,a+n,b+n)
    }
  }
  function chunk(p,r,far=58){
    chunks.push({p,r,start,count:idx.length-start,far})
    start=idx.length
  }
  function bulb(p,size,col,mat=1,steps=10,amp=.16){
    const phase=random()*TAU
    const m=Math.floor(steps*.65)
    for(let j=0;j<=m;j++){
      const v=j/m*PI-PI*.5,y=sin(v),rho=cos(v),b=data.length/11
      for(let i=0;i<steps;i++){
        const a=i/steps*TAU,x=cos(a)*rho,z=sin(a)*rho
        const f=1+amp*(sin(6*x+phase+2*y)*cos(z*6+y*4)+.52*sin(x*9+z*8+phase+y))
        const q=add(p,[x*size[0],y*size[1],z*size[2]],f)
        let norm=unit([x/size[0],y/size[1],z/size[2]])
        norm=unit(add(norm,[sin(z*9+y*4+phase),cos(x*9+z*7+phase),sin(y*8-x*5)],amp*1.35))
        vertex(q,norm,scale(col,.36+.64*clamp(y*.8+.42)+range(-.055,.055)),mat)
      }
      if(j)stitch(b-steps,steps)
    }
  }
  // A tapered extension between two growth nodes. By carrying the bark tint to the
  // next generation, only the outermost growths take on the pale tip colour.
  function limb(p,q,r,s,c,d,n=5,m=2,wind=0,wind2=0,cap=false){
    const t=unit(add(q,p,-1))
    const h=unit(cross(t,abs(t[2])>.84?[1,0,0]:[0,0,1])),v=cross(h,t)
    const b=data.length/11
    for(let k=0;k<2;k++){
      for(let i=0;i<n;i++){
        const a=i*TAU/n,N=add(scale(h,cos(a)),v,sin(a))
        vertex(add(k?q:p,N,k?s:r),add(N,t,k&&cap?.62:.04),k?d:c,m,k?wind2:wind)
      }
    }
    stitch(b,n)
    if(cap) {
      for(let i=1;i<n-1;i++)idx.push(b+n,b+n+i,b+n+i+1)
    }
  }
  function antler(p,h,col,lod=1){
    const sides=lod?6:4, branches=lod?7:4,spread=range(.56,.96)
    const grow=(a,dir,len,r,level,c)=>{
      const last=level===0
      const b=add(a,dir,len)
      const end=last?mix(col,white,range(.48,.93)):scale(col,.65+.17*(3-level))
      limb(add(a,dir,-r*.37),b,r,last?r*.51:r*.77,c,end,sides,2,0,0,last)
      // Short corallites break up the smooth tubular silhouette in the near field.
      if(lod&&p[2]>1&&level<=1){
        for(let i=0;i<3;i++){
          const phase=i*2.4+bud()*2
          const d=unit(add(dir,[cos(phase),.63,sin(phase)],1.45))
          const foot=mix(a,b,.1+bud()*.72)
          const tip=add(foot,d,r*(1.44+bud()*1.39))
          limb(foot,tip,r*.49,r*.32,mix(c,end,.6),mix(col,white,.6),4,2,0,0,true)
        }
      }
      if(last){
        if(lod&&p[2]>1) limb(b,add(b,dir,r*.42),r*.51,r*.21,end,mix(end,white,.24),6,2,0,0,true)
        return
      }
      const ang=TAU*random()
      const forks=random()<.29?3:2
      for(let j=0;j<forks;j++){
        const phase=ang+j*TAU/forks
        const delta=range(.35,.85)
        const d=unit(add(dir,[cos(phase)*delta,range(.12,.52),sin(phase)*delta]))
        grow(add(b,dir,-len*(j?range(.06,.42):0)),d,len*range(.57,.89),r*range(.56,.8),level-1,end)
      }
    }
    for(let i=0;i<branches;i++){
      const a=i*2.4
      const dir=unit([cos(a)*spread,range(.27,1.2),sin(a)*spread])
      grow(add(p,dir,h*range(.015,.22)),dir,h*range(.29,.51),h*range(.045,.075),lod?3:2,scale(col,.32))
    }
  }
  function fan(p,h,c,angle=0,lod=1){
    const reach=range(.75,1.15)
    // A flexible branch grows lateral spurs. The high-detail colonies
    // also carry small, alternating polyps along the edges of each spur.
    function grow(a,theta,len,r,level){
      const x=sin(theta)*reach
      const b=add(a,[x*cos(angle),cos(theta),x*sin(angle)+range(-.38,.38)],len)
      const w=(v)=>pow(clamp((v[1]-p[1])/h),1.45)*h*.099
      const tint=mix(c,white,.089/(level+1))
      limb(add(a,unit(add(a,b,-1)),r*.9),b,r*1.23,r*.81,scale(tint,.57),tint,5,3,w(a),w(b))
      if(lod&&level<3){
        for(let j=0;j<3;j++){
          const off=theta+(bud()>.47?1:-1)*(.45+bud()*.93)
          const point=mix(a,b,bud()*.86)
          const dir=[sin(off)*cos(angle),cos(off),sin(off)*sin(angle)+.29*(bud()-.5)]
          const top=add(point,dir,len*(.16+.33*bud()))
          const budTint=mix(c,white,.13+.21*frond())
          limb(point,top,r*.88,r*.41,tint,budTint,4,3,w(point),w(top),true)
          if(level<2){
            for(let k=0;k<4;k++){
              const root=mix(point,top,.24+k*.23)
              const lift=off+(k%2?.92:-.96)
              const tip=add(root,[sin(lift)*cos(angle),cos(lift),sin(lift)*sin(angle)+frond()-.5],r*(1.13+frond()*1.78))
              limb(root,tip,r*.43,r*.24,tint,budTint,3,3,w(root),w(tip),true)
            }
          }
        }
      }
      if(lod && level===0){
        // Branchlets bridge the gaps at the edge of the fan.
        for(let k=0;k<3;k++){
          const arc=theta+(k-1)*.44+.34*(frond()-.5)
          const tip=add(b,[sin(arc)*cos(angle),cos(arc),sin(arc)*sin(angle)+.36*frond()],len*(.19+.47*frond()))
          limb(b,tip,r*.69,r*.25,tint,mix(tint,white,.26),4,3,w(b),w(tip),true)
        }
      }
      if(level<=0)return
      const n=(random()<.17)?3:2
      for(let j=0;j<n;j++){
        const bend=theta*.84+(j===2?range(-.1,.1):(j===1?-1:1)*range(.16,.61))
        grow(mix(a,b,j===2?.4:range(.72,1)),bend,len*range(.67,.937),r*.779,level-1)
      }
    }
    for(let i=-2;i<=2;i++)grow(p,i*.575,h*range(.24,.36),h*.0162,lod?5:3)
  }
  function table(p,s,c,lod=1){
    const n=lod?26:14
    const phase=random()*TAU
    const lean=range(-.18,.18)
    const rows=[[.01,-.072,.16],[.72,-.06,.32],[.99,.012,.75],[1,.056,1],[.92,.055,.81],[.54,.022,.66],[.002,.012,.5]]
    rows.forEach(([r,y,f],j)=>{
      const b=data.length/11
      for(let i=0;i<n;i++){
        const a=i*TAU/n
        const rad=r*(1+.11*sin(5*a+phase)+.054*cos(9*a-phase)+.089*sin(2*a))
        const wave=.087*sin(a*4+phase)+lean*cos(a)+.047*cos(9*a-phase)+.034*sin(6*a+phase)
        const Y=(y+wave*r+r*r*.115)
        const N=unit([cos(a)*(.36-r*.55),j<2?-1:j===2?.17:1,sin(a)*(.36-r*.55)])
        const tint=mix(scale(c,f),white,j===3?.53:j===4?.09:0)
        vertex(add(p,[cos(a)*rad,Y,sin(a)*rad*.873],s),N,scale(tint,range(.8,1.15)),4)
      }
      if(j)stitch(b-n,n)
    })
  }
  function lettuce(p,h,c,lod=1){
    for(let j=0;j<(lod?8:4);j++){
      const a=j*2.4,r=(1-j*.1)*.54
      table(add(p,[cos(a)*r,j*.082,sin(a)*r],h),h*range(.45,.77)*(1-j*.057),c,lod)
    }
  }
  function sponge(p,h,c){
    for(let k=0;k<7;k++){
      const theta=2.4*k,tilt=k*.061,g=h*range(.41,1.12)
      const width=range(.104,.174)
      const rows=[[0,.73,.29],[.37,1.08,.67],[.75,.9,.93],[.974,1,1],[1,.88,1],[.96,.65,.51],[.69,.58,.05],[.64,.001,.02]]
      rows.forEach(([y,r,f],j)=>{
        const b=data.length/11,n=10
        for(let i=0;i<n;i++){
          const a=TAU*i/n,u=cos(a),v=sin(a),d=r*width*(1+.062*sin(3*a+k))
          const o=[u*d+cos(theta)*tilt*(y+.56)+.043*sin(y*5+k),
            y+y*y*(.047*sin(3*a+k)+.022*cos(2*a)),v*d+sin(theta)*tilt*(y+.56)]
          const N=unit([u*(j<=4?1:-1),j===4?2:.16,v*(j<=4?1:-1)])
          vertex(add(p,o,g),N,mix(scale(c,f),white,j===4?.36:0),5)
        }
        if(j)stitch(b-n,n)
      })
    }
  }
  function brain(p,s,c){
    bulb(p,[s*.69,s*.61,s*.68],c,6,20,.072)
  }
  function grass(p,h,c,kelp=false){
    const n=kelp?9:5,count=kelp?11:12
    for(let i=0;i<count;i++){
      const a=i*2.4+random(),len=range(.45,1.22)*h,lean=range(.06,.56),width=len*range(.019,.066)
      for(let j=0;j<=n;j++){
        const t=j/n,twist=a+t*3.3
        const v=lean*(t*.72+.19+t*t*.46)
        const q=add(p,[v*cos(a)+.052*sin(6*t),t,v*sin(a)+.069*cos(4*t)],len)
        const b=data.length/11
        for(let k=-1;k<=1;k+=2){
          const w=width*(.025+pow(sin(PI*(t*.94+.06)),.58)*(1+.25*sin(20*t+k)))
          vertex(add(q,[cos(twist),.09*sin(t*20),sin(twist)],w*k),[sin(twist),.4,-cos(twist)],
            scale(c,(.13+1.1*t)*(.82+.18*k)),7,len*t*t*.169)
        }
        if(j)stitch(b-2,2,false)
      }
    }
  }
  // Relief under the sand is continuous across the entire orbit.
  const size=162
  for(let i=0;i<=size;i++){
    for(let j=0;j<=size;j++){
      const x=(j/size-.5)*61,z=(i/size-.5)*61-6
      const h=sand(x,z)
      vertex([x,h,z],unit([h-sand(x+.08,z),.08,h-sand(x,z+.08)]),[.78,.68,.46],0)
    }
    if(i)stitch((i-1)*(size+1),size+1,false)
  }
  chunk([0,0,0],48)
  // Distant reef crests and eroded columns fade into the blue.
  for(let k=0;k<37;k++){
    const a=k*2.4,r=range(16,30)
    const x=cos(a)*r,z=sin(a)*r-2,h=range(2.2,7.95)*(1-.72*clamp(1-abs(x)*.13))
    for(let i=0;i<5;i++){
      const g=h*range(.48,.97)
      const q=[x+range(-2.4,2.4),g*.39,z+range(-2.4,2.4)]
      bulb(q,[range(1.5,3.2),g*.67,range(1.25,3.1)],pick(limestone),1,10,.25)
      if(i<3)table(add(q,[0,g*.63,0]),range(.93,1.88),pick(plates),0)
    }
    chunk([x,h*.4,z],7)
  }
  function mound([x,z,r,h],id){
    const center=[x,0,z],lod=id<8
    bulb(center,[r,h*.92,r*.9],color(limestone),1,16,.109)
    for(let i=0;i<30;i++){
      const a=i*2.4,d=sqrt((i+.5)/30),t=h*sqrt(1-d*d)
      const s=r*range(.155,.388),sy=s*range(.53,1.27)
      const q=[x+d*r*cos(a),t-sy*.36,z+d*r*sin(a)*.932]
      bulb(q,[s,sy,s*.91],color(limestone),1,lod?11:8,.222)
      const o=add(q,[0,sy*.74,0])
      const f=range(.51,1.19)*r*.333
      const k=i%10
      if(k===0||k===5||k===3){
        antler(o,f*1.23,color(acropora),lod&&i<16)
      } else if(k===1||k===7){
        lettuce(o,f,color(plates),lod&&i<17)
      } else if(k===2){
        if(i===2||i===12)fan(o,f*1.99,color(fans),range(-1,1),0)
        else grass(o,f*1.77,color(greens),true)
      } else if(k===4&&lod){
        // Set the front-left sponge just seaward of the table colony.
        const base=id===0&&i===24?add(o,[.18,.025,.29]):o
        sponge(base,f*1.16,color(tubes))
      } else if(k===6){
        grass(o,f*range(1,2.49),color(greens),true)
      } else if(k===8){
        if(lod)brain(o,f,color(brains))
        else bulb(o,[f,f*.5,f],color(brains))
      } else {
        table(o,f*1.11,color(plates),lod)
      }
      if(lod){
        for(let j=0;j<3;j++){
          const small=add(q,[sin(j*2.1)*s*.73,sy*.46,cos(j*2.1)*s*.73])
          if(j===0)grass(small,range(.23,.64),color(greens))
          else {
            let g=s*range(.13,.36)
            bulb(small,[g,g*range(.57,1.33),g],pick(brains),j===1?6:1,7,.19)
          }
        }
      }
    }
    chunk(add(center,[0,h*.6,0]),r+1.71)
  }
  sites.forEach(mound)
  // Ledge colonies, with asymmetrical outlines chosen for the view across the pass.
  fan([-4.36,1.99,3.69],2.19,[1.48,.072,.008],-.28)
  fan([4.72,1.46,3.44],2.59,[1.21,.011,.163],.67)
  fan([3.24,.87,3.95],1.31,[1.33,.29,.012],.13)
  antler([-2.78,1.04,4.41],1.26,[1.36,.47,.044])
  antler([2.61,.69,3.29],1.21,[.44,.205,.85])
  lettuce([-4.01,1.46,4.31],.83,[.88,.13,.22])
  sponge([3.32,.75,4.88],1.21,[1.42,.246,.015])
  brain([-2.42,.79,5.41],1.04,[.52,.68,.064])
  grass([-5.05,1.41,4.7],2.62,[.18,.39,.125],true)
  grass([4.49,1.26,4.32],2.1,[.087,.28,.034],true)
  chunk([0,1.9,4],7)
  // Gravel aprons around the bases, with scattered shoots in the sand.
  for(let j=0;j<1000;j++){
    const x=range(-7.5,7.5),z=range(-10,8)
    const edge=sites.reduce((d,[a,b,r])=>Math.min(d,Math.hypot(x-a,z-b)-r),100)
    if(edge<-.48||(edge>1.06&&random()<.71))continue
    const p=[x,sand(x,z)-.057,z],r=range(.024,.25)*(edge>1?.5:1)
    if(j%6===0&&edge<1.52)grass(p,r*range(1.9,4.6),color(greens))
    else bulb(p,[r,r*range(.38,1.2),r],color(limestone),1,6,.24)
  }
  chunk([0,0,0],16)
  // Small encrusting colonies and additional foreground layers.
  const gardens=[
    [-3.43,1.02,5.48,.365],[3.77,1.42,4.63,.37],[-2.5,1.06,4,.27],
    [2.43,.59,5.6,.37],[-3.42,1.93,3.32,.32],[2.86,.63,2.96,.345]
  ]
  for(const [x,y,z,s] of gardens){
    const c=pick([[.11,.76,.5],[1.37,.32,.017],[1.08,.07,.148],[.81,.54,.092]])
    for(let k=0;k<57;k++){
      const phase=k*2.4,d=Math.sqrt(k/57)
      const a=[x+s*cos(phase)*d,y+s*(1-d*d*.81),z+s*sin(phase)*d]
      const r=s*range(.087,.22)
      bulb(a,[r,r*1.13,r],c,2,6,.062)
      bulb(add(a,[0,r*.91,0]),[r*.61,r*.37,r*.61],mix(c,white,.71),2,5,.04)
    }
  }
  antler([3.66,1.32,4.45],1.36,[1.21,.586,.069])
  antler([-3.52,.87,5.7],.83,[.12,.28,.84])
  lettuce([2.7,.47,4.91],.682,[.85,.11,.114])
  grass([-5.94,1.99,3.45],2.66,[.18,.34,.083],true)
  grass([4.97,1.63,2.45],2.1,[.13,.41,.15],true)
  for(const [x,y,z,s] of gardens)bulb([x,y-s*.42,z],[s*1.09,s*1.18,s],pick(limestone),1,11,.08)
  // Bulb-tipped anemones sit on the front ledges, with a darker, attached
  // foot and successively more flexible rings toward the crown.
  function anemone(p,r,col,tips){
    const count=92,n=6
    bulb(p,[r*.88,r*.32,r*.8],scale(col,.29),1,13,.105)
    for(let k=0;k<count;k++){
      const a=k*2.4,d=sqrt((k+.6)/count),height=(1-.46*d*d)*(.67+.52*frond())
      const radius=(.041+.054*frond())*r
      const phase=frond()*TAU
      const shade=scale(col,.55+.52*frond())
      for(const [t,s] of [[0,1.18],[.29,.91],[.65,.734],[.83,.95],[.94,1.03],[1,.39],[1.01,.02]]){
        const i0=data.length/11
        const u=d*(.65+.49*t)
        const center=add(p,[cos(a)*u+.107*sin(5*t+phase)*t,.116+t*height,sin(a)*u+.16*sin(4*t+phase)*t],r)
        for(let j=0;j<n;j++){
          const w=j/n*TAU
          const N=unit([cos(w),t>.92?(t-.92)*19:.07,sin(w)])
          const pigment=mix(scale(shade,.24+t*.83),tips,clamp((t-.78)*4.1))
          vertex(add(center,[cos(w),0,sin(w)],s*radius),N,pigment,8,r*.195*t*t)
        }
        if(t>0)stitch(i0-n,n)
      }
    }
  }
  anemone([-3.42,1.27,5.66],.59,[.21,.074,.68],[.325,1.32,1.1])
  anemone([2.32,.94,5.1],.57,[1.46,.153,.018],[1.48,.876,.351])
  anemone([2.13,.89,4.58],.34,[.59,.026,.265],[1.31,.54,.44])
  anemone([-2.06,.72,4.6],.405,[.017,.393,.244],[.856,1.18,.269])
  chunk([0,1.6,4.31],6.4)
  const vao=mesh(data,[3,3,3,1,1],idx)
  chunks.reverse()
  const total=idx.length
  return (cam)=>{
    gl.bindVertexArray(vao)
    if(!cam){gl.drawElements(gl.TRIANGLES,total,gl.UNSIGNED_INT,0);return}
    for(const {p,r,start,count,far} of chunks){
      const v=add(p,cam.eye,-1),d=dot(cam.forward,v)
      if(d<-r||d>far) continue
      if(abs(dot(v,cam.right))>cam.lens[0]*d+r*sqrt(1+cam.lens[0]**2))continue
      if(abs(dot(v,cam.up))>cam.lens[1]*d+r*sqrt(1+cam.lens[1]**2))continue
      gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_INT,start*4)
    }
  }
}

export function reefPasses(){
  const shadow=program(cameraGLSL+`
    layout(location=0) in vec3 pos;
    void main(){gl_Position=sunView(pos);}
  `, 'void main(){}','shadow')
  const opaque=program(cameraGLSL+`
    layout(location=0) in vec3 pos;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec3 color;
    layout(location=3) in float material;
    layout(location=4) in float sway;
    out vec3 p,N,C;
    flat out int mat;
    void main(){
      mat=int(material+.1);
      p=pos;
      p.xz+=sway*vec2(sin(time*1.24+pos.x*.76+pos.y*1.45+pos.z*.9),.57*sin(time+pos.y));
      N=normal; C=color;
      gl_Position=project(p);
    }`,cameraGLSL+waterGLSL+`
    in vec3 p,N,C;
    flat in int mat;
    uniform sampler2D shadowMap;
    out vec4 outputColor;

    float shade(vec3 pos,float ndl){
      vec3 q=sunView(pos).xyz*.5+.5;
      if(max(abs(q.x-.5),abs(q.y-.5))>.495)return 1.;
      float rad=.00087;
      float depth=q.z-.00031-.00048*(1.-abs(ndl));
      float v=0.;
      for(int i=0;i<6;i++){
        float a=float(i)*2.4;
        vec2 st=q.xy+vec2(cos(a),sin(a))*rad*sqrt(float(i)*.29);
        v+=smoothstep(-.00042,.00042,texture(shadowMap,st).x-depth);
      }
      return v*.16667;
    }
    void main(){
      vec3 n=normalize(N),V=normalize(eye-p);
      vec2 q=p.xz+p.y*vec2(.613,-.583);
      vec4 fine=texture(tides,q*2.24),rough=texture(tides,q*.51);
      float micro=fine.a*.62+rough.a*.38;
      float high=fb(q*7.83);
      vec3 c=C;
      float scatter=.04;
      float ao=1.;
      float rim=pow(1.-clamp(abs(dot(n,V)),0.,1.),3.);
      vec2 pert=(fine.rg-.5)*.58+(rough.rg-.5)*.51;
      if(mat==0){
        float dune=p.z*10.+p.x*2.65+sin(p.x*1.64+p.z)*1.2+3.*fb(p.xz*.086);
        float wave=sin(dune+.41*sin(dune));
        n=normalize(n+vec3(pert.x*.52,0.,cos(dune)*.16+pert.y*.52));
        c*=.68+.127*wave+.55*micro+.18*high;
        c*=mix(vec3(.58,.68,.6),vec3(1.),smoothstep(.22,.59,fb(q*.077)));
      }else if(mat==1){
        float b=fb(q*.21);
        float moss=smoothstep(.4,.61,b*.49+micro*.51);
        c=mix(c,c*vec3(.45,1.62,.92),moss);
        c*=.26+1.28*micro+.34*high;
        n=normalize(n+vec3(pert.x,pert.y,rough.b-.35)*1.74);
        ao=.75+.25*smoothstep(.18,.54,high);
      }else if(mat==6){
        // Contours of a warped, three-dimensional phase wind around a brain coral.
        float g=6.28*(p.y*5.2+p.z*2.56+p.x*2.23)+fb(q*.65)*14.+sin(p.x*15.1+p.z*7.3)*3.9;
        float band=sin(g);
        float ridge=smoothstep(-.88,-.09,band);
        c*=.129+ridge*.981;
        c+=vec3(.18,.21,.061)*pow(max(0.,band),4.);
        n=normalize(n+vec3(pert.x+.28*cos(g),.19*cos(g),pert.y));
        scatter=.23;
      }else{
        scatter=mat==7?.29:mat==3?.42:mat==8?.59:.225;
        float polyp=smoothstep(.48,.99,fine.b)*smoothstep(.31,.66,high);
        n=normalize(n+vec3(pert,high-.5)*.74);
        c*=.55+micro*.49+.48*high;
        c+=vec3(.38,.29,.18)*polyp;
        if(mat==5||mat==2){
          float pores=fb(q*5.);
          c*=.73+.51*pores+.21*smoothstep(.44,.65,pores);
          c*=.54+.47*smoothstep(.12,.27,pores);
        }
        if(mat==7&&dot(n,V)<0.)n=-n;
        if(mat==3||mat==8)c*=.73+.41*smoothstep(.2,.81,high);
      }
      float ndl=dot(n,light);
      float shadow=shade(p,ndl);
      float sunlit=mix(max(0.,ndl),abs(ndl)*.76+.38,scatter)*shadow;
      float intensity=caustic(p);
      vec3 sun=mix(vec3(1.28,1.18,.91),vec3(1.9,1.04,.43),gold);
      float sunPatch=smoothstep(.21,.75,fb(entry(p)*.035+time*.003));
      vec3 direct=sun*sunlit*(.36+1.62*intensity)*(.61+.67*sunPatch);
      float sky=clamp(.32+.55*n.y+.14*shadow,.09,1.);
      vec3 ambient=vec3(.049,.117,.182)*(.37+sky*1.26)+vec3(.095,.026,.023)*max(0.,-n.y);
      ambient+=scatter*vec3(.82,.226,.143)*(.43+.57*shadow)+rim*vec3(.02,.1,.13);
      float glint=pow(max(0.,dot(n,normalize(light+V))),32.);
      vec3 radiance=c*(ambient*ao+direct)+shadow*glint*sun*.117;
      radiance+=scatter*c*rim*.63;
      if(mat==0)radiance*=1.51;
      if(mat==8)radiance+=c*vec3(.19,.32,.31)*(.28+.72*rim);
      if(mat==2||mat==3||mat==4||mat==5||mat==6){
        radiance+=c*vec3(.126,.05,.07)*(.54+sky);
        radiance+=c*vec3(.52,.31,.33)*max(0.,intensity-.41)*(.29+.71*sky);
      }
      outputColor=vec4(radiance,1.);
    }`,'reef')
  return {shadow,opaque}
}
