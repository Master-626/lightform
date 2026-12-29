export const pyramid = `
in vec2 uv;
uniform sampler2D source, layer;
uniform vec2 texel;
uniform int stage;
out vec4 color;
void main() {
  vec2 a=texel, b=texel*vec2(1.,-1.);
  vec3 sum=texture(source,uv).rgb*4.;
  sum+=texture(source,uv+a).rgb+texture(source,uv-a).rgb+
       texture(source,uv+b).rgb+texture(source,uv-b).rgb;
  sum*=.125;
  if(stage==0) {
    float hot=max(sum.r,max(sum.g,sum.b))/scaleHDR;
    sum*=smoothstep(.34,1.6,hot)*min(1.,3.8/max(.01,hot));
  }
  if(stage==2) sum=sum*.87+texture(layer,uv).rgb;
  color=vec4(sum,1.);
}`;
export const develop = `
in vec2 uv;
uniform sampler2D source, layer;
uniform vec2 texel;
out vec4 color;
vec3 film(vec3 x) {
  return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);
}
void main() {
  vec3 bloom=texture(layer,uv).rgb/scaleHDR;
  vec3 above=texture(layer,uv-vec2(0.,.037)).rgb/scaleHDR;
  vec2 shimmer=field(uv*vec2(1.75,.95)+vec2(.025,-.19)*time).xy;
  float strength=sat(above.r*.81+bloom.r*.22);
  vec2 xy=uv+shimmer*vec2(.0031,.0043)*strength;
  vec3 hdr=texture(source,xy).rgb/scaleHDR;
  hdr+=bloom*vec3(.079,.053,.035);
  float l2=dot(uv-.5,uv-.5);
  vec3 c=film(hdr*(1.-l2*1.05));
  color=vec4(pow(c,vec3(.4545)),1.);
}`;
export const finish = `
in vec2 uv;
uniform sampler2D source;
uniform vec2 texel;
out vec4 color;
float luma(vec3 c){return dot(c,vec3(.37,.52,.11));}
void main(){
  vec3 m=texture(source,uv).rgb;
  vec2 x=vec2(texel.x,0.),y=vec2(0.,texel.y);
  vec3 a=texture(source,uv-x).rgb, b=texture(source,uv+x).rgb;
  vec3 c=texture(source,uv-y).rgb, d=texture(source,uv+y).rgb;
  float l=luma(m);
  float low=min(min(luma(a),luma(b)),min(luma(c),luma(d)));
  float hi=max(max(luma(a),luma(b)),max(luma(c),luma(d)));
  float edge=max(hi,l)-min(low,l);
  vec2 along=vec2(luma(c)-luma(d),luma(b)-luma(a));
  along*=texel*.69/max(.04,length(along));
  vec3 blur=(texture(source,uv+along).rgb+texture(source,uv-along).rgb)*.5;
  vec3 result=mix(m,blur,smoothstep(.086,.4,edge)*.68);
  result=mix(result,(a+b+c+d)*.25,.092*smoothstep(.14,.42,edge));
  vec3 hash=fract(vec3(gl_FragCoord.xyx)*vec3(.173,.227,.479)+mod(time*.073,1.));
  hash+=dot(hash,hash.yzx+27.43);
  float grain=fract((hash.x+hash.y)*hash.z)-.5;
  color=vec4(result+grain*.023,1.);
}`;
