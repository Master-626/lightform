uniform vec2 offset;
uniform vec2 jitter;
uniform float radius;
uniform float fov;
uniform float roll;
uniform float stride;
uniform float scale;
uniform float exposure;
uniform sampler2D previous;
uniform float weight;

// Inverse radius u satisfies (du/ds)^2 = 1 - B*u² + 2*K*u³ - A*u⁴.
// Evolving its second derivative handles radial turning points directly.
// xyz is a unit direction in the frame with radial precession removed.
// This representation stays regular on both poles.
vec4 acceleration(vec4 p, vec4 constants){
    float u = p.w, z = p.z;
    return vec4(vec3(0.,0.,aa*z)-(constants.x+2.*aa*z*z)*p.xyz,
        u*(constants.y+u*(constants.z+constants.w*u)));
}
float drag(float u,float lambda){
    return -spin*u*(2.-spin*lambda*u)/max(.05,1.-2.*u+aa*u*u);
}

void main(){
    vec2 screen = (2.*(gl_FragCoord.xy+jitter)-resolution)/resolution.y-offset;
    vec2 film = rotate(screen,-roll);
    float s = cos(pitch), c = sin(pitch);
    float r = radius, u = 1./r;
    float sigma = r*r+aa*c*c, delta = r*r-2.*r+aa;
    float area = (r*r+aa)*(r*r+aa)-aa*delta*s*s;
    // Light received by a local observer with zero axial angular momentum.
    vec3 d = normalize(vec3(film*fov,1.));
    float lz = -d.x*s*sqrt(area/sigma);
    float energy = sqrt(delta*sigma/area)+2.*spin*r*lz/area;
    float lambda = lz/energy;
    float vertical = d.y*sqrt(sigma)/energy;
    float horizontal = -lambda/s;
    float Q = vertical*vertical + c*c*(horizontal*horizontal-aa);
    float L2 = Q+lambda*lambda;
    float B = L2-aa, K = Q+(lambda-spin)*(lambda-spin);
    vec4 constants = vec4(L2,-B,3.*K,-2.*aa*Q);
    vec4 p = vec4(s,0.,c,u);
    vec4 v = vec4(-c*vertical,horizontal,s*vertical,d.z*sqrt(delta*sigma)*u*u/energy);
    float phi = yaw;

    // The double root of the radial polynomial marks the critical curve.
    // Integrate a narrow line response over a pixel footprint at that curve.
    float uc = 2.*B/max(.1,3.*K+sqrt(max(0.,9.*K*K-8.*aa*Q*B)));
    float minimum = 1.-uc*uc*(B-uc*(2.*K-uc*aa*Q));
    float pixel = max(.00001,length(vec2(dFdx(minimum),dFdy(minimum))));
    float ring = exp2(-mix(4.25,2.8,scale*scale)*pow(abs(minimum)/pixel,2.)) * smoothstep(.1,.2,uc);
    float speed = sqrt(max(L2,12.));
    float h = stride/speed;
    vec4 light = vec4(0.,0.,0.,1.);
    float ringTransmission = 1.;
    bool escaped = false;
    // Fourth-order integration specialized for position-only acceleration.
    for(int i=0;i<94;i++){
        vec4 a = acceleration(p,constants);
        vec4 mid = p+h*(.5*v+.125*h*a);
        vec4 b = acceleration(mid,constants);
        vec4 end = p+h*(v+.5*h*b);
        vec4 cc = acceleration(end,constants);
        vec4 next = p+h*(v+h*(a+2.*b)/6.);
        float turn = h*(drag(p.w,lambda)+4.*drag(mid.w,lambda)+drag(next.w,lambda))/6.;

        corona(light,mid,phi+.5*turn,h,lambda);
        illuminate(light,p,next,.5*h*h*b,phi,turn,h,speed,lambda);
        if(jets>.001 && abs(mid.z)>.93) {
            for(int j=0;j<5;j++){
                float t = (float(j)+.5)*.2;
                vec4 point = mix(p,next,t)-.5*h*h*b*t*(1.-t);
                jet(light,point,phi+t*turn,h*.2);
            }
        }
        if(p.w<.21 && v.w>0.) ringTransmission = light.a;
        if(next.w<=0.){
            float t = p.w/(p.w-next.w);
            p = mix(p,next,t) - .5*h*h*b*t*(1.-t);
            phi += t*turn;
            escaped = true;
            break;
        }
        if(next.w>.53 || light.a<.005) break;
        p=next;
        phi+=turn;
        v+=h*(a+4.*b+cc)/6.;
    }

    vec3 sky = firmament(vec3(rotate(p.xy,phi),p.z),escaped);
    if(escaped) light.rgb += sky*light.a;
    float approach = smoothstep(-6.,4.,lambda);
    light.rgb += ringTransmission*ring*mix(vec3(.78,.19,.038),vec3(3.25,2.3,1.28),approach);
    vec3 radiance = clamp(light.rgb*exposure,0.,24.);
    if(weight>0.) radiance = mix(radiance, decode(texture(previous,uv)),weight);
    frag = encode(radiance);
}
