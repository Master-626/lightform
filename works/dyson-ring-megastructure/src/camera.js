'use strict';
// An orbit specifies the eye relative to the star. Look and tilt offset
// the optical axis from that orbit, allowing a view along the curved deck.
const presets=[
  {name:'Solar Corona Eclipse',d:34.6,pitch:.097,yaw:0,look:0,tilt:0,roll:.335,fov:27.6,x:-.127,y:.1},
  {name:'Ring Rim Flyby',d:16.93,pitch:.101,yaw:0,look:.924,tilt:.012,roll:-.315,fov:69,x:-.36,y:.504},
  {name:'Interior Horizon',d:14.214,pitch:.071,yaw:0,look:-1.176,tilt:-.008,roll:.041,fov:80,x:.517,y:.149},
  {name:'Deep Space Panorama',d:50.8,pitch:.498,yaw:-.48,look:0,tilt:0,roll:-.223,fov:29,x:.015,y:.104}
];
function track(i,t) {
  const p={...presets[i]}, s=Math.sin;
  switch(i) {
    case 0:
      p.d-=1.74*s(t*.24-.21);
      p.pitch+=.021*s(t*.27-.17);
      p.roll+=.041*s(t*.207);
      p.yaw+=.079*s(t*.161);
      break;
    case 1:
      p.yaw=.063-t*.017;
      p.pitch+=.012*s(t*.4-.33);
      p.d+=.36*s(t*.36+.75);
      p.roll+=.048*s(t*.39+.57);
      break;
    case 2:
      p.yaw=-.056+t*.018;
      p.pitch+=.0038*s(t*.45);
      p.roll+=.026*s(t*.31);
      p.look+=.065*s(t*.27);
      break;
    case 3:
      p.d+=2.64*s(t*.19-.58);
      p.yaw-=t*.023;
      p.pitch+=.057*s(t*.27);
      p.roll-=.064*s(t*.203);
      break;
  }
  return p;
}

function view(p,aspect) {
  const yaw=p.yaw+p.look, pitch=p.pitch+p.tilt;
  const horizon=radial(yaw+Math.PI/2);
  const vertical=radial(yaw,pitch+Math.PI/2);
  const front=mul(radial(yaw,pitch),-1);
  const eye=p.eye||mul(radial(p.yaw,p.pitch),p.d);
  const c=Math.cos(p.roll),s=Math.sin(p.roll);
  const rightDir=add(mul(horizon,c),mul(vertical,-s));
  const up=add(mul(horizon,s),mul(vertical,c));
  // Preserve horizontal framing on narrower screens, making some allowance
  // for the tighter portrait crop in the two views from the deck.
  const fit=clamp(aspect/1.69,.2,1);
  const portrait=Math.max(0,1-aspect/1.4);
  const tight=clamp((p.d-20)/10,0,1)*clamp((46-p.d)/8,0,1);
  const grow=1+portrait*(.1+.92*tight);
  const lens=.5/Math.tan(p.fov*Math.PI/720)*fit*grow;
  return {eye,rightDir,up,front,lens,offset:[p.x*(grow+portrait*.18),p.y*fit]};
}

function interpolate(a,b,f) {
  const c={};
  for(const k of ['d','pitch','yaw','look','tilt','roll','fov','x','y']){
    const delta=b[k]-a[k];
    c[k]=a[k]+f*(k==='yaw'||k==='look'?Math.atan2(Math.sin(delta),Math.cos(delta)):delta);
  }
  return c;
}
