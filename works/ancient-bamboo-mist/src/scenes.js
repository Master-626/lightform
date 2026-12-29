// Each viewpoint is a complete lighting and camera setup. Wind is integrated
// separately from time so changing the breeze never teleports the leaves.
const scenes = [
  {
    id:'morning', name:'Morning Valley Mist',
    eye:[0,6,0], yaw:0, pitch:-.041, fov:.838,
    sun:[-.108,.216,1], mood:[0,0,0], speed:.83, gain:.99, mistWeight:1.14
  },{
    id:'golden', name:'Golden Bamboo Wind',
    eye:[-.52,5.89,1.04], yaw:.006, pitch:-.028, fov:.81,
    sun:[-.091,.184,1], mood:[1,0,0], speed:1.56, gain:1.03, mistWeight:.79
  },{
    id:'dusk', name:'Lantern Dusk',
    eye:[-.79,5.74,1.45], yaw:.046, pitch:-.009, fov:.81,
    sun:[-.013,.228,1], mood:[0,1,0], speed:.66, gain:.92, mistWeight:1.22
  },{
    id:'ink', name:'Ink-Wash Scroll',
    eye:[1.24,6.24,3.56], yaw:.013, pitch:.004, fov:.71,
    sun:[-.112,.217,1], mood:[0,0,1], speed:.85, gain:1.1, mistWeight:1.31
  }
];

function composeState(scene,time=3,wind=2){
  return {...scene,eye:scene.eye.slice(),sun:scene.sun.map(v=>v/Math.hypot(...scene.sun)),time,wind};
}

const clamp = (x,lo,hi)=>Math.max(lo,Math.min(x,hi));
const lerp = (a,b,t)=>a+(b-a)*t;
function ease(x){
  const t=clamp(x,0,1);
  return t*t*(3-2*t);
}

// A single continuous camera path. Only the camera moves for the first
// part of each shot. Light and weather change on approach to the next view.
function blendScenes(a,b,t,light=t){
  const mix3=(p,q,k)=>p.map((v,i)=>lerp(v,q[i],k));
  const s={eye:mix3(a.eye,b.eye,t),sun:mix3(a.sun,b.sun,light),mood:mix3(a.mood,b.mood,light)};
  for(let v of ['yaw','pitch','fov'])s[v]=lerp(a[v],b[v],t);
  for(let v of ['speed','gain','mistWeight'])s[v]=lerp(a[v],b[v],light);
  return s;
}
const shotLength=6;
function journey(seconds){
  const shot=seconds/shotLength;
  const step=Math.floor(shot);
  const f=shot-step, i=step%4, next=(i+1)%4;
  const light=ease((f-.55)/.45);
  const camera=ease(f)*(i>=2?(.27+.73*ease((f-.22)/.78)):1);
  const s=blendScenes(scenes[i],scenes[next],camera,light);
  const drift=Math.sin(f*Math.PI)**2;
  s.eye[2]+=drift*[.14,.45,.22,.42][i];
  s.eye[0]+=drift*[.08,-.09,-.11,-.08][i];
  s.yaw+=drift*[.012,-.02,.009,.015][i];
  s.pitch+=drift*[.006,.008,-.012,.009][i];
  return {...s,index:light<.5?i:next};
}
