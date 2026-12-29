// Lift and bank along the tangent of a closed swimming path. The shoal uses
// the same center as an obstacle even when the turtle is outside the frustum.
import {gl,mesh,program,cameraGLSL,unit,cross,add,TAU} from './gl.js'
import {waterGLSL} from './tides.js'

const {sin,cos}=Math
export function swim(t){
  const a=.178*t-.493
  const swimmer=[6.38*sin(a),6.68+.78*sin(3*a+.276),.55+3.45*cos(a)+.43*sin(2*a)]
  const nose=unit([6.38*cos(a),2.34*cos(3*a+.276),-3.45*sin(a)+.86*cos(2*a)])
  const side=unit(cross(nose,[0,1,0]))
  const bank=-.56*sin(3*a-.014)+.089*cos(t*2.05)
  const dorsal=unit(add(cross(side,nose),side,Math.tan(bank)))
  return {swimmer,nose,dorsal}
}

function anatomy(){
  const verts=[],indices=[]
  // Closed cross sections. Tangents follow the modeled surface including the
  // overhang at the rim, the flipper bevel and the taper of the jaw.
  function sections(n,m,kind,point){
    const base=verts.length/7
    const rows=Array.from({length:m},(_,j)=>Array.from({length:n},(_,i)=>point(j,TAU*i/n)))
    for(let j=0;j<m;j++)for(let i=0;i<n;i++){
      const row=rows[j],p=row[i]
      const u=add(row[(i+1)%n],row[(i+n-1)%n],-1)
      const v=add(rows[Math.min(j+1,m-1)][i],rows[Math.max(0,j-1)][i],-1)
      const N=unit(cross(u,v))
      verts.push(...p,...N,kind)
      if(j){
        const a=base+n*j+i,b=base+n*j+(i+1)%n
        indices.push(a-n,a,b,b,b-n,a-n)
      }
    }
  }
  const shell=[[.004,-.269],[.33,-.258],[.67,-.203],[.84,-.127],[.93,-.071],
    [1,-.033],[1.005,-.006],[.974,.028],[.916,.038],[.87,.082],[.825,.144],
    [.731,.239],[.596,.327],[.45,.392],[.31,.438],[.145,.462],[.002,.47]]
  sections(96,shell.length,0,(j,a)=>{
    const [r,h]=shell[j],x=cos(a),z=sin(a)
    const scallop=.018*r**4*cos(a*24)
    return [-.088+1.09*x*(r+scallop),h+.073*x*r-.049*Math.abs(z)*r+.49*scallop,
      .81*z*(r+scallop)*(1+.225*x*r)]
  })
  // Flexible neck, skull and hooked beak.
  const neck=[[.49,-.051,.175,.195],[.84,-.028,.18,.205],[.953,-.003,.155,.164],
    [1.04,.018,.149,.147],[1.132,.068,.19,.188],[1.236,.102,.212,.221],
    [1.34,.109,.211,.22],[1.45,.111,.184,.189],[1.544,.089,.123,.143],
    [1.602,.078,.088,.083],[1.625,.049,.058,.049],[1.638,.027,.004,.003]]
  sections(32,neck.length,1,(j,a)=>{
    const [x,y,h,z]=neck[j]
    return [x,y+h*sin(a)*1.052,z*cos(a)*1.037]
  })
  for(const sign of [-1,1]){
    const wing=[[.59,.245,.22,.126],[.628,.49,.221,.119],[.652,.673,.218,.097],
      [.603,.864,.238,.076],[.531,1.095,.251,.057],[.404,1.301,.214,.044],
      [.22,1.525,.154,.033],[.018,1.732,.098,.021],[-.131,1.828,.03,.012],[-.17,1.849,.003,.002]]
    const foot=[[-.638,.295,.191,.087],[-.851,.526,.206,.081],[-.996,.646,.22,.063],
      [-1.123,.73,.184,.047],[-1.164,.81,.115,.027],[-1.18,.84,.004,.004]]
    for(const [shape,kind] of [[wing,2],[foot,3]]){
      sections(16,shape.length,kind,(j,a)=>{
        const [x,s,w,d]=shape[j]
        return [x+w*cos(a),-.13+d*sin(a)+.032*cos(a)+.065*sin(3*s),sign*s]
      })
    }
    // Eyes protrude from either side. The pupil and catchlight wrap with the lid.
    sections(24,15,4,(j,a)=>{
      const v=(j/14-.5)*3.127
      return [1.403+.068*sin(v),.161+.066*cos(v)*sin(a),sign*(.191+.045*cos(v)*cos(a))]
    })
  }
  return {vao:mesh(verts,[3,3,1],indices),count:indices.length}
}

