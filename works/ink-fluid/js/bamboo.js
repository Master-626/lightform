import {mix,clamp,sunWash} from './brushwork.js';
const black='#0c171b',slate='#243433',wash='#516662',sienna='#ac4320';

function leaf(b,x,y,len,angle,width,ink,alpha=1) {
  const {r,mark,line,at,grad,noise}=b;
  at(x,y,len,len,angle,()=>{
    const sign=r()<.6?1:-1;
    const bend=r(.048,.24)*sign;
    const crest=r(.25,.62);
    const thick=width/Math.abs(len);
    const path=[];
    for(let j=0;j<=17;j++){
      const t=j/17,k=t<crest?t/crest:(1-t)/(1-crest);
      path.push([t,bend*t*(1-t)*4,thick*(Math.sin(k*1.61)*(.91-.32*t)+.092*(1-t))*r(.89,1.13)]);
    }
    const color=grad(0,0,1,0,[[0,ink],[.33,ink],[.67,r()<.6?ink:wash],[1,black]]);
    mark(path,color,alpha*(.86+.13*noise(x*.63+y*.93)));
    // Broken streaks run with the brush, from stem to tip.
    for(let i=0;i<4;i++){
      const k=noise(i*105+x-y)*.4;
      const vein=path.slice(2+i,17-i).map(([x,y,w])=>[x,y+k*w,w*(.055+.03*i)]);
      mark(vein,i%2?'#c2cfb0':black,alpha*(.088+.12*Math.abs(k)));
    }
    if(r()<.4)line(path.slice(1,13).map(([x,y,w])=>[x,y+w*.18]),'#e5ede1',.006,alpha*r(.22,.75));
  });
}

function frond(b,x,y,length,rot,s,opacity=1){
  const {r,at,stroke}=b;
  at(x,y,length<0?-1:1,1,rot,()=>{
    const len=Math.abs(length);
    stroke([0,0],[len*.64,-46*s],[len,26*s],s*1.84,black,opacity,4.5*s);
    for(let i=0;i<9;i++){
      const t=(i+r(.34,.9))/9;
      const xx=t*len,yy=t*t*26*s-92*s*(1-t)*t;
      const dir=i%2?-1:1;
      const l=s*r(49,112)*(1.15-.39*t),u=xx+l*r(.42,.96),v=yy+l*dir*r(.28,.79);
      stroke([xx,yy],[xx+l*.4,yy+l*.23*dir],[u,v],1.22*s,slate,opacity,2.5*s);
      for(let j=0;j<4;j++){
        const t=j/3;
        const size=s*r(67,143);
        const rot=r(.08,1.25)*dir+t*.38+(t===1?.22:0);
        leaf(b,mix(xx,u,.42+t*.6),mix(yy,v,.42+t*.6),size,rot,r(10,29)*s,r()>.25?black:slate,opacity*r(.69,1.03));
      }
    }
  });
}

function stem(b,x,slant,width,off,opacity,col,spacing=207){
  const {at,r,stroke,mark,noise,grad,drop}=b;
  at(x,1000,1,1,slant,()=>{
    const factor=width/50;
    for(let j=-1;j<9;j++){
      const y=-j*spacing+off;
      const w=width*(1-j*.049);
      const bottom=y+3*factor,top=y-spacing;
      const seed=x+j*61;
      const color=grad(-w*.5,y,w*.5,y,[[0,col],[.19,'#182e2d'],[.38,'#304942'],
        [.59+.1*noise(seed),'#63786a'],[.81,'#344b43'],[1,col]]);
      const body=[];
      for(let i=0;i<=22;i++){
        const t=i/22;
        body.push([w*(.027*Math.sin(t*3.14)+.01*noise(i+seed)),mix(bottom,top,t),
          w*(1-.106*Math.sin(t*3.14)+.025*noise(i+seed+28))]);
      }
      mark(body,color,opacity);
      if(opacity>.29){
        for(let i=0;i<42;i++){
          const px=w*.42*noise(seed+i*11),py=top+spacing*(.51+noise(seed+i*27)*.43);
          const h=spacing*(.07+.22*Math.abs(noise(seed+i*37)));
          const d=1+Math.abs(noise(i*8+seed))*w*.104;
          stroke([px,py-h],[px+d*.64,py],[px,Math.min(bottom,py+h)],d,
            i%4?black:'#dfddb3',opacity*(.06+.11*Math.abs(noise(i+seed))));
        }
        mark(body,grad(0,top,0,bottom,[[0,'#080e12bd'],[.14,'#1f493d00'],[.81,'#19252500'],[1,'#0e172393']]),opacity);
        stroke([-w*.51,top+1],[0,top+.23*w],[w*.52,top+5],w*.19,black,.68*opacity);
        stroke([-.48*w,top+4],[0,top+w*.21],[w*.47,top+4],2.8,'#cfd0af',opacity*.57);
      }
      for(let i=0;i<57;i++){
        const x=r(-.48,.48)*w;
        const b0=bottom-r(0,.28)*spacing;
        mark([[x,b0,r(.25,3.1)],[x+r(-.057,.051)*w,mix(top,b0,.57),r(.41,2.5)],[x,top,0]],r()<.61?black:'#eeeece',r(.045,.265)*opacity);
      }
      stroke([-w*.65,top-2],[-w*.15,top+w*.15],[w*.57,top],w*.105,black,opacity,.06*w,1);
      stroke([-.56*w,top+2],[0,top+w*.17],[w*.46,top+3],1.64,'#dfe3cd',opacity*.64);
      for(const dir of [-1,1]){
        const u=dir*.49*w;
        stroke([u,top+4],[u+dir*6,top-4],[u+dir*r(0,12),top-r(6,23)],r(1.5,6)*factor,black,opacity);
        drop(u,top,r(.9,5),r(1.4,4),black,opacity);
      }
    }
  });
}

