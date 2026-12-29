import { c, at, end, fade, box, oval, poly, line, text, star, spark, bolt, icon, gradient, glow, ink, white } from './paint.js'
import { clamp } from './world.js'

const navy = '#111545', ice = '#a5dfff'
export const blue='#45f5ff', red='#ff6c73', gold='#ffe451'
const styles = {
  gold:['#fff571','#ffda28','#ffab17','#e5690c','#fffcd3','#542011'],
  blue:['#74ffff','#2ee6ff','#19a3ff','#205add','#e3ffff','#101b54'],
  red:['#ffaf98','#ff6f76','#ff465b','#b82755','#fffbd1','#451537'],
  white:['#fff','#eaefff','#cad7ff','#748be2','#fff','#16214f']
}
export function panel(x,y,w,h,r=22){
  box(x,y+3,w,h,r,'#090c3788')
  box(x,y,w,h,r,gradient(y,y+h,'#2b3b8df8','#16164afa'),'#090e36',3)
  box(x+1.7,y+1.7,w-3.4,h-3.4,r-1,null,'#8fbaff9c',2.2)
  line([x+r,y+3,x+w*0.48,y+3],'#f6fcff80',2)
}
export function circle(ui,name,x,y,what,size=55){
  const hover=ui.hit(name,x-size/2,y-size/2,size,size)
  at(x,y,size/54*(hover?1.06:1))
  panel(-27,-27,54,54,27)
  icon(what,0,0,29)
  end()
}
export function best(x,y,n){
  panel(x,y,145,53,26)
  icon('cup',x+28,y+27,30)
  text('最佳',x+51,y+26,16,'#dcf4ff',800,'left')
  text(n+'F',x+107,y+28,n>99?16:22,gold,900,'center',gold,0.4)
}
function chevrons(x,y,col){
  for(let i=0;i<2;i++){
    at(x+i*12,y)
    if(i===0)fade(0.48)
    line([-5,-9,3,0,-5,9],col,5.4)
    end()
  }
}
// A two-level bevel and a dark perimeter keep controls readable against the skyline.
export function button(ui,name,x,y,w,h,style,zh,en,what){
  const hover = ui.hit(name,x-w/2,y-h/2,w,h+6)
  const [a,b,d,e,hi,fg]=styles[style]
  at(x,y+(hover?-3:0),hover?1.025:1)
  const l=-w/2, t=-h/2, r=h*0.34
  box(l-2,t+8,w+4,h+3,r+2,'#17124378')
  box(l,t+7,w,h,r,e,ink,5)
  box(l,t,w,h-1,r,gradient(t,-t,a,b,d),ink,4.5)
  box(l+3,t+3,w-6,h-9,r-2,null,hi,2.6)
  box(l+10,t+6,w-20,h*0.39,r-5,'#ffffff1f')
  line([l+r,t+4,l+w*0.53,t+4],white,2.6)
  oval(l+17,t+13,5,2.4,hi)
  // Tapered speed accents and pictogram.
  at(l+w*0.165,0,h/82,-0.075)
  icon(what,0,1,what==='duel'?44:39,fg)
  end()
  at(3,-1,1)
  c.transform(1,0,-0.085,1,0,0)
  const sz=Math.min(w*0.101,h*0.43)
  text(zh,0,-h*0.089,sz,hi,900,'center',hi,2.1,1.8)
  text(zh,0,-h*0.118,sz,fg,900,'center',fg,1.5,1.8)
  text(en,0,h*0.268,Math.min(13,h*0.17),fg,900,'center',fg,0.23,2)
  end()
  chevrons(w*0.325,-1,fg)
  spark(w*0.426,-h*0.415,7,hi)
  end()
}