const vert=cameraGLSL+`
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in float part;
uniform vec3 swimmer,nose,dorsal;
out vec3 p,local,N;
flat out int mat;
mat2 turn(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
void main(){
  mat=int(part);
  local=position;
  vec3 q=position, n=normal;
  float beat=time*2.05+3.6;
  if(mat==2 || mat==3) {
    // Delayed wingtip twist on the recovery stroke. Rear flippers steer.
    float s=sign(q.z), reach=max(0.,abs(q.z)-.39);
    float phase=beat-reach*.48+s*.09;
    float lift=mat==2 ? .035+.729*sin(phase)-.093*reach : .04+.26*sin(.53*phase+s);
    float pitch=mat==2 ? -.38*cos(phase)*reach : .14;
    float sweep=mat==2 ? .13-.28*cos(phase) : -.14;
    vec3 pivot=vec3(mat==2?.61:-.71,-.126,s*.39);
    q-=pivot;
    q.xy=turn(pitch)*q.xy; n.xy=turn(pitch)*n.xy;
    q.zx=turn(s*sweep)*q.zx; n.zx=turn(s*sweep)*n.zx;
    q.zy=turn(s*lift)*q.zy; n.zy=turn(s*lift)*n.zy;
    q+=pivot;
  } else if(mat==1||mat==4){
    float lift=.123+.073*sin(beat-.6);
    q.xy=vec2(.65,0.)+turn(lift)*(q.xy-vec2(.65,0.));
    n.xy=turn(lift)*n.xy;
  }
  mat3 pose=mat3(nose,dorsal,cross(nose,dorsal));
  N=pose*n;
  p=swimmer+pose*q*1.14;
  gl_Position=project(p);
}`

