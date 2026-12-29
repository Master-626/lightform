import {clamp, mix, sunWash} from './brushwork.js';

const dark='#080f16', deep='#11232d', mid='#435662', pale='#92a3aa';
const white='#ffffff', red='#d53c1d';

function conifer(b,x,y,h,color,a=1) {
  const {r,drop,mark}=b;
  const lean=h*r(-.18,.16);
  mark([[x,y,h*.066],[x+lean*.36,y-h*.54,h*.031],[x+lean,y-h,0]],color,a);
  const size=r(.11,.28);
  for(let i=0;i<15;i++){
    const t=r(.01,.9);
    const spread=(.08+Math.pow(t,.7))*h*size;
    const u=x+lean*(1-t)+spread*r(-.6,.6), v=y-h*(1-t);
    const w=spread*r(.4,1.22);
    drop(u,v,w,h*r(.02,.085),color,a*r(.4,.95),r(-.3,.3));
    if(h>16) {
      for(let j=0;j<6;j++)drop(u+r(-w,w),v-r(0,.05)*h,w*r(.08,.48),h*r(.014,.058),color,a*r(.6,1),r(-.7,.7));
    }
  }
}

// The same high-frequency contour supplies the skyline, the starts of the
// chisel strokes, and the ledges that support the treeline.
function massif(b,control,base,colors,rough=22,detail=1,woods=0,lean=.23) {
  const {f,noise,ctx,grad,r,poly,line,mark,drop}=b;
  const k=r(0,3200);
  const x0=control[0][0],x1=control.at(-1)[0];
  const top=Math.min(...control.map(p=>p[1])), ht=base-top;
  function height(x) {
    let i=1;
    while(i<control.length-1 && control[i][0]<x)i++;
    const l=control[i-1],m=control[i];
    const t=clamp((x-l[0])/(m[0]-l[0]));
    return mix(l[1],m[1],t)+rough*(f(k+x*.022)+.33*f(k+x*.13)+.12*noise(x*.66));
  }
  const edge=[];
  for(let x=x0;x<=x1;x+=1.35)edge.push([x,height(x)]);
  const gradient=grad(0,top,0,base,colors);
  const bottom=base+rough;
  const bank=base>=643;
  // Let the bank descend in loose shelves. Its last few strokes meet a
  // broken, sloping waterline instead of the closing edge of a polygon.
  const path=[...edge];
  if(bank){
    const left=x0-1.23*Math.max(0,bottom-edge[0][1]);
    const right=x1+1.4*Math.max(0,bottom-edge.at(-1)[1]);
    const shore=x=>bottom-3+3.6*f(k+x*.044)+1.4*noise(x*.41);
    for(const [x,y,tip] of [edge.at(-1).concat(right),edge[0].concat(left)]){
      const slope=[];
      for(let i=1;i<=20;i++){
        const t=i/20;
        slope.push([mix(x,tip,t),mix(y,shore(tip),Math.sqrt(t))+f(k+t*22)*2]);
      }
      if(tip===right){
        path.push(...slope);
        for(let u=right;u>left;u-=4)path.push([u,shore(u)]);
      }else path.push(...slope.reverse());
    }
  }else path.push([x1,bottom],[x0,bottom]);
  poly(path,gradient);
  ctx.save();
  ctx.clip();
  // Tilt entire faces, then add clusters of broken, mostly vertical hatching.
  for(let i=0;i<(x1-x0)*detail*.071;i++) {
    const cx=r(x0,x1),y=height(cx);
    const length=(base-y)*r(.38,1.25);
    if(length<10)continue;
    const slope=(noise(cx*.019+k)+.55*f(cx*.011))*.31+lean;
    const wide=r(7,54)*clamp(ht/260,.47,1.25);
    const amt=r(.07,.28)*Math.min(1,.12+detail*1.46);
    const col=noise(k+cx*.041)+r(-.45,.45)>.18?white:deep;
    const start=r(-15,4);
    for(let j=0;j<11;j++) {
      let x=cx+r(-.76,.76)*wide, y0=height(x);
      const w=j<3?wide*r(.45,1.3):r(.36,4.1);
      const h=length*r(.16,1.13);
      const pts=[];
      const d=r(.77,1.3), seed=k+r(-1.25,1.25), shift=start+(j>2?r(-5,length*.42):0);
      for(let l=0;l<=14;l++) {
        const t=l/14;
        const yp=y0+t*h+shift;
        const xp=x+(yp-y0)*(slope*d)+h*(.087*f(k+yp*.012)+.024*f(seed+yp*.044));
        pts.push([xp,yp,w*(.5+.5*noise(107*i+l*.6+j))*(1-t*t)*1.5]);
      }
      mark(pts,col,amt*(j<3?.77:1.4));
    }
  }
  // Dry flecks and irregular shelves on the crags.
  for(let i=0;i<(x1-x0)*detail*.085;i++){
    const x=r(x0,x1), y=mix(height(x),base,r(0,.81)), v=r(-.88,.66);
    const rad=r(2,18);
    const c=r()<.26?white:dark;
    for(let j=0;j<r(10,35);j++){
      const dx=r(-rad,rad), dy=dx*v+r(-rad*.4,rad*.4);
      drop(x+dx,y+dy,r(.4,3.8),r(.51,2.48),c,r(.11,.48)*Math.min(1,detail*1.32),r(-1.6,1.6));
    }
  }
  if(colors.at(-1)[1]===white) {
    poly(path,grad(0,top,0,base,[[0,'#ffffff00'],[.42,'#ffffff04'],[.83,'#ffffff90'],[1,white]]));
  }
  if(bank){
    poly(path,grad(0,bottom-16,0,bottom+2,[[0,'#f7f9f800'],[.65,'#f7f9f845'],[1,'#f7f9f8d4']]));
    for(let x=x0;x<x1;x+=3){
      const y=bottom-5+noise(x*1.3)*6;
      mark([[x-28,y,0],[x,y+.25,1],[x+31,y,0]],x%2?white:mid,.25);
    }
  }
  ctx.restore();
  if(detail>.5) {
    for(let i=0;i<edge.length*.087;i++){
      const n=Math.floor(r(0,edge.length-1));
      const level=clamp((base-edge[n][1])/ht);
      line(edge.slice(n,n+Math.floor(r(2,21))),dark,r(.3,2.3),level*r(.1,.67));
    }
  }
  if(woods>0) {
    for(let i=0;i<(x1-x0)*.27;i++) {
      const x=r(x0,x1),y=height(x)+r(-1,8);
      const h=woods*r(.13,1.28)*(.74+.57*noise(k+x*.037));
      if(y<base-10 && h>1.5)conifer(b,x,y,h,deep,clamp((base-y)/ht*2)*r(.48,1));
    }
  }
}

