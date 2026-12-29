uniform sampler2D source;
uniform sampler2D bloom;
uniform sampler2D streak;
uniform vec2 pixel;
uniform float time;
uniform float glow;
uniform float aaAmount;
uniform float sharpen;
vec3 film(vec3 c){
    return clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);
}
vec3 image(vec2 pos){
    return film(decode(texture(source,pos)));
}
float lum(vec3 c){
    return dot(c,vec3(.25,.62,.13));
}
vec3 antialias(vec3 base) {
    vec2 dx = vec2(pixel.x,0.), dy = vec2(0.,pixel.y);
    vec3 a = image(uv+dx), b = image(uv-dx), c = image(uv+dy), d = image(uv-dy);
    vec2 grad = vec2(lum(a-b),lum(c-d));
    float strength = length(grad);
    vec2 tangent = pixel*vec2(-grad.y,grad.x) * .62 / max(strength,.01);
    vec3 adjacent = (image(uv+tangent)+image(uv-tangent))*.5;
    vec3 detail = base-(a+b+c+d)*.25;
    return mix(base,adjacent,smoothstep(.065,.38,strength)*aaAmount)+detail*sharpen;
}
void main(){
    vec2 f = uv*2.-1.;
    float vignette = 1.-.27*dot(f,f);
    vec3 surface = decode(texture(source,uv));
    vec3 halo = decode(texture(bloom,uv))*glow;
    halo *= .19+.81*smoothstep(.021,.19,max(halo.r,halo.b)+.35*max(surface.r,surface.b));
    // A restrained horizontal flare sampled from the eighth-scale highlights.
    vec3 flare = vec3(0.);
    for(int i=1;i<=5;i++){
        vec2 d = vec2(float(i)*.025,0.);
        flare += (decode(texture(streak,uv+d))+decode(texture(streak,uv-d)))*(.006/float(i));
    }
    // Two scales of scatter. Let highlights spill a little farther in
    // red while preserving local contrast in the shadow and the dust lanes.
    vec3 heat = decode(texture(streak,uv));
    float core = smoothstep(.06,1.2,lum(heat));
    halo *= mix(vec3(.77,.69,.67),vec3(1.18,1.,1.04),core);
    vec3 glint = heat*vec3(.48,.28,.23)*core;
    vec3 color = film(surface+halo+(flare+glint)*glow);
    color += (antialias(film(surface))-film(surface)) / (1.+halo*3.);
    color = mix(vec3(lum(color)),color,1.066);
    color = pow(clamp(color*vignette,0.,1.), vec3(.46));
    vec3 seed = fract(vec3(gl_FragCoord.xyx + floor(time*21.))*vec3(.1097,.09243,.11917));
    seed += dot(seed,seed.zxy+23.4);
    float grain = fract((seed.x+seed.y)*seed.z);
    color += (grain-.5)*.014 + vec3(.003,.005,.009);
    frag = vec4(color,1.);
}
