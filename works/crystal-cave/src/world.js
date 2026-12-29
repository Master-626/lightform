import {length, rail, mix, wrap, clamp} from './path.js'
import {Mesh, tau, generator, mul, sub, add, unit, cross} from './mesh.js'

const {sin, cos, pow, abs, max, min} = Math
export const sectorSize = 6
const aqua = [.018, .94, 1], ice = [.045, .39, 1], mint = [.012, 1, .58]
const violet = [.44, .072, 1], orchid = [1,.046,.48], rose = [1,.095,.27]
const up = [0,1,0]
const center = z => rail(z)[0]
const gap = (a,b) => wrap(a-b+length/2)-length/2
const bell = (z, c, w) => Math.exp(-((gap(z,c)/w)**2))
function width(z) {
  return 8.3 + 1.9*sin(z*tau/32-1.19) - 1.15*bell(z,38,5) + 2.4*bell(z,81,8)
}
function high(z) {
  return 10.3 - 3.45*cos(z*tau/32-.05) + 3.8*bell(z,78,8) - 2.1*bell(z,38,5)
}
// Ease off the controls near an inner approximation of the moving vault.
export function limitFlight(camera,dx,dy) {
  const z=camera[2], x=center(z), r=width(z)*.68
  const step=(v,d,lo,hi)=>clamp(v+d*clamp((d>0?hi-v:v-lo)/1.15,0,1),lo,hi)
  camera[0]=step(camera[0],dx,x-r,x+r)
  const ceiling=high(z)*(.72-.23*((camera[0]-x)/r)**2)-1
  camera[1]=step(camera[1],dy,.19,ceiling)
}
// The same roof function gives roots, dripstone and the vault a shared attachment surface.
function vault(z,a) {
  const q = z*tau/length
  const fold = sin(9*a+q*3+cos(q*7))*.52 + sin(17*a-q*7)*.38 +
      cos(34*a+sin(q*11)*2.2)*.29 + sin(6*a-q*11)*.41 + sin(71*a-q*14)*.22
  const sx = Math.sign(cos(a))*pow(abs(cos(a)),.82)
  return [center(z)+(width(z)+fold)*sx+1.22*cos(q*4+a*3), -.7+(high(z)+fold*1.45)*sin(a), z]
}