function pagoda(b,x,y,s) {
  const {r,at,shape,poly,line,drop,stroke,grad}=b;
  at(x,y,s*b.squeeze,s,0,()=>{
    // Bell and spire above a stack of concave tiled roofs.
    stroke([0,-146],[0,-175],[0,-201],1,dark,1,3,.4);
    for(let i=0;i<8;i++)drop(0,-169-i*3,4.2-i*.32,.83,dark);
    drop(0,-193,1.9,2.3,dark);
    poly([[-8,-148],[0,-174],[8,-148]],deep);
    for(let i=4;i>=0;i--){
      const w=49-i*4.7, h=-i*29-30;
      const wall=grad(-w*.54,0,w*.6,0,[[0,'#8d7764'],[.4,'#585148'],[.6,'#2a3338'],[1,dark]]);
      poly([[-w*.53,h-2],[w*.53,h-2],[w*.53,h+30],[-w*.53,h+30]],wall);
      for(let n=-2;n<=2;n++){
        const x=w*.23*n;
        line([[x,h-4],[x,h+33]],dark,2.65);
        if(n<1)poly([[x+2,h+8],[x+w*.16,h+8],[x+w*.16,h+20],[x+2,h+20]],'#ffddab',r(.54,1));
      }
      for(let j=0;j<3;j++)line([[-w*.62,h+14+j*3],[0,h+15+j*3],[w*.62,h+14+j*3]],deep,1.5);
      for(let n=-5;n<=5;n++)line([[n*w*.119,h+13],[n*w*.119,h+21]],dark,.98);
      at(0,h,w/43,1,0,()=>{
        shape('M-46 -9 Q-38 -1 -10 -14 L-5 -21 L5 -21 L10 -14 Q37 -1 46 -10 L42 -4 Q28 4 0 5 Q-28 4 -42 -3Z',dark);
        for(let t=-1;t<=1;t+=2){
          stroke([t*3,-15],[t*25,-4],[t*43,-6],1.5,mid,.9);
          line([[t*42,-4],[t*41,3]],dark,.92);
          drop(t*41,3.2,1.5,1.8,dark);
        }
        for(let j=0;j<11;j++)drop(j*6-30,4-Math.abs(j-5)*.66,1.32,2.1,deep);
      });
    }
    line([[-40,0],[42,0]],deep,5);
  });
}

