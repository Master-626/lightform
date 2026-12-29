#include world
uniform bool economy;
float pixelAngle() {
    return 1.13/(zoom*min(viewport.y,viewport.x*1.27));
}
float march(vec3 origin, vec3 dir, float end, bool bounce, out bool hit) {
    float t=.024;
    float previous=t;
    hit=false;
    float d=1.;
    float epsilon = clamp(.57*pixelAngle(),.00055,.00165);
    if(economy && bounce) epsilon*=1.75;
    for(int i=0; i<116; i++){
        if(economy && bounce && i>=72) break;
        vec3 point=origin+dir*t;
        if(t>=end || point.y>33.) break;
        d=field(point);
        if(d < epsilon*t+.001) {
            hit=true;
            break;
        }
        previous=t;
        // A grazing ray can jump over the tip of a fold on a skyline.
        // Keep the longer strides in the clear part of the channel.
        float rim = smoothstep(5.,10.,point.y)*smoothstep(.08,.35,dir.y);
        t += d * (.275+(.18-.094*rim)*smoothstep(.0,1.65,d));
    }
    // Refine after marching. A sign change can happen at a very sharp ridge.
    if(d < 0.) {
        for(int j=0; j<13; ++j) {
            if(t-previous <= .5*(epsilon*t+.001)) break;
            float bisect = (previous+t)*.5;
            if(field(origin+dir*bisect)<0.) t=bisect;
            else previous=bisect;
        }
    }
    return hit?t:end;
}
vec3 normalAt(vec3 p, float ep) {
    vec2 v=vec2(ep,0.);
    vec3 grad = vec3(field(p+v.xyy)-field(p-v.xyy),
                     field(p+v.yxy)-field(p-v.yxy),
                     field(p+v.yyx)-field(p-v.yyx));
    return grad*inversesqrt(max(1.e-10,dot(grad,grad)));
}
float visibility(vec3 p, vec3 n) {
    float shade=1.;
    float t=.085;
    p += n*.068;
    for(int i=0; i<24; i++) {
        if(economy && i>=12) break;
        vec3 samplePos=p+keyDir*t;
        float d=field(samplePos);
        shade=min(shade,4.2*d/t);
        if(shade<.01 || samplePos.y>30. || t>38.) break;
        t+=clamp(d*.65,.078,3.2);
    }
    return smoothstep(.0,1.,shade);
}
float occlusion(vec3 p, vec3 n) {
    float ao=.0;
    float reach=.085;
    for(int i=0;i<5;++i) {
        ao+=sat(1.-.77*field(p+n*reach)/reach);
        reach*=2.8;
    }
    return exp(-ao*.54);
}

