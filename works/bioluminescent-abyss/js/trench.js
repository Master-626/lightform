import {gl, mesh, state, shared, program, random, TAU} from './gl.js'

const basalt = program(shared+`
layout(location=0) in vec3 point;
layout(location=1) in vec3 attributes;
out vec3 wp, info;
void main(){
  wp=point; info=attributes;
  gl_Position=project(point);
}`,shared+`
in vec3 wp,info;
out vec4 color;
void main(){
  vec3 n=normalize(cross(dFdx(wp),dFdy(wp)));
  vec3 toEye=eye-wp;
  float dist=length(toEye);
  float chimney=info.z;
  vec2 p=vec2(wp.x+.61*wp.z,wp.y-.41*wp.z)+vec2(.13,.22)*wp.y;
  vec4 layer1=texture(texNoise,p*.29);
  vec4 layer2=texture(texNoise,p*1.69+.074*layer1.rg);
  float crack=abs(layer1.g-.51+layer2.g*.16);
  vec3 bump=normalize(n+(layer2.rgb-.5)*.88+(layer1.bgr-.5)*.45);
  float grade=.16+.71*layer1.r+.38*layer2.g;
  float slope=sat(dot(bump,normalize(vec3(-.62,1.,.1))));
  float ao=info.y*(.4+.6*info.x)*(.53+.47*smoothstep(0.,.12,crack));
  float diffuse=pow(slope,1.6)*.82+.1*sat(bump.y+.6)+.055;
  float pool=day();
  vec2 coords=vec2(wp.x+wp.y*.69,wp.z+wp.y*1.16)*.099;
  float caustic=texture(lightMap,coords).r;
  float web=texture(lightMap,coords*1.42+layer1.rg*.013).r;
  float shafts=smoothstep(.22,.74,texture(texNoise,coords*.32).r);
  pool*= (.31+1.3*shafts)*smoothstep(-4.,-.15,wp.y);
  vec3 lava=vec3(0.);
  float hot=vent();
  if(hot>.01){
    vec3 source=vec3(-1.96,-31.65,.18);
    float local=dot(wp-source,wp-source);
    lava+=vec3(1.4,.22,.023)*hot*max(.07,dot(bump,normalize(source-wp)))/(1.+local*3.5);
    float heat=pow(info.x,6.)*.32+pow(info.x,37.);
    lava+=vec3(1.7,.29,.035)*heat*chimney*(.08+.92*pow(layer2.g,2.))*grade;
    lava+=vec3(.9,.13,.024)*chimney*(1.-smoothstep(0.,.035,crack))*pow(layer1.b,5.);
  }
  vec3 stone=mix(vec3(.009,.047,.088),vec3(.009,.061,.092),pool);
  stone=mix(stone,vec3(.036,.022,.112),bell(3.*(layer-1.)));
  vec3 c=(stone*diffuse+vec3(.023,.46,.57)*(caustic+.17*web)*(.18+.77*diffuse)*pool)*grade*ao;
  c+=vec3(.014,.175,.239)*sq(caustic)*pool*info.y*(1.-smoothstep(8.,21.,dist));
  float grazing=pow(1.-sat(dot(bump,toEye/dist)),4.);
  c+=stone*grazing*info.x*grade*.32;
  c+=lava;
  color=vec4(mist(c,dist*.89),1.);
}`)
const fronds=program(shared+`
layout(location=0) in vec3 pos;
layout(location=1) in vec3 style;
out vec3 bio;
void main(){
  vec3 p=pos;
  p.x+=sin(time*.74+pos.x+pos.y*4.)*style.x*.027;
  gl_Position=project(p);
  bio=style;
  float pointSize=style.z*resolution.y/max(1.,gl_Position.w);
  gl_PointSize=max(1.,pointSize);
}`,shared+`
in vec3 bio;
out vec4 color;
uniform float sprout;
void main(){
  if(sprout>.5 && length(gl_PointCoord-.5)>.48)discard;
  vec3 t=mix(vec3(.012,.46,.64),vec3(.48,.059,.26),step(.64,bio.y));
  t=mix(t,vec3(.54,.14,.01),vent());
  vec3 c=t*(.028+.62*pow(bio.x,2.)+sprout*1.55);
  color=vec4(mist(c,1./gl_FragCoord.w),1.);
}`)
const rng=random(614)
const {floor,cos,sin,pow,min,max,abs}=Math
const values=Float32Array.from({length:16384},rng)
function noise(x,y,z){
  const i=floor(x), j=floor(y), k=floor(z)
  const a=x-i,b=y-j,c=z-k
  const h=i+71*j+1513*k
  let sum=0
  for(let dz=0;dz<2;dz++)for(let dy=0;dy<2;dy++){
    const f=h+dz*1513+dy*71
    sum+=(dy?b:1-b)*(dz?c:1-c)*((1-a)*values[f&16383]+a*values[(f+1)&16383])
  }
  return sum-.5
}
export const vents=[[-1.96,.36,.18,.71,4.32],[-3.01,-.92,.61,.43,2.94],[-1.09,-1.75,1.31,.34,1.94],
                    [3.87,-1.32,1.18,.49,2.85],[5.26,.25,-3.5,.57,4.1],[-5.97,.14,-5,.68,5.7]]