function hall(b,x,y,s){
  b.at(x,y,s*b.squeeze,s,0,()=>{
    b.poly([[-36,-18],[-34,0],[35,0],[36,-18]],'#958376');
    for(let n=-3;n<=3;n++)b.line([[n*10,-17],[n*10,0]],dark,3);
    b.shape('M-54 -22 Q-39 -17 -23 -33 L22 -33 Q34 -20 52 -22 Q44 -12 0 -14 Q-42 -13 -54 -22',deep);
    b.line([[-25,-34],[26,-34]],dark,2.1);
  });
}

function shoreline(b,x,y,w,h,n,color){
  const {r,drop,mark}=b;
  for(let i=0;i<n;i++){
    const u=r(-1,1), a=1-u*u;
    const xx=x+w*u,yy=y+a*h*r(-1,1);
    const size=w*r(.01,.245)*a;
    mark([[xx-size,yy,0],[xx,yy+r(-.38,.38),r(.3,1.7)],[xx+size,yy+r(-.3,.3),0]],color,r(.05,.38));
    if(i%2===0)drop(xx,yy,r(.34,1.7),r(.2,.9),color,r(.1,.44));
  }
}

export function peaks(b) {
  const {r,drop,at,ctx,grad,span}=b;
  b.fill(white);
  // Cinnabar wash. Edge erosion and pigment texture happen in the paper pass.
  const sunX=1087, sunY=254, rad=96;
  sunWash(b,sunX,sunY,rad);
  for(let i=0;i<280;i++){
    const y=r(-rad,rad),x=r(-1,1)*Math.sqrt(rad*rad-y*y);
    drop(sunX+x*b.squeeze,sunY+y,r(.27,1.34),r(.3,1.45),r()>.3?white:red,r(.07,.36));
  }
  // Distant summits, gaps of unpainted cloud, then successive bands of stone.
  const far=[[0,'#cad1d2'],[.6,'#edf0f0'],[1,white]];
  massif(b,[[-270,298],[12,274],[114,316],[210,183],[320,242],[560,231],[621,271],[721,191],[753,213],[841,312],[883,288],[990,364],[1080,338],[1143,332],[1223,291],[1270,322],[1350,224],[1440,292],[1570,243],[1680,280],[1841,199],[2100,311]],526,far,28,.064,0,.13);
  massif(b,[[331,390],[505,343],[658,380],[710,348],[817,443],[903,380],[958,391],[1021,448],[1113,396],[1221,389],[1420,451],[1610,492]],561,[[0,'#b3c0c5'],[.58,'#e3eaeb'],[1,white]],16,.1);
  massif(b,[[999,537],[1070,498],[1140,481],[1200,412],[1223,426],[1312,345],[1421,381],[1488,266],[1530,275],[1651,173],[1697,196],[1770,304],[1865,260],[2100,227]],581,[[0,'#80929d'],[.4,'#b7c5ca'],[.77,'#f6f7f6'],[1,white]],26,.22,0,-.28);
  massif(b,[[-260,174],[10,199],[121,244],[179,201],[302,316],[371,272],[512,363],[593,227],[620,231],[648,292],[711,322],[763,401],[850,422],[949,538],[1046,557]],592,[[0,'#9aa8ae'],[.55,'#b8c5c9'],[1,white]],31,.34,0,.12);
  // Tall wall on the left, with light cleaving the pillars.
  massif(b,[[-290,233],[-80,208],[64,298],[151,321],[207,262],[264,271],[306,162],[337,155],[369,182],[397,111],[442,118],[462,139],[491,125],[526,196],[532,280],[558,310],[596,306],[645,436],[692,452],[779,558],[850,565]],614,[[0,'#273947'],[.33,'#415967'],[.65,'#8b9fa7'],[.885,'#dce3e4'],[1,white]],30,1,7,-.22);
  massif(b,[[-270,277],[-30,296],[89,350],[194,424],[311,408],[392,354],[452,382],[496,348],[558,409],[607,483],[647,460],[713,514],[792,551],[863,594]],628,[[0,'#546a77'],[.35,'#637783'],[1,white]],22,.49,13,-.17);
  massif(b,[[967,569],[1087,519],[1142,543],[1225,471],[1311,437],[1409,467],[1588,361],[1691,356],[1754,295],[1800,260],[2100,155]],623,[[0,'#455760'],[.45,'#677c87'],[.76,'#a4b6bb'],[1,white]],18,.34,13,-.25);
  massif(b,[[-240,312],[0,331],[129,434],[184,445],[216,412],[248,424],[361,533],[397,509],[491,548],[568,578],[701,597],[764,629]],638,[[0,'#223744'],[.6,'#475d6a'],[.89,'#c7d4d7'],[1,white]],21,.68,21,.1);
  // Low promontories part around the open river.
  massif(b,[[644,633],[698,612],[797,613],[840,630],[900,635]],643,[[0,'#89979d'],[1,'#dde4e6']],4,.05,5);
  massif(b,[[1069,639],[1139,615],[1201,607],[1259,557],[1331,514],[1490,494],[1618,424],[1651,449],[1704,406],[1777,424],[1858,383],[2100,333]],656,[[0,'#273c45'],[.62,'#536873'],[1,'#b6c6cb']],12,.55,22,-.23);
  const px=span<1450?1354:1410;
  for(let i=0;i<60;i++)conifer(b,r(px-152,px+170),r(487,604),r(19,73),mid,r(.36,.84));
  pagoda(b,px,492,.82);
  hall(b,px-76,506,.69);
  hall(b,px+90,514,.98);
  for(let i=0;i<17;i++){
    const u=r(-137,133);
    conifer(b,px+u,534,r(27,51)+Math.abs(u)*.39,deep,r(.7,1));
  }
  massif(b,[[1174,657],[1193,640],[1235,631],[1260,607],[px-110,552],[px-98,506],[px-39,498],[px+4,484],[px+41,497],[px+88,523],[px+174,513],[1659,596],[1800,499],[1950,458],[2100,361]],657,[[0,'#182a33'],[.74,'#304955'],[1,'#627886']],10,.84,6,-.41);
  massif(b,[[-255,402],[30,500],[175,534],[277,593],[341,590],[415,563],[474,601],[560,624],[688,661]],664,[[0,'#132530'],[.65,'#2f4752'],[1,'#738992']],13,.6,31,-.12);
  // Loose horizontal water strokes, with exposed paper left between them.
  shoreline(b,816,647,320,11,128,pale);
  shoreline(b,1348,667,300,14,171,mid);
  shoreline(b,494,675,284,18,155,mid);
  for(let i=0;i<23;i++){
    shoreline(b,r(-120,1920),r(668,1017),r(44,220),r(4,22),r(9,36),r()<.7?'#7894a2':'#bdced3');
  }
  // A few glints from the rising sun.
  for(let i=0;i<164;i++){
    const t=r(), x=sunX+r(-53,53)*(.38+t)*b.squeeze,y=654+308*t;
    const l=r(3,30)*b.squeeze;
    b.mark([[x-l,y,0],[x,y+r(-.5,.5),r(.63,2.02)],[x+l,y,0]],
      i%4?'#e87543':'#ffb54f',(1-t)*r(.2,.68));
  }
}