const frag=cameraGLSL+waterGLSL+`
in vec3 p,local,N;
flat in int mat;
out vec4 frag;
vec2 spot(vec2 a){
  return fract(sin(vec2(dot(a,vec2(127.1,311.7)),dot(a,vec2(269.5,183.3))))*7158.1);
}
// Distance to the nearest cell and gap to the next one. Vary the jitter
// between the even carapace plates and the irregular scales on the skin.
vec3 plates(vec2 p,float jitter){
  vec2 grid=floor(p),f=fract(p);
  float a=9.,b=9.,seed=0.;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
    vec2 k=vec2(i,j);
    vec2 rnd=spot(grid+k);
    vec2 v=k+.5+(rnd-.5)*jitter-f;
    float d=dot(v,v);
    if(d<a){b=a;a=d;seed=rnd.y;}
    else b=min(b,d);
  }
  return vec3(sqrt(a),sqrt(b)-sqrt(a),seed);
}
void main(){
  vec3 n=normalize(N),V=normalize(eye-p);
  if(dot(n,V)<0.)n=-n;
  vec3 q=local;
  q.z=abs(q.z);
  vec2 uv=q.xz+q.y*vec2(.617,.863);
  float grain=fb(uv*2.65),marble=fb(uv*.47);
  vec3 tanSkin=vec3(1.,.795,.407),ink=vec3(.028,.019,.008);
  vec3 c;
  float gloss=.15;
  if(mat==0){
    vec2 s=vec2((q.x+.088)/1.09,q.z/(.81*(1.+.225*(q.x+.088))));
    float r=length(s);
    float a=atan(s.y,s.x);
    float top=q.y-.073*s.x+.049*s.y;
    // Three rows of amber scutes, a fluted band of marginal plates and
    // six pairs of plastron shields underneath.
    vec2 st=vec2(s.x*2.57+.5,s.y*1.78+.5);
    st.x+=.46*smoothstep(.19,.35,s.y);
    if(r>.854) st=vec2(a*3.82+.5,r*4.+.86);
    if(top<-.06) st=vec2(q.x*2.97+.5,abs(q.z)*1.33);
    vec3 cell=plates(st+.061*(marble-.5),.18);
    float band=.5+.5*sin(cell.x*37.+5.*marble);
    c=mix(vec3(.059,.029,.006),vec3(.86,.414,.058),smoothstep(.32,.83,marble+.13*band+.15*cell.z));
    c*=.61+.69*grain;
    c*=.32+.68*smoothstep(.013,.083,cell.y);
    c+=vec3(.83,.591,.264)*(1.-smoothstep(.0,.031,cell.y));
    if(top<-.06)c=tanSkin*(.48+.41*marble)*(.7+.3*smoothstep(.0,.064,cell.y));
    else c=mix(c,tanSkin,smoothstep(.963,.994,r)*.92);
    gloss=.39;
  } else if(mat==4){
    vec2 d=(q.xy-vec2(1.417,.161))*vec2(16.,15.);
    c=mix(vec3(.012,.007,.001),vec3(.61,.254,.01),smoothstep(.5,.59,length(d)));
    c=mix(c,ink,smoothstep(.69,.84,length(d)));
    c+=vec3(2.5)*smoothstep(.21,.34,d.y)*(1.-smoothstep(.15,.28,length(d-vec2(.21,.32))));
    gloss=.71;
  } else {
    bool head=mat==1;
    vec2 coord=head?vec2(q.x,q.y-.42*q.z):uv;
    vec3 cell=plates(coord*(head?10.:8.)+.11*grain,.83);
    vec3 dark=mix(ink,vec3(.215,.118,.029),cell.z*.67+.22*grain);
    float scale=smoothstep(.052,.129,cell.y)*(1.-smoothstep(.51,.67,cell.x));
    if(head)scale*=smoothstep(-.067,.083,q.y)*smoothstep(.67,1.12,q.x);
    c=mix(tanSkin*(.72+.52*grain),dark,scale);
    if(head){
      float gap=q.y-.044+.51*max(0.,q.x-1.5)-.013*sin(q.x*19.);
      c*=1.-.92*(1.-smoothstep(.003,.011,abs(gap)))*smoothstep(1.37,1.47,q.x);
      c*=1.-.97*(1.-smoothstep(.009,.019,length(q.xy-vec2(1.586,.12))));
    }
  }
  float ndl=max(0.,dot(n,light)),ca=caustic(p);
  vec3 sun=mix(vec3(1.2,1.08,.79),vec3(1.93,1.13,.56),gold);
  vec3 sky=vec3(.145,.266,.33)*(.91+.47*n.y);
  float rim=pow(1.-clamp(dot(n,V),0.,1.),3.);
  vec3 lit=c*(sky+sun*(.16+ndl*(.75+ca*1.73)));
  lit+=sun*gloss*pow(max(0.,dot(n,normalize(V+light))),31.)*(.45+ca);
  lit+=rim*vec3(.195,.352,.37)*(.38+max(0.,n.y));
  // Keep the top lighting warm against the cooler blue skylight. The
  // upward view reads the underside in silhouette against refracted sky.
  lit+=c*vec3(.41,.187,.041)*max(n.y,0.);
  lit+=sun*vec3(.71,.6,.42)*rim*max(0.,n.y);
  lit*=1.-.95*smoothstep(.5,.88,-V.y);
  frag=vec4(lit,.38);
}`

export function turtle(){
  const {vao,count}=anatomy()
  const shader=program(vert,frag,'sea turtle')
  return (cam,tides)=>{
    shader(cam,{tides})
    gl.bindVertexArray(vao)
    gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_INT,0)
  }
}