function section(number){
  const detailRng=random(8219684+number)
  const points=[],indices=[],flowers=[],tips=[]
  const level=-16*number
  function fan(x,y,z,h,style){
    const branches=5+floor(rng()*6)
    function twig(x,y,z,len,a,w,depth){
      let u=x,v=y,d=z
      const r=rng()
      for(let i=0;i<5;i++){
        let a1=a+.3*sin(i*1.7+9*r)
        const X=u+sin(a1)*len*.22,Y=v+cos(a1)*len*.22,Z=d+(r-.5)*len*.19
        const p=w*(1-i*.15)
        const t=depth>0?.3:.64+.34*i/4
        flowers.push(u-p,v,d,t,style,0,u+p,v,d,t,style,0,X,Y,Z,t,style,0,
          X-p*.8,Y,Z,t,style,0,X+p*.8,Y,Z,t,style,0,u,v,d,t,style,0)
        if(i>1&&depth&&rng()>.4) twig(X,Y,Z,len*.52,a1+(rng()-.5)*1.4,w*.68,depth-1)
        u=X;v=Y;d=Z
      }
      if(depth===0) tips.push(u,v,d,rng(),style,.018+.049*rng())
    }
    for(let j=0;j<branches;j++) twig(x,y,z,(.32+rng()*.52)*h,(j/branches-.5)*1.97,.031*h,1)
  }
  function stone(x,top,z,w,h,chimney=false,detail=1,coral=0){
    const m=detail===2?48:detail===1?27:12
    const n=detail===2?56:detail===1?25:10
    const xlean=(rng()-.5)*w*.78,zlean=(rng()-.5)*w*.6
    const base=points.length/6
    const dscale=.8+rng()*.57
    const seed=rng()*154
    const upper=rng()*.068+.848
    for(let i=0;i<=n;i++){
      const v=i/n
      let radius=(1.-.31*v)*min(1.,pow((1.-v)/(1.-upper),.36))
      if(chimney) radius=(1-.73*v+.067*cos(32.*v+seed))*min(1.,(1.-v)*n)
      for(let j=0;j<m;j++){
        const a=j*TAU/m
        const u=cos(a),b=sin(a)
        const broad=noise(2.2*u+seed,v*3,b*2.2)
        const edge=noise(u*6,seed+v*5,b*6)
        const micro=noise(u*12,v*18+seed,b*12)
        const q=.52*broad+.27*edge+.16*micro
        const profile=(.86+.12*sin(a*3.+seed)+.085*sin(a*7.+v*2.))
        const r=w*radius*max(.32,profile+1.39*q)
        const high=min(h*.26,w)*radius
        const X=x+u*r+(v-1)*xlean
        const Z=z+b*r*dscale+(v-1)*zlean
        const end=chimney?0:min(.24*h,.55*w)*v*v
        const crag=noise(.88*X,seed,.9*Z)*1.42+.53*noise(3*X,seed,3*Z)
        const Y=top+level-(1-v)*h+high*(.49*noise(X*1.4,seed,Z*1.5)+q*.56)+end*crag
        // The ledge falls away to either side of the vent field.
        const spread=chimney?0:Math.sign(x)*max(0,level-Y-4.4)
        const wallX=X+spread*min(1.07,5.4/Math.abs(x))
        const wallY=Y-(i===0&&!chimney?1.35:0)
        points.push(wallX,wallY,Z,v,.68+1.4*q,chimney?1:0)
        const k=base+i*m+j,l=base+i*m+(j+1)%m
        if(i<n) indices.push(k,l,k+m,l,l+m,k+m)
        if(v>.83 && v<.99 && b>-.3 && rng()<coral) fan(wallX,wallY-.07,Z,.19+.75*rng(),rng())
      }
    }
  }
  for(const sign of [-1,1]){
    // The far escarpments are seen suspended in the attenuated light.
    for(let j=0;j<11;j++){
      const z=-6-rng()*18
      stone(sign*(9.5+rng()*6),rng()*8-3.5,z,2+rng()*3.38,21,false,1)
    }
    for(let j=0;j<6;j++){
      stone(sign*(5.8+rng()*2),rng()*3.5-3.,-rng()*6,1+rng()*2.04,12,false,1)
    }
    // Smaller spurs break up the large silhouettes.
    const offset=number===3?1.82:0
    for(let i=0;i<13;i++){
      const z=-1.-detailRng()*4.5
      const x=sign*(5.85+offset+detailRng()*2.)
      stone(x,detailRng()*4.-2.43,z,.54+detailRng()*.92,7+detailRng()*4,false,1)
    }
    const top=sign===1?.13:-.93
    stone(sign*(7.06+offset),top+1.38,-.73,2.4,13,false,2,.01)
    stone(sign*(5.91+offset),top,.79,2.12,8,false,2,.025)
    stone(sign*(4.89+offset),top-1.48,1.74,1.39,6,false,2,.038)
    stone(sign*(3.81+offset),-2.56,2.71,1.08,4,false,2,.038)
    for(let j=0;j<25;j++){
      const w=.14+rng()*.62,x=3.56+2.6*rng()+offset
      stone(sign*x,-3.3+(x-3.47)*.9+rng()*.6,1.2+rng()*2.3,w,w*3,false,0,.037)
    }
  }
  if(number===2){
    for(let j=0;j<48;j++){
      const x=rng()*10-5,w=.3+1.17*rng()
      const shelf=x < 1.45?min(-1.16,x):max(2.52,x)
      stone(shelf,-4.18+Math.abs(x)*.27+rng()*.67,rng()*6-3,w,4+w*3,false,1,.004)
    }
    for(const vent of vents){
      stone(...vent,true,2)
      const [x,y,z,w,h]=vent
      for(let j=0;j<11;j++){
        const a=j*2.4
        stone(x+w*cos(a)*.54,y-h*(.28+rng()*.58),z+w*sin(a)*.54,w*(.22+rng()*.4),h*.77,true,1)
      }
    }
  }
  return [mesh([3,3],points,indices),mesh([3,3],flowers),mesh([3,3],tips)]
}
const rocks=[0,1,2,3].map(section)
export function trench(){
  gl.disable(gl.BLEND)
  gl.depthMask(true)
  rocks.forEach(([field,plants,polyps],i)=>{
    if(Math.abs(i-state.layer)>=.98)return
    basalt()
    field.draw()
    fronds({sprout:0})
    plants.draw()
    fronds.set({sprout:1})
    polyps.draw(gl.POINTS)
  })
}
