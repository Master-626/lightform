import {TAU} from './brushwork.js';
const coal='#112531',red='#d83c1c',gold='#dc8121',cream='#fff9eb';
function ring(b,x,y,rad,alpha){
  for(let j=0;j<8;j++){
    const a=b.r(0,TAU),w=b.r(.25,2.3),radius=rad*(1+j*.025);
    const path=[];
    for(let i=0;i<=64;i++){
      const t=i/64;
      path.push([x+radius*Math.cos(a+t*w)*b.squeeze,y+radius*Math.sin(a+t*w),Math.sin(t*Math.PI)*b.r(.56,2.3)]);
    }
    b.mark(path,j%3?coal:'#fff',alpha*b.r(.43,1));
  }
}
// Positions live in a 1,000-unit-high, unsqueezed viewport. Allow room for
// both tail lobes, the outside pectoral fin, and the dock below the pond.
function pondLayout(b){
  const width=b.span/b.squeeze;
  const x=f=>b.offset+b.span*f;
  if(width<1080){
    const k=Math.min(width/465,1+(width-465)*.00076,1.23);
    const d=k-1;
    const p=Math.min(width/720,1.05);
    return {
      fish:[
        [x(.334),405+126*d,.50*k,2.73,coal,red,1],
        [x(.561),289-112*d,.756*k,.045,red,cream,1],
        [x(.684),752-18*d,.438*k,-2.74,gold,'#ce5118',-1]
      ],
      pads:[[x(-.08),82,153*p],[x(.77),-32,231*p],[x(.59),59,114*p],
        [x(.939),159,163*p],[x(.952),314,67*p],[x(.061),885,190*p],
        [x(.302),984,195*p],[x(.022),707,117*p],[x(.905),980,145*p],
        [x(.974),788,84*p],[x(.2),81,57*p],[x(.41),863,59*p]],
      flowers:[[x(.751),150,.83*p],[x(.164),765,.83*p],[x(.036),645,.39*p]]
    };
  }
  const k=Math.min(1.04,width/1500);
  const u=f=>900+f*b.squeeze*Math.min(1.16,width/1650);
  const p=Math.min(width/1700,1.08);
  return {
    fish:[
      [u(-332),616,.976*k,2.69,coal,red,1],
      [u(136),241,1.175*k,.289,red,cream,1],
      [u(386),638,.763*k,-2.79,gold,'#ce5118',-1]
    ],
    pads:[[x(-.01),585,184*p],[x(.109),54,235*p],[x(.196),93,109*p],
      [x(.056),334,183*p],[x(.147),438,63*p],[x(.994),489,150*p],
      [x(1.055),694,256*p],[x(.852),806,203*p],[x(.947),1054,208*p],
      [x(.715),963,90*p],[x(.022),27,125*p],[x(.097),889,85*p]],
    flowers:[[x(.145),275,1.13*p],[x(.846),697,.89*p],[x(.92),594,.45*p]]
  };
}

function lotus(b,x,y,s){
  const {r,at,grad,stroke,drop,mark}=b;
  at(x,y,s*b.squeeze,s,r(-.4,.26),()=>{
    const shade=b.ctx.createRadialGradient(7,12,29,7,12,144);
    shade.addColorStop(0,'#112b38aa');
    shade.addColorStop(.53,'#203c4975');
    shade.addColorStop(1,'#23485800');
    drop(7,12,144,137,shade);
    // Layered, cupped petals with a dry vein along one folded edge.
    for(let j=0;j<3;j++){
      const count=10-j;
      for(let i=0;i<count;i++){
        const a=(i+.46*j+r(-.17,.17))*TAU/count;
        const l=r(99,139)-j*29, w=l*r(.34,.59), bend=r(-.34,.31)*l;
        at(0,0,1,.84,a,()=>{
          const color=grad(0,0,l,bend,[[0,'#cd5838'],[.31,'#ffdeb6'],[.54,'#fff8e6'],
            [.79,r()<.5?'#ffd1c0':'#fee4d8'],[1,r()<.6?'#cc4233':'#e56c5a']]);
          const path=[];
          for(let k=0;k<=18;k++){
            const t=k/18;
            path.push([l*t,bend*t*t,w*Math.pow(Math.sin(t*Math.PI),.88)*(.81+.34*t)*r(.96,1.04)]);
          }
          mark(path,color,.97);
          for(let k=-3;k<=3;k++){
            const u=k/3;
            stroke([l*r(.06,.16),0],[l*.62,w*u*.89],[l,bend],r(.39,1.88),
              k===1?cream:'#b62127',r(.07,.27));
          }
          stroke([l*.32,-.36*w],[l*.77,-.54*w],[l,bend],1.05,'#b53c3e',r(.25,.58));
          stroke([l*.41,.48*w],[l*.84,.38*w],[l,bend],1.63,cream,.67);
        });
      }
    }
    drop(0,0,14,11,'#ae4720');
    for(let j=0;j<46;j++){
      const a=j*2.4,l=r(6,24),dx=l*Math.cos(a),dy=.82*l*Math.sin(a);
      stroke([0,0],[dx*.41,dy*.7],[dx,dy],.83,cream,.7,1);
      drop(dx,dy,r(.86,2.7),r(1.7,3.4),j%4?'#efa427':coal,r(.75,1),a-.9);
      drop(dx-.57,dy-1,.72,1.06,cream,.94);
    }
  });
}