// Striations in the stone follow a sheared bedding plane. Two projections
// supply the fine grain, including where an overhang faces the water.
vec3 rock(vec3 p, vec3 rd, float range, bool bounce) {
    vec3 trap;
    cliff(p,trap);
    float ep=.003+.00107*range;
    vec3 n = normalAt(p,ep);
    vec3 smoothN = economy ? n : normalAt(p,.078+ep);
    float ao = occlusion(p,smoothN);
    float sha = economy && bounce ? .14*ao : visibility(p,smoothN);
    vec2 parent = vec2(p.z+.64*p.x, p.y+.18*p.z-.14*p.x);
    float grain = fbm(parent*1.56);
    vec2 secondary = vec2(.7*p.x-.2*p.z,p.y+.45*p.z);
    float fleck = fbm(secondary*7.2);
    float phase = parent.y+.68*fbm(parent*.8)+.21*grain;
    vec4 shale = noise4(vec2(parent.x*1.7,phase*16.));
    float layer = (shale.y*.47+shale.x*.21+fleck*.48);
    // Split the periodic detail into local coordinates and a cell offset.
    // Reduce z before the high frequency shear to preserve the fraction
    // of a texel on long routes. The coefficients are multiples of .01.
    int cellZ = int(mod(floor(p.z),25600.));
    vec2 micro = vec2(.7*p.x, p.y)*55.+vec2(.64*p.x,p.y-.14*p.x)*11.;
    // The two z terms of the first component cancel.
    micro.y += float((cellZ*2673)%25600)*.01 + fract(p.z)*26.73;
    vec3 fine = noise4(micro).xyz-.5;
    n=normalize(n + (.14*(fleck-.5)+.16*fine)/(1.+.07*range));
    float copper = smoothstep(.28,.81,grain+.23*(trap.z-.11));
    float strata = mix(.24,1.35,layer)*(.28+grain);
    vec3 stone = mix(vec3(.156,.294,.384),vec3(.48,.26,.147),copper)*strata;
    if(preset==1) stone=mix(vec3(.074,.197,.37),vec3(.36,.78,.86),copper)*strata;
    if(preset==2) {
        float bed = noise(vec2(.19*parent.x,phase*3.6));
        stone=mix(vec3(.193,.129,.237),vec3(.78,.32,.15),.54*copper+.46*bed)*strata;
    }
    float edge = sat(dot(n,-rd));
    float wet = exp(-p.y*1.1)*.6+.28*shale.z;
    float fres = pow(1.-edge,4.);
    float up = sat(.45+.55*n.y);
    float slope = sat(dot(mix(n,smoothN,.38),keyDir));
    float light = (.045+1.59*up*up)*(.48+.52*smoothstep(0.,10.,p.y));
    vec3 ambient = fill*(light+.068)*(.31+.71*shale.w+.48*fleck);
    vec3 col = stone*(ambient*ao+sun*(4.85*sha*slope*sqrt(ao)));
    vec3 reflectDir = reflect(rd,n);
    float reflected = sat(dot(reflectDir,keyDir));
    float gloss = pow(reflected,38.)*.68+pow(reflected,112.)*.98;
    col += sun*sha*(gloss+fres*.3)*(.3+wet);
    col += sun*(.047+.52*sha)*pow(sat(dot(reflectDir,disk)),31.)*(.85+wet)*ao;
    float ridge = sat(1.45*(1.-dot(n,smoothN)));
    col += mix(fill,sun,.53*sha)*(.4*ridge+.38*fres)*ao*up*fleck;
    col += fill*(.097+fres)*ao*sat(reflectDir.y+.08)*(.65+wet);
    col += river*.38*ao*sat(-n.y)*exp(-.4*p.y);

    // Raking skylight on broken edges, and a wet band that catches the
    // color of the sky just above the river. Both follow the actual relief.
    float rim = pow(1.-edge,2.5)*(.3+.7*up);
    float facing = sat(dot(smoothN,disk)+.44);
    col += mix(fill,sun,facing)*rim*ao*(.35+.85*sha)*(.51+.78*fleck);
    float wash = exp(-p.y*3.6)*(.35+.65*grain);
    col += (fill+.35*sun)*wash*(.12+.56*fres)*ao;

    // Pressure fractures light up only in mineral pockets. Modulating a
    // plane trap with two scales of grain breaks the edge into filaments.
    float footprint = pixelAngle()*range;
    float detail = 1.-smoothstep(.009,.095,footprint);
    float grit = mix(.5,fleck,bounce?.18:detail);
    vec2 split = noise4(.97*secondary+.31*grain).zw-.5;
    float band = abs(fract(phase*.48+.64*noise(parent*.31)+.026*grit+.18*split.y)-.5);
    float vein = min(abs(trap.x+.126*(grain-.64)+.058*(grit-.56)+.114*split.x),.76*band);
    float branch = abs(trap.y+trap.x*.37+.14*(grain-.65)+.093*split.y);
    float seam = min(vein,branch*1.09);
    float ore = fbm(.39*parent+.37*grain);
    float hot = smoothstep(.574,.848,ore+.078*(shale.x-.5)+.086*(grit-.52));
    // Widen each filament over its projected footprint and conserve flux.
    // A reflected cone covers more stone than a direct view.
    float width = .0035+min(.028,footprint*.17/sqrt(.48+.52*edge))+(bounce?.021:0.);
    if(preset==1){
        // Snow collects on shelves. Blue-green light travels through
        // thin ice under the crust, strongest at the exposed edges.
        float ice = smoothstep(.39,.82,ore+.13*split.x)*(.33+.87*grain);
        float cap = smoothstep(.31,.81,smoothN.y+.39*(grain-.5)+.24*(shale.z-.5));
        cap *= smoothstep(.32,3.8,p.y)*(.32+.68*ao);
        vec3 frost = mix(ember,sun,.26+.46*up);
        col += frost*ice*(.12+.46*exp(-9.*seam))*(.24+.76*up);
        col += ember*ice*(.18+.62*rim)*(.32+.68*facing)*sqrt(ao);
        col += (ember+.18*sun)*hot*(.62*exp(-23.*seam)+.009/width*exp(-seam/width));
        vec3 snow=vec3(.48,.74,1.)*(.22+.69*sha*slope+.36*fres)*(.6+.8*fleck);
        col=mix(col,snow,cap*.86);
    } else {
        float glow = .033/width*exp(-seam/width)+.33*exp(-48.*seam);
        float flux=hot*(glow+.05)*(.16+1.57*grit);
        if(preset==2) flux*=.35+.36*shale.y;
        vec3 core=mix(ember,vec3(1.,.48,.074),smoothstep(.86,4.4,flux));
        col += core*flux;
        col += ember*sq(hot)*exp(-15.*seam)*.78;
        // Indirect heat gives the rock between cracks a copper patina.
        col += vec3(.31,.046,.006)*smoothstep(.51,.89,ore)*(.43+grain)*(.34+up)*ao;
    }
    if(bounce) col/=1.+.53*max(col.r,max(col.g,col.b));
    return col;
}

