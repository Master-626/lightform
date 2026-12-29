// Radiance controls at a few elevations along the same solar arc.
// The shadow pass uses the actual angle, independently of the colour ramp.
const keys = [
  [-5,  [.26,.23,.46],     [.044,.083,.214], 1, 1],
  [-2,  [1.62,.238,.182], [.058,.108,.237], 1, .84],
  [ 0,  [2.35,.29,.093],  [.086,.127,.242], 1, .43],
  [ 4,  [3.1,.802,.214],  [.096,.157,.269], 1, 0],
  [ 9,  [3.3,1.48,.66],   [.114,.191,.29], .76, 0],
  [16,  [2.92,2.16,1.45], [.151,.23,.36],  .35, 0],
  [24,  [2.63,2.5,2.32],  [.18,.262,.396], .08, 0],
];
export function lightAt(elevation) {
  const i=keys.findIndex((k,j)=>j>0 && elevation<=k[0]);
  const [a,b]=i<0 ? keys.slice(-2) : [keys[i-1],keys[i]];
  const t=Math.max(0,Math.min(1,(elevation-a[0])/(b[0]-a[0])));
  function blend(idx) {
    const x=a[idx], y=b[idx];
    return typeof x==='number'? x+(y-x)*t : x.map((v,j)=>v+(y[j]-v)*t);
  }
  return {beam:blend(1), ambient:blend(2),warmth:blend(3),dusk:blend(4)};
}
