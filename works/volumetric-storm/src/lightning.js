// Each event keeps its path through the leader and subsequent return strokes.
export function channels(seed, x, z, secondary=0) {
  const segments = [];
  let state = 17713 + seed*117701;
  const random = () => ((state = Math.imul(state, 1664525) + 1013904223 >>> 0) / 4294967296);
  const signed = () => random()*2 - 1;
  function displace(a, b, scale, points, depth) {
    if (!depth) {points.push(a); return;}
    const mid = a.map((v,i)=>(v+b[i])/2+signed()*scale*(i===1 ? .78 : 1));
    displace(a,mid,scale*.565,points,depth-1);
    displace(mid,b,scale*.565,points,depth-1);
  }
  function grow(from, to, level, size) {
    const points = [];
    const len = Math.hypot(...from.map((v,i)=>v-to[i]));
    displace(from,to,len*(level ? .2 : .127),points,level===0 ? 8 : level===1 ? 6 : 4);
    const n = points.length;
    points.push(to);
    for(let i=0;i<n;i++){
      const k = i/n;
      const w = size*(level ? (1-.91*k) : 1-.12*k);
      segments.push(...points[i], ...points[i+1], w, level, secondary);
    }
    const count = [15, 4, 2, 0][level];
    for (let i=0;i<count;i++){
      const a=points[Math.floor(n*(.17+.74*(i+random())/count))];
      const l=Math.min(a[1]*.96,len*(level ? .33 : .52))*(.16+.84*random());
      const dx=(signed()>.06 ? 1 : -1)*l*(.36+.76*random());
      if(l>.055) grow(a, [a[0]+dx,a[1]-l*(.38+.58*random()),a[2]+signed()*l*.57],level+1,size*(.34+.23*random()));
    }
  }
  grow([x+.23,secondary?2.98:3.69,z+.4],[x-.28,.0,z],0,secondary ? .81 : 1);
  return new Float32Array(segments);
}

export const boltVertex = `#version 300 es
precision highp float;
layout(location=0)in vec3 start;
layout(location=1)in vec3 end;
layout(location=2)in vec3 spec;
uniform vec3 eye;
uniform vec4 view;
uniform vec2 size;
out vec2 point;
flat out vec4 segment;
flat out vec4 info;
vec2 project(vec3 p){
    p-=eye;
    float c=cos(view.x),s=sin(view.x);
    vec2 q=vec2(c*p.x-s*p.z,p.y)/(p.x*s+c*p.z)/view.y;
    return (q/vec2(view.w,1.-view.z)+vec2(.5,0.))*size;
}
void main(){
    vec2 a=project(start),b=project(end);
    float width=max(1.,size.x/1180.)*3.7;
    vec2 axis=normalize(b-a+1.e-6);
    float side=gl_VertexID==0||gl_VertexID==3||gl_VertexID==5 ? -1.:1.;
    float u=gl_VertexID==0||gl_VertexID==1||gl_VertexID==3 ? 0.:1.;
    point=mix(a,b,u)+width*(axis*(u*2.-1.)+side*vec2(-axis.y,axis.x));
    gl_Position=vec4(2.*point/size-1.,0.,1.);
    segment=vec4(a,b);
    info=vec4(spec.xy,start.y,spec.z);
}`;
export const boltFragment = `#version 300 es
precision highp float;
in vec2 point;
flat in vec4 segment;
flat in vec4 info;
out vec4 frag;
uniform vec2 size;
uniform sampler2D skyMap;
uniform vec3 arc;
uniform vec4 discharge;
uniform vec3 secondary;
void main() {
    vec2 u=point-segment.xy,d=segment.zw-segment.xy;
    float len=length(u-d*clamp(dot(d,u)/max(.0001,dot(d,d)),0.,1.));
    float s=max(.76,size.x/1240.);
    float b=info.x;
    float w=s*b*.62+.36;
    float intensity=exp(-len*len*2./(w*w))*b*b*9. + exp(-1.1*len/s)*b*b*.47;
    float trans=texture(skyMap,point/size).a;
    float power=pow(mix(discharge.z,secondary.z,info.w),1.+.39*info.y);
    frag=vec4((arc+.16)*power*intensity*trans*(1.-smoothstep(2.42-.41*info.w,3.49-.63*info.w,info.z)),1.);
}`;