float stars(vec2 p,float footprint){
    vec2 cell=floor(p);
    vec4 star=randomField(cell);
    vec2 offset=fract(p)-.15-.7*star.xy;
    float variance=sq(.027+.036*star.z);
    float area=variance+sq(.42*footprint);
    return smoothstep(.935,1.,star.w)*variance/area*exp(-.5*dot(offset,offset)/area);
}

vec3 eclipse(vec3 atm, vec2 q, float rays) {
    float r = length(q);
    float d = abs(r-1.);
    vec2 dir=q/max(.001,r);
    vec2 point=normalize(vec2(-.71,-.67));
    float phase = dot(dir,point);
    float bead = pow(sat(phase),52.);
    // Turbulent projections just off the sun's limb.
    float pixel=pixelAngle()/radius;
    float outside=smoothstep(1.-.45*pixel,1.+.65*pixel,r);
    float fire = fbm(dir*14.+.046*clock+q*6.+.9*rays);
    float swell = smoothstep(.33,.84,fire);
    float plasma=exp(-abs(r-1.012-.046*swell)*27.)*swell;
    vec3 edge = sun*1.45+vec3(.14,.043,.02);
    vec3 lunar = mix(zenith*.039,sun*.008,sq(sat(.5-.5*dir.y))*r*r);
    lunar += sun*(.0015*fbm(q*3.)+.014*exp(-d*14.));
    vec3 c = mix(lunar,atm,outside);
    c += edge*(.024+.42*bead)*exp(-d*10.);
    c += sun*(.19+bead)*exp(-d*27.)*(.46+1.3*rays);
    // Integrate the rim over the projected pixel to avoid gaps at low
    // resolutions. Prominences belong to the corona outside the disk.
    float width=1./(155.-76.*phase+18.*rays);
    float aa=sqrt(width*width+sq(.46*pixel));
    c += edge*(4.3+10.*bead)*exp(-d/aa)*width/aa;
    c += ember*plasma*(3.8+bead*7.)*outside;
    c += sun*exp(-d*7.5)*outside*(.25+1.46*swell*swell);
    vec2 halo = q-point;
    float distanceToBead=length(halo);
    c += (sun+.26)*exp(-18.*distanceToBead)*9.;
    c += sun*.17*exp(-distanceToBead*2.6);
    c += (sun+.16)*1.85*exp(-abs(halo.x)*1.74-abs(halo.y)*122.);
    c += (sun+.14)*exp(-abs(halo.y)*7.-abs(halo.x)*76.)*1.24;
    return c;
}

