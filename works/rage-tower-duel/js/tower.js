import { c, use, at, end, fade, box, oval, poly, line, text, star, spark, bolt, paw, gradient, glow, ink, white } from './paint.js'
import { H, material, clamp } from './world.js'

const colors = {
  cafe: ['#fff0b6','#ffa14c','#eb3b57','#ae2955','#ff6c53'],
  loft: ['#dbfffc','#67ffe2','#198db7','#294c9e','#41e7c0'],
  arcade: ['#ffbafa','#b26bfd','#4931b9','#3d2586','#fa72ff'],
  ice: ['#ffffff','#99fcff','#1993ee','#265de0','#90f3ff'],
  jelly: ['#ffeddc','#ff91cf','#ec3da1','#a632b3','#fe78b0'],
  cargo: ['#d2efff','#638dff','#38439a','#2a2678','#ffb935'],
  ramen: ['#fff6cc','#ffe07b','#ff7426','#9a3051','#ffb114'],
  base: ['#caecff','#6b91e6','#3c4caa','#1d2969','#ffaf20']
}
const hot = ['#ff9160','#ffde88','#fff2c4']
const blue = ['#3156b0','#34aef3','#87fcff']
const dusk = ['#252059','#704697','#fb778e']
function glass(x,y,w,h,tone=blue){
  box(x,y,w,h,4,gradient(y,y+h,...tone),ink,3)
  box(x+1,y+1,w-2,5,1,'#28195555')
  poly([x+3,y+h*0.7,x+w*0.55,y+3,x+w*0.76,y+3,x+5,y+h*0.9],'#ffffff49')
  line([x+3,y+3,x+3,y+h-4,x+w-4,y+h-4],'#fff8',1.7)
}
function flower(x,y,k){
  at(x,y,k)
  oval(0,1,12,3,'#1b155277')
  for(let i=-2;i<=2;i++){
    at(i*3,-9,1,i*0.45)
    oval(0,-2,3.7,10-Math.abs(i),i<0?'#57f481':'#24b87e','#155a5e',1)
    end()
  }
  poly([-8,-9,8,-9,6,1,-6,1],'#f47343',ink,1.5)
  box(-9,-10,18,4,1,'#ffdc7c')
  end()
}
function vent(x,y,s=1){
  at(x,y,s)
  box(0,0,28,22,3,'#94a6d6',ink,2.2)
  box(0,-2,28,6,1,'#dce8ff',ink,1.5)
  for(let v=7;v<20;v+=4)box(4,v,20,2.3,1,'#26366b')
  end()
}
function canopy(left,width,y,h,a,b){
  const unit = width/11
  for(let j=0;j<11;j++){
    const x=left+j*unit, tone=j%2?b:a
    box(x,y+4,unit,h,7,'#60143c66')
    box(x,y,unit+0.2,h,[0,0,8,8],tone,ink,1.5)
    box(x+1,y+2,unit-2,h*0.45,1,'#fff5')
    box(x+1,y+h*0.5,unit-2,2,1,'#fff9')
    box(x+3,y+h*0.66,unit-6,h*0.2,4,'#7c133c2f')
  }
}
function cafe(){
  for(const x of [7,117]){
    glass(x,19,59,49,hot)
    line([x+28,21,x+28,66],ink,3)
    line([x+1,41,x+58,41],ink,2)
  }
  glass(70,15,43,59,dusk)
  line([92,24,92,72],ink,2.5)
  box(96,51,3,10,2,'#ffe253')
  box(2,63,67,6,2,'#ff7060',ink,2)
  box(115,63,66,6,2,'#ff7060',ink,2)
  flower(17,62,0.91)
  flower(164,62,0.87)
  // Coffee counter and a little cat in the window.
  oval(50,58,13,3,'#b04142')
  box(42,48,15,9,[0,0,5,5],'#fff',ink,1)
  oval(58,51,3,3,null,white,2)
  poly([123,62,123,47,130,52,136,52,142,47,142,62],ink)
  for(const u of [129,136])oval(u,56,1.5,1.6,'#fff888')
  canopy(0,184,9,20,'#ff4053','#fff5d4')
  box(39,9,107,35,11,'#87204888')
  box(39,5,107,34,11,'#733248',ink,3)
  box(42,8,101,28,9,'#522337','#ffd366',2)
  paw(57,22,10,'#ffb245')
  text('CAT CAFÉ',103,23,14.8,'#fff2af',900,'center','#ffe18d',0.55)
}
function loft(){
  for(let j=0;j<4;j++){
    const x=6+43*j
    glass(x,13,40,52,j===1?hot:blue)
    line([x+20,13,x+20,64],ink,2.4)
    box(x+2,16,36,4,1,'#fff6')
    line([x,32,x+40,32],'#180e48',2)
  }
  box(2,62,180,9,2,'#27c6aa',ink,2)
  for(let i=0;i<6;i++)flower(12+i*13,61,i%2===0?1.1:0.9)
  box(1,54,82,14,4,'#ffbd51',ink,2)
  for(let i=0;i<5;i++)box(6+i*16,57,11,4,2,'#fff3ae')
  vent(140,40,1.18)
  for(let j=85;j<140;j+=9)line([j,49,j,65],ink,2)
  line([82,49,140,49],ink,4)
  line([82,48,139,48],'#bcfaff',1.8)
  for(let j=11;j<180;j+=29)box(j,5,15,3,2,'#fff')
}
function arcade(){
  box(5,9,174,58,6,'#241752',ink,3)
  box(9,12,166,51,6,gradient(12,63,'#45218d','#271055','#61378e'),'#fb48ee',2.4)
  for(let j=11;j<171;j+=16){
    box(j,54,8,6,1,'#24f6ef')
    box(j+8,54,8,6,1,'#8651f2')
    box(j,16,9,4,2,'#ffafef')
  }
  glow(48,37,34,'#ff3ddabf')
  glow(108,38,48,'#425bffb0')
  box(20,28,45,20,9,'#fb52fc','#ffe6fd',2)
  oval(31,42,10,10,'#fd85fa')
  oval(54,42,10,10,'#fd85fa')
  line([26,38,36,38],ink,4)
  line([31,33,31,43],ink,4)
  oval(49,40,2.5,2.5,'#20226d')
  oval(55,35,2.5,2.5,'#2164c7')
  text('ARCADE',118,39,21,'#4316cb',900,'center','#488fff',4)
  text('ARCADE',118,39,21,'#adfffd',900,'center','#5ffcff',0.8)
  for(const x of [5,176]) box(x,16,3,43,1,'#ffc0fc')
}
function ramen(){
  glass(9,10,166,58,hot)
  for(let j=0;j<6;j++)line([22+j*28,16,22+j*28,67],'#8a3837',4)
  box(6,55,171,9,2,'#bc4a2c',ink,2)
  for(let i=0;i<5;i++) box(8+34*i,9,32,24,[0,0,4,4],'#ee324b',ink,2)
  for(const x of [21,161]){
    box(x-7,17,14,38,1,ink)
    box(x-12,21,24,30,10,gradient(21,51,'#ffb129','#fff687','#ff6c25'),ink,2.5)
    for(let i=26;i<51;i+=6)line([x-11,i,x+11,i],'#d82e3b7a',1.8)
  }
  box(44,4,96,42,6,ink,'#ffb11a',3)
  text('拉 面',103,25,23,'#fff5cf',900,'center','#fff5cf',0.65)
  box(49,25,26,12,[0,0,14,14],'#f55646',white,1.5)
  for(let i=0;i<3;i++) line([55+i*6,21,53+i*6,17,56+i*6,12],'#ffdf81',2)
}
function cargo(){
  box(6,10,172,54,4,'#37487c',ink,2)
  for(let x=13;x<177;x+=13){
    box(x,10,8,54,2,gradient(9,65,'#222e6e','#567ae8','#313c78'),ink,1)
    line([x,16,x,58],'#749bff',2)
  }
  for(const x of [6,125]){
    line([x+3,12,x+44,61],'#141439',11)
    line([x+3,12,x+44,61],'#fc8a36',7)
    line([x+3,61,x+44,12],'#141439',11)
    line([x+3,61,x+44,12],'#ffcb4c',7)
  }
  box(58,12,62,50,5,'#ffb021',ink,3)
  box(62,16,54,42,4,'#272549','#fff196',1.5)
  bolt(88,37,18,'#ffdd4e')
  for(let i=0;i<4;i++) box(145+i*7,69,5,3,1,'#fff586')
}
function soft(ice){
  const col = ice?'#cbffff':'#ffb4ee'
  box(0,1,184,74,13,ice?gradient(0,78,'#bffaff','#43c2ff','#1b92ec','#85ecff'):gradient(0,78,'#ffabce','#f264be','#ca328e','#ff6abb'),col,2)
  if(ice){
    for(let x=3;x<179;x+=30){
      poly([x,4,x+9,x%4===1?19:32,x+13,14,x+19,25,x+27,4],gradient(0,34,'#fff','#a3faffbf'))
    }
    for(let x=8;x<155;x+=67)poly([x,64,x+34,9,x+51,9,x+16,64],'#fff4')
    for(const x of [24,158])for(let j=0;j<6;j++){
      at(x,41,1,j*Math.PI/3)
      line([0,0,0,-16],white,3.2)
      line([-5,-12,0,-8,5,-12],white,2)
      end()
    }
  }else{
    box(9,9,44,8,5,'#fff9')
    oval(60,13,3,3,white)
    for(const x of [15,165]){
      oval(x,54,6,6,'#ffadeb')
      oval(x+6,36,3,3,'#ffe8fa')
      oval(x-3,57,2,2,white)
    }
  }
  for(const d of [-1,1]){
    oval(92+d*38,50,10,5,ice?'#7a82fa':'#eb3075')
    if(ice)line([92+d*37,28,92+d*26,37,92+d*37,39],ink,4)
    else{
      oval(92+d*30,36,7,9,ink)
      oval(90+d*30,33,2.5,2.5,white)
    }
  }
  if(ice)line([79,52,84,48,89,52,95,48,100,52,105,48],ink,3)
  else {
    box(82,43,20,15,[2,2,11,11],ink)
    oval(92,53,6,3,'#ff8596')
  }
  spark(171,14,10)
}
function base(){
  box(2,13,180,52,5,ink)
  for(let v=0;v<5;v++)glass(7+35*v,18,30,41,v===2?hot:blue)
  for(const y of [11,61]){
    box(-2,y,188,5,2,'#677dd3',ink,2)
    line([2,y,181,y],'#c8fafa',2)
  }
}
const fronts = {cafe,arcade,loft,ramen,cargo,ice:()=>soft(true),jelly:()=>soft(false),base}