// A wind-shaped pine. Twigs split into flattened fans of short needle marks.
function pine(b,x,y,scale) {
  const {at,ctx,mark,line,r,drop,poly,stroke,noise}=b;
  function spray(x,y,sz,rot){
    at(x,y,sz,sz,rot,()=>{
      for(let i=0;i<19;i++){
        const t=r(-1,1), xx=t*44, yy=-Math.sqrt(1-t*t)*r(4,20);
        const c=r()<.75?dark:deep;
        stroke([xx*.25,9],[xx*.94,6],[xx,yy],r(.38,2.1),dark,.93,1);
        drop(xx,yy,r(6,18),r(3,9),c,r(.56,.96),r(-.26,.26));
        for(let j=0;j<25;j++){
          const a=r(-2.99,-.17),rad=r(5,19);
          const dx=xx+Math.cos(a)*rad,dy=yy+Math.sin(a)*rad*.68;
          line([[xx,yy+2],[dx,dy]],c,r(.43,1.91),r(.34,.96));
          if(j%3===0)drop(dx,dy,r(.53,2.6),r(.82,2.03),dark,r(.34,.96));
        }
      }
    });
  }
  function twig(x,y,w,x1,y1,depth){
    const xm=mix(x,x1,r(.3,.77)),ym=mix(y,y1,r(.16,.81))+r(-7,11);
    mark([[x,y,w],[xm,ym,w*.56],[x1,y1,w*.18]],dark);
    const d=Math.sign(x1-x)||1;
    if(depth>0){
      twig(xm,ym,w*.63,xm+d*r(-27,43),ym-r(13,42),depth-1);
      twig(x1,y1,w*.57,x1+d*r(22,48),y1-r(7,31),depth-1);
    }else if(r()<.78){
      spray(x1,y1,r(.39,1.15),r(-.31,.22));
    }
  }
  function limb(pts) {
    const track=[];
    for(let j=1;j<pts.length;j++){
      const p=pts[j-1],q=pts[j];
      for(let i=0;i<10;i++){
        const t=i*.1;
        track.push([mix(p[0],q[0],t)+r(-1.6,1.6),mix(p[1],q[1],t)+r(-1.85,1.85),mix(p[2],q[2],t)*r(.92,1.16)]);
      }
    }
    track.push(pts.at(-1));
    mark(track,dark);
    for(let i=0;i<39;i++){
      const u=r(-.52,.52), seg=track.slice(Math.floor(r(0,track.length*.6)),Math.floor(r(track.length*.6,track.length)));
      line(seg.map(([x,y,w],j)=>[x+w*u+noise(42+j*.29)*w*.05,y+w*u*.58]),r()<.7?mid:'#a4967e',r(.23,2.34),r(.12,.59));
    }
  }
  at(x,y,scale,scale,0,()=>{
    limb([[-24,20,72],[38,-32,60],[74,-116,54],[137,-151,44],[155,-190,41],[141,-219,32],[162,-257,29],[235,-288,21],[278,-281,13],[321,-315,9],[381,-334,4]]);
    limb([[128,-165,26],[173,-179,22],[207,-165,16],[247,-170,14],[280,-198,10],[337,-215,7],[401,-208,4],[454,-212,1]]);
    limb([[144,-220,19],[115,-241,14],[79,-246,10],[42,-288,7],[-31,-311,1]]);
    limb([[178,-262,19],[198,-311,10],[182,-335,6],[192,-379,2]]);
    limb([[310,-312,9],[319,-345,5],[311,-365,2]]);
    limb([[50,-62,24],[102,-69,19],[154,-106,9],[193,-112,2]]);
    for(const t of [
      [78,-115,14,29,-189,2],[142,-218,10,97,-282,1],[46,-283,8,7,-292,2],
      [80,-254,7,47,-335,2],[167,-258,9,164,-308,1],[192,-320,9,147,-372,2],
      [186,-349,6,227,-386,2],[240,-289,7,266,-302,1],[303,-319,8,373,-340,2],
      [321,-345,6,360,-367,1],[389,-333,4,432,-342,1],[204,-168,6,222,-192,1],
      [273,-191,7,303,-229,2],[341,-213,5,382,-226,1],[372,-214,4,448,-213,2],
      [433,-210,3,477,-192,1],[114,-74,7,190,-102,2],[150,-104,6,170,-137,1],
      [193,-113,4,234,-95,1],[48,-45,6,6,-86,2]])twig(...t);
    // A few bare, knuckled spurs.
    for(let i=0;i<14;i++){
      const t=r(),x=72+t*78,y=-104-t*131,d=r()>.46?1:-1;
      mark([[x,y,6],[x+d*31,y-20,3],[x+41*d,y-16,2],[x+66*d,y-r(20,60),0]],dark,.87);
    }
  });
}