// An inclined belt passes in front of the night side of the satellite.
vec3 iceRings(vec3 atm,vec2 q,float rays) {
    float r = length(q);
    float depth = sqrt(max(0.,1.-sq(r)));
    vec3 normal = vec3(q,depth);
    vec3 light = normalize(vec3(-.65,.32,-.78));
    float ndl = sat(dot(normal,light));
    float limb = exp(-abs(r-1.)*19.);
    vec2 plane=spin(-.285)*q;
    // The same inclined plane drives the latitude of the storms,
    // shadows on the sphere and the projected ring ellipses.
    vec3 axis=vec3(spin(.285)*vec2(0.,sqrt(1.-1./sq(6.3))),1./6.3);
    float latitude=dot(normal,axis);
    vec2 planet=vec2(plane.x+.31*depth,latitude);
    float turbulence=fbm(planet*vec2(5.,11.)+depth*1.4);
    float bands=fbm(planet*vec2(2.,19.)+.78*turbulence);
    float jet=noise(vec2(latitude*46.+1.73*turbulence,13.));
    float intercept=-latitude/dot(axis,light);
    float ringDist=length(normal+intercept*light);
    float shadow=smoothstep(.01,.16,intercept)*smoothstep(1.37,1.62,ringDist)
                 *(1.-smoothstep(2.12,2.63,ringDist));
    vec3 sphere = zenith*(.04+.42*bands)+sun*(.002+.034*bands*bands);
    sphere += vec3(.035,.085,.087)*bands*jet*(.42+.58*depth);
    sphere += mix(vec3(.1,.38,.61),sun+.26,bands)*pow(ndl,.78)
              *(.77+1.38*bands+.45*jet)*(1.-.74*shadow);
    sphere += (sun+.05)*limb*(.06+ndl);
    float pixel=pixelAngle()/radius;
    float outside=smoothstep(1.-.65*pixel,1.+.65*pixel,r);
    vec3 c=mix(sphere,atm,outside);
    c += sun*limb*(.16+1.48*rays)*sat(-q.x*.65+q.y*.62+.23);
    // Analytic footprint works even for a single sky pixel between cliffs,
    // where neighboring fragments may never run this part of the shader.
    vec2 tilt=vec2(1.,6.3);
    float rho=length(plane*tilt);
    float dr=pixel*length(plane*tilt*tilt)/max(.001,rho);
    float aa=max(.008,.6*dr);
    float belt = smoothstep(1.43-aa,1.55+aa,rho)*(1.-smoothstep(2.18,2.55,rho));
    belt*=1.-.94*smoothstep(1.82-aa,1.84+aa,rho)*(1.-smoothstep(1.91-aa,1.93+aa,rho));
    float dust=.5+.68*(noise(vec2(rho*12.,41.))-.5)/(1.+sq(dr*9.))
                 +.32*(noise(vec2(rho*64.,1.))-.5)/(1.+sq(dr*45.));
    belt*=1.-.48*smoothstep(2.06-aa,2.09+aa,rho)*(1.-smoothstep(2.13-aa,2.15+aa,rho));
    belt = belt*(.33+.78*dust)+.26*exp(-abs(rho-2.68)/(.018+aa))*.018/(.018+aa);
    // Reconstruct the depth of a ring particle, then test its sun ray
    // against the unit sphere. The night side gets dim blue planetshine.
    vec3 particle=vec3(q,-plane.y*sqrt(sq(tilt.y)-1.));
    float along=max(0.,dot(-particle,light));
    float illuminated=smoothstep(.89,1.12,length(particle+along*light));
    vec3 silver=mix(vec3(.032,.055,.15),mix(vec3(.37,.66,.97),vec3(.89,1.06,1.14),dust),
                    illuminated)*(.46+.67*dust);
    return mix(c,silver,belt*.85*(plane.y<0.?1.:outside));
}

const vec2 transitOffset=vec2(.845,.57);
vec3 dusk(vec3 atm,vec2 q, vec2 st) {
    float r=length(q);
    float y=q.y+.038*fbm(st*24.);
    vec3 flame=mix(vec3(2.35,.128,.015),vec3(3.16,1.84,.56),sat(.39+.74*y));
    float strips = smoothstep(.23,.57,fbm(st*vec2(4.,77.)+.007*clock)+.19*y);
    float aa=.65*pixelAngle()/radius;
    flame*=.69+.47*sqrt(max(0.,1.-r*r));
    vec3 c = mix(atm,flame,(1.-smoothstep(1.-aa,1.+aa,r))*mix(strips,1.,.36));
    vec2 moon = q-transitOffset;
    float dst=length(moon);
    vec2 face=moon/.37;
    vec3 n=vec3(face,sqrt(max(0.,1.-dot(face,face))));
    vec3 source=normalize(vec3(-transitOffset,-1.21));
    float light=sat(dot(n,source));
    float regolith=fbm(4.7*n.xy+2.3*n.z)+.32*fbm(n.yz*15.+n.x*7.);
    vec3 night=vec3(.019,.0017,.013)*(.44+regolith);
    night+=vec3(.092,.018,.046)*sq(sat(n.x*.68+n.y*.55+.24))*regolith;
    night+=vec3(2.16,.56,.103)*pow(light,.79)*(.07+regolith);
    float skyMask=smoothstep(.37-aa,.37+aa,dst);
    c+=sun*1.65*exp(-max(0.,dst-.37)*81.)*sat(-2.*moon.x-moon.y+.32);
    return mix(night,c,skyMask);
}