export function grove(b){
  const {r,ctx}=b;
  const layout=perch(b),radius=Math.min(129-10*layout.narrow,layout.width*.22);
  const sunX=layout.x(131),sunY=267-13*layout.narrow;
  sunWash(b,sunX,sunY-18,radius*.96);
  for(let i=0;i<21;i++){
    const x=r(-200,2000),u=r(-.54,.36),y=r(200,907);
    if(x<877||x>1391)stem(b,x,u,r(9,33),r(-90,70),r(.046,.19),wash,r(126,226));
    frond(b,x+u*(1000-y),y,r(-361,304),r(-1.1,.7),r(.68,1.19),r(.037,.14));
  }
  // A reserve of untouched paper in the center of the grove.
  const mist=ctx.createRadialGradient(1046,557,12,1046,557,745);
  mist.addColorStop(0,'#ffffffc6');mist.addColorStop(.44,'#ffffff48');mist.addColorStop(1,'#ffffff00');
  b.fill(mist);
  // Reeds veer in and out of the far wash at different heights.
  for(const [x,tilt,w,spacing,a] of [[1597,.177,41,269,.24],[1887,-.48,37,161,.26],
    [1824,-.41,22,143,.21],[2002,-.39,56,289,.38],[1491,.08,16,193,.17],[2121,-.75,23,172,.14]]){
    stem(b,x,tilt,w,r(-105,102),a,slate,spacing);
  }
  stem(b,298,.32,55,63,.39,slate,276);
  stem(b,29,.47,37,-43,.54,black,180);
  stem(b,376,-.18,46,37,.53,slate,237);
  frond(b,88,476,417,-.04,1.22,.41);
  frond(b,617,693,-381,-.11,1.1,.53);
  frond(b,1779,300,-278,.49,1,.4);
  frond(b,1401,721,378,-.45,1,.35);
  frond(b,797,1002,413,-.32,1,.32);
  for(let i=0;i<17;i++){
    const x=r(876,1563),y=r(552,885);
    leaf(b,x,y,r(19,62),r(0,6),r(5,12),r()>.4?slate:sienna,r(.23,.75));
  }
}

// Fit the tails, heads, and the supporting twig as one group on the page.
function perch(b){
  const width=b.span/b.squeeze, narrow=clamp((1490-width)/875);
  const scale=Math.min(1.06,width/708);
  const x=t=>900+b.span*.056+t*scale*b.squeeze;
  const y=t=>500-27*narrow+t*scale;
  return {width,narrow,scale,x,y};
}