function bluff(b,x,y,w,h,flip) {
  const {r,f,ctx,at,grad,mark,drop,poly,line,noise}=b;
  at(x,y,flip?-w:w,h,0,()=>{
    const pts=[[-520,-36],[-170,-103],[-71,-98],[-27,-146],[5,-136],[43,-97],[118,-84],[142,-48],[213,-30],[283,-14],[325,-5],[358,9],[402,16],[502,22],[563,43],[519,81],[557,118],[495,132],[588,212],[-550,390]];
    const edge=[];
    for(let j=1;j<pts.length;j++){
      for(let i=0;i<16;i++){
        const [x,y]=pts[j-1],[u,v]=pts[j];
        edge.push([mix(x,u,i/16)+r(-4,4),mix(y,v,i/16)+f(j+i/16)*20+r(-4,4)]);
      }
    }
    poly(edge,grad(0,-142,70,256,[[0,'#162833'],[.48,'#0a141d'],[.79,'#374c57'],[1,'#abb6b8']]));
    ctx.save();
    ctx.clip();
    for(let j=0;j<470;j++){
      const x=r(-280,608),y=r(-139,228),w=r(.6,56),c=r()<.74?'#020b13':'#b7c3bd',n=noise(5+x*.019);
      const path=[];
      for(let i=0;i<=18;i++){
        const t=i/18;
        path.push([x-t*(100+44*n)+11*f(y*.025+t*5), y+176*t,w*r(.56,1.34)*(1-t*t)]);
      }
      mark(path,c,r(.025,c==='#020b13'?.68:.25));
    }
    ctx.restore();
    for(let i=0;i<148;i++){
      const [x,y]=edge[Math.floor(r(0,236))], rad=r(3,32);
      for(let j=0;j<16;j++)drop(x+r(-rad,rad),y+r(-rad*.4,rad*.55),r(.4,6.5),r(.65,4.2),dark,r(.4,1),r(-.54,.54));
    }
    for(let i=0;i<52;i++){
      const x=r(-60,500),y=-96+x*.25+r(-22,19),h=r(16,59);
      b.stroke([x,y],[x+4,y-h*.5],[x+r(-21,38),y-h],r(.43,2.7),deep,.9,1.6);
    }
  });
}

