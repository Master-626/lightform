import {abs,sin,cos,min,clamp,mix,grad,halo,oval,line,poly,path,box} from './paint.js'

export function traveler(c,a,t){
  let speed=min(1,abs(a.vx)/295),f=a.step,air=!a.ground
  const rise=air?clamp(-a.vy/490):0,fall=air?clamp(a.vy/510):0
  let sway=air?1+fall*3:sin(t*3)*1.5-speed*abs(sin(f))*5
  c.save()
  c.translate(a.x,a.y)
  c.scale(1.16*a.dir*(1+a.squash),1.16*(1-a.squash))
  let dark='#130f24',gold='#faba57',robe='#273346'
  if(!air){
    halo(c,-16,.2,53,6,'#090e21',.9)
    oval(c,-7,0,24,3,'#0b101abe')
    halo(c,32,-1,49,11,'#ffa91a',.54+.06*sin(t*5),'screen')
  }
  c.lineJoin=c.lineCap='round'
  for(let i of [-1,1]){
    // The leading knee tucks on ascent, the trailing boot lifts at the
    // apex, then the leading leg reaches out before the impact squash.
    let u=i*(7+speed*13*sin(f)),v=min(0,-cos(f)*speed*i*15)
    if(air){
      u=i===1?18+2*rise-4*fall:-23-5*rise+12*fall
      v=i===1?-3-10*rise+3*fall:-11+7*rise+7*fall
    }
    const kneeX=u*.55+4+(i===1?rise*6:fall*4),kneeY=mix(-29,v-4,.58)
    const toe=v-3+(i<0?rise*3:-fall*2)
    line(c,[i*4,-30,kneeX,kneeY,u,v-4,u+5,toe],dark,7.5)
    line(c,[u-2,v-9,u+3,v-10],gold,1.55)
    line(c,[u-2,v-6,u+3,v-7],'#a24228',1.5)
    line(c,[u-.8,v-1,u+6,toe+2,u+8,toe+.3],'#b8703e',1)
  }
  c.translate(0,sway)
  c.rotate(speed*.12-rise*.09+fall*.065)
  for(let n of [1,0]){
    let ribbon=[],bottom=[],hem=[]
    for(let i=0;i<=25;i++){
      let d=i/25,x=-d*(n?77:115)*(1+speed*.24)
      let y=-50+(sin(t*4.3-8*d+n)*10-14+sin(d*2.8+t*2)*7+n*17)*d+sin(d*5+t*3)*5
      y+=(rise*24-fall*29)*d*d
      let w=(n?4.3:7.4)*(1-d*.44)*(.91+.11*cos(9*d+t*3))*(i===25?0:1)
      ribbon.push(x,y-w);bottom.unshift(x,y+w)
      hem.push(x,y+w*.61)
    }
    const silk=grad(c,0,0,-112-speed*25,0,'#8f0f23','#ff3520','#d41122','#a50b25','#ff5222')
    poly(c,[...ribbon,...bottom],n?'#bd1621':silk)
    line(c,ribbon,n?'#f74a1e':'#ffae68',1.1)
    if(!n){
      line(c,bottom.slice(8,40),'#650e33a8',1.35)
      line(c,hem,'#ffac50a1',.8)
      for(let i of [38,42]){
        const x=ribbon[i],y=(ribbon[i+1]+hem[i+1])*.5
        poly(c,[x-3,y,x,y-2,x+3,y,x,y+1.7],'#ffcf6f')
      }
    }
  }
  path(c,'M-8 -53 Q-9 -39 -28 -21 L-17 -24 -21 -16 Q0 -9 18 -19 L11 -50Z',dark)
  path(c,'M-8 -50 Q-14 -31 -28 -21 Q-13 -28 3 -19L10 -46Z',grad(c,0,-48,0,-18,dark,robe,'#473658'))
  path(c,'M-17 -20 Q2 -12 17 -21 M8 -42 L11 -26',null,gold,1.5)
  path(c,'M-6 -48 L-5 -28 -21 -21 Q-12 -32 -6 -48','#545069')
  path(c,'M-1 -42 L4 -24 -1 -17 L10 -21 6 -39Z','#101322')
  path(c,'M7 -42L15 -30 18 -19L12 -22Z','#af472b')
  path(c,'M-9 -44Q-16 -30 -24 -24 M-7 -42L1 -35 8 -43 M1 -35L5 -23',null,'#8d91ab',1)
  path(c,'M-9 -36L-3 -35 -5 -27 -12 -29Z',dark)
  path(c,'M-7 -34L-6 -31 -9 -29 -10 -32Z',gold)
  line(c,[-16,-23,-5,-21,-2,-20],'#d24f30',1.35)
  line(c,[5,-44,13,-35,25,-38],dark,7)
  line(c,[7,-46,15,-38,24,-40],'#b25e35',1.4)
  line(c,[17,-37,19,-34],gold,2)
  c.save()
  c.translate(23,-38)
  c.rotate(.09*sin(t*3.3)+speed*.10*sin(f)-rise*.32+fall*.26)
  c.translate(-23,38)
  line(c,[22,-37,35,-43,35,-29],dark,2)
  halo(c,35,-24,42,41,'#ff8c1d',.93+.07*sin(6*t),'screen')
  halo(c,35,-23,18,18,'#ff9233',.88,'screen')
  oval(c,35,-24,6.5,8.5,grad(c,35,-32,35,-15,'#ea5411','#fff595','#fffef1','#fd9524'))
  for(let j of [-28,-25,-22,-19])box(c,29.6,j,10.8,.73,'#e88e2d8f')
  path(c,'M31 -31 Q27 -24 31 -17 M39 -31 Q43 -24 39 -17',null,'#992718',1)
  line(c,[35,-16,35,-10,33,-7],'#c43218',1.6)
  box(c,30,-33,10,3,dark);box(c,31,-18,8,2,dark)
  c.restore()
  c.rotate(sin(1.8*t)*.04+.046*fall-.05*rise)
  path(c,'M-13 -51 Q-21 -58 -15 -71 L-21 -91 Q-6 -87 -2 -79 L10 -78 L22 -90 L18 -69 L21 -61 L9 -48Z',dark,dark,2)
  path(c,'M-13 -55 Q-16 -60 -11 -73 L-19 -91 Q-5 -84 -1 -77 Q5 -79 12 -76 L22 -89 L18 -69 L21 -62 L10 -49Z',grad(c,-16,-57,11,-78,'#bc8e75','#fff5cf','#ffffff'))
  path(c,'M-15 -86 L-9 -74 -5 -78Z M15 -76L20 -84 17 -72ZM10 -75L13 -69 11 -65 8 -70ZM-7 -61 Q-4 -56 4 -56L-6 -59Z M-8 -65L-1 -61 -6 -61Z','#db2b22')
  path(c,'M-3 -69 Q7 -68 8 -62Q1 -62 -3 -69 M20 -68 L16 -62 19 -63ZM10 -56L16 -56 14 -53Z',dark)
  path(c,'M-18 -90L-4 -80M13 -76L21 -87 18 -70 21 -62 15 -56',null,'#fff9c9',1.1)
  path(c,'M-12 -61L-6 -57 -12 -58Z M5 -73L6 -71 7 -74Z','#d66b35')
  path(c,'M-14 -56Q-8 -51 14 -52L11 -45Q-2 -42 -18 -48Z','#fa321e','#8b161c',1)
  path(c,'M-14 -55Q0 -48 13 -51',null,'#ffb15b',1.4)
  oval(c,3,-46,4,4,dark)
  oval(c,3,-46,3.4,3.4,grad(c,3,-49,3,-43,'#fff18a',gold,'#bf4721'))
  path(c,'M3 -48L4.2 -46 3 -44 1.8 -46Z','#8e3327')
  c.restore()
}