function sparrow(b,x,y,s,flip) {
  const {at,shape,drop,stroke,grad,mark,r,line,ctx,noise}=b;
  at(x,y,s*b.squeeze*(flip?-1:1),s,0,()=>{
    for(let i=0;i<2;i++){
      const x=i*18-3;
      line([[x,-25],[x-3,-9],[x+1,0],[x+8,2]],black,3);
      drop(x,1,4,3,black);
      stroke([x,0],[x-5,-5],[x-8,4],1.7,black);
    }
    at(0,-10,1,1,flip?-.013:-.087,()=>{
      const tail=flip?-33:3;
      mark([[-19,-25,21],[-60,-17+tail*.33,14],[-116,tail+5,0]],slate);
      mark([[-13,-21,19],[-65,-7+tail*.49,12],[-104,tail+12,0]],black);
      stroke([-26,-24],[-80,-8+tail*.6],[-112,tail+4],1.4,'#6a756b');
      for(let j=0;j<7;j++){
        const t=noise(j)*5;
        stroke([-25,-19+t],[-71,-12+tail*.57+t],[-109,tail+6+t],.98,'#f4d495',.33);
      }
      shape('M-68 -10 Q-53 -39 -29 -48 Q0 -75 29 -55 C52 -46 48 -26 39 -13 Q26 6 0 -2 Q-35 -17 -68 -10',
        grad(0,-64,8,-3,[[0,black],[.39,flip?'#884830':'#a9411c'],[.78,flip?'#e5b474':'#eba45b'],[1,'#fff4ce']]));
      ctx.save();ctx.clip();
      for(let i=0;i<265;i++){
        const u=r(-44,45),v=r(-49,0);
        stroke([u,v],[u-1,v+5],[u-7,v+7],r(.8,4.8),i%3?'#fef4d4':'#772b14',r(.15,.48));
      }
      ctx.restore();
      for(let i=0;i<30;i++){
        const u=r(-16,24),v=-2-.016*u*u;
        stroke([u,v-8],[u-1,v-3],[u-6,v+r(0,5)],r(1.2,3.8),'#fff1c9',r(.21,.7));
      }
      for(let i=0;i<54;i++){
        const u=noise(i*9.3)*19+5,v=-24+noise(i*19.1)*9;
        stroke([u,v],[u-1,v+5],[u-6,v+9],2,i%3?'#ffdd9e':'#9d3917',.45);
      }
      // Cheek, bib, crown and the tiny catchlight in the eye.
      shape('M-10 -44 Q9 -93 39 -58 L45 -46 Q43 -37 29 -30 Q16 -46 -10 -44Z',
        grad(24,-59,32,-30,[[0,black],[.56,'#192528'],[1,'#4b2c1f']]));
      for(let j=0;j<38;j++){
        const u=32+noise(j*7)*9;
        stroke([u,-45],[u+1,-36],[u-5,-31+noise(j)*3],2,j%5?black:'#9a754f',.69);
      }
      shape('M-5 -43 Q8 -60 24 -54 Q15 -44 30 -38 Q12 -22 -5 -43Z',
        grad(10,-54,14,-31,[[0,'#f8efdb'],[.54,'#fff6da'],[1,'#dbb588']]));
      drop(12,-44,flip?4:5,4,'#372317');
      for(let j=1;j<28;j++){
        const u=12+noise(j*7.7)*4;
        stroke([u+2,-48+noise(j)],[u,-44],[u-4,-39+noise(j*4)*2],2,black,.65);
      }
      for(let j=0;j<22;j++){
        const u=noise(j*3.8)*9+10;
        stroke([u,-39],[u-2,-35],[u-6,-32+noise(j)*4],2,'#f9eac7',.62);
      }
      stroke([21,-56],[26,-63],[39,-59],2.1,'#fff3d9',.88);
      drop(32,-54,5.5,5.6,'#b4753c',.89);
      drop(32,-54,4.9,4.9,'#090e13');drop(33.5,-55,1.53,1.46,'#fff');
      drop(30,-52,.81,.58,'#dbb580',.87);
      const gape=flip?3:0;
      mark([[39,-50,6],[49,-49-gape*.5,4],[59,-48-gape,0]],black);
      mark([[41,-46,4],[49,-46+gape*.45,3],[57,-48+gape,0]],black);
      stroke([44,-48],[51,-47],[57,-48],1.1,'#e9be81');
      for(let j=0;j<9;j++){
        const p=r(-22,7);
        stroke([p,-47],[-21,-43-j],[-78+4*j,-11-j],r(3,12),j%3?sienna:black,r(.62,1));
      }
      for(let i=0;i<7;i++){
        const u=i/7;
        stroke([-7,-33],[-20,-41+u*11],[-68,-15+u*9],r(5,14),i%2?black:'#563721');
      }
      for(let i=0;i<26;i++){
        const u=r(-6,5),l=r(31,64);
        stroke([-14,-36+u],[-24,-35+u],[-l,-10+u],r(.4,2.2),i%4?'#c57646':'#fff3db',r(.19,.72));
      }
      // Light catches the broken edges of the coverts and the crown.
      for(let j=0;j<44;j++){
        const u=noise(j*42)*9;
        stroke([-14,-45+u],[-28,-48+u],[-49+noise(j)*12,-26+u],1.4,j%3?'#f2a56a':black,.52);
      }
      stroke([-57,-29],[-30,-55],[-5,-53],1.9,'#ffdda0',.82);
      for(let j=0;j<8;j++){
        const t=j/8;
        stroke([-33+11*t,-48+11*t],[-29+8*t,-45+9*t],[-30+5*t,-43+10*t],1.85,'#fff0dd',.92);
        stroke([-44+7*t,-38+10*t],[-40+5*t,-37+10*t],[-40+2*t,-34+10*t],1.67,'#fff0dd',.9);
      }
      stroke([7,-65],[22,-73],[40,-61],10,flip?'#a64c27':'#c95221');
      stroke([0,-57],[15,-80],[37,-64],2.4,'#ffd69c',.93);
      stroke([21,-68],[34,-69],[41,-54],1.9,'#ffecb9',.85);
      for(let i=0;i<13;i++){
        const t=r(-3,3);
        stroke([r(-4,13),-59+t],[18,-72+t],[r(29,41),-63+t],r(.58,2.4),'#df7739',r(.37,.94));
      }
    });
  });
}

