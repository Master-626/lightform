uniform sampler2D randomField;
uniform highp sampler3D spaceNoise;

float cloud(vec3 p) {
    return textureLod(spaceNoise,p/96.,0.).r;
}
float mist(vec3 p) {
    float f = 0., w = .56;
    for(int i=0;i<7;i++){
        f += w*cloud(p);
        p = p.zxy * 2.08 + vec3(5.52,3.51,10.37);
        w *= .54;
    }
    return f;
}

// Each star occupies a jittered cell. Transport the pixel footprint through
// the lens to filter the point spread function, including tangential arcs.
vec3 stars(vec2 sky, vec2 dx, vec2 dy, vec2 grid, float size, float power, float population) {
    vec2 pt = sky*grid;
    vec4 seed = texelFetch(randomField, ivec2(floor(pt)) & 511, 0);
    vec2 offset = fract(pt)-mix(vec2(.16),vec2(.84),seed.xy);
    vec2 ax = dx*grid, ay = dy*grid;
    float radius = size * (.68+ .32*seed.z);
    float xx = ax.x*ax.x + ay.x*ay.x, yy = ax.y*ax.y + ay.y*ay.y;
    float xy = ax.x*ax.y + ay.x*ay.y;
    float f = .12;
    // Limit magnification near caustics.
    radius = min(radius, size*.25 + sqrt(xx+yy)*.68);
    float a = radius*radius + xx*f;
    float b = radius*radius + yy*f;
    float c = xy*f;
    float det = max(a*b-c*c,1.e-15);
    float d = dot(offset,mat2(b,-c,-c,a)*offset)/det;
    float filterWeight = min(1.,radius*radius*inversesqrt(det));
    float lum = pow(seed.z, power) * smoothstep(1.-population,1.01-population,seed.w);
    float area = abs(ax.x*ay.y-ax.y*ay.x);
    vec2 screen = vec2(ay.y*offset.x-ay.x*offset.y, ax.x*offset.y-ax.y*offset.x)/max(area,1.e-9);
    d = max(d, dot(screen,screen)*1.92);
    float core = exp2(-.8*d);
    float haze = exp2(-.086*d)*.033;
    if(grid.x<200. && lum>.68){
        vec2 q = abs(screen);
        haze += .047*exp2(-.021*dot(q,q)-2.15*min(q.x,q.y));
        haze += .032*exp2(-.055*d);
    }
    vec3 color = mix(vec3(.34,.58,1.),vec3(1.,.63,.36),fract(seed.w*5.));
    return (core+haze)*filterWeight*lum*color;
}
vec3 firmament(vec3 ray, bool visible){
    vec3 d = normalize(ray);
    vec2 sky = vec2(atan(d.y,d.x)/TAU+.5,asin(clamp(d.z,-1.,1.))/PI+.5);
    vec2 dx = dFdx(sky);
    vec2 dy = dFdy(sky);
    if(!visible) return vec3(0.);
    dx.x -= round(dx.x);
    dy.x -= round(dy.x);
    float band = dot(d, normalize(vec3(.183,-.66,.72)));
    vec3 p = d * 9.;
    float billow = mist(p+.48);
    vec3 warp = vec3(cloud(p*1.5),cloud(p*1.7+10.),cloud(p*1.2-5.));
    float dust = mist(p*3.2 + 2.*warp);
    float vein = mist(p*7.+warp*3.8);
    float h = band + .25*(billow-.59)+.06*(dust-.59);
    float cloudBand = exp2(-h*h*26.);
    float path = cloudBand * exp2(8.2*(billow-.59)+5.*(dust-.59)+3.8*(vein-.59));
    float dark = smoothstep(.35,.63,dust+.16*vein-abs(h)*2.);
    float clumps = min(3.,path) * (1.-.89*dark);
    vec3 col = vec3(.0012,.0018,.0034) * (.4+billow);
    col += mix(vec3(.011,.053,.121),vec3(.085,.041,.037),smoothstep(.33,.82,warp.z)) * clumps;
    col += vec3(.003,.008,.016)*billow*cloudBand;
    float density = min(1.,.12+.68*clumps);
    vec3 spark = stars(sky,dx,dy,vec2(1024,512),.045,4.,.96)*.68;
    spark += stars(sky,dx,dy,vec2(392,196),.025,5.,.72) * 1.55;
    spark += stars(sky,dx,dy,vec2(128,64),.011,6.,.48)*7.2;
    spark += stars(sky,dx,dy,vec2(2016,1008),.078,3.,.96)*clumps*.42;
    return col + spark * (.82+density);
}