export function createWorld(seed,low=false) {
  const rand = generator(seed)
  const range = (a,b) => mix(a,b,rand())
  const pick = a => a[Math.floor(rand()*a.length)]
  const sections = Array.from({length:length/sectorSize},(_,i) =>
    ({z:(i+.5)*sectorSize, rock:new Mesh(), gem:new Mesh(), flora:new Mesh(), mirrorCaps:[], glints:[]}))
  const lights = []
  const sector = z => sections[Math.floor(wrap(z)/sectorSize)]
  function glow(p,color,r,intensity) {
    lights.push({p,c:mul(color,intensity),r})
  }
  function mote(p,color,r,kind=0) {
    sector(p[2]).glints.push(...p,...color,r,rand()*100,kind)
  }

  // A solid shell surrounds a cyclic river. Break the surface up with ledges and fluted pillars.
  for (const s of sections) {
    const m = s.rock, n = 74
    for(let j=0;j<=16;j++){
      const z = s.z + (j/16-.5)*sectorSize
      for(let i=0;i<=n;i++){
        const a = (i/n*1.08-.04)*Math.PI
        const k = m.vertex(vault(z,a),[-cos(a),-sin(a),0],[.47,.57,.78],.52,0,0,1)
        if(j>0 && i===0) m.join(k-n-1,n)
      }
    }
  }
  function rock(x,y,z,rx,ry,rz,n=8,facets=4,lean=0) {
    const m = sector(z).rock
    const a = rand()*tau, b = range(.6,1.16), c = rand(), tilt = range(-.3,.3)
    const albedo = mul([.57+.2*c,.74+.1*c,1],b)
    for(let j=0;j<=facets;j++) {
      const t = j/facets, v = t*2-1, w = pow(max(0,1-v*v),range(.24,.49))
      const phase = range(-.46,.46)/n*tau, drift = rand()*.24-.12
      const first = m.vertices.length/13
      for(let i=0;i<n;i++){
        const theta = a + tau*i/n + phase
        const k = w*(1+.13*sin(3*theta+a)+.16*cos(5*theta+a)+range(-.16,.14))
        const u = cos(theta)*k, f = sin(theta)*k
        const p = [x+rx*(u+lean*v+drift), y+ry*(v+tilt*u+w*range(-.19,.19)), z+rz*(f+.16*v)]
        // Consume the same random offsets at the poles to preserve the seed.
        if(w===0 && i)continue
        m.vertex(p,unit([u/rx,v/ry,f/rz]),albedo,.34+.66*t,c,0,0)
      }
      if(j===1)m.fan(first-1,first,n,true)
      else if(j===facets)m.fan(first,first-n,n)
      else if(j>0) for(let i=0;i<n;i++) {
        const k=first+i, l=first+((i+1)%n)
        m.quad(k-n,l-n,l,k)
      }
    }
  }

  function spire(x,y,z,r,h,n=9) {
    // Leave a little negative space around the first blue peak.
    if(h<0 && abs(z-7.1)<.9 && abs(x+3.3)<.72)h*=.63
    const m = sector(z).rock
    const a = rand()*tau, dir = range(-.18,.18), tint=range(.38,.9)
    const grooves = Array.from({length:n},()=>range(.68,1.3))
    for(let j=0;j<=6;j++) {
      const t=j/6
      const first=m.vertices.length/13
      // A coarse spire omits alternate intermediate rings, keeping its silhouette.
      if(low && j%2){
        for(let i=0;i<n;i++){rand();rand()}
        continue
      }
      const base=pow(1-t,1.27)+.36*pow(1-t,8)
      for(let i=0;i<n;i++){
        const theta=i*tau/n+a
        const k=r*base*grooves[i]*range(.86,1.16)
        const p = [x+cos(theta)*k+r*t*dir, y+h*(t+range(-.052,.052)*base),z+sin(theta)*k+r*.19*sin(t*3.7+a)]
        if(j===6 && i)continue
        m.vertex(p,[cos(theta),.15*Math.sign(h),sin(theta)],mul([.61,.78,1],tint),.37+.58*t,0,0,0)
        if(j===6)m.fan(first,first-n,n)
        else if(j>0) {
          const k=first+i,l=first+(i+1)%n
          m.quad(k-n,l-n,l,k)
        }
      }
    }
  }
  for (let z = .24; z < length; z+=.67) {
    for(const side of [-1,1]) {
      const x = center(z)+side*(width(z)-range(-.55,1.15))
      rock(x,2,z,range(1.4,2.7),range(3.3,6.7),range(1.6,3.3),10,6,range(-.4,.4))
      const edge = max(3.15,width(z)*.69+.74*sin(.69*z+1.54*side)+range(-.65,.65))
      const bank = center(z)+side*edge
      rock(bank,0,z,range(1.23,2.08),range(.56,1.9),range(1.3,2.4))
      if (rand()<.33) spire(bank,0,z,range(.48,1.36),range(1.6,6))
      for(let i=0;i<6;i++){
        const r=range(.12,.68)
        rock(bank-side*range(1,2.3),0,z+rand()*.68,r*1.1,r*range(.45,1.1),r,6,3)
      }
    }
  }
  // Side masses converge at the narrows, with teeth of varying length.
  for(const z of [1.4, 12.9, 29.5, 38.7, 55.5, 62, 70, 89]) {
    const h=high(z)
    for (const side of [-1,1]) {
      const base=center(z)+side*(width(z)*.69+range(0,1))
      const cap=max(1.6,abs(base-center(z))-2.95)
      rock(base,h*.48,z,cap,h*.71,1.68,11,8,-side*.26)
      for(let i=0;i<7;i++){
        const d=range(-.66,.78)
        const x=base+cap*d
        spire(x,h*1.04,z+range(-1,1),range(.5,1.5),-h*range(.66,1.14))
      }
    }
    if(z!==12.9 && z!==55.5) {
      rock(center(z),h+.5,z,6.8,min(3.2,h*.37),2.1,16,6)
      for(let i=0;i<31;i++) {
        const x=range(-5,5)
        spire(center(z)+x,h-.14*h,z+range(-1.1,1.5),range(.16,.73),-min(h-3.65,range(1.3,4)+abs(x)*.43),7)
      }
    }
  }
  for(let i=0;i<560;i++) {
    const z=rand()*length, a=range(.58,2.53)
    const [x,y]=vault(z,a)
    const r=.11+rand()**2*.88
    spire(x,y+.95,z,r,-min(range(1.3,3.7)+r*1.57,max(1.3,y-2.84)),7)
  }

  // Crystals have an independently cut shoulder on each edge and a slanting termination.
  function crystal(p,axis,h,r,color,lum) {
    const m=sector(p[2]).gem
    const v=unit(axis), e=unit(cross(v,[0,0,1])), f=cross(v,e)
    const base=rand()*tau, cut=range(.68,.88), n=pick([5,6,6,6,7])
    const seed=rand()*41
    const tip=add(add(p,mul(v,h)),mul(e,range(-.47,.47)*r))
    const corners=[]
    for(let i=0;i<n;i++) {
      const theta=base+tau*(i+range(-.115,.115))/n
      const q=mul(add(mul(e,cos(theta)),mul(f,sin(theta))),r*range(.86,1.14))
      const t=cut+.061*cos(theta+seed)
      corners.push([add(p,mul(q,1.025)),add(add(p,mul(q,.88)),mul(v,h*t)),t])
    }
    for(let i=0;i<n;i++){
      const [a,b,t]=corners[i], [d,c,u]=corners[(i+1)%n]
      const normal=unit(cross(sub(d,a),sub(b,a)))
      const face=unit(cross(sub(c,b),sub(tip,b)))
      const vertex=(pt,n,x,y,z)=>m.vertex(pt,n,mul(color,lum),x,y,seed,z)
      m.quad(vertex(a,normal,0,0,1),vertex(d,normal,1,0,1),vertex(c,normal,1,u,0),vertex(b,normal,0,t,0))
      m.tri(vertex(b,face,0,t,0),vertex(c,face,1,u,0),vertex(tip,face,.5,1,-1))
      if(h>1.5 && rand()<.17) mote(b,mul(color,1.65),.16+h*.064,2)
    }
    if(h>.7 && rand()<.51) mote(tip,mul(color,1.7),.1+h*.082,2)
  }
  function bouquet(x,y,z,h,color,lean=0,count=11) {
    const k = Math.sign(h)
    h=abs(h)
    const r = h*range(.113,.16)
    const p = [x,y,z]
    crystal(p,[lean,k,.06],h,r,color,range(1.05,1.39))
    for(let i=0;i<count;i++){
      const a=tau*(i+rand()*.55)/count, sz=(i%3===0?range(.51,.82):range(.19,.58))*h
      const d = range(.62,1.75)*r
      const q = [x+cos(a)*d,y,z+sin(a)*d]
      const tilt = range(.26,.95)
      const c = i%4===1? (color[0]>.25? violet : ice) : color
      crystal(q,[cos(a)*tilt+lean*.62,k,sin(a)*tilt],sz,range(.091,.18)*sz,c,range(.72,1.39))
    }
    if(h>1.05) glow([x+lean*h*.26,y+h*k*.31,z],color,h*.91,1.08)
  }
  function island(x,z,h,w) {
    rock(x,-.19,z,w,h+.26,w*.9,11,5)
    for(let i=0;i<24;i++){
      const a=i*tau/24,d=range(.62,1.22)*w,r=range(.066,.34)*w
      rock(x+d*cos(a),0,z+d*sin(a)*.88,r,r*range(.36,1.12),r*1.04,7,3)
    }
  }
  function shrine(x,z,h,color,lean=0,w=h*.32) {
    island(x,z,.295*w,w)
    bouquet(x,.148*w,z,h,color,lean,14)
    for(let i=0;i<6;i++) {
      const a=rand()*tau
      bouquet(x+.81*w*cos(a),.04,z+.7*w*sin(a),range(.075,.27)*h,color,cos(a)*.38,5)
    }
  }
  // Compositional anchors. Keep the pilot's line clear when placing splinters.
  shrine(-4.8,8.6,5.35,aqua,.16,1.94)
  shrine(5.55,12.8,4.4,violet,-.24,2.1)
  shrine(-6.3,17.7,3.7,ice,.3)
  shrine(-1.83,25.8,7.42,mint,-.13,2.48)
  shrine(6.7,23.4,2.94,aqua,-.43)
  shrine(7.25,34.7,3.27,ice,-.13)
  shrine(-.96,37.8,2.92,violet,.35)
  shrine(5.76,43.25,5.24,orchid,-.31,2.09)
  shrine(-6.4,47.3,6.45,ice,.27)
  shrine(1.12,55.75,6.3,violet,.218)
  shrine(-8.2,57.2,3.6,mint,-.18)
  shrine(-.78,63.5,2.84,ice,-.28)
  shrine(-6.87,70.55,5.26,violet,.16)
  shrine(2.81,73.6,3.8,mint,-.36)
  shrine(-3.68,83.6,9.1,aqua,.13,3.07)
  shrine(6.85,86.7,6.12,ice,-.3)
  shrine(-2.46,91.51,3.78,violet,-.1)
  for(let i=0;i<52;i++) {
    const z=rand()*length, side=pick([-1,1]), x=center(z)+side*max(4,width(z)*range(.53,.79))
    const t=wrap(z)/length
    const c=pick(t<.33?[mint,ice,aqua,violet]:t<.66?[violet,ice,orchid]:[ice,mint,aqua])
    bouquet(x,range(.1,.8),z,range(1.39,3.9),c,-side*range(.12,.67),7)
    if(rand()<.32) bouquet(x,high(z)*.73,z,-range(1.85,3.57),c,-side*.28,6)
  }

  // Surface coordinates on the growth mesh store species, azimuth, height and variation.
  function cap(x,y,z,h,r,color) {
    const section=sector(z), m=section.flora, seed=rand()*tau
    const first=m.indices.length
    const bend=range(-.37,.37), lean=range(-.3,.3), l=range(.47,.9)
    const stem=t=>[x+bend*t*t*h+.09*h*sin(t*3.8),y+t*h,z+lean*t*h]
    const n=low?(r>.225?14:r>.104?9:6):(r>.225?23:r>.104?16:10)
    const sides=low?4:6, segments=low?3:5
    for(let j=0;j<=segments;j++) {
      const t=j/segments, q=stem(t)
      const w=r*(.083+.23*(1-t)**3+.08*t**7)
      for(let i=0;i<=sides;i++) {
        const a=tau*i/sides
        const id=m.vertex(add(q,[w*cos(a),0,w*sin(a)]),[cos(a),0,sin(a)],color,1,a,t,seed)
        if(j && !i)m.join(id-sides-1,sides)
      }
    }
    const q=stem(1)
    const shape=[[.018,1.08],[.38,.98],[.72,.69],[.94,.26],[1,.034],[.956,-.054],[.61,-.016],[.06,.124]]
    const top=m.vertex(add(q,[0,1.08*r*l,0]),up,color,2,0,0,seed)
    for(let j=0;j<shape.length;j++){
      const [w,b]=shape[j]
      for(let i=0;i<=n;i++) {
        const a=tau*i/n
        const v=r*w*(1+.046*cos(a*3+seed)+.029*sin(a*6))
        const flute=.055*sin(5*a+seed)+.022*sin(8*a-seed)
        const p=add(q,[v*cos(a),r*b*l+v*(bend*cos(a)+lean*sin(a)+w*flute),v*sin(a)])
        const id=m.vertex(p,unit([w*cos(a)-bend*b,j<5?b:-.72,w*sin(a)-lean*b]),color,2,a,j<=4?w:2-w,seed)
        if(!j && i)m.tri(top,id-1,id)
        if(j && !i)m.join(id-n-1,n)
      }
    }
    if(r>.25) glow(q,color,r*3.5,.93)
    if(r>(low?.16:.09))section.mirrorCaps.push(...m.indices.slice(first))
  }
  function tuft(x,y,z,h,c,amount=9) {
    const m=sector(z).flora
    for(let j=0;j<amount;j++) {
      const a=(j+rand()*.43)*tau/amount, k=rand()
      const len=h*range(.46,1.16), w=range(.033,.136)*len
      const bend=range(.29,1), skew=range(-.46,.46)
      const shade=mul(c,.08+k**3*.88)
      const segments=low?3:4
      for(let i=0;i<=segments;i++){
        const t=i/segments
        const d=h*.075+len*(.12*t+t*t*bend*.76)
        const b=a+t*skew
        const v=w*pow(abs(sin(t*3.14)),.74)
        const p=[x+d*cos(b),y+len*t*(1-bend*.57*t*t),z+d*sin(b)]
        const u=[v*sin(b),v*.37,-v*cos(b)], n=[-cos(b),.47+t,-sin(b)]
        if(i===0 || i===segments){
          const id=m.vertex(p,n,shade,3,.5,t,k)
          if(i)m.tri(id-2,id-1,id)
        }else{
          const id=m.vertex(add(p,u),n,shade,3,0,t,k)
          m.vertex(sub(p,u),n,shade,3,1,t,k)
          if(i===1)m.tri(id-1,id+1,id)
          else m.quad(id-2,id-1,id+1,id)
        }
      }
    }
  }
  function colony(x,z,h,c,amount=12) {
    const w=h*1.03
    island(x,z,.4*w,w)
    cap(x,.31*w,z,h,.46*h,c)
    for(let i=0;i<amount;i++) {
      const a=tau*(i+rand()*.73)/amount, d=w*range(.35,1.12)
      const v=h*range(.18,.73)
      cap(x+d*cos(a),max(.024,.36*w-.35*d*d/w),z+.89*d*sin(a),v,v*range(.29,.68),c)
    }
    for(let i=0;i<14;i++) {
      const a=rand()*tau, d=w*range(.75,1.26)
      tuft(x+cos(a)*d,.08,z+sin(a)*d*.85,h*range(.25,.65),pick([aqua,ice,mint,violet]))
    }
    for(let i=0;i<50;i++) {
      const a=rand()*tau,d=w*range(.46,1.35)
      mote([x+d*cos(a),range(.16,.39)*h,z+d*sin(a)],c,range(.019,.062),1)
    }
  }
  colony(3.44,4.96,1.49,orchid)
  colony(4.98,7.81,.97,violet)
  colony(-2.85,3.14,.95,ice)
  colony(-3.01,10.65,.82,rose)
  colony(3.05,16.5,1.34,aqua)
  colony(-3.1,19.7,1.25,orchid)
  colony(5.53,21,.79,orchid)
  colony(.68,28.3,1.26,ice)
  colony(6.62,30.85,1.23,violet)
  colony(6.04,37.21,1.37,aqua)
  colony(-1.74,40.3,1.67,rose)
  colony(2.17,46.67,1.72,orchid)
  colony(-4.71,49.78,1.38,orchid)
  colony(-.27,52.68,.94,ice)
  colony(-6.9,54.6,1.21,mint)
  colony(-1.8,61.86,1.53,orchid)
  colony(-1.17,66.95,1.2,mint)
  colony(-5.48,68.35,1,orchid)
  colony(.75,71.02,1.07,violet)
  colony(-3.97,76.41,.83,ice)
  colony(5.52,78.4,.79,orchid)
  colony(-1.21,86.3,1.5,violet)
  colony(4.11,89.12,.86,aqua)
  colony(3.15,94.3,1.2,rose)
  for(let i=0;i<340;i++) {
    const z=rand()*length, side=pick([-1,1]), x=center(z)+side*max(2.9,width(z)*range(.45,.68))
    const c=pick([mint,aqua,ice,violet])
    rock(x,0,z,.41,.325,.49,6,3)
    tuft(x,.148,z,range(.4,1.23),c,8)
    if(rand()<.39) {
      for(let j=0;j<5;j++){
        const h=range(.17,.62)
        cap(x+range(-.32,.32),.17,z+range(-.35,.35),h,h*range(.32,.55),c)
      }
    }
  }
  // Hanging root curtains occupy the dark band below the ceiling.
  for(let i=0;i<72;i++) {
    const z=rand()*length, side=pick([-1,1]), a=1.57+side*range(.27,.99)
    const [x,y]=vault(z,a)
    const c=pick([mint,aqua,ice,violet])
    const m=sector(z).flora
    for(let j=0;j<range(5,13);j++){
      const ax=x+range(-.81,.81), az=z+range(-.56,.56)
      const k=range(0,tau), len=min(y-2.36,range(1.85,5.9))
      const p=t=>[ax+.089*sin(k+7*t)+.23*cos(k+3*t),y+.8-len*t,az+.27*cos(5*t+k)]
      const r=range(.013,.041)
      const parts=low?8:12
      for(let l=0;l<=parts;l++) {
        const t=l/parts,q=p(t), w=r*(1.24-t)
        const v=m.vertex(add(q,[-w,0,0]),up,c,4,0,t,k)
        m.vertex(add(q,[w,0,0]),up,c,4,1,t,k)
        if(l)m.quad(v-2,v-1,v+1,v)
      }
      // Attach each droplet to the actual segment, including on the coarse mesh.
      if(rand()<.83) for(let l=0;l<7;l++){
        const u=(1-l*range(.028,.071))*parts, i=Math.floor(u)
        const q=add(mul(p(i/parts),1-u+i),mul(p((i+1)/parts),u-i))
        mote(q,mul(c,range(.25,1)),range(.028,.093),4)
      }
    }
  }
  for(let i=0;i<3200;i++){
    const z=rand()*length, x=center(z)+range(-7.7,7.7)
    const c=pick([aqua,mint,ice,violet,[1,.53,.2],[1,.74,.4]])
    mote([x,range(.08,8.86),z],mul(c,range(.37,1.53)),range(.006,.045),0)
  }
  for(let i=0;i<1900;i++) {
    const z=rand()*length, x=center(z)+range(-6.6,6.6)
    mote([x,.015,z],mul(pick([ice,mint,aqua]),range(.14,1.05)),range(.01,.048),3)
  }
  // A broad cool bounce where the skylight reaches the pool.
  for(const [x,z] of [[0,17],[-1,48],[0,79]])glow([x,5.75,z],[.096,.63,1],8,1.24)
  // Fine fruiting stems and pinnate fronds at the waterline.
  function garden(x,y,z,h,c) {
    const m=sector(z).flora
    const glimmer=mul(c,1.35)
    for(let j=0;j<14;j++){
      const a=j*2.4, ht=h*range(.33,1.23), d=h*range(.13,.76)
      const base=[x+cos(a)*d*.39,y,z+sin(a)*d*.39]
      const wing=[sin(a),0,-cos(a)]
      const k=rand()
      const shoot=t=>add(base,[cos(a)*d*t*t,ht*t*(1.-.3*t*t),sin(a)*d*t*t])
      let q=base
      for(let i=0;i<7;i++){
        const t=i/6, p=shoot(t)
        const n=[-cos(a),.6,-sin(a)]
        const w=mul(wing,h*(.009-.005*t))
        const id=m.vertex(sub(p,w),n,c,4,0,t,k)
        m.vertex(add(p,w),n,c,4,1,t,k)
        if(i)m.quad(id-2,id-1,id+1,id)
        q=p
      }
      if(j%3){
        const r=range(.024,.068)*h
        mote(q,mul(glimmer,.64),r*1.41,1)
        const id=m.vertex(add(q,[0,-r,0]),up,glimmer,3,.5,.52,1)
        for(let i=0;i<4;i++)m.vertex(add(q,[cos(i*1.57)*r*.42,0,sin(i*1.57)*r*.42]),up,glimmer,3,.5,.92,1)
        m.vertex(add(q,[0,r,0]),up,glimmer,3,.5,1,1)
        for(let i=0;i<4;i++){
          m.tri(id,id+1+i,id+1+(i+1)%4)
          m.tri(id+1+i,id+1+(i+1)%4,id+5)
        }
      }else for(let i=0;i<10;i+=low?2:1) {
        const t=.16+.079*i
        for(const side of [-1,1]){
          const start=shoot(t)
          const sz=.17*h*sin((t+.065)*3.1)
          const mid=add(shoot(t+.045),mul(wing,sz*.38*side))
          const tip=add(shoot(t+.125),mul(wing,sz*side))
          const shade=mul(c,.22+.59*t)
          const id=m.vertex(start,up,shade,3,.5,.2,k)
          m.vertex(add(mid,[0,.025*h,0]),up,shade,3,0,.57,k)
          m.vertex(tip,up,shade,3,.5,.93,k)
          m.vertex(add(mid,[0,-.026*h,0]),up,shade,3,1,.49,k)
          m.quad(id,id+1,id+2,id+3)
        }
      }
    }
  }
  for(const [x,z,h,c] of [
    [-2.7,4.1,1,mint],[2.29,4.34,.84,violet],[2.3,5.18,.74,ice],[-3.24,7.33,.98,ice],
    [-2.87,8.3,1.24,mint],[3.43,11.2,1.25,orchid],[-2.4,18.9,.98,violet],
    [2.08,16.43,.86,mint],[-.025,25.47,1.29,mint],[-.34,37.7,.93,rose],
    [4.72,37,.8,aqua],[-.79,39.39,.96,orchid],[-.12,40.4,.88,violet],[1.1,46.,1.06,mint],
    [-3.75,48.8,.78,orchid],[-6.22,55.2,1,ice],[-2.44,61.24,.98,violet],
    [-5.29,66.88,1.12,orchid],[-1.98,66.54,1.42,mint],[-4.59,70.42,1,ice],
    [.16,70.38,.92,violet],[1.38,72.47,1,ice],[-2.86,75.7,.86,aqua],[3.7,77.8,.83,orchid],
    [-1.27,83,1.42,ice],[3.16,89.4,.81,orchid]
  ]){
    rock(x,0,z,.49*h,.25*h,.44*h,7,3)
    garden(x,.11*h,z,h,c)
  }
  // Broken calcite fringe at the high skylight. Keep this separate from
  // the original generator sequence so it never moves the riverbank.
  const pearl=[.79,.65,.34]
  for(let i=0;i<42;i++){
    const a=(i+rand()*.7)*tau/42, d=range(1.62,3.16)
    const x=4.7+d*cos(a), z=83.5+d*.76*sin(a)
    let ceiling=0
    for(let j=0;j<=50;j++){
      const [u,y]=vault(z,.48+j*.035)
      if(u<x){ceiling=y;break}
    }
    const h=range(1.58,3.74)
    spire(x,ceiling+.7,z,range(.36,.96),-h,7)
    if(i%3===0)crystal([x,ceiling-.5,z],[.22*cos(a),-1,.18*sin(a)],h,range(.13,.35),pick([ice,aqua,pearl]),.53)
  }
  glow([4.75,11.8,83.5],[1,.52,.15],5,2.36)
  for(let i=0;i<195;i++){
    const y=range(.3,13), x=.35*y+range(-3.8,3.8)
    mote([x,y,81+y*.18+range(-2.9,2.9)],mul([1,.58,.17],range(.82,2.27)),range(.01,.05))
  }
  return {sections,lights}
}
