import {PI,polar,cos,sin,min,max,abs,add,sub,mul,mix,norm,cross,dot,random,clamp} from './math.js'
import {heart} from './island.js'

const vs=`
layout(location=0)in vec3 pos;
layout(location=1)in vec4 tint;
layout(location=2)in vec2 coords;
layout(location=3)in float type;
layout(location=4)in float seed;
out vec2 v;
out vec4 c;
flat out float k,r;
void main(){
  gl_Position=vp*vec4(pos,1.);
  v=coords;c=tint;k=type;r=seed;
}`
const fs=`
in vec2 v;
in vec4 c;
flat in float k,r;
out vec4 color;
void main(){
  vec3 light=c.rgb;
  float a=c.a;
  float rho=dot(v,v);
  float alpha=1.;
  if(k==1.){ // a foaming curtain, noise stretches as the water accelerates
    float y=sqrt(v.y+.012)*1.76-.83*time;
    float mist=cloud(vec2(v.x*.118+r,v.y*.44-time*.061));
    float s=cloud(vec2(v.x*.489+r+mist*.024,y*.126));
    float l=cloud(vec2(v.x*1.49+r,y*.19));
    float body=smoothstep(.26,.78,s*.74+l*.35);
    a*=smoothstep(0.,.255,min(v.x,1.-v.x)+s*.135-.036)*(1.-smoothstep(.18,1.,v.y-.218+mist*.53));
    a*=.068+.737*pow(body,1.7);
    light=mix(fill*.71+magic*.093,fill*2.7,body*.57+l*.45);
    light+=key*.128*s;
  }else if(k==2.){
    float billow=cloud(v*.143+vec2(r-time*.007,.016*time));
    a*=max(0.,1.-rho)*max(0.,billow-.173);
  }else if(k==3.){
    a*=exp(-rho*4.);
    alpha=0.;
  }else if(k==4.){
    // Front-to-back density integration through a moving dust sphere.
    if(rho>1.)discard;
    float thickness=sqrt(1.-rho);
    float trans=1.,lit=0.;
    for(int i=0;i<6;i++){
      float z=(.9-.34*float(i))*thickness;
      vec2 uv=v*.156+vec2(r+z*.085,time*-.037+z*.13);
      float n=cloud(uv)+.43*cloud(uv*3.1+r);
      float dens=saturate((1.-rho-z*z)*max(n*2.5-.77,0.));
      lit+=trans*dens*(.55+.31*z-.31*v.x+.17*v.y+n*.173);
      trans*=1.-dens;
    }
    a*=1.-trans;
    light*=.35+.91*lit;
  }else if(k==5.){
    a*=max(0.,1.-abs(v.y))*max(0.,1.-abs(v.x));
    alpha=0.;
  }else if(k==6.){
    float d=length(v);
    float t=atan(v.y,v.x);
    float line=abs(d-.86);
    float f=fract(t*10.186);
    float ticks=step(.69,f)*step(.81,d)*step(d,.85);
    float flare=exp(-abs(d-.862)*144.)+.55*exp(-abs(d-.758)*221.);
    float glyph=abs(d-.795-.014*abs(fract(t*5.093)*2.-1.));
    float trim=exp(-glyph*272.)*step(.37,fract(t*5.093));
    float noise=cloud(v*.77+time*.086);
    float arc=exp(-abs(d-.89+.125*(noise-.5))*164.);
    light=mix(light,vec3(.095,1.54,2.43),smoothstep(.862,.93,d));
    flare+=.44*arc+.76*trim;
    float rays=.19*pow(.5+.5*cos(t*24.),12.)*exp(-line*13.);
    a*=flare+ticks+rays;
    alpha=0.;
  }else if(k==7.){alpha=0.;}
  color=vec4(light*a*rangeScale,alpha*min(1.,a));
}`