export function pond(b){
  const {at,r,grad,drop,stroke,ctx}=b;
  const {fish,pads,flowers}=pondLayout(b);
  b.fish=new Float32Array(fish.flatMap(([x,y,s])=>[(x-b.offset)/b.span,y*.001,s,0]));
  b.fill(grad(b.offset,0,b.span+b.offset,950,[[0,'#b1ccca'],[.31,'#edf4ef'],[.6,'#ffffff'],[1,'#b9cfce']]));
  for(const [x,y,s] of fish){
    ring(b,x,y,128*s,.41);ring(b,x,y,101*s,.29);
    ring(b,x,y,66*s,.18);
    for(let j=0;j<4;j++){
      const u=x+r(-121,121)*s*b.squeeze,v=y+r(-84,84)*s,d=r(2,9)*s;
      drop(u,v,d*b.squeeze,d,'#507179',.37);
      drop(u+1.1*s*b.squeeze,v+1.1*s,d*b.squeeze,d,cream,.91);
      drop(u-d*.42*b.squeeze,v-d*.4,d*.37*b.squeeze,d*.37,'white');
    }
  }
  const radius=Math.min(425,b.span/b.squeeze*.443);
  ring(b,900,468,radius,.25);ring(b,931,463,.808*radius,.15);
  for(let i=0;i<242;i++){
    const a=r(0,TAU),l=r(.48,1.23),x=918+Math.cos(a)*l*radius*b.squeeze,y=471+Math.sin(a)*l*396;
    drop(x,y,r(.52,4),r(.34,2.2),r()>.83?red:coal,r(.17,.48),a+1.57);
  }
  for(const [x,y,w] of pads){
    const c=r()>.46?'#305853':'#214855';
    at(x,y,w*b.squeeze,w,r(0,TAU),()=>{
      const path=[],off=r(0,343);
      const gap=.137+.095*b.noise(off+1);
      for(let i=0;i<=260;i++){
        const a=gap+i/260*(TAU-2*gap),d=1+b.f(off+a*2)*.15;
        path.push([d*Math.cos(a),d*Math.sin(a)*(.87+.088*b.noise(off))]);
      }
      const outline=[[.09,0],[.53,gap*.66],...path,[.52,-gap*.39]];
      for(const scale of [1.018,1.043,1.074]){
        b.poly(outline.map(([x,y])=>[x*scale,y*scale]),'#205164',.068);
      }
      b.poly(outline,grad(0,-.95,0,.94,[[0,coal],[.45,c],[1,'#8a9d88']]),r(.66,.96));
      ctx.save();ctx.clip();
      for(let j=0;j<197;j++){
        const a=r(0,TAU),l=r(.6,1.23);
        stroke([0,0],[.51*Math.cos(a),.47*Math.sin(a)],[l*Math.cos(a+.1),l*Math.sin(a+.1)],r(.013,.21),c,r(.03,.24));
      }
      for(let i=0;i<15;i++){
        const a=(i+r(-.17,.17))*TAU/15;
        const dx=Math.cos(a),dy=Math.sin(a);
        stroke([0,0],[.52*dx,.47*dy],[1.15*Math.cos(a+.08),1.13*Math.sin(a+.08)],.006,cream,r(.27,.62),.011);
        for(let j=0;j<7;j++){
          const t=r(.25,.76),u=a+(j%2?-1:1)*r(.08,.24);
          stroke([t*dx,t*dy],[(t+.15)*dx,(t+.18)*dy],[(t+.31)*Math.cos(u),(t+.31)*Math.sin(u)],.004,cream,r(.08,.38));
        }
      }
      // Dew beads rest between veins, with light pooled on one lip.
      for(let j=0;j<7;j++){
        const u=b.noise(j*18+off)*.61,v=b.noise(j*7-off)*.62;
        const d=j===0?.045:.012+.009*b.noise(j+off);
        drop(u,v,d,d,coal,.55);
        drop(u+d*.12,v-d*.32,d*.96,d*.9,'#cbe3da',.73);
        drop(u-d*.16,v-d*.53,d*.38,d*.3,'#ffffff',.96);
      }
      ctx.restore();
      drop(0,0,.036,.031,cream,.67);
      for(let i=0;i<16;i++)drop(r(-.65,.65),r(-.56,.56),.009,.012,cream,.65);
    });
  }
  for(const [x,y,s] of flowers){
    ring(b,x,y,140*s,.19);
    lotus(b,x,y,s);
    for(let j=0;j<5;j++){
      const a=r(0,TAU),d=r(144,279)*s,l=r(15,39)*s;
      at(x+d*Math.cos(a)*b.squeeze,y+d*Math.sin(a),b.squeeze,1,r(0,TAU),()=>{
        stroke([0,2],[l*.47,l*.32],[l,3],l*.38,coal,.16);
        stroke([0,0],[l*.54,l*.18],[l,0],l*.41,grad(0,0,l,0,[[0,cream],[1,'#d73d25']]),.86);
        stroke([0,0],[l*.43,l*.29],[l,0],l*.06,cream,.65);
      });
    }
  }
}

