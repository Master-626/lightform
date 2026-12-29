export const presets = [
  {name:'First Light', yaw:-.055, pitch:-.018, radius:6250, x:-513,y:3810,z:0,
    sun:4.4, fog:2760, time:0, arc:.205, speed:.042, ease:true},
  {name:'Sunbreak', yaw:1.28, pitch:-.033, radius:6900, x:-100,y:4020,z:1100,
    portrait:.176, sun:3, fog:2770, time:4, arc:.123, speed:.071},
  {name:'High Traverse', yaw:-2.42, pitch:-.116, radius:4400, x:330,y:4290,z:-800,
    sun:15, fog:3220, time:32, arc:-.29, speed:.066},
  {name:'Afterglow', yaw:-.43, pitch:.059, radius:5440, x:900,y:3840,z:100,
    sun:-1.6, fog:3020, time:5, arc:.27, speed:.056},
];
export const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));

// Look at a fixed point on the massif. A small orbit and a longer, slower
// dolly produce parallax without taking the summit out of the composition.
export class Orbit {
  set(view,aspect) {
    this.view=view;
    this.offset={a:0,b:0,r:1};
    this.target={...this.offset};
    this.pathTime=0;
    this.aspect=aspect;
  }
  rotate(dx,dy) {
    this.target.a-=dx*.004;
    this.target.b=clamp(this.target.b+dy*.0028,-.78,.41);
  }
  zoom(ratio) {
    this.target.r=clamp(this.target.r*ratio, 1920/this.view.radius,9500/this.view.radius);
  }
  update(dt) {
    let moving=false;
    for(const k of ['a','b','r']) {
      const diff=this.target[k]-this.offset[k];
      if(Math.abs(diff)<.00005) this.offset[k]=this.target[k];
      else {
        this.offset[k]+=diff*(1-Math.exp(-14*dt));
        moving=true;
      }
    }
    return moving;
  }
  camera(heightAt) {
    const v=this.view,t=this.pathTime;
    const aspect=this.aspect;
    const narrow=clamp(aspect/1.38,.28,1);
    const pivotX=v.x*narrow,pivotZ=v.z*narrow;
    const yaw=v.yaw+this.offset.a+(v.portrait??0)*(1-narrow)+
      v.arc*Math.sin(t*v.speed)*(v.ease ? 1.-.74*Math.exp(-.008*t*t) : 1.)*(.45+.55*narrow);
    const pitch=v.pitch+this.offset.b+.014*Math.sin(t*.117);
    const radius=v.radius*this.offset.r*(1.-.091*Math.sin(.065*t)*(v.ease ? 1.-.7*Math.exp(-.01*t*t) : 1.))*(1.+.13*(1-narrow));
    const co=Math.cos(yaw),si=Math.sin(yaw);
    const px=pivotX+si*radius,pz=pivotZ+co*radius;
    const targetY=v.y+v.radius*Math.tan(v.pitch)+38*Math.sin(t*.079);
    const py=clamp(targetY-Math.tan(pitch)*radius,Math.max(2660,heightAt(px,pz)+200),7280);
    const actual=Math.atan2(targetY-py,radius);
    const cp=Math.cos(actual),sp=Math.sin(actual);
    const lens=Math.tan(17*Math.PI/180)*Math.min(1.83,Math.max(1,1.33/aspect)**.65);
    return {eye:[px,py,pz],basis:[co,0,-si,si*sp,cp,co*sp,-si*cp,sp,-co*cp],
            lens:[lens*aspect,lens]};
  }
}
