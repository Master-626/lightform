import { c, at, end, fade, box, oval, poly, line, text, star, spark, bolt, icon, gradient, glow, ink, white } from './paint.js'
import { clamp, H } from './world.js'
import { block, crane, shade, hanging, pad, kitten } from './tower.js'
import { best, circle, titleUI, blue, red, gold, panel, hud, subtitle, button, meter } from './ui.js'

function mote(i){const a=Math.sin(i*173+4023)*38204;return a-Math.floor(a)}

export function sky({w,h,t,images,round}){
  const climb=round?Math.min(1,(round.n-round.scroll/H)*0.035):0
  const ys=climb*h*0.21
  c.fillStyle=gradient(0,h,'#10106d','#355aef','#edabff','#fc9c82','#2b4583')
  c.fillRect(0,0,w,h)
  if(images.sky.naturalWidth){
    const sw=Math.max(w*1.015,h*0.67)
    c.drawImage(images.sky,(w-sw)/2+Math.sin(t*0.08)*w*0.006,0,sw,h*1.02+ys)
    if(ys) {
      c.fillStyle=gradient(0,ys+40,'#0b0c57','#11156f','#13129400')
      c.save(); c.globalAlpha=climb; c.fillRect(0,0,w,ys+40); c.restore()
    }
  }
  for(let i=0;i<75;i++){
    const x=mote(i)*w, y=mote(i+89)*h*0.65+ys*0.66
    const k=0.5+Math.sin(t*(1+mote(i+49))+i)*0.47
    at(x,y)
    fade(k)
    if(i%7===0){
      glow(0,0,16,'#ffe7d099')
      spark(0,0,4+5*k,i%2?white:'#ffffcf',0.18)
    } else oval(0,0,1.65,1.65,'#ffffffc9')
    end()
  }
  for(let i=0;i<5;i++){
    const time=(t*0.16+0.22*i)%1
    const x=w*(mote(i)+0.25)-time*w*0.65
    const y=h*(0.05+mote(i+2)*0.35+time*0.24)
    at(x,y,0.55+mote(i+3),-0.39)
    fade(Math.sin(time*Math.PI)**2*0.75)
    const g=c.createLinearGradient(0,0,130,0)
    g.addColorStop(0,'#fffce7')
    g.addColorStop(1,'#ffe2e500')
    poly([0,-1.3,130,0,0,1.3],g)
    glow(0,0,15,'#ffdaa3')
    spark(0,0,4)
    end()
  }
  c.fillStyle=gradient(h*0.74,h,'#10144900','#47228561','#172377b8')
  c.fillRect(0,h*0.74,w,h*0.26)
}
function ribbons(w,h,t){
  for(let i=0;i<30;i++){
    const x=(mote(i)*w+Math.sin(i+t*2)*14), y=(mote(i+23)*h+t*(24+20*mote(i)))%h
    if((x>0.32*w && x<0.68*w) || y<h*0.24)continue
    at(x,y,0.55+mote(i+18)*0.9,t*1.7+i)
    c.scale(0.28+Math.abs(Math.sin(t*3+i))*0.8,1)
    box(-3,-6,6,12,1,['#ff698d','#a9ffff','#ffdb42',white][i%4])
    end()
  }
}
function mist(w,h,y,t){
  // Close clouds curl in front of the base of the tower.
  const g=gradient(y-8,h,'#ffcdcd00','#d596efb8','#555ecfc9','#252c8e')
  c.fillStyle=g
  c.fillRect(0,y-8,w,h-y+8)
  for(let i=0;i<3;i++){
    const py=y+90+i*65
    const tone=gradient(py-65,py+70,...[
      ['#ffdbca','#eeafe9','#978ce6','#5954c5'],
      ['#e9bbfe','#a388ea','#6364d7','#4040a4'],
      ['#b086ed','#8c6fe3','#4c53b4','#26277a']
    ][i])
    c.beginPath()
    for(let j=-2;j<w/45+2;j++){
      const x=j*45+Math.sin(t*0.55+i*2)*15
      const cy=py+Math.sin(x/w*Math.PI)*35+Math.sin(t*0.8+j)*4
      const r=38+mote(j+i*19)*39
      c.moveTo(x+r,cy)
      c.arc(x,cy,r,0,Math.PI*2)
    }
    c.rect(0,py+12,w,Math.max(h-py-12,0))
    c.fillStyle=tone
    c.fill()
  }
  for(let i=0;i<16;i++){
    const x=w*mote(i+35), z=y+(h-y)*mote(i+11)
    spark(x,z,4+3*Math.cos(i+t*3),'#ffeebddd')
  }
}
function hero(x,y,k,t,images,wide){
  at(x,y,k)
  const u=Math.sin(2.1*t), v=Math.cos(t*1.6)
  const offset=wide?46:34
  const stack=[
    ['loft',-9,0.038],
    ['arcade',12,-0.024],
    ['ramen',-12,0.045],
    ['cargo',6,-0.022],
    ['loft',-7,0.018],
    ['cafe',2,0]
  ]
  for(let i=stack.length-1;i>=0;i--){
    const [s,bx,ba]=stack[i]
    const tx=bx+v*Math.max(0,6-i*1.7), ty=H*(i+1)+offset
    block(s,tx,ty,ba+v*0.018)
    if(i>0)shade(tx-1,ty-H,stack[i-1][1]-bx,ba+v*0.018)
  }
  const sx=14+u*34, sy=-10-6*u*u, a=0.075*u+0.045
  crane(sx,sy,a,t)
  hanging('cafe',sx,sy,a,t,images.kitten,1.12)
  for(const [px,py,r] of [[-146,-85,12],[143,-143,14],[-131,65,9],[138,39,8],[-127,-175,7]]){
    const op=0.8+Math.cos(t*4+px)*0.18
    glow(px,py,26*op,'#fffcb4bb')
    spark(px,py,r*op,'#ffffbc',0.12)
  }
  end()
}
export function title(ui){
  const {w,h,t,images,wide,top,bottom,left,right}=ui
  const safe = h-top-bottom
  ribbons(w,h,t)
  if(wide){
    const k=Math.min(1.53,safe/568,w/885)
    const cx=w*0.276+left*0.5, logo=Math.min(w*0.429,safe*0.81)
    hero(w*0.73,h*0.50,k,t,images,true)
    const bh=Math.min(88,0.105*safe,w*0.082)
    const bw=Math.min(w*0.35,bh*4.85)
    titleUI(ui,cx,top+safe*0.34,logo,top+safe*0.666,bw,bh,bh*1.36)
  }else {
    const k=Math.min(safe/921,w/403)
    const ly=top+safe*0.163
    const logo=Math.min(w*0.888,safe*0.50)
    hero(w/2,top+safe*0.57,k,t,images,false)
    mist(w,h,top+safe*0.793,t)
    const bh=Math.min(91,safe*0.084)
    titleUI(ui,w/2,ly,logo,top+safe*0.812,Math.min(w*0.702,bh*4.7),bh,bh*1.33)
  }
  const pad = wide ? 33 : 22
  best(left+pad,top+22,ui.best)
  circle(ui,'help',w-right-pad-94,top+48,'help')
  circle(ui,'sound',w-right-pad-27,top+48,ui.muted?'mute':'sound')
}


