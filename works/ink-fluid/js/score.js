// Each gesture describes a brush center, long and short radii, and arrival
// time (0–100). Overlapping gestures share a wetting front. Store first
// contact time in two bytes to let the renderer scrub at any frame rate.
const scores={
  peaks:[
    [[-50,224,234,155,0],[308,258,300,187,6],[719,328,295,166,12],[945,451,267,167,16]],
    [[2048,204,231,175,7],[1650,250,248,188,11],[1287,396,215,147,17],[1023,534,246,103,22]],
    [[1098,183,67,63,17],[1033,249,69,70,19],[1087,304,92,69,21],[1157,248,72,82,23],[1109,206,60,53,25]],
    [[395,73,114,96,5],[479,353,155,228,13],[244,513,333,127,23],[735,576,176,94,28]],
    [[-30,318,286,136,22],[163,555,228,129,28],[637,643,259,66,32],[1002,616,166,47,35]],
    [[2057,385,286,160,26],[1636,495,318,161,32],[1471,571,251,124,37],[977,635,195,63,41]],
    [[1031,645,325,41,41],[1761,705,460,80,48],[282,789,563,109,54],[1804,883,493,107,60],[-44,990,655,142,65]],
    [[-32,959,183,213,53],[120,783,169,154,61],[123,536,110,141,65],[268,418,161,146,69],[485,532,106,92,73],[203,653,132,112,76],[481,905,137,193,79]],
    [[751,687,70,92,75],[908,711,91,108,79],[1152,738,132,105,84]],
    [[801,260,66,53,82],[985,314,118,78,88],[1241,222,87,57,93]]
  ],
  bamboo:[
    [[404,1152,246,360,0],[876,400,264,399,12],[1120,-80,238,329,19]],
    [[1792,1161,330,341,12],[1450,397,224,363,23],[1270,-84,326,319,30]],
    [[785,1022,154,323,19],[486,294,272,309,29],[435,-123,206,256,34]],
  ],
  koi:[
    [[-150,314,402,318,0],[709,242,305,353,16],[1186,589,308,375,23],[652,931,533,248,31]],
    [[1900,818,440,454,22],[1453,429,287,258,32],[1767,18,334,262,42]],
    [[-40,766,333,410,33],[548,458,507,320,42],[1115,6,434,257,54]],
  ]
};
export function score(g,span,scene,detailPaths) {
  const w=560, h=320, n=w*h;
  const out=new Uint8Array(n*4);
  for(let layer=0;layer<2;layer++){
    const sheet=new Float32Array(n).fill(97);
    // One fish's broad wash must not reveal a neighboring tail on a phone.
    // Assign overlapping regions to the nearest spine before comparing time.
    const nearest=layer && scene==='koi'?new Float32Array(n).fill(Infinity):null;
    const paths=scores[scene]||[];
    // The boat, birds and the near pine go down with the last loaded brush.
    const split=scene==='peaks'?7:paths.length;
    const strokes=layer?(detailPaths??paths.slice(split)):paths.slice(0,split);
    for(const path of strokes){
      for(let j=1;j<path.length;j++){
        const a=path[j-1],b=path[j];
        const steps=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/14);
        for(let k=0;k<=steps;k++){
          const [cx,cy,rx,ry,t]=a.map((v,i)=>v+(b[i]-v)*k/steps);
          const x0=(.5+(cx-900)/span)*w, y0=cy*h/1000;
          const dx=rx*w/span,dy=ry*h/1000;
          for(let y=Math.max(0,Math.floor(y0-dy*2));y<Math.min(h,y0+dy*2);y++){
            const d=(y-y0)/dy;
            for(let x=Math.max(0,Math.floor(x0-dx*2));x<Math.min(w,x0+dx*2);x++){
              const u=(x-x0)/dx;
              const eta=t+7.8*(u*u+d*d);
              const idx=y*w+x;
              if(nearest){
                const dist=u*u+d*d;
                if(dist>=nearest[idx])continue;
                nearest[idx]=dist;
                sheet[idx]=97;
              }
              sheet[idx]=Math.min(sheet[idx],eta);
            }
          }
        }
      }
    }
    for(let i=0;i<n;i++){
      const v=sheet[i]/100*255;
      out[i*4+layer*2]=v|0;
      out[i*4+layer*2+1]=(v%1)*255;
    }
  }
  return g.texture(w,h,'rgba',out);
}
