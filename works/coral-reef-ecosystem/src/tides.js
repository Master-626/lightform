// Wrapping noise. Red and green carry the wave slope, blue carries irradiance,
// alpha is fractal noise for turbidity, clouds, reef pigments and microrelief.
import {gl,texture,rng} from './gl.js'
export function makeTides(){
  const random=rng(7653), n=512, area=n*n, mask=n-1
  const at=(x,y)=>(y&mask)*n+(x&mask)
  const mix=(a,b,t)=>a+(b-a)*t
  const smooth=x=>x*x*x*(x*(x*6-15)+10)
  function noise(freq){
    const a=new Float32Array(area)
    const grid=Float32Array.from({length:freq*freq},()=>random()*2-1)
    const get=(x,y)=>grid[(x%freq)+freq*(y%freq)]
    for(let y=0;y<n;y++){
      const ty=y*freq/n,j=ty|0,fy=smooth(ty-j)
      for(let x=0;x<n;x++){
        const tx=x*freq/n,i=tx|0,fx=smooth(tx-i)
        a[at(x,y)]=mix(mix(get(i,j),get(i+1,j),fx),mix(get(i,j+1),get(i+1,j+1),fx),fy)
      }
    }
    return a
  }
  const waves=new Float32Array(area),fbm=new Float32Array(area)
  for(let k=0;k<7;k++){
    const layer=noise(6*2**k)
    for(let j=0;j<area;j++){
      fbm[j]+=layer[j]*.32*.6**k
      if(k<5) waves[j]+=layer[j]*.375**k
    }
  }
  const caust=new Float32Array(area), texels=new Uint8ClampedArray(area*4)
  const slopeX=new Float32Array(area),slopeY=new Float32Array(area)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const j=at(x,y)
    const dx=waves[at(x+1,y)]-waves[at(x-1,y)],dy=waves[at(x,y+1)]-waves[at(x,y-1)]
    slopeX[j]=dx*220
    slopeY[j]=dy*220
    texels[j*4]=127+dx*1000
    texels[j*4+1]=127+dy*1000
    texels[j*4+3]=127+fbm[j]*252
  }
  // Refract four samples per texel, bilinear splats retain folds at grazing incidence.
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=at(x,y),b=at(x+1,y),c=at(x,y+1),d=at(x+1,y+1)
    for(let s=0;s<4;s++){
      const u=(s&1)*.5,v=(s>>1)*.5
      const X=x+n+u+mix(mix(slopeX[i],slopeX[b],u),mix(slopeX[c],slopeX[d],u),v)
      const Y=y+n+v+mix(mix(slopeY[i],slopeY[b],u),mix(slopeY[c],slopeY[d],u),v)
      const l=X|0,t=Y|0,f=X-l,g=Y-t
      caust[at(l,t)]+=(1-f)*(1-g)
      caust[at(l+1,t)]+=f*(1-g)
      caust[at(l,t+1)]+=(1-f)*g
      caust[at(l+1,t+1)]+=f*g
    }
  }
  for(let i=0;i<area;i++)texels[4*i+2]=caust[i]*21
  return texture(n,n,gl.RGBA8,new Uint8Array(texels.buffer),true,true)
}

export const waterGLSL=`
uniform sampler2D tides;
float fb(vec2 q){return texture(tides,q).a;}
vec2 slope(vec2 q){return texture(tides,q).rg-.5;}
vec2 entry(vec3 p){return p.xz+(sea-p.y)*light.xz/light.y;}
float caustic(vec3 p){
  vec2 x=entry(p);
  vec2 uv=x*.106+vec2(.022,-.015)*time;
  uv+=slope(x*.054-time*.012)*.041;
  float a=texture(tides,uv).b;
  float b=texture(tides,mat2(.119,.072,-.072,.119)*x+time*vec2(-.017,.024)-.031*slope(uv)).b;
  return a*b*2.+a*.6+b*.47;
}
`