function makeBlock(type){
  const original=c
  const sprite=document.createElement('canvas')
  sprite.width=228*3
  sprite.height=108*3
  use(sprite.getContext('2d'))
  c.scale(3,3)
  c.translate(11,22)
  const [top,lip,body,side,accent] = colors[type]
  const softBlock = type==='jelly'||type==='ice'
  // Three faces share an oblique projection so the contact plane stays horizontal.
  poly([0,3,22,-12,202,-12,206,-9,206,63,182,78,4,78,0,74],side,ink,5.5)
  at(184,0)
  c.transform(1,-0.58,0,1,0,0)
  box(-3,0,25,76,3,gradient(0,76,body,side,side),ink,2)
  if(!softBlock){
    for(const i of [15,43]){
      box(3,i,14,19,2,gradient(i,i+18,'#353277','#7559a0'),ink,2)
      for(let j=0;j<2;j++)box(5,i+4+7*j,10,4,1,accent)
    }
  } else {
    box(5,8,10,56,5,'#ffffff59')
    box(7,13,4,19,2,'#fff9')
  }
  box(0,0,22,7,1,accent,ink,2)
  box(0,68,22,8,1,'#13143e88',ink,1)
  end()
  box(0,0,184,77,5,gradient(0,77,lip,body,body,side),ink,3)
  box(0,69,184,8,3,body,ink,2)
  line([8,71,121,71],'#ffffff8c',1.6)
  if(!softBlock){
    box(-2,0,188,9,3,accent,ink,2)
    line([2,1,182,1],white,2)
    for(let i=0;i<3;i++)box(8+i*23,4,19,1.5,1,top)
  }
  fronts[type]()
  poly([-1,1,21,-12,204,-12,184,1],gradient(-12,1,top,lip),ink,2.8)
  line([4,-0.3,181,-0.3,197,-10],'#fff9',2)
  poly([24,-10,44,-10,31,-3,11,-3],white)
  poly([51,-10,58,-10,45,-3,38,-3],white)
  if(!softBlock){
    box(91,-8,46,3,1.5,'#25326e55')
    for(const x of [72,152,169])box(x,-8,11,2.5,1.5,'#fff9')
    for(const x of [5,179])oval(x,73,1.6,1.6,'#fff9')
  }
  line([1,8,1,60],'#fff8',1.6)
  use(original)
  return sprite
}

