'use strict';

// World units are visual scale units. The Y axis is perpendicular to the orbit.
const TAU = Math.PI * 2, RING = 14.4, SUN = 3.55, SECTORS = 144;
const TURN = TAU / SECTORS;
const add = (a,b) => a.map((n,i) => n + b[i]);
const mul = (a,s) => a.map(n => n*s);
const dot = (a,b) => a.reduce((s,n,i) => s+n*b[i],0);
const unit = a => mul(a,1 / Math.max(1e-9, Math.hypot(...a)));
const clamp = (x,lo,hi) => Math.max(lo,Math.min(x,hi));
const mix = (a,b,t) => a+(b-a)*t;
const radial = (angle,lat=0) => [Math.sin(angle)*Math.cos(lat),Math.sin(lat),Math.cos(angle)*Math.cos(lat)];
function randomStream(seed) {
  return () => {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Filtered random values. The second channel is the next slice for 3D sampling.
function noiseTable() {
  const noise = new Uint8Array(256*256*2), rand = randomStream(1255);
  for (let i=0; i<noise.length; i+=2) noise[i] = rand()*256;
  for(let y=0; y<256; y++) for(let x=0; x<256; x++){
    noise[(y*256+x)*2+1] = noise[(((y+43)&255)*256+((x+67)&255))*2];
  }
  return noise;
}

// A tileable hull atlas. R = alloy value, G = windows, B = circuits, A = relief.
function hullTile() {
  const size=1024, map=new Uint8Array(4*size*size), rand=randomStream(7819);
  function rect(x,y,w,h,r,g=0,b=0,a=115) {
    for(let j=y;j<y+h;j++) {
      let k=((j&1023)*size+(x&1023))*4;
      for(let i=0; i<w; i++,k+=4){
        map[k]=r; map[k+1]=g; map[k+2]=b; map[k+3]=a;
      }
    }
  }
  for (let y=0; y<size; y+=32) for(let x=0; x<size;) {
    const w=Math.min(size-x,16*(1+Math.floor(rand()*6))), h=32;
    const v=54+rand()*140, z=72+rand()*140;
    rect(x,y,w,h,12,0,0,40);
    rect(x+1,y+1,w-2,h-2,v,0,0,z);
    rect(x+1,y+1,w-2,1,224,0,0,230);
    rect(x+1,y+1,1,h-2,190,0,0,210);
    const type=rand();
    if(type < .34) {
      rect(x+3,y+4,w-6,h-8,v*.29,0,0,z*.45);
      for(let j=6;j<28;j+=4){
        const on=rand()>.33, group=rand();
        for(let i=4;i<w-5;i+=4){
          rect(x+i,y+j,3,2,v*.5,on && rand()<group ? rand()*195+60 : 0,0,z*.55);
        }
      }
    } else if(type < .49){
      for(let i=5;i<w-3;i+=4) rect(x+i,y+4,2,h-8,v*.27,0,0,z*.6);
    } else if(type < .7){
      for(let i=0;i<w/4;i++) {
        const dx=2+Math.floor(rand()*(w-10)), dy=2+Math.floor(rand()*21);
        rect(x+dx,y+dy,6,7,v*.23,0,0,41);
        rect(x+dx+1,y+dy+1,4,5,rand()*165+60,0,0,105+rand()*145);
      }
    } else {
      rect(x+3,y+5,w-6,2,v*.32,0,rand()>.63 ? 240 : 0,z*.6);
      rect(x+5,y+10,5,3,v*.64,0,0,z*.73);
      rect(x+3,y+24,w-6,1,v*.61,0,0,z*.7);
      if(w>=32) rect(x+w-10,y+14,7,2,v*.34,0,200,z*.85);
    }
    x+=w;
  }
  return map;
}

// Each bay is built in cylindrical coordinates. Angles are in bay units here.
// Part record = angle, height, orbital radius, material, three sizes, shear, seed.
function buildRing() {
  const rand=randomStream(91003), pieces=[], pitch=RING*TURN;
  const shell=0, dark=1, city=2, pale=3, brass=4, cyan=5, amber=6, solar=7, lamp=8;
  for(let i=0; i<SECTORS; i++){
    const major=i%6===0, mid=i%3===0;
    function part(u,y,r,w,h,d,material=0,shear=0) {
      pieces.push((i+u)*TURN,y,RING+r,material, w*pitch,h,d,shear,rand());
    }
    // Central spine, recessed habitation belt and transverse load paths.
    part(.5,0,0,1,.62,1.16,dark);
    part(.5,0,0,.99,.203,1.59,city);
    for(const side of [-1,1]){
      part(.5,side*.238,0,1,.238,1.67,shell);
      part(.5,side*.121,0,1,.035,1.71,brass);
      part(.5,side*.374,0,.986,.064,1.56,dark);
      for(const dir of [-1,1]){
        part(.5,.18*side,.86*dir,.88,.08,.074,city);
        part(.49,side*.308,dir*.84,.945,.157,.135,rand()>.4?shell:pale);
        part(.5,side*.39,.82*dir,1,.022,.13,brass);
        part(.52,side*.355,.913*dir,.86,.014,.009,dark);
        if(rand()>.3) part(.24+rand()*.42,side*.355,.922*dir,.13+rand()*.25,.009,.012,rand()<.68?cyan:amber);
        part(0,side*.26,dir*.86,.069,.295,.19,pale);
        part(.5,.215*side,.92*dir,1,.021,.038,dark);
      }
      // Collector fields on the two decks, separated by pipe runs.
      for(let s=0;s<4;s++){
        const off=(s-1.5)*.36;
        part(.5,side*.422,off,.926,.065,.337,rand()<.57?solar:shell);
        if(s%2===1) part(.5,side*.461,off-.18,1,.019,.022,pale);
      }
      part(.5,side*.467,.75,1,.025,.039,dark);
      part(0,side*.451,0,.054,.051,1.645,pale);
      // Outrigger rails with open windows onto the photosphere.
      let rise=side*.797;
      part(.5,rise,.28,1,.076,.363,shell);
      part(.5,rise+side*.046,.275,1,.026,.317,pale);
      part(.5,rise,.47,.965,.029,.03,i%3===2?city:brass);
      part(.5,rise-side*.088,.18,1,.025,.105,dark);
      part(.5,side*.594,-.65,1,.052,.115,pale);
      part(.5,side*.658,-.65,1,.015,.065,brass);
      part(.5,side*.531,.67,1,.019,.031,dark);
      part(.5,side*.618,.23,.049,.321,.134,shell,i%2===0?.47:-.47);
      part(.5,side*.61,.32,.016,.309,.038,pale,i%2===0?.5:-.5);
      part(0,side*.609,.277,.114,.42,.325,dark);
      part(0,side*.616,.45,.057,.383,.061,brass);
      part(0,side*.573,-.654,.065,.247,.149,dark);
      part(0,rise,.303,.174,.18,.502,pale);
      if(mid) {
        part(0,side*.646,0,.175,.33,.735,shell);
        part(0,side*.723,.08,.221,.18,.89,pale);
        part(0,side*.887,.26,.143,.135,.38,dark);
        part(0,side*.971,.26,.097,.036,.26,brass);
        part(0,side*.815,.561,.061,.033,.024,cyan);
      }
      // Staggered blocks, terraced habitats and aerials.
      for(let j=0; j<10; j++){
        const u=rand(),r=rand()*1.32-.67,k=rand()**3;
        const h=.022+k*(major?.38:.23);
        const w=.03+rand()*.125,d=.034+rand()*.118;
        part(u,side*(.455+h*.5),r,w,h,d,rand()>.27?city:pale);
        if(k>.51) {
          part(u,side*(.468+h),r,w*.73,.023,d*.92,pale);
          if(rand()<.57){
            const antenna=rand()*.26;
            part(u,side*(.47+h+antenna*.5),r,.012,antenna,.012,dark);
            part(u,side*(.47+h+antenna),r,.016,.017,.013,amber);
          }
        }
      }
      // Inner-side collector paddles.
      part(.5,side*.33,-1.187,.89,.044,.531,solar);
      part(.5,side*.335,-1.466,1,.065,.078,pale);
      part(0,side*.336,-1.185,.075,.07,.695,dark);
    }
    for(const dir of [-1,1]){
      part(0,0,.862*dir,.129,.583,.172,brass);
      part(0,0,.969*dir,.075,.255,.09,pale);
      part(.5,-.08,.815*dir,.91,.021,.026,dark);
      part(.29,0,.807*dir,.028,.224,.084,shell);
      part(.72,0,.807*dir,.024,.211,.084,shell);
      for(let j=0;j<8;j++){
        const u=(j+.5)/8;
        part(u,.082,dir*(.793+.026*rand()),.087,.025,.03,rand()>.68?cyan:dark);
      }
      // The detached outer transit line and its repeated cantilevers.
      const offset=dir===1?1.32:1.68;
      part(.5,-.19,dir*offset,1,.09,.157,shell);
      part(.5,-.14,dir*offset,1,.031,.14,brass);
      part(.5,-.194,dir*(offset+.08),.98,.024,.014,city);
      part(.5,-.253,dir*offset,1,.013,.061,pale);
      part(0,-.18,dir*1.24,.078,.122,.87,shell);
      if(mid) {
        part(0,0,dir*.927,.242,.792,.245,dark);
        part(0,0,dir*1.083,.204,.651,.118,pale);
        part(0,.021,dir*1.136,.102,.471,.061,shell);
        part(0,.053,dir*1.174,.034,.32,.022,amber);
        part(0,-.17,dir*offset,.202,.183,.253,pale);
        part(0,-.17,dir*(offset+.133),.117,.038,.016,cyan);
      }
    }
    if(major) {
      part(0,0,.15,.403,1.018,1.9,shell);
      part(0,0,.8,.206,1.233,.572,brass);
      part(0,0,1.095,.31,1.036,.318,dark);
      part(0,0,1.257,.26,.654,.194,shell);
      for(const sign of [-1,1]){
        part(sign*.127,0,1.35,.024,.67,.039,pale);
        part(0,sign*.33,1.35,.24,.059,.063,pale);
        part(0,sign*.47,1.115,.238,.152,.328,city);
        part(0,sign*.784,.797,.077,.574,.11,pale);
        part(0,sign*.819,.797,.026,.913,.035,shell);
        part(0,sign*1.276,.797,.031,.029,.04,amber);
        part(0,sign*.53,0,.388,.115,1.324,pale);
        part(0,sign*.139,1.36,.166,.17,.021,solar);
      }
      part(0,0,1.372,.09,.039,.021,lamp);
    }
  }
  // Secondary fittings get their own stream so structural seeds stay stable.
  // Steps in the skyline break up the repeating rhythm of the main spars.
  const detail=randomStream(88202);
  for(let i=0;i<SECTORS;i++) {
    for(const side of [-1,1]) {
      function fit(u,y,r,w,h,d,id=shell,skew=0) {
        pieces.push((i+u)*TURN,y*side,RING+r,id, w*pitch,h,d,skew*side,detail());
      }
      // Contrasting strips along the edge rail and the solar paddles.
      fit(.5,.858,.155,.966,.022,.045,brass);
      fit(.5,.864,.397,.93,.013,.025,dark);
      fit(.57,.874,.396,.15+detail()*.48,.004,.014,i%4===1?amber:cyan);
      fit(.5,.446,-.825,.958,.046,.043,city);
      fit(.51,.378,-1.424,.88,.023,.026,brass);
      fit(.35,.388,-1.422,.19,.011,.011,i%5===1?amber:cyan);
      if(i%2===0){
        fit(.19,.916,.287,.139,.101,.086,city);
        fit(.19,.971,.287,.148,.014,.098,pale);
      }
      // Stepped communications masts and illuminated vertical lift cores.
      if(detail()<.49){
        const u=.15+.69*detail(),h=.18+.39*detail(),r=detail()<.51?-.464:.592;
        fit(u,.459+h*.5,r,.141,h,.135,dark);
        fit(u,.47+h*.5,r,.121,h,.149,city);
        fit(u,.477+h,r,.159,.022,.161,pale);
        fit(u,.503+h,r,.103,.047,.113,shell);
        fit(u+.043,.538+h,r,.029,.115,.029,brass);
        fit(u+.043,.602+h,r,.02,.019,.019,amber);
        fit(u-.056,.444+h*.51,r-.069,.016,h*.78,.012,cyan);
        fit(u+.067,.464+h*.5,r+.054,.036,h,.033,pale);
      }
      if((i+1)%9===0){
        const top=1.22+.24*detail();
        fit(.48,.668,.038,.33,.413,.44,dark);
        fit(.48,.885,.02,.281,.061,.402,brass);
        fit(.48,(top+.89)*.5,.018,.187,top-.89,.167,city);
        fit(.48,top,.017,.259,.036,.231,pale);
        fit(.48,top+.027,.016,.194,.028,.152,dark);
        fit(.48,top+.145,.016,.022,.24,.019,shell);
        fit(.48,top+.265,.016,.019,.023,.017,amber);
        for(const s of [-1,1]){
          fit(.48+s*.131,.911,.017,.047,.47,.066,shell,-s*.052);
          fit(.48+s*.096,top-.051,.012,.021,.141,.085,brass);
          fit(.48+s*.097,top-.051,-.036,.015,.084,.008,cyan);
        }
      }
    }
  }
  return new Float32Array(pieces);
}

function stars(){
  const out=[], rand=randomStream(534);
  for(let i=0;i<63400;i++){
    const a=rand()*TAU, v=Math.asin(rand()*2-1);
    out.push(...radial(a,v),rand()**8,rand(),rand());
  }
  return new Float32Array(out);
}
function convoys(){
  const out=[], rand=randomStream(311);
  for(let i=0;i<69;i++){
    const angle=rand()*TAU, radius=10+rand()*9, speed=(.012+rand()*.043)*(rand()<.21?-1:1),
          rise=(.8+rand()*4)*(rand()<.5?-1:1), count=1+Math.floor(rand()*4),
          heat=rand(), length=.223+rand()*.716;
    for(let j=0;j<count;j++){
      out.push(angle-j*Math.sign(speed)*.009,radius+j*.113,speed,rise-.055*j,heat,length*(1-.13*j),rand());
    }
  }
  return new Float32Array(out);
}