export function titleUI(ui,cx,ly,lw,by,bw,bh,step){
  const {images,t} = ui
  // The English line stays level even when the hand-lettered title bobs.
  at(cx,ly+Math.sin(t*2.5)*3)
  const h=lw*0.4
  if(images.title.naturalWidth){
    c.drawImage(images.title,-lw/2,-h/2,lw,h)
  }else text('天际叠叠乐',0,0,lw/6,white,900,'center',ink,8)
  const y=h*0.5+lw*0.032
  at(0,y,lw/458)
  poly([-159,-12,161,-12,152,13,-151,13],'#111648')
  for(const d of [-1,1]){
    for(let i=0;i<3;i++){
      const x=d*(122+i*10)
      poly([x,-6,x+d*6,-6,x+d*3,6,x-d*3,6],i===0?gold:'#fff')
    }
  }
  text('SKY-STACK RAGE DUEL',0,1,15.5,'#fff',900,'center','#101848',4,1.7)
  end()
  end()
  button(ui,'solo',cx,by,bw,bh,'gold','单人挑战','SOLO CHALLENGE','play')
  button(ui,'duel',cx,by+step,bw,bh,'blue','双人对战','2P FRIEND DUEL','duel')
}
export function meter(x,y,w,r,t) {
  at(x,y,w/456)
  panel(-228,-33,456,66,27)
  const heat=Math.round(r.rage)
  icon('rage',-196,0,36+Math.sin(11*t)*heat*0.035)
  text('怒气',-168,-12,16,white,900,'left',white,0.3)
  text('RAGE',-124,-10,12,'#ff98a3',900,'left',null,0,1)
  text(heat+'%',33,-10,18,heat>=75?'#ff8897':white,900,'right')
  box(-168,3,204,17,8,'#090d32','#5d66a5',1.5)
  for(let i=0;i<12;i++){
    const lit=clamp(heat*0.12-i)
    box(-165+i*16.6,6,15,11,3,'#363566')
    if(lit>0)box(-165+i*16.6,6,15*lit,11,3,gradient(5,16,'#ffe597',i<6?'#ff8934':'#ff465c','#e92958'))
  }
  line([63,-19,63,19],'#656999',2)
  bolt(91,0,17,gold,'#fc8d14',0.11)
  text(r.summary?'最高':'连击',111,-11,16,white,900,'left')
  text('COMBO',111,10,11.5,ice,900,'left',null,0,0.5)
  text('×'+r.combo,184,2,r.combo<10?30:24,r.combo?gold:white,900,'center',r.combo?gold:white,0.9)
  end()
}
function player(id,x,y,on,n,t){
  at(x,y,on?1:0.95)
  const color=id===0?blue:red
  const face=id===0?'#0a81c7':'#c62c56'
  box(-79,-33,158,70,20,ink,ink,4)
  box(-79,-35,158,67,20,gradient(-35,34,on?color:'#475090',on?face:'#28255d'),ink,3.5)
  box(-76,-32,152,61,18,null,on?'#fffed2':color,on?3:2)
  if(on){
    poly([-10,29,10,29,0,43+Math.sin(t*7)*2],gold,ink,3)
    star(-71,-28,12,gold,ink,2)
  }
  text(id+1+'P',-37,-1,33,white,900,'center',ink,4)
  line([0,-16,0,14],'#17114465',2)
  text(n+' 层',34,-3,18,white,900,'center',ink,3)
  end()
}
export function subtitle(str,x,y,size,col=white){
  text(str,x,y+3,size,ink,900,'center',ink,5)
  text(str,x,y,size,col,900,'center',ink,4)
}
export function hud(ui){
  const {w,h,t,round:r,top,bottom,left,right,wide}=ui
  const inset=wide?38:22
  const l=left+inset, g=w-right-inset, b=h-bottom
  const y=top+24
  const playing=r.active
  const spread=w>1250
  if(playing)ui.hit('drop',0,0,w,h)
  if(!r.duel){
    at(l,y)
    const fx=Math.max(92,43+String(r.n).length*27)
    const sw=fx+Math.max(102,25+String(r.score).length*14)
    panel(0,0,sw,70,22)
    text(r.n,fx*0.36,37,r.n<100?43:34,gold,900,'center',ink,4)
    text('层',fx-20,41,19,white,900,'center',ink,2)
    line([fx,13,fx,56],'#8494cf',1.5)
    star((fx+sw)*0.5-20,20,9,gold,'#ed8c19',1.5)
    text('得分',(fx+sw)*0.5+10,19,15,ice,800)
    text(r.score,(fx+sw)*0.5,48,24,white)
    end()
  }else{
    player(0,l+79,y+33,r.player===0,r.turns[0],t)
    player(1,g-79,y+33,r.player===1,r.turns[1],t)
    at(w/2,y+25,1,-0.09)
    c.transform(1,0,-0.13,1,0,0)
    subtitle('VS',0,0,40,gold)
    end()
    if(playing){
      const col=r.player===0?blue:'#ff8491'
      at(spread?g-302:w/2,b-(spread?60:144))
      const key=r.player?'L':'A'
      const width=wide?276:256
      box(-width/2,-28,width,58,24,ink,ink,4)
      box(-width/2,-30,width,56,22,gradient(-30,28,'#fff',col,col),ink,3)
      box(-width/2+4,-26,width-8,48,20,null,'#fffc',2)
      icon('hand',-96,-3,27,ink)
      text((r.player+1)+'P 回合',-16,-5,24,ink,900,'center',ink,0.6)
      box(54,-20,55,34,11,ink)
      text(wide?key:'放下',81,-3,wide?21:16,white)
      end()
    }
  }
  if(playing){
    circle(ui,'sound',r.duel&&!spread?l+28:g-94,r.duel?b-(spread?60:148):y+26,ui.muted?'mute':'sound')
    circle(ui,'pause',g-27,r.duel?b-(spread?60:148):y+26,'pause')
  }
  if(spread && playing && !r.duel){
    panel(g-242,b-93,242,64,24)
    box(g-229,b-81,110,40,12,white)
    text('SPACE',g-174,b-60,22,ink)
    text('放下',g-67,b-63,25,white)
  }
  meter(spread?l+228:w/2,b-61,Math.min(456,w-54),r,t)
}
