#version 300 es
precision highp float;
precision highp sampler2D;
#include <radiance>
in vec2 uv;
out vec4 pixel;
uniform sampler2D terrain, weather, lights, detailMap, spaceMap, moonMap, sunlight;
uniform vec2 resolution;
uniform vec3 eye, sun, moonPos, beta, ozone;
uniform float mist, roll, tilt, shiftX, shiftY, wind, offset, rotation, latitude;
uniform int planet, samples;
uniform float clouds, cityPower, starPower;
const float PI=3.141592654, TAU=6.283185307;
const float TOP=1.032, CLOUD=1.0025;
uniform vec3 ringN;
const vec3 white=vec3(1.0,.97,.941);

float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
vec3 world(vec3 p){
    p.zy=rot(latitude)*p.zy;
    p.zx=rot(rotation)*p.zx;
    return p;
}
vec2 lonlat(vec3 p){
    float lon=dot(p.xz,p.xz)>1.e-12 ? atan(p.x,p.z) : 0.;
    return vec2(lon/TAU+.5,asin(clamp(p.y,-1.,1.))/PI+.5);
}
vec2 sphere(vec3 p,vec3 d,float r){
    float mid=-dot(p,d);
    vec3 ortho=p+d*mid;
    float h2=r*r-dot(ortho,ortho);
    if(h2<0.)return vec2(-1.);
    float h=sqrt(h2);
    return vec2(mid-h,mid+h);
}
vec3 solar(float h,float cosZ){
    // The lookup stores the integrals of density on the light path.
    vec2 st=vec2((cosZ+.3)/1.3,sqrt(sat(h/.032)));
    vec3 depth=textureLod(sunlight,st,0.).rgb;
    float horizon=-sqrt(max(0.,1.-1./sq(1.+h)));
    return exp(-beta*depth.x-mist*depth.y-ozone*depth.z)*smoothstep(horizon-.005,horizon+.005,cosZ);
}
vec3 atmosphere(vec3 color,vec3 dir,float start,float end,bool hit,float cloudT,vec4 cloud){
    vec3 scatter=vec3(0.),through=vec3(1.);
    vec3 cloudLight=vec3(0.);
    float mu=dot(dir,sun), g=.80;
    float phaseR=.0596831*(1.+mu*mu);
    float phaseM=.0795775*(1.-g*g)/pow(max(.001,1.+g*g-2.*mu*g),1.5);
    float prev=start;
    for(int i=1;i<=32;i++){
        if(i>samples)break;
        float u=float(i)/float(samples);
        // For a solid endpoint, concentrate quadrature near the ground.
        float t=mix(start,end,hit ? u*(2.-u) : u);
        float stepSize=t-prev;
        vec3 p=eye+dir*((prev+t)*.5);
        float radial=length(p);
        float h=max(0.,radial-1.);
        vec2 densities=exp(-h*vec2(300.,1250.));
        vec3 ray=beta*densities.x;
        float aerosol=mist*densities.y;
        vec3 optical=stepSize*(ray+aerosol+ozone*sat(1.-abs(h-.009)/.006));
        vec3 halfTrans=exp(-.5*optical);
        float muS=dot(p,sun)/radial;
        vec3 direct=solar(h,muS)*white;
        vec3 source=direct*(phaseR*ray+phaseM*aerosol*.91);
        // Split the step that crosses the cloud deck. Only the air in front
        // attenuates its radiance. Light from farther away crosses the deck.
        if(cloud.a>0. && prev<cloudT && cloudT<=t){
            float f=(cloudT-prev)/max(1.e-8,stepSize);
            vec3 trans=through*exp(-optical*f);
            cloudLight=trans*cloud.rgb*cloud.a;
            scatter+=stepSize*f*cloud.a*sqrt(through*trans)*source;
            through*=1.-cloud.a;
        }
        scatter+=stepSize*through*halfTrans*source;
        through*=halfTrans*halfTrans;
        prev=t;
    }
    float tangent=length(cross(dir,eye));
    float edge=smoothstep(.85,1.015,tangent);
    vec3 spectral=normalize(beta);
    vec3 tint=mix(vec3(1.),spectral*vec3(1.5,1.7,1.26),.71);
    return color*through+cloudLight+scatter*mix(3.9,12.0,edge)*tint;
}
// The same direction always produces the same star field, including during orbit.
vec3 random3(vec2 p){
    vec3 a=fract(p.xyx*vec3(.1743,.1231,.1561));
    a+=dot(a.zxy,a+33.93);
    return fract((a.yzx+a.xxy)*a.zxy);
}
// Integrate a small spot over the pixel footprint. Adjacent cells contribute
// across their common edge, with both the core and halo fading before cutoff.
vec3 stars(vec2 coord,float density,float f,float brightness,float latitudeScale) {
    vec2 p=coord*f;
    vec2 base=floor(p-.5);
    vec2 scale=resolution.y*4.84/f*vec2(latitudeScale,1.);
    vec3 result=vec3(0.);
    for(int j=0;j<4;j++){
        vec2 cell=base+vec2(j%2,j/2);
        vec3 rnd=random3(mod(cell,vec2(f*2.,f)));
        if(rnd.x>density)continue;
        vec2 delta=p-cell-(.18+.64*rnd.yz);
        vec2 d=delta*scale;
        float l=dot(d,d);
        float mag=pow(rnd.x/density,10.);
        float size=.54+.17*mag+.08*resolution.y/1080.;
        float lum=exp(-l/(size*size*2.))*(.012+mag*.72)+exp(-sqrt(l)*.72)*.071*mag;
        lum*=1.-smoothstep(.45,.67,max(abs(delta.x),abs(delta.y)));
        vec3 tone=mix(vec3(.43,.68,1.),vec3(1.,.73,.52),rnd.y*rnd.y);
        result+=tone*lum;
    }
    return result*brightness;
}
vec3 sky(vec3 dir){
    vec3 p=world(dir);
    vec2 pos=lonlat(p);
    vec3 dust=textureLod(spaceMap,pos,0.).rgb;
    float band=dot(p,normalize(vec3(.46,1.,.025)))+(dust.x-.5)*.065;
    float spiral=exp(-sq(band*5.8));
    float core=exp(-sq(band*14.));
    vec3 cloud=mix(vec3(.008,.022,.045),vec3(.046,.025,.024),smoothstep(.23,.82,dust.y));
    vec3 back=vec3(.0015,.0025,.005)+cloud*(.09+spiral*.82+core*1.19)*sq(dust.r+.15)*(1.-dust.z*.81);
    vec2 coord=pos*vec2(2.,1.);
    float span=length(p.xz);
    vec3 spark=stars(coord,.028,406.,1.3,max(.6,span))+stars(coord,.21,774.,.162+core*.19,max(.6,span));
    return (spark*.31*smoothstep(.04,.53,span)+back*.56)*starPower;
}
vec3 moon(vec3 n,float t){
    vec2 p=lonlat(world(n));
    float level=clamp(log2(510.*t/resolution.y),0.,2.4);
    vec3 tex=textureLod(moonMap,p,level).rgb;
    vec3 dx=world(sun-n*dot(sun,n));
    vec2 delta=lonlat(normalize(world(n)+dx*.012))-p;
    float b=textureLod(moonMap,p+delta,level).g;
    float shade=sat(dot(n,sun)+1.38*(tex.g-b));
    vec3 col=vec3(.56,.52,.476)*tex.r*(.56*tex.r+.23);
    return col*(shade*.71+vec3(.052,.077,.11))+vec3(.0005,.0008,.0014);
}
// Average both edges of a gap over a radial footprint. When the gap
// is narrower than one pixel these two softened steps nearly cancel.
float gap(float r,float center,float halfWidth,float w){
    float x=r-center;
    return smoothstep(-w,w,x+halfWidth)-smoothstep(-w,w,x-halfWidth);
}
float grooves(float r,float freq,float width){
    return sin(r*freq)*(1.-smoothstep(1.35,PI,width*freq));
}
float ringDensity(float r,float width){
    if(r<1.21-width || r>2.24+width)return 0.;
    float w=max(.0015,1.05*width);
    float lod=max(.4,log2(max(.001,width*574.)));
    float t=textureLod(detailMap,vec2(.7,r*.56),lod).r;
    float body=.63+.058*grooves(r,275.,width)+.025*grooves(r,671.,width)
                   +.074*grooves(r,62.,width)+.65*(t-.5);
    float gaps=(1.-gap(r,1.868,.022,w))*(1.-.74*gap(r,2.107,.005,w))
               *(1.-.37*gap(r,1.623,.006,w))*(1.-.48*gap(r,1.49,.010,w));
    float edges=smoothstep(1.21-w,1.54+w,r)*(1.-smoothstep(2.14-w,2.198+w,r));
    float alpha=body*gaps*edges*(1.-.48*smoothstep(1.82-w,1.91+w,r));
    // The narrow outer ring must also conserve coverage at phone sizes.
    return alpha+.07*gap(r,2.218,.009,w+.006)*(1.-smoothstep(.008,.029,width));
}
float ringshadow(vec3 p,float footprint){
    vec3 l=world(sun);
    float slope=dot(ringN,l);
    if(abs(slope)<.0001)return 1.;
    float t=-dot(p,ringN)/slope;
    float width=min(.12,(footprint+.006*abs(t))/abs(slope));
    return t>0.? 1.-ringDensity(length(p+t*l),width)*.9 : 1.;
}
// Every noise lookup uses a continuous projection of the sphere, even at
// the longitude cut. Warp the jets with a vortex in the equatorial belt.
vec3 giant(vec3 p,float footprint){
    vec3 east=normalize(cross(ringN,vec3(0.,0.,1.)));
    vec3 north=cross(east,ringN);
    float lat=dot(p,ringN);
    float lon=dot(east,p);
    float z=dot(north,p);
    vec2 cell=vec2((lon+.23)*.54,lat-.12);
    float facing=smoothstep(.4,.8,z);
    float storm=exp(-94.*dot(cell,cell))*facing;
    vec2 swirl=rot(4.05*storm)*cell;
    vec2 flow=vec2(.39*lon+.18*z+offset,lat)+vec2(.72,1.)*(swirl-cell);
    float mip=log2(max(.001,1024.*footprint));
    vec3 f=textureLod(detailMap,flow*vec2(.72,1.65),max(0.,mip+.4)).rgb;
    vec3 eddies=textureLod(detailMap,flow*vec2(2.74,4.03),max(0.,mip+1.6)).rgb-.5;
    float y=flow.y+.028*(f.x-.5)+.014*(f.y-.5)+.012*sin(6.*p.x+27.*lat);
    float turbulence=.5+.5*sin(51.*lat+2.7*lon);
    y+=(.009+.032*storm+.022*turbulence*turbulence)*eddies.x;
    vec3 bands=textureLod(detailMap,vec2(offset+flow.x*.16,y*1.84),max(0.,mip+.76)).rgb;
    float stripe=.5+.32*cos(28.*y)+.21*sin(51.*y)+.71*(bands.x-.5);
    vec3 c=mix(vec3(.17,.048,.036),vec3(.98,.748,.48),sat(stripe));
    float haze=smoothstep(.41,.95,abs(lat))*(.46+.54*cos(17.*y));
    c=mix(c,vec3(.33,.349,.443),.6*haze);
    float radius=length(cell)+.015*(f.x-.5)+.012*eddies.x;
    float wall=exp(-sq(110.*(radius-.06)))*facing;
    c=mix(c,vec3(.82,.55,.31),.52*wall);
    float core=1.-smoothstep(.036,.06,radius);
    c=mix(c,vec3(.72,.145,.042),facing*core*.85);
    return c*(.62+.44*bands.y+.23*f.z+.16*grooves(y,190.,footprint)+.49*eddies.y+.13*eddies.z);
}
float cloudLayer(vec2 p,float lod){
    float amount=textureLod(weather,p,lod).r;
    return sat(smoothstep(.068,1.,amount)*clouds);
}
float mapLevel(float footprint,int width){
    return max(0.,log2(max(.001,float(width)*footprint/TAU))-.48);
}
vec3 detail(vec2 coord,float scale,float footprint){
    // Integer repeats, with an explicit footprint to avoid wrap derivatives.
    float level=mapLevel(footprint*scale,textureSize(detailMap,0).x);
    return textureLod(detailMap,coord*vec2(scale,.5*scale),level).rgb-.5;
}
// In the upper atmosphere, trace a shallow volume through the storm map.
// The same wind moves all levels. Smaller cells erode the edges of high tops.
float cloudHeight(vec2 cp,float lod,float footprint,float z){
    vec3 curl=detail(cp,36.,footprint);
    vec2 cell=cp+curl.xy*vec2(.00026,.00053)+vec2(.00007,.00003)*z;
    vec3 lumps=detail(cell,132.,footprint);
    vec3 foam=detail(cell+vec2(z*.00006,0.),397.,footprint);
    float mass=textureLod(weather,cell,lod).r;
    float turbulence=.32*curl.x+.23*curl.y+.39*lumps.x+.16*lumps.y+.23*foam.x+.09*foam.y;
    return sat((mass+.07+smoothstep(.0,.29,mass)*turbulence)*clouds);
}
vec4 cumulus(vec3 dir,float view,float top,float footprint,float lod){
    float front=sphere(eye,dir,1.00315).x;
    float back=sphere(eye,dir,1.00155).x;
    int count=samples>20?12:(samples>10?8:4);
    // Stagger the samples between neighboring rays to hide discrete strata.
    float jitter=.5+.68*(random3(gl_FragCoord.xy).x-.5);
    float dz=1./float(count);
    vec3 beam=white*solar(.0033,top)*pow(max(top+.074,0.),.68)*1.85;
    float twilight=exp(-sq((top+.034)*9.));
    vec3 ambient=mix(vec3(.007,.017,.043),vec3(.115,.202,.38),smoothstep(-.14,.3,top));
    ambient+=vec3(.09,.024,.009)*twilight;
    vec3 light=world(sun);
    float through=1.;
    vec3 result=vec3(0.);
    for(int i=0;i<12;i++){
        if(i>=count || through<.012)break;
        float z=1.-(float(i)+jitter)*dz;
        vec3 point=world(normalize(eye+dir*mix(back,front,z)));
        vec2 cp=lonlat(point)+vec2(wind,0.);
        float height=cloudHeight(cp,lod,footprint,z);
        float water=smoothstep(-.13,.17,height-z)*smoothstep(.06,.48,height);
        if(water<.003)continue;
        vec2 toSun=lonlat(normalize(point+light*.00113))+vec2(wind,0.);
        float blocker=cloudHeight(toSun,lod,footprint,z);
        float clear=exp(-5.8*max(0.,blocker-z-top*.39));
        float exposed=sat(.64+(height-blocker)*1.9);
        float opacity=1.-exp(-water*dz*3.1/(.24+view));
        vec3 color=ambient*(.42+.68*z)+beam*(.067+.24*z+.84*clear*exposed);
        result+=through*opacity*color;
        through*=1.-opacity;
    }
    return vec4(result/max(1.-through,.0001),1.-through);
}
vec4 cloudDeck(vec3 n,vec3 dir,float distanceToCloud){
    vec3 c=world(n),l=world(sun);
    float view=sat(-dot(dir,n));
    float stepSize=.65*distanceToCloud/resolution.y;
    float footprint=stepSize/max(.085,view);
    float lod=mapLevel(footprint,textureSize(weather,0).x);
    vec2 cp=lonlat(c)+vec2(wind,0.);
    float cloud=cloudLayer(cp,lod);
    float wisps=cloudLayer(cp+vec2(.0015,-.0009),lod+1.55);
    cloud+=.19*wisps*(1.-cloud);
    float top=dot(n,sun);
    float volume=(1.-smoothstep(.14,.46,distanceToCloud))*smoothstep(.11,.31,view);
    if(planet!=0)volume=0.;
    if(cloud<.0001 && volume==0.)return vec4(0.);
    float nearView=1.-smoothstep(.00023,.0022,footprint);
    vec3 flecks=detail(cp,30.,footprint);
    vec3 knots=detail(cp,117.,footprint);
    float billows=1.26*flecks.x+.78*flecks.y+nearView*(1.12*knots.x+.66*knots.y);
    float density=sat(cloud+(.08+min(cloud,1.-cloud))*billows*smoothstep(0.,.18,cloud));
    vec2 slopeUV=lonlat(normalize(c+l*max(.0022,footprint)))+vec2(wind,0.);
    float deltaCloud=cloud-cloudLayer(slopeUV,lod);
    vec2 lightUV=lonlat(normalize(c+l*max(.00054,stepSize)))+vec2(wind,0.);
    vec3 upwind=detail(lightUV,30.,footprint);
    float ridges=dot(flecks-upwind,vec3(.87,.47,.15));
    vec3 beam=solar(.0016+.0026*density,top)*white;
    float bump=clamp(.93+1.45*deltaCloud+(.61+1.18*nearView)*ridges+nearView*.63*knots.x,.12,1.67);
    float shadow=smoothstep(.03,.68,-deltaCloud)*.48;
    vec3 bright=beam*pow(max(top+.067,0.),.72)*bump*1.37*(1.-shadow);
    vec3 diffuse=mix(vec3(.008,.018,.045),vec3(.105,.174,.32),smoothstep(-.13,.32,top));
    float dusk=exp(-sq((top+.026)*8.));
    diffuse+=vec3(.145,.041,.015)*dusk*(.61+.55*bump);
    vec3 color=(bright+diffuse)*(.38+.62*density);
    if(planet==1)color*=vec3(1.,.59,.29);
    // A grazing ray has a longer path in the deck. Feather its silhouette.
    float opacity=(1.-exp(-density*1.63/(.63+.37*view)))*smoothstep(.019,.151,view);
    if(volume>0.){
        vec4 closeCloud=cumulus(dir,view,top,footprint,lod);
        float alpha=mix(opacity,closeCloud.a,volume);
        color=mix(color*opacity,closeCloud.rgb*closeCloud.a,volume)/max(.0001,alpha);
        opacity=alpha;
    }
    if(planet==0 && top<.02){
        float city=textureLod(lights,lonlat(c)+vec2(offset,0.),max(2.5,lod+1.4)).r;
        color+=city*cityPower*vec3(.139,.046,.012)*(1.-smoothstep(-.22,.02,top));
    }
    return vec4(color,opacity);
}
vec3 planetColor(vec3 n,vec3 dir){
    vec3 p=world(n),l=world(sun);
    float noon=dot(n,sun), view=sat(dot(-dir,n));
    float texelAngle=.65*length(n-eye)/(resolution.y*max(.017,view));
    vec3 light=white*solar(0.,noon);
    vec3 ambient=mix(vec3(.011,.022,.052),vec3(.064,.116,.21),smoothstep(-.12,.4,noon));
    if(planet==3){
        float vis=ringshadow(p,texelAngle);
        // Soft light returned by the near side of the rings.
        float fill=exp(-sq(3.3*dot(p,ringN)))*smoothstep(-.81,.14,noon);
        return giant(p,texelAngle)*(light*max(noon,0.)*vis*1.5+ambient+vec3(.039,.019,.016)*fill);
    }
    vec2 coord=lonlat(p);
    coord.x+=offset;
    float grazing=1.-smoothstep(.025,.155,view);
    float lod=mapLevel(texelAngle,textureSize(terrain,0).x)+grazing*.65;
    vec3 field=textureLod(terrain,coord,lod).rgb;
    vec3 fine=detail(coord,27.,texelAngle);
    float altitude=field.r-.5+.026*fine.x;
    float relief=field.b+.088*fine.y;
    float rain=field.g+.08*fine.x;
    float land=smoothstep(-.009,.009,altitude);
    float ice=smoothstep(.84,.94,abs(p.y)+.062*(rain-.5)+.054*(relief-.5));
    float ridge=smoothstep(.30,.83,relief);
    float dry=sat(.83-rain+.43*cos(13.*abs(p.y))-.23*cos(6.*p.y));
    vec3 landColor=mix(vec3(.029,.085,.052),vec3(.227,.148,.076),dry);
    landColor=mix(landColor,vec3(.235,.204,.162),ridge);
    float snow=smoothstep(.69-.18*grazing,.86+.23*grazing,relief+abs(p.y)*.18+.16*altitude);
    landColor=mix(landColor,vec3(.76,.84,.9),snow);
    float coastal=smoothstep(-.094,.012,altitude);
    vec3 ocean=mix(vec3(.001,.027,.074),vec3(.002,.148,.182),sq(coastal));
    float basin=0.;
    if(planet==1){
        land=1.;ice*=.18;
        landColor=mix(vec3(.16,.033,.018),vec3(.72,.273,.09),field.g);
        landColor=mix(landColor,vec3(.29,.062,.031),smoothstep(.32,.52,field.r));
        basin=1.-smoothstep(.34,.59,field.r+.18*(field.b-.3));
        vec3 plain=mix(vec3(.17,.037,.021),vec3(.56,.184,.048),smoothstep(.08,.68,field.g));
        landColor+=vec3(.16,.103,.068)*(sin(field.r*51.)*.19+field.b);
        landColor=mix(landColor,plain,basin*.94);
    }else if(planet==2){
        land=smoothstep(-.124,-.114,altitude);
        landColor=mix(vec3(.096,.292,.397),vec3(.75,.91,1.),sat(rain+.09+relief*.35));
        ocean=mix(vec3(.002,.031,.086),vec3(.008,.415,.425),smoothstep(-.25,-.11,altitude));
        float shelf=smoothstep(-.153,-.119,altitude)*(1.-smoothstep(-.119,-.044,altitude));
        landColor=mix(landColor,vec3(.15,.71,.79),shelf*.73);
        ice=smoothstep(.46,.7,abs(p.y)+.2*rain);
    }
    vec3 base=mix(mix(ocean,landColor,land),vec3(.76,.82,.90),ice);
    float delta=max(.0014,texelAngle*.9);
    vec2 ds=lonlat(normalize(p+delta*l));
    ds.x+=offset;
    float heightDiff=field.b-textureLod(terrain,ds,lod).b;
    float slope=clamp(1.+heightDiff*2.7+fine.y*.34,.32,1.6);
    base*=mix(1.,slope,sat(land+ice)*(1.-.87*basin))*(.91+.18*rain+.18*fine.x);
    if(planet==1){
        // Reuse only the large impact relief from the moon, softened by sand.
        float mip=max(1.14,lod-1.7);
        vec2 rock=coord+vec2(.27,0.);
        float pit=textureLod(moonMap,rock,mip).g;
        vec2 other=lonlat(normalize(p+.012*l))+vec2(offset+.27,0.);
        float wall=pit-textureLod(moonMap,other,mip).g;
        float eroded=smoothstep(.045,.275,abs(pit-.54))*(.34+.66*basin);
        base*=1.+clamp(wall*2.4,-.7,.86)*eroded;
        base+=vec3(.086,.041,.017)*basin*max(0.,.6-pit);
    }
    float heightAlongSun=sqrt(noon*noon+CLOUD*CLOUD-1.)-noon;
    vec2 shadow=lonlat(normalize(p+l*heightAlongSun))+vec2(wind,0.);
    float shade=cloudLayer(shadow,mapLevel(texelAngle,textureSize(weather,0).x)+.38);
    float vis=1.-.94*shade;
    vec3 sunlit=light*max(noon,0.)*vis;
    vec3 color=base*(sunlit*1.72+ambient);
    vec3 halfAngle=(sun-dir)/max(length(sun-dir),1.e-6);
    float spec=sat(dot(n,halfAngle));
    float shine=pow(spec,610.)*3.1+pow(spec,122.)*.31+pow(spec,32.)*.052;
    color+=light*shine*vis*(1.-land)*(1.-ice)*(.95+.60*fine.y)*smoothstep(0.,.18,noon);
    if(planet==2)color+=light*vis*land*pow(spec,96.)*vec3(.1,.17,.24)*sat(.48+fine.x);
    color+=vec3(.001,.0026,.0065)*(1.-smoothstep(-.2,.12,noon));
    // Emissive clusters use their own spatial mip chain as a source of ground glow.
    if(planet==0){
        float lum=textureLod(lights,coord,lod).r;
        float halo=textureLod(lights,coord,lod+2.35).r;
        vec3 tint=mix(vec3(1.,.301,.066),vec3(1.,.72,.36),sq(lum));
        float nearView=1.-smoothstep(.00022,.0019,texelAngle);
        vec3 blocks=detail(coord,78.,texelAngle)+.5;
        float roads=smoothstep(.48,.71,blocks.z*.57+blocks.y*.25+blocks.x*.18);
        float emissive=mix(1.,.068+2.7*roads*roads,nearView);
        vec3 cities=(pow(lum,3.52)*emissive*tint+halo*vec3(.046,.014,.003))*cityPower;
        color+=cities*(1.-smoothstep(-.18,.055,noon))*smoothstep(.07,.42,view);
    }
    return color;
}
vec3 lens(vec3 dir){
    float angle=length(sun-dir);
    if(sun.z>0.||angle>.95)return vec3(0.);
    float clearance=length(cross(sun,eye))-1.;
    float visible=smoothstep(-.012,.012,clearance);
    vec3 transmission=solar(max(0.,clearance),0.);
    float haze=.135*exp(-angle*9.)+.36*exp(-angle*34.)+2.4*exp(-angle*95.);
    vec3 projected=sun;
    projected.zy=rot(tilt)*projected.zy;
    projected.xy=rot(-roll)*projected.xy;
    vec2 frame=.65*resolution/resolution.y;
    vec2 source=vec2(shiftX,shiftY)-projected.xy/(min(-.01,projected.z)*frame);
    vec2 outside=max(vec2(0.),abs(source-.5)-.5)*frame;
    float inFrame=1.-smoothstep(.0,.14,length(outside));
    float y=(uv.y-shiftY)*.65;
    float streak=exp(-abs(y+projected.y/min(-.01,projected.z))*870.)*exp(-angle*5.5);
    return visible*mix(vec3(1.,.191,.039),white,transmission)*(haze+inFrame*streak*.51);
}
const float FAR=1.e5;
float nearest(vec2 interval){
    return interval.x>0.?interval.x:(interval.y>0.?interval.y:FAR);
}
// Trace the near limb of a magnetic oval. Use Cartesian coordinates on
// the polar cap so the folds meet continuously across the longitude cut.
vec3 aurora(vec3 dir,float start,float end){
    const vec3 pole=vec3(.083,.995,-.056);
    float mid=-dot(eye,dir);
    vec2 base=sphere(eye,dir,1.008);
    float stop=min(end,base.x>0.?base.x:mid);
    if(stop<=start)return vec3(0.);
    vec3 nearPoint=eye+start*dir,farPoint=eye+stop*dir;
    if(min(dot(nearPoint,sun),dot(farPoint,sun))>-.075)return vec3(0.);
    vec3 a=world(nearPoint),b=world(farPoint);
    float lo=abs(dot(a,pole)),hi=abs(dot(b,pole));
    if(max(lo,hi)<.70 || min(lo,hi)>.984)return vec3(0.);
    int count=samples>20?28:(samples>10?16:8);
    float stride=(stop-start)/float(count);
    float jitter=.5+.81*(random3(gl_FragCoord.xy).y-.5);
    vec3 light=vec3(0.);
    vec3 solarDir=world(sun);
    for(int i=0;i<28;i++){
        if(i>=count)break;
        vec3 p=mix(a,b,(float(i)+jitter)/float(count));
        float r=length(p);
        vec3 n=p/r;
        float z=sat((r-1.008)/.024);
        vec2 uvCap=n.xz+vec2(.7*wind,0.);
        vec3 folds=textureLod(detailMap,uvCap*.57,1.6).xyz-.5;
        vec3 grain=textureLod(detailMap,uvCap*1.83+folds.xx*.053,1.3).xyz-.5;
        float latitudeDiff=abs(dot(n,pole))-.847+.026*sin(12.*n.x+5.*n.z);
        float arc=latitudeDiff+.051*folds.x+.009*folds.y+.004*grain.x;
        float w=.0027+.003*z;
        float sheet=exp(-sq(arc/w))+.42*exp(-sq((arc-.016-.028*folds.x)/(w*.83)));
        float curtain=sheet*sat(.53+folds.y+1.64*grain.y+.88*grain.z)+.05*exp(-sq(arc/.027));
        float intensity=smoothstep(.12,.19,z)*(1.-smoothstep(.2,.91,z));
        vec3 hue=mix(vec3(.019,1.,.58),vec3(.51,.096,.93),smoothstep(.24,.55,z));
        float night=1.-smoothstep(-.41,-.08,dot(n,solarDir));
        light+=hue*(curtain*intensity*night);
    }
    return light*stride*(planet==2?24.:5.);
}
vec3 trace(vec3 dir,float impact){
    vec2 air=sphere(eye,dir,TOP);
    float groundT=nearest(sphere(eye,dir,1.));
    float moonT=nearest(sphere(eye-moonPos,dir,.28));
    float stopT=min(groundT,moonT);
    bool ground=groundT<moonT;
    vec3 color;
    if(ground){
        color=planetColor(normalize(eye+dir*groundT),dir);
    }else if(moonT<FAR){
        color=moon(normalize(eye-moonPos+moonT*dir),moonT);
    }else{
        color=sky(dir);
        float a=length(sun-dir);
        float w=max(.0005,.42/resolution.y);
        color+=white*(22.*(1.-smoothstep(.0065-w,.0065+w,a))+.2*exp(-a*46.));
    }
    float start=max(0.,air.x),end=min(air.y,stopT);
    if(end>start){
        vec4 cloud=vec4(0.);
        float cloudT=sphere(eye,dir,CLOUD).x;
        if(clouds>0. && cloudT>start && cloudT<end){
            cloud=cloudDeck(normalize(eye+dir*cloudT),dir,cloudT);
        }
        color=atmosphere(color,dir,start,end,ground,cloudT,cloud);
        if(planet==0 || planet==2)color+=aurora(dir,start,end);
    }
    // The artistic glow belongs behind any foreground satellite and rings.
    if(stopT>=-dot(eye,dir) || ground){
        vec3 normal=(eye-dir*dot(dir,eye))/max(impact,1.e-6);
        float sunward=smoothstep(-.17,.91,dot(normal,sun));
        float glow=exp(-max(0.,impact-1.)*29.)*exp(-max(0.,1.-impact)*13.);
        color+=glow*(sunward+.03)*normalize(beta)*vec3(.029,.092,.154);
        float alignment=1.-smoothstep(.015,.34,length(sun.xy)*eye.z);
        if(sun.z<0.){
            float rim=exp(-abs(impact-1.003)*120.)+.19*exp(-abs(impact-1.)*27.);
            color+=alignment*rim*(normalize(beta)*.159+vec3(.046,.019,.009));
        }
    }
    return color;
}
void main(){
    vec2 screen=(uv-vec2(shiftX,shiftY))*resolution/resolution.y*.65;
    vec3 dir=normalize(vec3(screen,-1.));
    dir.xy=rot(roll)*dir.xy;
    dir.zy=rot(-tilt)*dir.zy;
    float impact=eye.z*length(dir.xy);
    float footprint=max(.000001,length(vec2(dFdx(impact),dFdy(impact))));
    // Only pixels straddling the limb need two rays. Use the centroids
    // of the covered and uncovered parts of the pixel along its normal.
    float coverage=clamp(.5+(1.-impact)/(1.17*footprint),0.,1.);
    bool edge=dir.z<0. && coverage>0. && coverage<1.;
    vec3 color=vec3(0.);
    for(int i=0;i<2;i++){
        vec3 ray=dir;
        float b=impact,weight=1.;
        if(edge){
            weight=i==0?coverage:1.-coverage;
            b=1.+(i==0?-.585:.585)*footprint*weight;
            ray.xy*=b/impact;
            ray.z=-sqrt(max(0.,1.-dot(ray.xy,ray.xy)));
        }
        color+=weight*trace(ray,b);
        if(!edge)break;
    }
    if(planet==3){
        vec3 origin=world(eye),rd=world(dir),l=world(sun);
        float slope=dot(rd,ringN);
        float t=-dot(origin,ringN)/max(1.e-6,abs(slope))*sign(slope);
        vec3 p=origin+rd*t;
        float rad=length(p);
        float width=max(.0001,length(vec2(dFdx(rad),dFdy(rad))));
        float moonT=nearest(sphere(eye-moonPos,dir,.28));
        float groundT=nearest(sphere(eye,dir,1.));
        float visible=t<min(groundT,moonT)?1.:0.;
        // A rear ring is visible through the uncovered part of a limb pixel.
        if(edge && t> -dot(eye,dir) && t<moonT)visible=1.-coverage;
        if(t>0. && visible>0. && rad<2.4){
            float dust=ringDensity(rad,width);
            float shade=dot(p,l)>0.?1.:smoothstep(.94,1.08,length(cross(p,l)));
            vec3 rings=mix(vec3(.375,.258,.31),vec3(.96,.73,.455),smoothstep(1.4,1.83,rad));
            rings=mix(rings,vec3(.665,.582,.553),smoothstep(1.88,2.16,rad));
            float incidence=abs(dot(l,ringN));
            float light=.16+.81*sqrt(incidence)+.14*pow(sat(dot(rd,l)),6.);
            float opacity=1.-exp(-dust*2.32/(.62+abs(slope)));
            opacity*=visible*(1.-smoothstep(.3,1.5,width));
            vec3 scatter=rings*(shade*light*(.66+.48*dust)+vec3(.015,.021,.047));
            color=mix(color,scatter,opacity);
        }
    }
    if(nearest(sphere(eye-moonPos,sun,.28))==FAR)color+=lens(dir);
    pixel=vec4(packLight(max(vec3(0.),color)),1.);
}
