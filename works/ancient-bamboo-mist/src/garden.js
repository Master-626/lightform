// World coordinates are (east, height, distance into the valley).
function makeGarden() {
  let seed = 26409;
  function rand(){seed = (Math.imul(1664525,seed) + 1013904223)>>>0; return seed/4294967296}
  const range=(a,b)=>a+(b-a)*rand(), choose=a=>a[Math.floor(rand()*a.length)];
  const {cos,sin,sqrt,abs,pow,PI,floor,min,max}=Math, turn=PI*2;
  const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
  const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k], at=(a,x=0,y=0,z=0)=>[a[0]+x,a[1]+y,a[2]+z];
  const mix=(a,b,t)=>add(mul(a,1-t),mul(b,t));
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const norm=a=>mul(a,1/(Math.hypot(...a)||1)), up=[0,1,0];
  const palette=new Map();
  function C(n,f=1){
    if(!palette.has(n))palette.set(n,[(n>>16)/255,((n>>8)&255)/255,(n&255)/255]);
    return f===1?palette.get(n):mul(palette.get(n),f);
  }
  let vertices=[],indices=[];
  function vertex(p,c,m=0,u=0,v=0) {
    vertices.push(...p,...c,m,u,v);return vertices.length/9-1;
  }
  function face(a,b,c,d){indices.push(a,b,c);if(d!==undefined)indices.push(c,d,a)}
  function tri(a,b,c,t,m=0){face(vertex(a,t,m),vertex(b,t,m),vertex(c,t,m))}
  function quad(a,b,c,d,t,m=0,t2=t){face(vertex(a,t,m,0,0),vertex(b,t,m,1,0),vertex(c,t2,m,1,1),vertex(d,t2,m,0,1))}
  // Sweep a tapered polygon between endpoints, including a per-side light gradient.
  function beam(a,b,r,t,m=0,n=6,r2=r,cap=false){
    const dir=norm(sub(b,a));
    let i=norm(cross(abs(dir[1])>.98?[0,0,1]:up,dir)),j=cross(dir,i);
    let base=vertices.length/9;
    for(let k=0;k<n;k++){
      const ang=(k+.5)*turn/n, v=add(mul(i,cos(ang)),mul(j,sin(ang)));
      const g=.78+.38*max(0,-v[0]*.63+v[1]*.79+v[2]*.45);
      vertex(add(a,mul(v,r)),mul(t,g*.9),m,k/n,0);
      vertex(add(b,mul(v,r2)),mul(t,g),m,k/n,1);
      const h=base+k*2,l=base+((k+1)%n)*2;
      face(h,l,l+1,h+1);
      if(cap&&k>=2)face(base+1,h-1,h+1);
    }
  }
  function pole(p,h,r,t,m=3,n=8,r2=r){beam(p,at(p,0,h),r,t,m,n,r2,true)}
  function box(p,x,y,z,t,m=0,angle=0) {
    let i=mul([cos(angle),0,sin(angle)],x*.5),j=mul([-sin(angle),0,cos(angle)],z*.5);
    let a=sub(sub(p,i),j),b=add(sub(p,j),i),c=add(add(p,i),j),d=add(sub(p,i),j);
    let A=at(a,0,y),B=at(b,0,y),D=at(d,0,y),E=at(c,0,y);
    quad(a,b,B,A,mul(t,.73),m,mul(t,.9));quad(b,c,E,B,mul(t,.58),m);
    quad(c,d,D,E,t,m);quad(d,a,A,D,mul(t,1.01),m);
    quad(A,B,E,D,mul(t,1.16),m);quad(a,b,c,d,mul(t,.49),m)
  }
  function lathe(p,profile,n,t,m=0){
    let last;
    for (let [y,r,shade=1,v=0] of profile){
      let row=[];
      for(let k=0;k<=n;k++) {
        let a=turn*k/n;
        let light=.75+max(0,cos(a+PI*.78))*.32;
        row.push(vertex(at(p,r*cos(a),y,r*sin(a)),mul(t,shade*light),m,k/n,v));
        if(k&&last)face(last[k-1],last[k],row[k],row[k-1])
      }
      last=row;
    }
  }

  // A crag is built from sloping, fluted sections. Ridge parameters are shared
  // from base to summit so the veins follow the stone even on leaning faces.
  function cliff(x,y,z,w,d,h,style=0,tilt=0){
    const n=style===2?24:42, layers=style===2?10:15, ph=range(0,turn);
    const top=[],flutes=[];
    const cool=choose([0x214750,0x224550,0x254c55,0x2f585a]);
    const c=C(style===2?cool:0x263e42,range(.8,1.06));
    for(let k=0;k<n;k++) flutes.push([range(-.09,.09),range(.73,1.12),range(-1,1)]);
    let last;
    for(let l=0;l<=layers;l++) {
      const row=[],t=l/layers;
      const s=style===2 ? .055+pow(1-t,.356+.068*sin(ph))*.91 : (1.13-.26*t-.11*pow(t,8));
      for(let k=0;k<n;k++){
        const a=turn*k/n, [f,g,j]=flutes[k];
        let crinkle=.075*sin(a*3+ph+t*1.5)+.09*cos(a*5+ph)+.06*sin(a*9+ph*3)+f*(style===2?1.57:1.);
        let r=s*(1+crinkle+range(-.035,.035));
        let u=x+cos(a)*w*r+(t-1)*tilt+.06*w*sin(t*6+ph);
        let v=y-h*(1-t)+h*(style===2?.055:.012)*(sin(a*3+ph)+j*.65+range(-.4,.4));
        let b=z+sin(a)*d*r;
        let sun=pow(max(0,-cos(a)+.08),2);
        let moss=(.5+f*3+.16*sin(a*9)+range(-.3,.3))*(l===layers?1:.25);
        let shade=.65+.36*t+.35*sun+.14*sin(4*a+ph)+.1*sin(18*a+ph)+f*2.35;
        let p=[u,v,b];
        let albedo=mix(mul(c,shade*g),C(style===2?0x41736a:0x607f51),moss);
        if(style===2) albedo=mul(albedo,.84);
        row.push(vertex(p,albedo,1,t,f));
        if(l===layers)top.push(p);
      }
      if(last)for(let k=0;k<n;k++){let j=(k+1)%n;face(last[k],last[j],row[j],row[k])}
      last=row;
    }
    let mid=vertex([x,y+.08,z],C(style===2?0x1b4843:0x435938),2);
    for(let k=0;k<n;k++)face(last[k],last[(k+1)%n],mid);
    return top;
  }
  function stone(p,w,h,d,green=true){
    let last,n=6+floor(rand()*3),ph=range(0,turn);
    let t=C(choose([0x344649,0x465253,0x324549,0x4e5350,0x3e4845]),range(.67,1.18));
    for(let [y,r] of [[-.42,.87],[.18,1],[.72,.76],[1,.48],[1.035,0]]){
      let row=[];
      for(let k=0;k<n;k++){
        let a=k*turn/n+ph,q=range(.86,1.12)*r;
        let col=(y>=1&&green)?C(choose([0x617c47,0x506739,0x436433])):t;
        row.push(vertex(at(p,w*cos(a)*q,h*(y+range(-.105,.105)*r),d*sin(a)*q),
          mul(col,(.59+.42*y+.18*max(0,cos(a)))*range(.85,1.08)),y>=1?2:1));
      }
      if(last) for(let k=0;k<n;k++){let j=(k+1)%n;face(last[k],last[j],row[j],row[k])}
      last=row;
    }
  }
  // Individually oriented foliage sprays on three-dimensional branches.
  function spray(p,w,h,angle,t,m=8){
    let x=w*cos(angle),z=w*sin(angle),dy=h*range(-.2,.2);
    quad(at(p,-x,-h-dy,-z),at(p,x,-h+dy,z),at(p,x,h+dy,z+.12*h),at(p,-x,h-dy,-z+.12*h),mul(t,.55),m,t)
  }
  function pine(p,h,far=false){
    let lean=range(-.29,.29)*h, trunk=C(0x302d29),col=C(choose([0x19443d,0x285147,0x163f36,0x254739]),range(.75,1.15));
    if(far) {
      let w=range(.13,.36)*h;
      spray(at(p,0,.4*h),w,h*.7,range(-.55,.55),mul(col,.74),23);
      return;
    }
    let a=p;
    for(let k=1;k<=5;k++){
      let t=k/5,b=at(p,t*lean+range(-.044,.044)*h,h*t,range(-.035,.035)*h);
      beam(a,b,h*(.049-t*.037),trunk,3,5,h*(.04-t*.036));a=b;
      if(k===1)continue;
      for(let j=0;j<(k===5?1:2);j++){
        let size=h*(1.33-.72*t)*range(.25,.52);
        let ang=j*PI+range(-1.1,1.1)+k*PI,dx=cos(ang),dz=sin(ang);
        let e=at(b,dx*size,-h*range(.002,.058),dz*size);
        let f=at(e,dx*size*.34,h*.1,dz*size*.34);
        if(k===5)f=at(a,0,h*.065);
        else {beam(b,e,h*.015,trunk,3,4,h*.009);beam(e,f,h*.01,trunk,3,4,h*.003)}
        let s=mul(col,range(.85,1.23));
        spray(f,size*1.38,h*.175,range(-.47,.47),s);
        spray(at(f,size*.1,.032*h),size*.89,h*.147,range(.7,2.54),s);
      }
    }
    spray(at(a,0,.06*h),.29*h,.155*h,.17,mul(col,1.2));
  }
  function maple(p,h,blossom=false){
    const wood=C(0x402628);
    function branch(b,ang,r,len,depth){
      const e=at(b,len*sin(ang),len*cos(ang),range(-.47,.47)*len);
      beam(b,e,r,wood,3,5,r*.65);
      if(depth>0){
        for(let k=-1;k<=1;k++)branch(e,ang*.64+k*range(.45,1.23)+range(-.29,.29),r*.64,len*range(.56,.78),depth-1)
      }else{
        let col=C(choose(blossom?[0xffc3ac,0xf39182,0xffb9b0,0xe5786c]:[0xce3421,0xe55220,0xd63510,0xff7726,0xf05420]),range(.73,1.13));
        let w=range(.1,.22)*h;
        spray(e,w,w*.57,range(-.53,.53),col,9);
        spray(at(e,0,w*.05),w*.9,w*.69,range(.65,2.7),col,9)
      }
    }
    branch(p,range(-.39,.39),.046*h,h*.39,3);
  }
  function shrubs(p,w,h,amount=4){
    for(let j=0;j<amount;j++){
      let f=h*range(.35,.85);
      spray(at(p,w*range(-.82,.82),range(0,.47)*h,range(-.5,.5)*w),range(.31,.63)*w,f*.92,range(-.78,.78),
        C(choose([0x2d492a,0x3e5b35,0x506b38,0x264c32,0x304332]),range(.76,1.25)),9);
    }
  }
  // Mountain groups are arranged in depth, with smaller shoulders and spurs.
  function peaks(x,y,z,w,amount=3) {
    for(let l=0;l<amount;l++) {
      let a=x+(l?(l%2?1:-1)*range(.43,1.15)*w:0);
      let b=y-(l?range(.12,.55)*(y+8):0);
      let c=z-(l?range(.08,.63)*w:0);
      let r=l?range(.33,.78)*w:w;
      let top=cliff(a,b,c,r,r*range(.48,.85),b+range(19,32),2,range(-.45,.45)*r);
      if(c<138)for(let j=0;j<9;j++){
        let p=choose(top);pine(at(p,0,-.65),range(.65,2.26),true)
      }
    }
  }
  for(let [x,y,z,w] of [
    [-148,71,213,51],[-98,83,210,42],[-64,48,196,44],[-27,28,184,36],[7,39,218,47],
    [48,52,208,39],[85,87,214,57],[128,58,194,41],
    [-90,47,140,32],[-54,39,129,27],[-37,23,144,21],[-6,17,153,34],
    [16,27,136,17],[56,35,148,27],[90,57,125,32],
    [-67,37,99,25],[-38,31,89,20],[-25,14,82,18],[-10,9,104,20],
    [5,17,96,18],[26,11,93,19],[44,35,90,21],[65,40,91,21],
    [-38,25,61,19],[-24,15,57,12],[-14,7.6,59,13],[0,3.4,67,13],[7,6.9,77,12],[41,25,57,15]
  ])peaks(x,y,z,w);
  for(let i=0;i<13;i++){
    let a=range(1.11,5.13);peaks(109*sin(a),range(14,50),109*cos(a),range(21,45),2)
  }
  function forest(top,scale=1,limit=()=>true){
    for(let i=0;i<top.length;i++){
      let p=top[i];if(!limit(p))continue;
      shrubs(p,scale*range(.56,1.44),scale*range(.6,1.42),3);
      if(i%2===0)pine(at(p,0,-.26),scale*range(.92,3.6),i%6!==0)
    }
  }
  const ridge=cliff(-17,3.1,35,11,8,26,0,-3.5);
  forest(ridge,1.1);
  pine([-10.7,2.9,32],4.1);pine([-13.4,3.1,32],5.3);
  forest(cliff(-16.8,6,24,7.6,6,19),1.08);
  forest(cliff(24,5.4,35,10,9,24),1.3);
  forest(cliff(36,9.4,43,10,9,28),1.5);
  forest(cliff(15.1,6,45,11.2,9.5,31,0,2),1.15,p=>p[0]<8||p[0]>16||p[2]>48);
  forest(cliff(19.3,3.4,39,8,6,24),.94);
  forest(cliff(10.9,2.39,34.3,7.6,6.3,24,0,-1.1),.8,p=>p[0]<6.4||p[0]>10);
  forest(cliff(6.8,2.29,29.8,3.2,3.6,21),.58,p=>p[0]>7||p[2]>30);
  forest(cliff(4.2,-1.7,43,3.8,3,21),.75);
  function falls(p,w,h){
    for(let i=0;i<15;i++) {
      let x=range(-.55,.55)*w, q=w*range(.008,.15),c=C(0xb6ece5,range(.7,1.2));
      let a=at(p,x,range(-.1,.21),range(-.31,.1));
      for(let j=1;j<=10;j++){
        let b=at(p,x*(1+j*.033),-h*pow(j/10,1.7),-sqrt(j)*w*.48);
        quad(a,at(a,q),at(b,q),b,c,14);a=b
      }
    }
  }
  falls([6.5,5.7,39.9],1.38,16);falls([4.95,2.44,30],.64,13);
  falls([-8.65,3.21,32],1.05,12);

  const brass=C(0xeaa445),red=C(0xca3115),wood=C(0x5e2416),dark=C(0x281a19),ink=C(0x142e31);
  const lights=[];
  function lantern(p,r,detail=true){
    const pt=(h)=>at(p,0,h*r), n=detail?28:10, lit=C(0xff691b);
    let profile=[];
    let steps=detail?14:6;
    for(let k=0;k<=steps;k++){
      let t=k/steps;
      profile.push([(t-.5)*2.49*r,pow(1-pow(abs(2*t-1)*.95,2.45),.5)*r,.99,t]);
    }
    lathe(p,profile,n,lit,12);
    for(let s of [-1,1]){
      pole(pt(s*1.26-.09),r*.18,r*.56,dark,3,n);
      pole(pt(s*1.26-.032),r*.065,r*.57,brass,10,n);
      if(detail) {
        pole(pt(s*1.375-.045),r*.09,r*.39,wood,3,n);
        pole(pt(s*1.08-.036),r*.072,r*.66,brass,10,n);
      }
    }
    pole(pt(1.34),r*.86,r*.027,dark,3,5);
    if(detail){
      for(let k=0;k<10;k++){
        let a=k*turn/10;
        let off=(v,i)=>at(pt(i),cos(a)*r*v,0,sin(a)*r*v);
        beam(off(.51,-1.21),off(.994,-.54),r*.016,wood,3,4);
        beam(off(.994,-.54),off(.994,.54),r*.016,wood,3,4);
        beam(off(.994,.54),off(.51,1.21),r*.016,wood,3,4)
      }
      pole(pt(-1.89),r*.6,r*.049,red);
      pole(pt(-1.7),r*.22,r*.154,brass,10,7,r*.1);
      for(let i=0;i<12;i++){
        let a=i*turn/12;
        beam(at(pt(-1.78),r*.068*cos(a),0,r*.068*sin(a)),at(pt(range(-3.05,-2.68)),r*.156*cos(a)+.036*r,0,r*.156*sin(a)),r*.031,mul(red,range(.71,1.24)),3,4,r*.049)
      }
    } else pole(pt(-2.1),r*.77,r*.09,red,3,4);
    lights.push([p,r])
  }

  function temple(x,y,z,u,floors,rot){
    const origin=[x,y,z], i=[cos(rot),0,sin(rot)], j=[-sin(rot),0,cos(rot)];
    const local=(a,b,h)=>add(at(origin,0,h*u),add(mul(i,a*u),mul(j,b*u)));
    const block=(a,b,h,w,len,e,c,m=0)=>box(local(a,b,h),w*u,e*u,len*u,c,m,rot);
    function ring(h,r,w,e,col,m=0){
      for(let side of [-1,1]){
        block(0,r*side,h,r*2+w,w,e,col,m);block(r*side,0,h,w,r*2,e,col,m)
      }
    }
    block(0,0,-.67,8.4,8.4,.52,C(0x575451),15);block(0,0,-.15,8.6,8.6,.15,C(0xa59576),15);
    let level=0;
    for(let f=0;f<floors;f++){
      let s=1-f*.108, r=2.54*s, w=3.85*s, e=f===0?1.87:1.4*s+.24, last=f===floors-1;
      block(0,0,level-.12,r*2+1.03,r*2+1.03,.18,wood,3);
      block(0,0,level,r*1.57,r*1.57,e,dark,3);
      ring(level+.1,r*.82,.07,e*.78,C(0xffae41),13);
      ring(level,r*.86,.16,e*.18,red,3);
      ring(level+e*.64,r*.85,.12,.06,wood,3);
      ring(level+e*.87,r*.93,.38,.22,red,3);
      ring(level+e*.92,r*1.09,.22,.08,brass,10);
      if(f>0){
        ring(level+.35,r+.45,.086,.079,red,3);
        ring(level+.15,r+.45,.056,.06,red,3);
        ring(level-.11,r+.52,.078,.075,brass,10);
      }
      const roof=e+level, rise=last?2.61*s:.65*s+.14;
      for(let l=0;l<4;l++){
        let a=l*PI/2;
        const side=(t,d,h)=>local(cos(a)*t+sin(a)*d,-sin(a)*t+cos(a)*d,h);
        for(let k=-6;k<=6;k++){
          let t=k/6;
          pole(side(r*.82*t,r*.88,level),e*u,(k%2?.032:.069)*s*u,wood,3,4);
          if(k%2===0) {
            let b=side(t*r,r,level);
            pole(b,e*u,.107*u*s,red,3,6);
            pole(at(b,0,e*u*.68),.087*u,.123*u*s,brass,10,6);
            beam(at(b,0,e*u*.69),side(t*r,r+.45,roof),.089*u,wood,3,4);
          }
          if(f>0)pole(side(t*(r+.45),r+.45,level),.38*u,.035*u,red,3,4);
        }
        let eave=(q,t)=>side(w*t*(1-q),w*(1-q),roof+rise*pow(q,1.52)+s*(.046*t*t+.572*pow(t,6))*(1-q));
        const count=24;
        for(let k=0;k<count;k++){
          let t1=2*k/count-1,t2=2*(k+1)/count-1;
          let shade=mul(ink,range(.9,1.23)*(l===1?1.2:.94));
          let end=last?1:1-r*.65/w;
          for(let o=0;o<4;o++){
            let b=o*end/4,c=(o+1)*end/4;
            quad(eave(b,t1),eave(b,t2),eave(c,t2),eave(c,t1),shade,11,mul(shade,1.2));
          }
          let A=eave(0,t1),B=eave(0,t2);
          quad(at(A,0,-.12*u),at(B,0,-.12*u),B,A,wood,3);
          quad(A,B,at(B,0,.039*u),at(A,0,.039*u),brass,10);
          quad(at(A,0,-.12*u),at(B,0,-.12*u),side(r*t2,r,roof-.16),side(r*t1,r,roof-.16),dark,3);
        }
        for(let o=0;o<5;o++){
          let b=o/6,c=(o+1)/6;
          beam(eave(b,-1),eave(c,-1),.079*u,ink,11,5);
          beam(at(eave(b,-1),0,u*.067),at(eave(c,-1),0,u*.067),.023*u,brass,10,4)
        }
        let tip=eave(0,-1);
        beam(tip,side(-w-.23,w+.23,roof+.67*s+.23),.113*u,ink,11,5,.006*u);
        if(f<2) lantern(side(-w*.86,w*.86,roof-.38),.206*s*u,false);
        else {pole(at(tip,0,-.51*u),.46*u,.018*u,brass,10,4);pole(at(tip,0,-.55*u),.12*u,.083*u,brass,10,6,.04*u)}
      }
      level=roof+rise;
    }
    let sp=local(0,0,level-.02);
    pole(sp,2.02*u,.1*u,dark,3,8,.016*u);
    for(let k=0;k<8;k++){
      pole(at(sp,0,(.04+k*.14)*u),.08*u,(.316-k*.029)*u,k%2?brass:ink,10,10,(.23-k*.02)*u)
    }
    pole(at(sp,0,1.42*u),.22*u,.118*u,brass,10,9,.044*u)
  }
  temple(12,6.61,44,.94,5,-.19);
  temple(19.2,6.52,46,.82,1,.12);
  pine([8.15,6.2,42],3.13);pine([15.86,6.2,41.3],3.52);
  maple([16.84,6.05,40],3.9);maple([7.85,5.64,40],2.4);
  pine([20.5,5.78,40],5.1);
  for(let k=0;k<18;k++){
    let a=[6.66+k*.151,2.46+k*.217,30+k*.5];
    box(a,2.14,.3,.57,C(0x84786a),15,-.27);
    if(k%3===0){
      shrubs(at(a,1.55,.12),1.26,.81);
      shrubs(at(a,-1.28,.06),.91,.57);
    }
  }
  pine([11.6,2.24,31.2],4.15);
  maple([10,2.16,30.76],3.17);
  pine([6.32,3.21,34.1],3.01);
  // Vermilion moon bridge. The same analytic arch drives the joists,
  // walk surface, parapet, finials and lantern anchors.
  const near=[-4.09,2.67,14.2],far=[6.77,2.67,29.56];
  const along=norm(sub(far,near)), side=[along[2],0,-along[0]];
  const arch=(t,x=0,h=0)=>add(at(mix(near,far,t),0,1.98*sin(PI*t)+h),mul(side,x));
  const count=28;
  for(let k=0;k<count;k++){
    let t=k/count,l=(k+1)/count;
    for(let step=0;step<3;step++){
      let a=t+(step+.03)/3/count,b=t+(step+1)/3/count;
      quad(arch(a,-1),arch(a,1),arch(b,1),arch(b,-1),mul(C(0xc1824d),range(.65,1.15)),3);
    }
    if(k%2===0)beam(arch(t,-1.32,-.19),arch(t,1.32,-.19),.142,wood,3,4,.142,true);
    for(let s of [-1,1]){
      let x=.955*s;
      let low=q=>-.52-1.41*pow(2*q-1,4);
      quad(arch(t,x,low(t)),arch(l,x,low(l)),arch(l,x,-.01),arch(t,x,-.01),wood,3);
      beam(arch(t,x,low(t)),arch(l,x,low(l)),.093,red,3,5);
      beam(arch(t,x,-.074),arch(l,x,-.074),.102,red,3,5);
      for(let e of [.24,.643,.91])beam(arch(t,x,e),arch(l,x,e),e===.91?.076:.042,red,3,6);
      for(let j=0;j<2;j++)pole(arch(t+j*.5/count,x),.67,.025,red,3,4);
      if(k%2===0){
        let b=arch(t,x,-.12);
        pole(b,1.26,.085,red,3,5);pole(at(b,0,1.19),.12,.112,dark,3,6);
        pole(at(b,0,1.31),.144,.088,brass,10,6,.02)
      }
    }
  }
  function lampPost(p,h,r,angle,detail){
    const dir=[cos(angle),0,sin(angle)];
    const q=(x,y)=>add(at(p,0,h+y*r),mul(dir,x*r));
    const len=(detail?3.45:2.42);
    let thick=r*.43;
    pole(p,h+r*.72,thick,mul(wood,.77),3,8,thick*.88);
    pole(p,r*1.12,r*.68,C(0x474647),15,8,r*.6);
    for(let y of [-3.1,-2.75,-.75,.06,.71])pole(q(0,y),r*.105,r*.467,brass,10);
    for(let y of [-2.91,-.48,.53])pole(q(0,y),r*.155,r*.462,dark,3);
    pole(q(0,.87),r*.54,r*.61,dark,3,6,r*.062);
    beam(q(-.83,0),q(len+.89,0),r*.321,wood,3,4,r*.24,true);
    beam(q(-.89,.258),q(len+.95,.196),r*.086,dark,3,5);
    beam(q(0,-2.6),q(len*.69,0),r*.177,wood,3,5);
    beam(q(len+.61,.045),q(len+1.32,.68),r*.256,dark,3,6,r*.021);
    for(let f=0;f<3;f++)beam(q(len+.25+f*.16,.016),q(len+.34+f*.16,.016),r*.286,brass,10,4);
    lantern(q(len,-2.21),r,detail);
  }
  for(let t of [0,.286,.714,1]){
    for(let s of [-1,1]){
      let p=arch(t,s*1.07,-.08);
      if(t===0||t===1)lampPost(p,2.53,.215,s>0?-.52:2.6,t===0);
      else{
        pole(p,1.45,.092,dark);pole(at(p,0,1.41),.098,.18,brass,10);
        lantern(at(p,0,1.735),.159,false);
        pole(at(p,0,1.986),.177,.31,ink,11,6,.07)
      }
    }
  }

  // Mossy banks and the approach through the grove.
  const path=d=>[-1.1-.303*(d-4)+.38*cos((d-4)*.59),3.98-.128*(d-4),d];
  cliff(-4.47,1.92,7.1,7.1,11,19);
  cliff(-10,2.68,11,7.8,13.1,16);
  cliff(7.15,2.26,6.9,5.4,7.9,18);
  cliff(5,3.17,2,4.62,5.2,13);
  cliff(-1,3.54,-3,12,8,14);
  function grass(p,h,bright=false){
    const t=C(choose(bright?[0x95b257,0x85a653,0x97ad56,0x7c9b36]:[0x568439,0x377047,0x61852f,0x89a13d,0x3f722d]),range(.6,1.18));
    for(let k=0;k<9;k++){
      let a=range(0,turn),l=range(.4,1)*h,w=range(.013,.041)*h;
      let dir=[cos(a),0,sin(a)],off=mul([-sin(a),.35,cos(a)],w);
      let b=add(p,mul(dir,h*rand()*.18)),q=add(at(b,0,l*.6),mul(dir,l*.34)),tip=add(at(b,0,l*range(.2,1.05)),mul(dir,l*.94));
      let A=vertex(b,mul(t,.3),7),B=vertex(add(q,off),t,7,.44),D=vertex(sub(q,off),mul(t,.81),7,.44),E=vertex(tip,mul(t,1.39),7,1);
      face(A,B,E,D)
    }
  }
  for(let k=0;k<29;k++){
    let p=path(14.26-k*.446);
    if(k<3)p[0]-=(3-k)*.1;
    box(at(p,0,-1.62),3.09,1.58,.55,C(0x303a31),2);
    let offset=range(-.84,.77),a=-1.41;
    for(let end of [offset,1.41]){
      let w=end-a;
      box(at(p,.5*(end+a),-.218+range(0,.027)),w-.015,.204,.548,C(choose([0x737267,0x67665e,0x7e8171,0x838276,0x64645e]),range(.8,1.12)),15,range(-.04,.04));
      a=end;
    }
    for(let s of [-1,1]){
      let q=at(p,s*range(1.33,1.9),-.19);
      stone(q,range(.28,.7),range(.26,.69),range(.26,.81));
      for(let j=0;j<4;j++){
        let t=at(p,s*range(1.02,1.76),-.065,range(-.22,.22));grass(t,range(.22,.76),j===0)
      }
      shrubs(at(q,s*.41,.28),.83,range(.37,.94));
    }
    for(let j=0;j<18;j++){
      let q=at(p,range(-1.29,1.29),.016,range(-.2,.21)),w=range(.012,.069);
      tri(q,at(q,w,.008,w*.57),at(q,-w*.68,.003,w*.98),C(choose([0xd17326,0xd48f37,0xaf491f,0x898337,0xd79453])),0)
    }
  }
  for(let i=0;i<88;i++){
    let r=range(.28,1.32),z=range(3.8,12.7),x=z*range(.404,.83)+.86;
    let p=[x,min(3.61,3.67-.13*(z-4))+range(-.36,.24),z];
    stone(at(p,0,-.91),r,range(.91,1.54),r);
    shrubs(at(p,0,.43),r*1.08,r*.8);
    for(let j=0;j<4;j++)grass(at(p,range(-.5,.5),.36,range(-.5,.5)),range(.33,.94),rand()<.36)
  }

  lampPost([-3.57,3.67,5.78],2.97,.302,.061,true);
  lampPost([-4.98,3.09,10.15],2.96,.248,.17,true);

  // Tapered bamboo blades with a folded midrib and a drooping tip.
  function blade(p,dir,l,w,t,quality) {
    const end=add(at(p,0,-l*range(.26,.73)),mul(dir,l)), mid=add(at(p,0,.024*l),mul(dir,l*.39));
    const e=mul(norm(cross(dir,[range(-.33,.33),range(-.54,.54),1])),w);
    const A=vertex(p,mul(t,.67),6,0),B=vertex(add(mid,e),mul(t,1.18),6,.4),D=vertex(sub(mid,e),mul(t,.91),6,.4),E=vertex(end,mul(t,1.22),6,1);
    if(!quality)face(A,B,E,D);
    else{
      let r=mix(mid,end,.52);r[1]+=.047*l;
      let F=vertex(add(r,mul(e,.61)),t,6,.73),G=vertex(sub(r,mul(e,.61)),mul(t,.72),6,.73);
      let M=vertex(at(mid,0,0,-.38*w),mul(t,1.36),6,.4);
      face(A,B,M);face(A,M,D);face(B,F,G,M);face(M,G,D);face(F,E,G)
    }
  }
  function frond(base,len,angle,rise,quality,t){
    let dir=[cos(angle),0,sin(angle)];
    const point=f=>add(at(base,0,len*(rise*f+.21*sin(f*PI))),mul(dir,len*f));
    let c=C(choose([0x20381e,0x354524,0x182c19]));
    for(let j=0;j<4;j++)beam(point(j*.25),point((j+1)*.25),len*(.012-j*.0025),c,6,3,len*(.0098-j*.0025));
    let count=quality?8:5;
    for(let k=0;k<count;k++){
      let f=range(.13,.25)+.73*k/count;
      let p=point(f),dest=point(min(1,f+.17));
      let a=angle+(k%2?1:-1)*range(.48,1.39),q=at(dest,cos(a)*len*.165,len*range(-.13,.18),sin(a)*len*.165);
      if(quality)beam(p,q,len*.0054,c,6,3,len*.0022);
      else q=p;
      const b=mul(t,range(.62,1.32));
      let m=quality?6:4;
      for(let j=0;j<m;j++){
        let u=angle+range(-1.44,1.44),d=norm([cos(u),range(-.81,.61),sin(u)]);
        let l=len*range(.17,.41)*(1.09-.29*f);
        blade(mix(p,q,rand()),d,l,l*range(.044,.091),mul(b,range(.82,1.13)),quality)
      }
    }
  }
  const roots=[];
  function bamboo(x,z,y,r,h,dx,dz,hero=false){
    const ph=range(0,turn), quality=hero||z<7, n=quality?14:7;
    const center=t=>[x+dx*t+.17*(sin(t*PI+ph)-sin(ph)),y+h*t,z+dz*t];
    let len=min(1.73,max(.67,r*11))*range(.83,1.26);
    let segs=Math.ceil(h/len);
    const t=C(choose([0x355b30,0x416937,0x285636,0x244f38,0x3c6429,0x1f4930]),range(.56,1.14));
    const leaf=mul(t,range(.54,.93));
    roots.push([center(0),r,t,n]);
    for(let k=0;k<segs;k++){
      let f=k/segs,g=(k+1)/segs;
      let a=center(f),b=center(g),s=r*(1-.55*f);
      let l=mul(t,.87+range(-.16,.19)+.18*f);
      beam(a,b,s,l,4,n,s*.958);
      if(quality){
        lathe(a,[[-.35*s,.967*s,.65],[-.19*s,s*1.021,.49],[-.08*s,s*1.139,1.48],[.016*s,s*1.154,.48],[.08*s,s*1.133,1.85],[.27*s,s*.986,1.23]],n,l,5)
      }else pole(a,.17*s,1.16*s,mul(t,1.54),5,n);
      if(k>0&&a[1]<8+z*.53&&(rand()<.27||f>.53)){
        let ang=range(0,turn);
        frond(a,range(.88,2.19),ang,range(-.37,.91),quality,leaf)
      }
    }
  }
  for(let s of [-1,1]){
    for(let k=0;k<68;k++){
      let d=range(6.9,26.5),u=range(.465,1.04);
      if(s>0&&d<10)u+=.07;
      let x=d*u*s;
      bamboo(x,d,range(1.46,2.67),range(.051,.157),range(9,19),s*range(-2.2,2.1),range(-1.1,1.22))
    }
  }
  for(let [x,z,r,dx] of [
    [-2.11,2.36,.139,.53],[-2.64,3.53,.12,-.8],[-3.42,4.66,.155,1.13],[-3.37,4.71,.076,.51],
    [-3.86,6.05,.084,-1.04],[-4.63,6.82,.103,2.23],[-4.34,8.08,.15,1.41],[-4.71,9.1,.094,.3],
    [2.56,3.07,.136,-.65],[3.37,4.44,.146,-1.82],[3.65,5.64,.108,.74],[4.57,7.5,.126,-.63],
    [5.62,8.79,.086,-1.22],[5.68,9.61,.083,1.58],[6.52,10.11,.16,.3]
  ]) bamboo(x,z,2.3,r,13,dx,range(-.67,.59),true);
  for(let k=0;k<38;k++){
    let a=range(1.54,4.7);bamboo(8.76*sin(a),10*cos(a),2.1,range(.08,.2),range(9,16),range(-2,2),range(-1,1))
  }
  for(let [x,y,z,l,a,e] of [
    [-2.9,8.18,4.4,1.92,.13,-.29],[-3.3,8.94,6.4,2.14,.41,-.19],[-4.03,7.43,7.2,2.2,.1,-.34],
    [-2.4,7.04,4.1,1.14,.25,-.19],[-2.08,4.13,3.4,1.47,.31,.31],
    [3.84,8.51,5.72,1.64,3.21,-.39],[2.35,7.61,3.05,1.32,3,.081],
    [4.37,6.07,7.03,1.31,3.25,-.3],[2.31,4.31,3.45,1.43,3.4,.18],
    [2.77,4.4,4.77,1.4,3.08,.06],[3.43,5.17,6.58,1.39,2.98,.16]
  ])frond([x,y,z],l,a,e,true,C(choose([0x234630,0x183725,0x173828,0x375b29])));
  // Branched clusters of spider lilies. Separate swept-back tepals and
  // filaments catch the sun above the darker leaves at the bank.
  function lilies(p,h,count){
    for(let i=0;i<count;i++){
      let a=at(p,range(-.58,.58)*h,0,range(-.43,.43)*h);
      let q=at(a,h*range(-.26,.26),h*range(.72,1.31),h*range(-.21,.23));
      let w=h*range(.08,.153),t=C(choose([0xd92217,0xe6331d,0xbd1e10,0xef542c]));
      const stem=C(0x607931);
      let bend=at(mix(a,q,.54),-.035*h,0,.03*h);
      beam(at(a,0,-.36*h),bend,.009*h,stem,0,4,.0065*h);
      beam(bend,q,.0065*h,stem,0,4,.005*h);
      for(let j=0;j<14;j++){
        let theta=j*2.4,dir=[cos(theta),0,sin(theta)],side=mul(cross(dir,up),w);
        const curl=range(-.21,.21);
        const curve=(x,y,z=0)=>add(add(at(q,0,w*y),mul(dir,w*x)),mul(side,z+curl*x));
        const lift=.37*sin(j*2.37), len=1.+.16*cos(j*3.28);
        let profile=[[0,0,.018,.51],[.42,.49+lift*.66,.071,.92],[.83,.68+lift,.163,1.25],
           [1.09,.42+lift,.141,1.06],[1.21,.08+lift,.091,.86],[1.09,-.21+lift,.014,.72]];
        let prev;
        for(let [x,y,r,f] of profile) {
          const a=vertex(curve(x*len,y,-r),mul(t,f),20);
          const b=vertex(curve(x*len,y,r),mul(t,f*.82),20);
          if(prev)face(prev[0],prev[1],b,a);
          prev=[a,b]
        }
        // Fine bright stamens and pollen.
        let A=curve(.31,.21), B=curve(.98,.96+lift), E=curve(1.45,1.02+lift*1.4);
        let g=C(0xff7d28);
        quad(A,add(A,mul(side,.028)),add(B,mul(side,.02)),B,t,20,g);
        tri(B,add(B,mul(side,.023)),E,g,20);
        tri(E,add(E,mul(side,.098)),at(E,.003,.011),C(0xfaae46),20);
      }
    }
  }
  lilies([-2.06,4.05,4.47],.65,7);
  lilies([.54,4.076,4.8],.58,8);
  lilies([1.25,3.9,4.7],.74,6);
  lilies([-.36,3.78,6.7],.48,6);
  lilies([2.96,3.87,5.52],1.02,8);
  lilies([3.82,3.74,7.16],1.28,8);
  lilies([-3.46,3.51,8.82],.59,8);
  lilies([-1.72,3.3,11.23],.46,7);
  // Stone abutments, corbels and rock at the far landing.
  for(let s of [-1,1]){
    beam(arch(1,s*.95,-2.43),arch(1,s*.95,.22),.156,wood,3,6);
    beam(arch(1,s*.95,-2.15),arch(.89,s*.95,-.57),.118,wood,3,5);
    beam(arch(.02,s*.95,-1.52),arch(.02,s*.95,.21),.143,wood,3,6);
  }
  box([7.1,.21,29.76],3.04,2.32,2.93,C(0x576057),15,-.575);
  for(let k=0;k<19;k++){
    let p=[range(6.86,9.58),range(.12,1.23),range(27.4,28.8)];
    stone(p,1.04,range(.81,1.35),.87);
    shrubs(at(p,0,1.19),.65,.45)
  }
  // The camera can turn away from the bridge. Close the gullies below
  // the two outer bamboo stands with continuous, sloping stone shelves.
  // Preserve the primary layout and the phase of the animated meshes.
  const particleSeed=seed;
  for(const s of [-1,1]){
    const bank=(z,f)=>{
      let edge=z*.433-.53+.28*sin(z*1.41);
      let x=edge+(.93*z+3.9)*f;
      let y=2.32+.29*sin(z*.83+x*.4)+.22*sin(x*.91-z*.41)+.54*f+.17*sin(x*2.1+z*.89);
      return [x*s,y,z];
    };
    let last;
    for(let row=0;row<=32;row++){
      const z=5+row*.8, strip=[];
      for(let j=0;j<=16;j++){
        const p=bank(z,j/16);
        let c=C(choose([0x314d40,0x536332,0x46553b,0x355739]),range(.6,1.14));
        strip.push(vertex(p,c,2));
        if(row&&j)face(last[j-1],last[j],strip[j],strip[j-1]);
      }
      last=strip;
      for(const f of [0,1]){
        const a=bank(z,f),b=bank(z+.8,f);
        const c=C(0x284542,range(.68,1.2));
        const d=at(a,(f?1:-1)*s,-17),e=at(b,(f?1:-1)*s,-17);
        quad(d,e,b,a,mul(c,.47),1,c);
      }
      for(let k=0;k<5;k++){
        const t=range(.025,.92), p=bank(z,t);
        if(k===0)stone(at(p,0,-.14),.73,.65,.64);
        shrubs(p,range(.71,1.61),range(.5,1.1),3);
        if(k<2)grass(p,range(.45,.91));
        if(t>.5&&row%4===0)pine(p,range(2.4,5.7),true);
      }
    }
  }
  // Continue the trail into a second grove behind the opening viewpoint.
  const rear=cliff(-1,3.34,-10.5,17,10,23);
  forest(rear,1.32,p=>p[2]<-6);
  for(let i=0;i<22;i++){
    const z=1.6-.5*i,x=.66-1.04*cos(z*.49),y=4.22-.028*i;
    box([x,y-.71,z],2.82,.65,.57,C(0x333f32),2);
    for(let s of [-1,1]){
      const p=[x+s*.687,y-.189,z];
      box(p,1.35,.191,.525,C(0x7c7968,range(.71,1.08)),15,range(-.028,.028));
      const q=at(p,s*range(1.25,1.62),-.29);
      stone(q,range(.58,1.07),range(.52,1.12),range(.51,1.04));
      shrubs(at(q,0,.6),1.12,.77);
      grass(at(q,-s*.65,.42),.54);
    }
  }
  lampPost([-1.53,3.76,-4.12],2.88,.249,.17,true);
  lampPost([3.84,3.58,-7.39],2.74,.224,PI-.36,true);
  pine([5.64,3.4,-8.7],5.12);
  maple([-3.76,3.53,-5.88],4.63,true);
  pine([-3.61,3.49,-10.56],6.84);
  for(let k=0;k<9;k++){
    let a=1.4+k*.43;
    peaks(57*sin(a),range(15,32),57*cos(a),range(11,23),2);
    peaks(142*sin(a),range(24,53),142*cos(a),range(25,50),2)
  }
  for(let [p,r,t,n] of roots)beam(at(p,0,-3),p,r*1.11,t,4,n,r);
  seed=particleSeed;
  let solid=indices.length;

  // Animated wildlife and petals. Each mesh carries its pivot and random phase.
  for(let k=0;k<8;k++){
    let d=range(44,68),x=(-.113+k*.034)*d, y=6+(.123+.013*abs(k-3)+range(-.011,.011))*d;
    let p=[x,y,d],w=range(.68,1.17);
    let v=(i,j)=>vertex(p,C(0x162b31),16,i*w,j*w);
    for(let s of [1,-1]){
      const tip=v(1.09*s,-.056);
      let a=v(0,-.122),b=v(.37*s,.147),c=v(.67*s,.182),e=v(.42*s,.019);
      face(a,b,c,e);face(c,tip,v(.79*s,.013),e);
      face(v(.04*s,-.04),a,v(.137*s,-.23))
    }
    face(v(-.14,-.024),v(.36,-.136),v(.091,.031))
  }
  for(let k=0;k<352;k++){
    let z=range(1.6,29),p=[range(-.95,.95)*z,range(1,13),z],c=C(choose([0xff8565,0xffcd77,0xe44926,0xef8723,0xffac96]));
    let w=range(.017,.073);
    let v=(a,b,l)=>vertex(p,mul(c,l),17,a*w,b*w);
    let A=v(-1,0,.74),B=v(.014,.48,.94),D=v(.663,.38,1.24),E=v(.942,.03,1.2),F=v(.58,-.41,1.27),G=v(-.07,-.43,.91);
    face(A,B,D,E);face(A,E,F,G);
  }
  // Sky lanterns emerge from the far bank as night falls. Their vertex
  // attributes encode a shared pivot, local coordinates and a paper gradient.
  for(let k=0;k<31;k++){
    const z=range(24,65),x=z*range(-.445,.35), y=range(0,24);
    const p=[x,y,z];
    let r=range(.084,.24);
    if(k===0){p.splice(0,3,1.86,4.78,21.4);r=.174}
    if(k===1){p.splice(0,3,-3.52,2.67,23.8);r=.19}
    if(k===2){p.splice(0,3,1.79,2.21,42.4);r=.157}
    let last;
    for(let [h,w,u] of [[-.03,.63,0],[.11,.78,.1],[1.65,1.,.69],[2.2,.93,.91],[2.57,.09,1]]) {
      const next=[];
      for(let j=0;j<=8;j++){
        let a=j*turn/8;
        next.push(vertex(p,[r*w*cos(a),r*h,r*w*sin(a)],21,j/8,u));
        if(last&&j)face(last[j-1],last[j],next[j],next[j-1]);
      }
      last=next;
    }
  }
  const opaque=indices.length;
  for(let k=0;k<375;k++){
    let z=range(2,25),p=[range(-.91,.91)*z,range(2,10.7),z];
    let r=range(.014,.068);
    let v=(x,y)=>vertex(p,[r,rand(),1],18,x,y);
    face(v(-1,-1),v(-1,1),v(1,1),v(1,-1))
  }
  for(let [p,r] of lights){
    let v=(x,y)=>vertex(p,[r,1,1],19,x,y);
    face(v(-1,-1),v(-1,1),v(1,1),v(1,-1))
  }
  return {vertices:new Float32Array(vertices),indices:new Uint32Array(indices),solid,opaque};
}