export function bamboo(b){
  const {stroke,mark,span}=b;
  const {narrow,scale,x,y}=perch(b);
  const offset=clamp((1600-span)/460)*143;
  const trunk=699-116*narrow, far=1435-137*narrow;
  stem(b,210+offset,.11,77,20,.99,black,256);
  stem(b,trunk,-.23,64,57,1,black,243);
  stem(b,far,.424,49,12,.91,slate,211);
  frond(b,335+offset,264,-290,.02,1.38);
  frond(b,trunk-89,573,-346,-.47,1.12);
  frond(b,258+offset,767,329,.33,1.22);
  frond(b,trunk-216,85,324,.25,.94);
  frond(b,far+242,419,-225+88*narrow,.02+.23*narrow,.85-.16*narrow);
  frond(b,far+90,827,395,-.41,1.65);

  const knots=[[-160,11,9],[-96,3,8],[-54,6,7],[-15,17,6],[50,10,6],
    [92,-6,5],[153,-4,4],[218,18,3],[285,41,2],[374,82,0]];
  const start=trunk-99;
  const mid=mix(start,x(-160),.41);
  const branch=[[start,576,16],[start+21,568,12],[mid,y(72),8],[mid+18,y(51),10],
    ...knots.map(([u,v,w])=>[x(u),y(v),w*scale])];
  const bark=[];
  for(let i=1;i<branch.length;i++){
    for(let j=0;j<12;j++){
      const [px,py,w]=branch[i-1].map((v,k)=>mix(v,branch[i][k],j/12));
      bark.push([px,py+1.5*b.noise(px*.23),w*(1+.23*b.noise(px*.17))]);
    }
  }
  mark(bark,black);
  mark(bark.map(([x,y,w])=>[x,y-.27*w,w*.28]),'#89735a',.74);
  b.at(x(0),y(0),scale*b.squeeze,scale,0,()=>{
    for(const [u,v] of knots.slice(0,-1)){
      b.drop(u,v,4,6,black);
      stroke([u,v],[u+3,v+11],[u-2,v+16],2.4,black);
    }
    frond(b,-160,11,151,.77,.71);
    frond(b,192,9,179,.67,.67);
    frond(b,-160,11,-113,-.91,.44);
  });
  sparrow(b,x(-93),y(4),1.35*scale,false);
  sparrow(b,x(86),y(-4),1.115*scale,true);
  frond(b,trunk-30,828,282,.35,1.17);
  for(const [u,v,l,a] of [[127,182,39,.4],[208,211,19,-.3],[55,282,31,3.8],[-13,331,16,1.3]]){
    b.at(x(u),y(v),b.squeeze,1,0,()=>leaf(b,0,0,l*scale,a,9*scale,sienna,.64));
  }

  // The traveling front reaches the perch from the parent cane. Keep the
  // birds on the same time scale as the branch even on a narrow sheet.
  const tip=(u,v,t)=>[x(u),y(v),163*scale*b.squeeze,124*scale,t];
  b.revealPaths=[
    [[-90,505,368,302,31],[trunk-130,275,270,313,39],[start,574,220,209,47]],
    [[1900,-137,481,316,39],[far+206,530,253,336,54],[far,998,278,299,68]],
    [tip(-250,40,48),tip(-85,0,58),tip(95,-36,69),tip(320,49,76)],
    [[-99,950,311,289,54],[trunk,851,356,246,68],[x(150),y(200),291,246,79]]
  ];
}