function skiff(b,x,y,s) {
  const {at,r,drop,line,mark,shape,stroke,grad}=b;
  at(x,y,s*b.squeeze,s,0,()=>{
    // Broken reflection, longer directly below the standing figure.
    for(let i=0;i<84;i++){
      const t=r(),u=r(-93,97)*(1-t);
      const a=Math.exp(-t*2);
      drop(u,2+23*t,r(2,22)*a,r(.35,1.35),deep,r(.24,.68)*a);
      drop(-29+r(-13,13)*(1+t)+4*Math.sin(t*34),8+56*t,r(1,11),r(.4,1.64),t<.35?deep:red,r(.24,.75)*a);
    }
    for(let i=0;i<79;i++){
      const u=r(-1,1), w=r(4,72), v=r(-2,27)*(1-u*u);
      mark([[u*163-w,v,0],[u*163,v,r(.21,1.2)],[u*163+w,v,0]],r()<.53?white:mid,r(.17,.84));
    }
    // A fine bow wave trails off in broken sweeps of reserved paper.
    for(const d of [-1,1]){
      for(let j=0;j<5;j++){
        const h=4+j*4, l=112+j*9;
        stroke([d*(l-30),h*.47],[d*l*1.4,h],[d*(l+74),h+8],1.5,mid,.47-j*.057);
        stroke([d*42,h],[d*l,h-3],[d*(l+33),h+6],2,white,.86-j*.13);
      }
    }
    // Plank, gunwales, bamboo awning.
    const timber=grad(0,-18,0,4,[[0,'#916548'],[.43,'#332b26'],[.7,deep],[1,'#091420']]);
    shape('M-107 -20 C-71 -6 66 -3 105 -25 C94 -3 83 3 13 4 C-71 5 -91 0 -107 -20Z',timber);
    stroke([-105,-19],[-24,4],[100,-21],2.45,dark);
    stroke([-100,-16],[-34,1],[96,-18],1.38,'#ffe2b2');
    stroke([-89,-11],[-34,4],[60,-3],1.43,'#bc8963',.62);
    stroke([15,1],[73,2],[95,-13],1.5,'#b58a60',.57);
    stroke([-68,0],[5,7],[77,0],2.4,deep,.77);
    line([[-88,-11],[-79,-17],[-64,-16],[-53,-10]],deep,2.7);
    shape('M4 -9 Q7 -38 21 -36 L53 -35 Q68 -34 68 -10Z',grad(25,-36,29,-10,[[0,'#c19152'],[.38,'#775330'],[1,'#3a332a']]));
    shape('M6 -9 Q10 -58 31 -10Z',dark);
    for(let j=0;j<9;j++)stroke([19+j*4,-35],[29+j*4,-34],[31+j*4,-11],1.18,'#ffe3a6',j%2?.67:.91);
    line([[67,-24],[70,-9]],dark,1.5);
    // Oarsman, loose red coat and straw rain hat.
    shape('M-36 -33 L-22 -32 L-13 -9 L-48 -9Z',dark);
    drop(-32,-56,5.75,7.7,dark);
    shape('M-35 -52 Q-27 -56 -23 -46 L-20 -32 L-9 -24 L-24 -26 L-27 -20 Q-39 -27 -48 -20 L-38 -40 L-45 -32 L-51 -36Z','#b6220b');
    stroke([-32,-51],[-24,-42],[-22,-29],5,'#ec4924',1,3);
    shape('M-51 -56 L-33 -68 L-16 -58 Q-30 -54 -51 -56',dark);
    line([[-49,-55],[-32,-58],[-18,-57]],'#a28a55',1.31);
    stroke([-29,-46],[-37,-35],[-53,-42],4.8,deep,.99,2,1);
    line([[-57,-47],[-3,8]],dark,1.77);
    stroke([-49,-38],[-71,-92],[-151,-30],1.6,deep,1,1.1,0);
    stroke([-151,-30],[-164,-19],[-167,2],.68,mid,.9);
    drop(-167,3,4,.85,mid,.75);
  });
}