function carp(b,x,y,s,angle,c,accent,bend){
  const {r,drop,at,stroke,mark,poly,grad,ctx,line}=b;
  at(x,y,s*b.squeeze,s,angle,()=>{
    // Nose at the origin, the spine is a curved y axis.
    const spine=t=>bend*(73*Math.sin(t*.012)-.22*t);
    const pos=(t,u=0)=>[spine(t)+u,t];
    const width=t=>54*Math.pow(Math.sin(Math.PI*Math.min(.99999,t/378)),.42)*(1.54-1.1*t/370);
    // Several very diluted runs of blue-green, widening toward the bed.
    // Stay on the detail plate so a shadow only arrives with its fish.
    for(let j=0;j<9;j++){
      const shadow=[];
      for(let i=1;i<364;i+=4){
        const d=8+j*2.7;
        const dx=d*Math.cos(angle-.57),dy=-d*Math.sin(angle-.57);
        shadow.push([spine(i)+dx,i+dy,width(i)*(2+j*.12)+b.noise(.03*i+j)*9]);
      }
      mark(shadow,'#286475',.034-j*.0027);
    }
    function fin(t,dir,side,l,w,rot){
      at(...pos(t,dir*side),dir,1,rot,()=>{
        const g=grad(0,0,w,l,[[0,c],[.5,accent],[1,cream]]);
        b.shape('M0 0 Q'+w+' '+l*.26+' '+w*.73+' '+l+' Q'+(-w*.14)+' '+l*.63+' 0 0',g,.42);
        for(let i=0;i<21;i++){
          const k=i/21;
          stroke([0,0],[w*k*.86,l*(.57-.28*k)],[w*(.45+k*.39),l*r(.73,1.14)],r(.55,2.7),i%3?c:coal,r(.21,.61));
        }
      });
    }
    for(const d of [-1,1]){
      fin(94,d,36,102,83,-.3);
      fin(233,d,22,64,61,.12);
      fin(337,d,0,131,84,-.1+d*bend*.39);
    }
    const points=[];
    for(let i=0;i<370;i+=2){
      const a=width(i);points.push(pos(i,a));points.unshift(pos(i,-a));
    }
    poly(points,grad(-60,0,112,0,[[0,'#839599'],[.52,cream],[1,'#c3cec9']]));
    ctx.save();ctx.clip();
    for(const [h,u,w,ink] of [[44,0,44,c],[113,-31,47,accent],[125,42,41,c],[189,16,38,c],[226,-38,51,accent],[273,26,41,c],[326,-12,36,accent]]){
      const [x,y]=pos(h,u*bend);
      drop(x,y,w,w*.86,ink,.96);
      for(let j=0;j<93;j++){
        const a=r(0,TAU),rad=r(.66,1.27)*w;
        drop(x+rad*Math.cos(a),y+rad*Math.sin(a)*.88,r(1,13),r(2,15),ink,r(.27,.93));
      }
    }
    // Rounded flank, high back and broken bands of pearlescent scales.
    for(const dir of [-1,1]){
      for(let j=0;j<8;j++){
        const stripe=[];
        for(let i=1;i<370;i+=3){
          const w=width(i);
          stripe.push([...pos(i,dir*w*(1-.044*j)),w*(.25+.054*j)]);
        }
        mark(stripe,coal,(dir<0?.031:.068)*(1-j/10));
      }
    }
    for(let j=0;j<6;j++){
      const gloss=[];
      for(let i=1;i<325;i+=4){
        gloss.push([...pos(i,width(i)*(-.35+.036*j)),width(i)*(.11+.139*j)]);
      }
      mark(gloss,cream,.044);
    }
    for(let j=0;j<23;j++)for(let k=-4;k<=4;k++){
      const [x,y]=pos(92+j*11,(k+.5*(j%2))*17);
      stroke([x-9,y],[x,y+17],[x+9,y],r(.5,1.8),r()>.4?cream:coal,r(.11,.46));
      drop(x+4,y+3,2,3,cream,.2);
      if(b.noise(j*13+k)>.33){
        stroke([x-7,y+2],[x-4,y+8],[x+2,y+8],1.8,cream,.67);
        drop(x-3,y+6,1.7,1.35,cream,.78);
      }
    }
    ctx.restore();
    for(const d of [-1,1]){
      const [x,y]=pos(43,d*width(43)*.94);
      drop(x,y,6.9,9.4,coal);drop(x,y,5.5,6.8,'#d5ac70');drop(x,y,4.4,5.8,coal);drop(x+2,y-2,2.3,2.1,'white');
      stroke(pos(14,d*18),[d*48,-24],[d*55,13],1.06,coal,.82,1.7);
      stroke(pos(25,d*29),pos(65,d*16),pos(84,d*51),1.53,coal,.7);
      stroke(pos(18,d*12),pos(39,d*21),pos(71,d*8),4,cream,.44);
    }
    stroke(pos(5,-12),pos(-2,0),pos(5,12),1.46,coal,.68);
    const spineMark=[];
    for(let j=109;j<320;j+=3)spineMark.push([...pos(j,bend*7),r(4,19)*Math.sin((j-109)/211*Math.PI)]);
    mark(spineMark,coal,.36);
    line(spineMark,cream,1.47,.68);
    for(let j=0;j<24;j++){
      const t=103+j*7;
      stroke(pos(t,bend*7),pos(t+11,bend*13),pos(t+22,bend*(9+b.noise(j)*5)),1.1,cream,.52);
    }
  });
}
export function koi(b){
  b.revealPaths=[];
  pondLayout(b).fish.forEach((fish,i)=>{
    const [x,y,s,angle,,,bend]=fish;
    carp(b,...fish);
    // The same spine and transform drive the traveling pigment front.
    const path=[];
    for(let j=0;j<=6;j++){
      const t=j*68, u=bend*(73*Math.sin(t*.012)-.22*t);
      const dx=u*Math.cos(angle)-t*Math.sin(angle);
      const dy=u*Math.sin(angle)+t*Math.cos(angle);
      const radius=i===2?168:123;
      path.push([x+dx*s*b.squeeze,y+dy*s,radius*s*b.squeeze,radius*s,39+16*i+j*2.4]);
    }
    b.revealPaths.push(path);
  });
}