function wind(w,h,t,r){
  if(!(r.wind||r.warning) || !r.active || r.state==='settle')return
  const dir=r.windDir
  const reveal=clamp(Math.abs(r.wind)/110)
  at(w/2,0)
  c.scale(dir,1)
  fade(reveal)
  for(let i=0;i<24;i++){
    const len=22+mote(i)*125
    const x=((mote(i)+t*(0.64+mote(i+47)*0.45))%1)*(w+len)-w/2
    const y=h*(0.13+mote(25+i)*0.67)
    line([x-len,y+5,x,y],'#ecffff99',1.2+mote(i+3)*2.3)
    if(i%4===1)line([x-45,y+10,x+33,y+6],'#ffebcbaa',2)
  }
  end()
  const x=dir>0?83:w-83
  at(x,h*0.47,1+Math.sin(t*11)*0.025)
  panel(-68,-31,136,62,19)
  at(-41,-3,dir*1)
  icon('wind',0,0,30,white)
  end()
  text(r.warning?'阵风预警':'强阵风',19,-10,17,gold)
  text((dir===1?'WIND  →':'←  WIND'),17,12,13,white)
  end()
}
function guide(piece,r){
  const x=piece.x, y=piece.y+6
  at(x,y)
  c.fillStyle=gradient(0,-y,'#fffcd000','#fffcd067')
  c.fillRect(-15,0,30,-y)
  c.setLineDash([6,10])
  c.lineDashOffset=-r.time*35
  line([0,0,0,-y-18],'#fffbfcdd',3)
  c.setLineDash([])
  const top=-y-49+Math.sin(r.time*5)*4
  for(const i of [0,14]){
    line([-14,top+i,0,top+i+9,14,top+i],ink,9)
    line([-14,top+i,0,top+i+9,14,top+i],i?gold:white,5)
  }
  end()
  const align=Math.abs(x-r.target)<16
  if(Math.abs(x-r.target)<86)oval(x,-6,13,4,align?'#ffef40':'#fff9',ink,1.5)
  if(align)glow(x,-5,45,'#fff833bb')
}
function emit(r){
  for(const p of r.effects){
    const u=p.age/p.life
    at(p.x,p.y,1,p.angle+u*6)
    fade(clamp((1-u)*2))
    const s=p.size*(1-u*0.4)
    switch(p.kind){
      case 'gold':
        if(p.id%4===0){
          star(0,0,s*1.5,'#fff33e','#ff871c',1.6)
          spark(-s*0.4,-s*0.4,s*0.6)
        } else if(p.id%3===0) spark(0,0,s*1.55,'#fffcc3')
        else box(-s/2,-s/2,s*0.8,s*1.65,1.6,p.id%2?'#ffc12c':'#fff564')
        break
      case 'shard':
        poly([-s,0,s/2,-s,s,s,-s*0.6,s*1.4],['#fccb6e','#6f94d7','#f76564','#ccf9ff'][p.id%4],ink,1.6)
        break
      case 'pink':oval(0,0,s,s,'#ff88cf',white,1);break
      default:oval(0,0,s,s,'#fff9e9bd')
    }
    end()
  }
}
function impact(r,wide){
  const p=r.popup
  if(!p)return
  const t=p.age
  const f=clamp(((wide?0.50:0.745)-t)*(wide?9:6.8))
  const scale=0.7+0.3*clamp(t*12)+Math.sin(clamp(t*4.3)*Math.PI)*0.145
  at(clamp(p.x,-55,55),-94-64*t+r.scroll*0.26,scale,-0.09)
  fade(f)
  if(p.perfect){
    glow(0,0,237,'#ffdc33d6')
    for(let i=0;i<18;i++){
      at(0,0,1,i*Math.PI/9+t*0.35)
      fade(0.5)
      const l=(138+42*mote(i))*clamp(0.3+t*5)
      poly([0,0,-8,-l,9,-l],gradient(-l,0,'#fffac600','#ffff92'))
      end()
    }
    c.transform(1,0,-0.13,1,0,0)
    text('PERFECT!',0,5,61,'#d84b1a',900,'center',ink,13)
    text('PERFECT!',0,4,61,'#ff6514',900,'center','#ed5a14',4.8)
    text('PERFECT!',0,-1,61,gradient(-30,20,'#fff','#ffff5d','#ffb115'),900,'center',ink,3)
    text('PERFECT!',0,-1,61,gradient(-30,20,'#fff','#ffff76','#ffba0e'),900,'center','#fff898',1.2)
    for(const d of [-1,1])spark(d*160,-21*d,16,'#fffbd2')
    box(-96,33,192,40,16,gradient(33,73,'#ff6c51','#ed1a4f'),ink,4)
    text('连击 ×'+r.combo+'    +'+p.points,0,52,22,white,900,'center',ink,1)
    spark(-128,21,9)
  } else {
    subtitle(p.close?'好险！':'+'+p.points,0,0,43,p.close?'#ffef85':white)
  }
  end()
}
function cue(x,y,ui){
  at(x,y+Math.sin(ui.t*4)*4)
  const r=ui.round
  const txt=r.duel?'轮流放下，倒塔就输':ui.wide?'按空格或点击放下':'点击屏幕放下'
  const sub=r.duel?'TAKE TURNS · LAST STANDING':ui.wide?'SPACE OR CLICK TO DROP':'TAP TO DROP'
  const w=r.duel?297:ui.wide?294:237
  panel(-w/2,-35,w,72,22)
  at(-w/2+35,-1,1,-0.13)
  icon('hand',0,4+Math.sin(ui.t*7)*3,29,gold)
  for(let i=-1;i<=1;i++){
    line([-5+i*8,-15,-5+i*12,-22],gold,2.8)
  }
  end()
  text(txt,19,-10,22,white,900,'center',white,0.3)
  text(sub,19,15,12.3,'#a7e8ff',900,'center',null,0,1)
  end()
}
function rig(ui,r,t,gap){
  const p=r.piece ? {...r.piece,y:r.piece.y*gap/305} : null
  if(r.state==='swing'){
    const intro=r.n===0?0:1-clamp(r.stage/0.13)
    if(intro<0.2)guide(p,r)
    const lift=42*intro*intro
    at(0,-lift)
    fade(1-intro*0.85)
    crane(p.x,p.y,p.angle,t)
    hanging(p.type,p.x,p.y,p.angle,t,imagesFor(r,ui),1)
    end()
    if(!r.n)cue(0, -gap*0.56,ui)
  }else if(r.state==='drop'||r.state==='slide'){
    const k=clamp(r.stage*3.3)
    if(r.state==='drop'&&!p.bounced && k<1){
      at(0,0)
      fade(1-k)
      crane(p.x,-gap,p.angle,t,false,k*150)
      end()
    }
    const y=p.y,x=p.x+(r.state==='slide'?r.drift(r.n):0)
    const z=r.state==='slide'?clamp(1-r.stage/0.09):p.bounced?0.7:1
    if(r.state==='drop'&& p.vy>300){
      for(let i=0;i<6;i++){
        const a=(i%2?-1:1)*(101+mote(i)*24)
        line([x+a,y-67,x+a,y-97-mote(i)*71],'#fff9',2.7)
      }
    }
    hanging(p.type,x,y,p.angle,t,imagesFor(r,ui),z,1,p.squash)
  }
}
function imagesFor(r,ui){
  return (r.rage>75 || (r.state==='drop'&&Math.abs(r.piece.x-r.target)>92)) ? ui.images.meltdown : ui.images.kitten
}
function tower(r,t){
  const count=r.n
  const lit=r.popup?.perfect?clamp(1-r.popup.age/0.77):0
  if(count<9){
    at(0,count*H)
    pad(t)
    end()
  }
  for(let i=Math.max(0,count-10);i<count;i++){
    const b = r.stack[i]
    const k = (i+1)/count
    const x=b.x+r.drift(i)
    const angle=r.sway*0.0027*k+0.003*k*Math.sin(t*4)
    const y=(count-i)*H+angle*(x-r.top.x)
    block(b.type,x,y,angle,1,0,lit)
    if(i<count-1)shade(x-1,y-H,r.stack[i+1].x+r.drift(i+1)-x,angle)
  }
  if(r.piece){
    const dx=r.piece.x-r.target
    const s=1-clamp(-r.piece.y/360)
    if(Math.abs(dx)<184){
      at(r.target,0)
      fade(0.22+s*0.6)
      const x=clamp(dx,-92,92)*0.5
      oval(x,-6,Math.min(85,98-Math.abs(dx)*0.5),5,'#19153a')
      end()
    }
  }
}
export function play(ui){
  const {round:r,w,h,top,bottom,wide}=ui
  const t=r.time
  const k=wide?Math.min(1.13,(h-top-bottom)/726):Math.min(1.07,w/528,(h-top-bottom)/937)
  const built=clamp((r.n-r.scroll/H)/3)
  const ground=top+(h-top-bottom)*(wide?0.655-built*0.045:0.655-built*0.063)
  const gap=(ground-top)/k-(wide?(r.duel?327:292):340)
  const shake=r.shake**2*10
  if(!r.popup || r.popup.age>0.72)wind(w,h,t,r)
  at(w*0.5+Math.sin(t*97)*shake,ground+Math.sin(t*141)*shake,k)
  if(r.state==='crash'){
    const zoom=1+0.075*Math.sin(Math.PI*clamp(r.stage/1.72))
    c.scale(zoom,zoom)
    c.rotate(-0.04*r.dir*Math.sin(r.stage*2))
  }
  c.translate(0,-r.scroll)
  if(r.active){
    tower(r,t)
    rig(ui,r,t,gap)
    emit(r)
    impact(r,wide)
  }else{
    if(r.n<8 && r.state==='crash'){
      at(0,r.n*H+Math.max(0,r.stage-0.65)**2*450)
      pad(t)
      end()
    }
    for(const b of r.falling)block(b.type,b.x,b.y,b.angle)
    emit(r)
    if(r.state==='crash'){
      at(r.dir*-30,-174,clamp(r.stage*5),0.07*r.dir)
      kitten(ui.images.meltdown,0,9,165+Math.sin(r.stage*35)*3)
      subtitle(r.player && r.duel?'2P 手抖了！':r.duel?'1P 手抖了！':'完！蛋！了！',0,38,45,gold)
      end()
    }
  }
  end()
  if(r.state==='crash'){
    c.fillStyle=gradient(0,h,'#f00e5066','#ff000000','#fe274444')
    c.fillRect(0,0,w,h)
  }
  if(r.state!=='end')hud(ui)
}