const sprites = new Map()
export function block(type,x,y,angle=0,scale=1,squash=0,lit=0){
  if(!sprites.has(type))sprites.set(type,makeBlock(type))
  at(x,y,scale,angle)
  const half=material[type]?.half || 102
  c.scale(half/102*(1+squash*0.09),1-squash*0.2)
  if(lit>0){
    c.shadowColor='#ffcf18'
    c.shadowBlur=lit*26
  }
  c.drawImage(sprites.get(type),-114,-H-22,228,108)
  if(lit>0){
    c.shadowBlur=0
    fade(lit)
    box(-103,-H+1,184,H-1,5,'#ffea7f36','#ffff92',4)
    line([-103,-H,81,-H,102,-H-11],'#fff7ab',3)
  }
  end()
}
export function shade(x,y,dx,angle,amount=1){
  at(x,y,1,angle)
  fade(amount)
  const left=clamp(-104+dx,-104,80)
  const right=clamp(82+dx,-100,83)
  if(right>left) box(left,0,right-left,17,1,gradient(0,17,'#1609339f','#14103600'))
  end()
}
export function pad(time){
  for(let i=3;i>=0;i--)block('base',0,(i+1)*H+7,0,1.065)
  poly([-124,4,-99,-12,120,-12,100,4,100,28,-124,28],'#8fbdfb',ink,4)
  poly([100,4,120,-12,120,13,100,28],'#414997',ink,3.5)
  box(-124,2,224,25,4,gradient(2,27,'#677db9','#232a60'),ink,3)
  box(-120,4,216,4,1,'#b0f7ff')
  for(let i=0;i<12;i++){
    const x=-120+i*17
    poly([x,24,x+8,11,x+19,11,x+11,24],'#ffb838')
  }
  for(const x of [-119,100]){
    box(x-4,-6,12,8,2,ink)
    box(x-2,-8,8,6,2,'#ff5960',ink,1)
    glow(x+2,-5,14+Math.sin(time*8)*4,'#ff443dc4')
  }
  line([-99,-2,79,-2],'#e7fffd',3)
}
function cable(ax,ay,bx,by,w=5){
  line([ax,ay,bx,by],ink,w+2)
  line([ax,ay,bx,by],'#5b6598',w-1)
  line([ax-1,ay,bx-1,by],'#c1d4ef',1)
}
export function crane(x,y,angle,time,attached=true,offset=0){
  // The rope is anchored above the screen. The yoke and rigging follow the load.
  const hx=x+Math.sin(angle)*206, hy=y-208-offset
  for(const d of [-1,1])cable(hx+d*10-angle*600,hy-450,hx+d*10,hy-8,6)
  at(x,y-offset,1,angle)
  if(attached){
    for(const d of [-1,1]){
      cable(d*6,-196,d*88,-H-6,5)
      box(d*88-8,-H-16,16,19,4,'#919bce',ink,3)
      box(d*88-5,-H-13,10,8,2,'#242650')
      box(d*88-10,-H-5,20,7,2,'#ffb240',ink,2)
    }
  }
  at(0,-208)
  oval(0,14,9,10,null,ink,8)
  oval(0,14,9,10,null,'#9bbadb',4)
  box(-17,-21,34,22,7,gradient(-22,0,'#ffe86b','#ff842e'),ink,3.5)
  box(-24,-12,48,26,6,gradient(-12,14,'#fffab9','#ffb72b','#ec6811'),ink,3)
  for(let i=0;i<3;i++){
    const x=-21+i*14
    poly([x,-9,x+7,-9,x+13,10,x+6,10],'#362846')
  }
  line([-18,-9,18,-9],'#fffb9d',2)
  for(const d of [-1,1]){
    oval(d*16,0,2,2,'#fffec3',ink,1)
    box(24*d-3,-6,6,12,2,'#b34f31',ink,2)
  }
  box(-7,-25,14,6,2,'#ff4a56',ink,2)
  glow(0,-24,12+Math.cos(time*8)*4,'#ff4d35be')
  end()
  end()
}
export function kitten(img,x,y,w,angle=0){
  if(!img.naturalWidth)return
  const h=w*img.naturalHeight/img.naturalWidth
  at(x,y,1,angle)
  c.drawImage(img,-w/2,-h,w,h)
  end()
}
export function hanging(type,x,y,angle,time,img,zoom=1,scale=1,squash=0){
  at(x,y,scale,angle)
  block(type,0,0,0,1,squash)
  if(zoom>0){
    const w = 122 * zoom
    kitten(img,0,-H+7+Math.sin(time*5)*2+squash*9,w)
  }
  end()
}
