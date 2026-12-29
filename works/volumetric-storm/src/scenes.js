// Linear-light palettes. Field height is measured on a plane one unit ahead.
export const scenes=[
  {name:'Twilight Supercell',yaw:.014,lens:1.21,horizon:.245,position:[0,0,0],offset:2,period:4.8,
    sun:[1.87,.497,.112],solar:[.458,.092,1],dusk:[.125,.203,.288],zenith:[.018,.058,.111],fill:[.089,.169,.279],
    arc:[.33,.62,1.35],weather:[1,.14,1,1]},
  {name:'Eye of the Squall',yaw:-.224,lens:.764,horizon:.234,position:[.38,0,1.4],offset:23,period:3.67,
    sun:[.204,.311,.304],solar:[.67,.12,1],dusk:[.107,.26,.304],zenith:[.011,.055,.074],fill:[.062,.139,.174],
    arc:[.406,.803,1.41],weather:[2.16,.098,.89,.58]},
  {name:'Midnight Lightning',yaw:.166,lens:.972,horizon:.285,position:[-.41,0,.42],offset:43.6,period:4.12,
    sun:[.11,.172,.417],solar:[.686,.348,1],dusk:[.038,.057,.168],zenith:[.004,.012,.049],fill:[.027,.038,.103],
    arc:[.63,.62,1.91],weather:[.84,.198,.91,0]},
  {name:'After-Storm Break',yaw:.258,lens:.825,horizon:.321,position:[-1.12,0,-.8],offset:71,period:0,
    sun:[2.45,.726,.152],solar:[.245,.129,1],dusk:[.342,.21,.218],zenith:[.007,.083,.173],fill:[.198,.24,.326],
    arc:[.33,.62,1.35],weather:[.081,.44,1.67,1.25]}
];

// World positions and channel seeds. The same paths serve the leader and return stroke.
const events=[
  [-2.21,8.93,5, -.05,3.57,9.76],
  [.33,9.72,12, -1.76,3.26,9.84],
  [-3.85,9.2,26, -4.13,4.21,8.63],
  [1.47,9.42,22, .6,3.79,9.18],
  [-.9,8.9,46, -3.86,3.56,9.1],
  [-2.86,10.1,38, -.39,4.07,8.77],
];
function tail(t,rise,decay){
  return t<0 ? Math.exp(t/rise) : Math.exp(-t/decay);
}
export function lightningAt(scene,seconds,manual){
  const period=scene.period||7;
  const shift=[0,1,3,0][scenes.indexOf(scene)];
  const elapsed=seconds+(scene.period? .015 : 3);
  const cycle=Math.floor((elapsed+.49)/period);
  const age=manual ? seconds-manual.time : elapsed-cycle*period;
  const active=scene.period>0||manual;
  const i=manual ? manual.index : cycle+shift;
  const [x,z,seed,sx,sy,sz]=events[i%events.length];
  // The leader flashes, briefly dims, then the hotter channel lights up again.
  const strike=active ? Math.min(1.22,
    .91*tail(age,.031,.153)+.912*tail(age-.253,.024,.28)+
    (i%2 ? .43 : .2)*tail(age-.609,.019,.215)) : 0;
  const sheet=active ? .68*tail(age+.07,.101,.31)+.33*tail(age-.24,.063,.29)
    +.145*tail(age-.58,.12,.38)+.96*tail(age-period*.6,.082,.281)+.51*tail(age-period*.67,.081,.34) : 0;
  const spread=age>1.2 ? Math.min(1,age-1.2) : 0;
  const second=scene===scenes[2] && seed===22;
  const secondary=[second?-2.53:0,z,second?strike*(.1+.48*tail(age-.224,.055,.092)):0];
  return {seed,secondary,discharge:[x,z,strike,sheet],sheet:[sx+spread*1.86,sy+spread*.67,sz]};
}
