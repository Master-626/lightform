// Small, front-lit point studies of the six silhouettes, sized for the selector.
const {sin, cos, PI, abs, pow, floor, sqrt, exp} = Math;
const tau=PI*2;

export function glyph(form) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=160;
  canvas.setAttribute('aria-hidden','true');
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#fff';
  let seed=317;
  function rand(){
    seed=(seed*48271)%2147483647;
    return seed/2147483647;
  }
  const spin=(x,y,a)=>[x*cos(a)-y*sin(a),x*sin(a)+y*cos(a)];
  const spray=(x,y,alpha=.42,jitter=.02)=>{
    const size=1.7+2.1*pow(rand(),6);
    const dx=80+68*(x+(rand()-.5)*jitter)-size*.5;
    const dy=80-68*(y+(rand()-.5)*jitter)-size*.5;
    ctx.globalAlpha=Math.min(1,alpha);
    ctx.fillRect(dx,dy,size,size);
  };

  for(let i=0;i<8500;i++){
    const u=rand(), v=rand(), a=tau*u;
    const scatter=.018+.19*pow(rand(),10);
    if(form===3) {
      const side=i%2===0 ? 1 : -1;
      if (v<.06) {
        if(v<.015) spray(.22*u*u*side,.21+.32*u,.41,.04);
        else spray(side*rand()*.039,.58*u-.33,.49,.02);
        continue;
      }
      const top=rand()<.58, f=sqrt((v-.06)/.94);
      const angle=(top ? 1.29-u*1.43 : -.13-u*1.26)+.09*sin(f*PI);
      const cell=u*(top ? 6 : 5);
      const scallop=abs(sin(cell*PI));
      const len=top ? .49+.59*sin(PI*u)+.26*exp(-((u-.37)**2)*33)
                    : .43+.42*sin(PI*u)+.32*exp(-((u-.74)**2)*230);
      const radius=(len+.06*scallop)*f;
      const x=cos(angle)*radius;
      const y=sin(angle)*radius;
      const eye=Math.hypot((cell%1-.5)*3.8,(f-.79)*8);
      const vein=pow(abs(cos(cell*PI)),10);
      const shine=.035+.46*vein+.92*pow(f,19)+.56*exp(-((eye-.8)**2)*18);
      spray((x+.031)*side,.88*y,shine,scatter*.7);
    } else if(form===0) {
      const x=(sin(a)+2*sin(2*a))*.31, y=(cos(a)-2*cos(2*a)+.5)*.31;
      const [px,py]=spin(x,y,.26);
      const z=cos(tau*v)*.68+sin(3*a)*.33;
      spray(px+.139*cos(tau*v),.86*py+.135*sin(4*a+tau*v),.31+.23*z,scatter);
    } else if(form===4) {
      if (v<.5) {
        const r=.61*sqrt(1-v*v*4);
        spray(r*cos(a),r*sin(a),.23+.23*pow(abs(cos(7*a+r*14)),8),scatter);
      } else {
        const r=.75+.70*(v-.5);
        const [x,y]=spin(r*cos(a),.265*r*sin(a),.41);
        if (sin(a)<0 || x*x+y*y>.43) spray(x,y,.42,scatter);
      }
    } else if(form===1) {
      const tier=i%3===0, petals=tier?6:8;
      const petal=floor(u*petals), r=sqrt(u*petals-petal);
      const width=.28*pow(sin(PI*r**1.25),.73);
      const angle=petal*tau/petals+r*.35+(tier?.57:0);
      const [x,y]=spin(.06+(tier?.62:1.02)*r,width*cos(tau*v),angle);
      spray(x,y*.9,.09+.61*pow(abs(cos(tau*v)),6),scatter*.6);
    } else if(form===2) {
      const r=pow(u,.87);
      const angle=-3.23*Math.log(r+.19)+floor(v*3)*tau/3;
      const [x,y]=spin(r*cos(angle),.66*r*sin(angle),.38);
      spray(x,y,.42,.07+.21*r+scatter);
    } else {
      const band=floor(v*3)-1, q=v*3-floor(v*3)-.5;
      const x=(u*2-1)*1.08;
      const y=.38*sin(3.62*x-.41*band)+.31*band+.14*x;
      const width=.13+.071*cos(x*5+band);
      spray(x,y+q*width,.16+.44*pow(abs(q*2),4),scatter*.53);
    }
  }
  return canvas;
}
