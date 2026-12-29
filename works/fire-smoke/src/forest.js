import {randomSource} from './world.js';

// Layered silhouettes beyond the last row of polygonal trees.
export function timberline(seed,limit) {
  const rnd=randomSource(seed+907);
  const canvas=document.createElement('canvas');
  const w=2304,h=1296;
  const scale=Math.min(1,limit/w);
  canvas.width=w*scale;canvas.height=h*scale;
  const ctx=canvas.getContext('2d');
  ctx.scale(scale,scale);
  const sky=ctx.createRadialGradient(w*.68,h*.32,12,w*.68,h*.32,w*.72);
  sky.addColorStop(0,'#90bddd');
  sky.addColorStop(.48,'#456881');
  sky.addColorStop(1,'#142536');
  ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  const line=(x,y,u,v,thick)=>{
    const dx=v-y,dy=x-u,s=thick/(Math.hypot(dx,dy)||1);
    ctx.moveTo(x-dx*s,y-dy*s);ctx.lineTo(x+dx*s,y+dy*s);
    ctx.lineTo(u+dx*s*.25,v+dy*s*.25);ctx.lineTo(u-dx*s*.25,v-dy*s*.25);
    ctx.closePath();
  };
  function spray(x,y,angle,length,depth){
    const u=x+length*Math.cos(angle),v=y+length*Math.sin(angle);
    line(x,y,u,v,Math.max(.7,length*.027));
    if(depth===0)return;
    for(let i=0;i<9;i++){
      const fac=.19+.085*i;
      const a=angle+(i%2?1:-1)*(.24+rnd()*.8);
      spray(x+(u-x)*fac,y+(v-y)*fac,a,length*(.15+.31*rnd())*(1.3-fac*.79),depth-1);
    }
  }
  for(let row=0;row<4;row++){
    ctx.fillStyle=['#1e36472e','#142a3d42','#0c20346e','#061526b5'][row];
    for(let i=0;i<64-row*16;i++){
      const x=rnd()*w, y=h*(.59+.2*rnd()),top=-200-rnd()*600;
      const lean=(rnd()-.5)*230,r=(rnd()*.7+.36)*(9+8*row);
      ctx.beginPath();
      line(x,y,x+lean,top,r);
      for(let j=0;j<26;j++){
        const f=.09+rnd()*.68;
        const tx=x+f*lean,ty=y+(top-y)*f;
        if(ty< -200)continue;
        const size=(.18+.99*rnd())*(95+58*row);
        const s=rnd()<.5?Math.PI:0;
        spray(tx,ty,s+rnd()-.5,size,row<2?1:2);
      }
      ctx.fill();
    }
  }
  // A byte copy survives loss of the GPU backing this 2D canvas.
  return ctx.getImageData(0,0,canvas.width,canvas.height);
}