function plaque(x,y,width,height){
  box(x-3,y,width+6,height+7,39,'#090f39b3')
  box(x,y,width,height,36,gradient(y,y+height,'#3f5ccb','#28266b','#141443'),ink,5)
  box(x+4,y+4,width-8,height-8,32,null,'#86ccff',3)
  box(x+9,y+9,width-18,height-18,29,null,'#6673d0',1.5)
  box(x+35,y+4,83,3,2,'#d8fbff')
}
function heading(cx,y,zh,en,sz){
  subtitle(zh,cx,y,sz,gold)
  text(en,cx,y+sz*0.74+10,15,'#d3eaff',900,'center',null,0,1.8)
}
function row(x,y,w,title,value,col){
  text(title,x+16,y,18,'#cedeff',800,'left')
  text(value,x+w-15,y+1,23,col,900,'right')
}
function smallButton(ui,name,x,y,w,what,caption){
  const hover=ui.hit(name,x-w/2,y-27,w,54)
  at(x,y,hover?1.055:1)
  panel(-w/2,-27,w,54,19)
  icon(what,-w*0.31,0,25)
  text(caption,w*0.103,-1,18,white)
  end()
}
export function overlay(ui){
  const {w,h,top,bottom,t,round:r,modal}=ui
  const x=w*0.5, y=top+(h-top-bottom)*0.5
  c.fillStyle='#070833ac'
  c.fillRect(0,0,w,h)
  if(modal==='help'){
    plaque(x-242,y-298,484,596)
    heading(x,y-231,'怎么玩','HOW TO PLAY',43)
    const steps=[
      ['hand', '点击屏幕或按空格，松开吊钩','Tap or press Space to release.'],
      ['cup', '对准中心，连续完美落点加倍得分','Aim for the middle to build a combo.'],
      ['wind', '留意阵风！冰块会滑，果冻会弹','Watch the wind, ice slides and jelly bounces.'],
      ['duel', '轮流落块，谁弄倒塔谁输','Alternate taps or A / L. Topple the tower, lose.']
    ]
    steps.forEach(([what,zh,en],i)=>{
      const cy=y-112+i*86
      icon(what,x-189,cy,33,[gold,white,blue,'#ff8b9d'][i])
      text(zh,x-150,cy-13,19,white,800,'left')
      text(en,x-150,cy+14,15.4,'#cbeaff',600,'left')
    })
    button(ui,'close',x,y+219,335,71,'gold','知道啦','GOT IT','play')
  }else if(modal==='pause'){
    plaque(x-221,y-167,442,387)
    kitten(ui.images.kitten,x,y-146,152)
    heading(x,y-88,'暂停中','PAUSED',39)
    button(ui,'resume',x,y+25,341,78,'gold','继续游戏','RESUME','play')
    smallButton(ui,'retry',x-89,y+139,163,'again','重新开始')
    smallButton(ui,'home',x+89,y+139,163,'home','主菜单')
    circle(ui,'sound',x+162,y-103,ui.muted?'mute':'sound',45)
  }else{
    const pulse=Math.sin(t*18)
    const win=2-r.player
    const rx=x-181
    const sentences=['手呢？手呢！','这手有想法！','就差一点点！','全楼都麻了！']
    plaque(x-222,y-203,444,505)
    kitten(ui.images.meltdown,x+pulse*2,y-177,201,pulse*0.025)
    heading(x,y-125,r.duel?win+'P 赢了！':sentences[Math.min(3,Math.floor(r.n/2))],
      r.duel?'PLAYER '+win+' WINS':r.score>ui.previousBest?'NEW BEST!':'TOWER DOWN!',40)
    circle(ui,'sound',x+167,y-150,ui.muted?'mute':'sound',45)
    box(rx,y-51,362,143,19,'#111643aa','#687ed2',2)
    row(rx,y-25,362,r.duel?'失手 / FALL':'得分 / SCORE',r.duel?(r.player+1)+'P':r.score,gold)
    row(rx,y+15,362,r.duel?'共建 / FLOORS':'最佳 / BEST',r.duel?r.n+' 层':ui.bestScore,white)
    row(rx,y+55,362,'损失高度 / LOST',r.heightLost+' m',red)
    meter(x,y+137,367,{rage:r.finalRage,combo:r.peak,summary:true},t)
    smallButton(ui,'home',x-133,y+222,116,'home','主页')
    button(ui,'retry',x+62,y+219,250,73,'gold',r.duel?'再战一局':'再来一局','PLAY AGAIN','again')
  }
}