export function effects(gpu,falls){
  const {gl}=gpu
  const shader=gpu.compile(vs,fs)
  const data=new Float32Array(11*6*8400)
  const render=gpu.mesh([3,4,2,1,1],data,true)
  const rand=random(93), motes=Array.from({length:242},()=>[rand(-18,18),rand(-13,12),rand(2,21),rand(0,40)])
  const birds=Array.from({length:28},()=>[rand(-5,5),rand(-1.53,1.53),rand(-1,1),rand(0,7)])
  let n=0,cam
  function vertex(p,c,a,u,v,k,r){
    data[n++]=p[0];data[n++]=p[1];data[n++]=p[2]
    data[n++]=c[0];data[n++]=c[1];data[n++]=c[2];data[n++]=a
    data[n++]=u;data[n++]=v;data[n++]=k;data[n++]=r
  }
  function quad(a,b,c,d,col,alpha,type,r=0,x=-1,y=-1,w=1,h=1){
    if(n+66>data.length)return
    vertex(a,col,alpha,x,y,type,r);vertex(b,col,alpha,w,y,type,r);vertex(c,col,alpha,w,h,type,r)
    vertex(a,col,alpha,x,y,type,r);vertex(c,col,alpha,w,h,type,r);vertex(d,col,alpha,x,h,type,r)
  }
  function sprite(p,w,h,col,a,type=3,r=0){
    const q=mul(cam.r,w),b=mul(cam.u,h)
    quad(sub(sub(p,q),b),sub(add(p,q),b),add(add(p,q),b),add(sub(p,q),b),col,a,type,r)
  }
  function line(a,b,width,c,opacity,k=5){
    const s=mul(norm(cross(sub(b,a),cam.f)),width)
    quad(sub(a,s),sub(b,s),add(b,s),add(a,s),c,opacity,k)
  }
  const fx={flash:0,impact:[0,0,0],shock:[0,0,0,0],events:[],draw}
  const spark=[2.84,1.11,.17],amber=[1,.371,.048]
  function draw(params,camera){
    cam=camera;n=0
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false)
    const {time:t,magic,haze,key,mode}=params
    function water([x,y,z,w,h,theta],seed){
      const center=(f)=>add([x,y,z],polar(theta,.38+1.46*Math.sqrt(f)+.47*sin(f*2.9),-f*h))
      for(let j=0;j<3;j++){
        function edge(i,s){
          const f=(i/24)**1.8
          const q=add(center(f),polar(theta+PI/2,w*((.56+f*.37)*s+.14*sin(j*4.3+f*4.43)+.54*f*f)))
          return add(q,polar(theta,.11*j+cos(j*2+f*9-t*3)*.086,f*.19*sin(j+f*4.5)))
        }
        for(let i=0;i<24;i++){
          quad(edge(i,-1),edge(i,1),edge(i+1,1),edge(i+1,-1),magic,j===0?.94:.56,1,.33*j+seed,0,(i/24)**1.8,1,((i+1)/24)**1.8)
        }
      }
      for(let j=0;j<22;j++){
        const f=(j*.4763+.192*t)%1
        const q=center(f)
        const v=add(q,[sin(j*4.27+f)*w*(f+.32)+f*f*1.3,0,cos(j*1.4+f)*.32])
        const a=w*(.76+f*2.12)
        sprite(v,a,a*1.16,[.433,.587,.714],.68*(1-f)*sin(PI*f),2,j*.17)
        if(j%2===0)line(v,add(v,[.025,-(.24+f),.018]),.047,[1,.92,.81],1-f)
      }
    }
    falls.forEach(water)
    if(mode===2){
      for(const [x,y,z,r] of motes){
        const p=[1.7*x+(r%2)*3,y+9-(t*14+r*4)%14,z+1]
        line(p,add(p,[-.159,-.55,0]),.034,[.54,.79,1.1],.215)
      }
    }
    for(let i=0;i<birds.length;i++){
      const [x,y,z,r]=birds[i],s=i<15?1:-1
      const theta=t*.058+x*.034
      const p=[s*(16.26+cos(theta)*x+3*sin(theta*1.7)),8.07+y+.56*sin(r+t*.625)+s*2.91,z*3-8+8*sin(theta)]
      const size=.287+.046*r
      for(const j of [-1,1]){
        const a=add(p,[0,0,.191]),mid=add(a,[j*size*.63,.31*size,.027]),tip=add(mid,[j*size*.415,(.013+.56*sin(t*3+r))*size,-.09])
        quad(p,mid,tip,a,[.065,.041,.049],.85,0)
      }
    }
    for(const [x,y,z,r] of motes){
      const k=.58+.42*sin(r*35+t*1.23),s=.013+r*.00081
      const p=[x+1.7*sin(r+t*.32),y+sin(r+t*.41)*1.65,z+.4*cos(r+t)]
      sprite(p,s,s*(r>35?2.8:1),spark,k*.94)
      if(r>34)sprite(p,s*4,s*4,amber,k*.221)
    }
    for(let j=0;j<61;j++){
      const a=j*2.44+t*.86,r=1.13+.61*sin(j*44.35+t*.31)
      const p=add(heart,[r*cos(a),sin(a)*r*1.37,1.47+sin(j*1.39+t)])
      sprite(p,.061,.116,magic,2+cos(t+j))
    }
    sprite(add(heart,[0,0,1.36]),2.26,2.77,magic,.21+.09*sin(t*2.54))
    sprite(add(heart,[0,.04,1.52]),3.9,.074,magic,.55)
    for(const event of fx.events){
      const {p,age,clouds,sparks}=event
      const f=clamp(1-age/2.86)
      const glow=clamp(1-age/.86)
      for(const puff of clouds){
        const {v,r,s}=puff
        const center=add(p,add(mul(v,(1-Math.exp(-age*2.5))*.71),[age*.78,age*(.62+r*.3),0]))
        const scale=s*(.4+Math.sqrt(age)*1.17)
        const color=add(mul(haze,.34+.38*r),mul(key,.47*glow*glow))
        sprite(add(center,mul(cam.f,-2.13)),scale,scale*.946,color,.92*f,4,r*6.45)
      }
      if(glow>0){
        const radius=1.34+age*15
        sprite(add(p,mul(cam.f,-1.22)),radius,radius,[1.95,1.11,.375],glow,6)
        sprite(add(p,mul(cam.f,-3.37)),4.8,4.8,spark,3.47*glow**2)
        sprite(add(p,mul(cam.f,-4.15)),1.39,1.39,magic,3.26*glow**1.45)
        sprite(p,11,.13,spark,2.13*glow**2)
      }
      for(const {v,r,s} of sparks){
        const life=1-age/(.57+r*1.37)
        if(life<=0)continue
        const center=add(add(p,mul(v,age/(1+age*.82))),[0,-2.7*age*age,0])
        const c=r<.24?magic:spark
        line(center,add(center,mul(v,-.049*life)),.042+s*.046,c,life*2.72)
        sprite(center,.231,.231,c,life*.64)
        if(s>.925){
          const a=add(center,mul(cam.u,.156)),b=sub(center,mul(cam.u,.156))
          for(const d of [-1,1]){
            const edge=add(center,mul(cam.r,.098*d))
            line(a,edge,.021,c,life*1.86,7);line(b,edge,.021,c,life*1.86,7)
          }
        }
      }
    }
    shader(params);render(data,n)
    gl.depthMask(true);gl.disable(gl.BLEND)
  }
  return fx
}