function gull(b,x,y,scale,a,rot,pose){
  const {at,r,mark,drop}=b;
  at(x,y,scale*Math.sqrt(b.squeeze),scale/Math.sqrt(b.squeeze),rot,()=>{
    const h=pose*16;
    a*=.86;
    mark([[-2,0,4],[-11,-h*.6,5],[-22,-h*.86,4],[-30,-h*.76,2.2],[-39,-h*.54,0]],dark,a);
    mark([[0,1,4],[8,-h*.64,6],[18,-h*1.24,3.2],[26,-h*1.38,1.5],[33,-h*1.37,0]],dark,a);
    mark([[-13,5,0],[-6,2,3],[2,.4,5],[9,2,2],[16,1,0]],dark,a);
    drop(10,1,2.7,1.6,dark,a);
    mark([[-12,-h*.61,2.7],[-25,-h*.64,2.1],[-34,-h*.27,0]],deep,.54*a);
    mark([[12,-h*.83,2],[20,-h*1.07,2],[30,-h*1.17,0]],deep,.5*a);
  });
}

export function foreground(b) {
  const {r,span}=b;
  const narrow=clamp((1600-span)/400);
  const edge=10+265*narrow;
  bluff(b,edge-38,819,.91-.24*narrow,1,false);
  pine(b,edge+37,727,.83-.29*narrow);
  for(let i=0;i<17;i++){
    const x=r(70,400);
    conifer(b,edge+x*(1-.4*narrow),757+x*.31,r(13,65),dark);
  }
  skiff(b,1004,740,.92-.13*narrow);
  for(const p of [
    [824,265,.42,.8,-.16,.72],[885,294,.67,.99,.33,1.32],[947,283,.83,1,-.24,.77],
    [982,326,.49,.91,-.2,-.57],[1029,293,.46,.93,-.17,1.35],[1069,302,.29,.87,.1,.4],
    [1118,251,.53,.96,-.16,1],[1167,228,.3,.82,-.22,.24],[1208,231,.22,.62,.25,.94]
  ])gull(b,...p);
}