// Thin curtains of light high above the glacier. Fibres follow the
// same fold as the undulating lower edge, including in reflections.
vec3 aurora(vec2 st,float elevation,float pixel) {
    vec2 uv=vec2(st.x+.22*st.y+.009*clock,st.y);
    vec4 bend=noise4(vec2(uv.x*3.2,3.8+.013*clock));
    float wave=.465+.11*bend.x+.026*sin(16.*uv.x+4.*bend.z)+.095*sin(3.7*uv.x-.51);
    wave+=.013*sin(52.*uv.x+8.*bend.x+.046*clock);
    float h=uv.y-wave;
    float curtain=exp(-abs(h)*mix(88.,9.,smoothstep(-.01,.01,h)));
    float fiber=noise(vec2(uv.x*113.+.52*bend.z,15.+.044*clock));
    float drape=.26+.62*bend.w+.35*(fiber-.5)/(1.+sq(110.*pixel));
    vec3 tint=mix(vec3(.021,.53,.41),vec3(.234,.065,.48),smoothstep(.0,.16,h));
    return tint*curtain*sq(drape)*smoothstep(.19,.42,elevation);
}

// Sky projected onto a plane tangent to the direction of the eclipse.
vec3 sky(vec3 rd) {
    vec3 right=normalize(cross(vec3(0,1,0),disk));
    vec3 up=cross(disk,right);
    float mu=dot(rd,disk);
    vec2 a=vec2(dot(rd,right),dot(rd,up))/max(.1,mu);
    vec2 q = a/radius;
    float r=length(q);
    vec2 dir=q/max(.001,r);
    float stream=fbm(q*2.75+.009*clock);
    float rays=mix(fbm(dir*22.+.61*r+2.8*stream+.009*clock),stream,.45);
    float glow = exp(-max(0.,r-1.)*1.94);
    if(preset==1) glow*=.18+1.12*sat(-dir.x*.72+dir.y*.48+.18);
    vec3 atm = mix(sun*1.42,zenith,1.-exp(-8.2*max(rd.y,0.)));
    atm += sun*(.094*exp(-r*.43)+glow*(.52+.86*rays));
    // One conformal chart covers the horizon, zenith and upper rear sky.
    // Its pole is below the far horizon, outside the visible hemisphere.
    vec2 skyAxis=vec2(.42262,.90631);
    float scale=2./(1.+dot(rd.yz,skyAxis));
    vec2 st=vec2(rd.x,dot(rd.yz,skyAxis.yx*vec2(1.,-1.)))*scale+vec2(0.,.44339);
    vec2 cloudUV = st*vec2(3.2,8.4)+vec2(.006*clock,5.);
    float warp = fbm(cloudUV*1.84);
    float clouds = fbm(cloudUV+warp*1.35)+.21*(fbm(cloudUV*4.)-.5);
    vec3 cloudColor = zenith*.56+sun*(.081*glow+.092*sq(warp));
    float cover=smoothstep(.36,.718,clouds);
    atm = mix(atm,cloudColor,cover*.96);
    atm += sun*glow*exp(-24.*abs(.49-clouds))*.24;
    atm += sun*glow*rays*(.46-.38*cover);
    float footprint=pixelAngle()*scale;
    if(preset==1) {
        atm*=vec3(.38,.26,.35);
        atm+=aurora(st,rd.y,footprint)*(.8-.4*cover);
    }
    float sparkle=stars(st*48.,48.*footprint)+stars(turn*st*84.+32.,84.*footprint)*.68;
    atm += (sun+.5)*sparkle*smoothstep(.24,.8,rd.y)*(preset==1?4.2:1.22);
    vec3 c;
    if(preset==0) c=eclipse(atm,q,rays);
    else if(preset==1) c=iceRings(atm,q,rays);
    else c=dusk(atm,q,st);
    float cirrus=fbm(st*vec2(5.7,26.)+clouds*.9+vec2(16.+.014*clock,1.));
    float veil = smoothstep(.58,.84,cirrus)*sat(.77-rd.y*1.48);
    if(preset==2) veil*=smoothstep(.37,.4,length(q-transitOffset));
    if(preset==0) veil*=.58;
    c=mix(c,sun*1.+zenith*.75,veil*(preset==1?.34:1.));
    return c;
}
vec3 air(vec3 c, vec3 rd, float t, float height) {
    float sunward = max(0.,dot(disk,rd));
    float density = t*(.020+.009*exp(-.24*max(0.,height)));
    float veil = 1.-exp(-density);
    float warm = pow(sunward,13.)*smoothstep(.16,1.,veil);
    vec3 fog = mix(mist*.061,mist*.85+sun*1.15*warm,veil*veil*veil);
    fog += .41*sun*warm*pow(sunward,64.);
    if(preset==1) fog*=.60;
    fog += river*.5*exp(-height*.44);
    return mix(c,fog,veil);
}

vec3 surfaceNormal(vec2 p, float t, float slope) {
    vec2 u = p*vec2(1.9,6.8);
    float spread = t*pixelAngle()/max(.04,slope);
    vec2 v=vec2(.17,.48)*clock;
    vec2 roll=noise4(u*vec2(.25,.095)+v*.44).zw-.5;
    u+=.52*roll;
    vec2 dir = noise4(u*.51-v).xy-.5;
    // Account for foreshortening along the river. Resolve the longer
    // swells even when the two capillary waves are below a pixel.
    float mid=1./(1.+sq(8.4*spread));
    dir += (noise4(u*1.87+v+dir*.79).yz-.5)*.68*mid;
    // Short cross-currents stay resolved across the image much farther
    // than they do in depth. Break up broad mirror patches at Waterline.
    vec2 flow = vec2(3.32*u.x+.31*u.y,.83*u.y-.52*u.x);
    dir += (noise4(flow-1.17*v+roll).wx-.5)*.38/(1.+sq(5.6*spread));
    u = vec2(u.x,mod(p.y,1280.)*6.8+.52*roll.y);
    u = mod(u,256.);
    dir += (noise4(u*5.-v*2.+dir).wx-.5)*.29/(1.+sq(29.*spread));
    dir += (noise4(u*12.+v*4.).yz-.5)*.15/(1.+sq(67.*spread));
    dir = (dir+.54*roll)*vec2(.071,.149)/(1.+.049*t);
    return normalize(vec3(dir.x,1.,dir.y));
}

void main(){
    palette();
    vec3 eye;
    mat3 rig = flight(eye);
    vec3 rd = viewRay(rig,uv);
    float end = rd.y<-.0001 ? min(HORIZON,-eye.y/rd.y) : HORIZON;
    bool hit;
    float t = march(eye,rd,end,false,hit);
    vec3 p = eye+rd*t;
    bool water = !hit && t<HORIZON;
    float d=t;
    vec3 view=rd, normal=vec3(0.,1.,0.);
    if(water) {
        normal=surfaceNormal(p.xz,t,-rd.y);
        view=reflect(rd,normal);
        // Soften the transition as a trough hides its own reflection.
        view.y=.5*(view.y+sqrt(sq(view.y)+.0012));
        view=normalize(view);
        d=march(p,view,HORIZON-t,true,hit);
        p+=view*d;
    }
    vec3 col;
    if(hit) {
        float path=water?d+t:d;
        col=air(rock(p,view,path,water),view,d,p.y);
    } else {
        col=sky(view);
    }
    if(water) {
        float f=pow(1.-sat(-dot(rd,normal)),4.);
        float ripple=dot(normal.xz,vec2(2.,5.));
        col=mix(river*(.24-.13*ripple),col,.36+.58*f);
        col=air(col,rd,t,0.);
    }
    // The last water samples and the low sky converge through the same haze.
    float fade = smoothstep(52.,104.,t)*(1.-smoothstep(.008,.131,rd.y));
    vec3 horizon = sun*(preset==1?.53:1.26)+mist;
    frag=storeLight(mix(col,horizon,fade),t);
}
