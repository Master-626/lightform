// Units are independent of the viewport. y = 0 is the current landing surface.
export const H = 78, STEP = 1 / 120
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x))
export const material = {
  cafe:   { half:102, mass:1,    mu:0.68, com:-3,  bounce:0,    name:'猫咪咖啡' },
  loft:   { half:100, mass:1.14, mu:0.79, com:4,   bounce:0,    name:'空中花园' },
  arcade: { half:99,  mass:1.19, mu:0.75, com:2.5, bounce:0,    name:'霓虹电玩' },
  ice:    { half:101, mass:0.91, mu:0.08, com:-2,  bounce:0,    name:'滑冰块' },
  ramen:  { half:98,  mass:1.07, mu:0.72, com:-5,  bounce:0,    name:'拉面屋' },
  jelly:  { half:100, mass:0.8,  mu:0.93, com:0,   bounce:0.37, name:'弹力冻' },
  cargo:  { half:96,  mass:1.42, mu:0.59, com:7,   bounce:0,    name:'重货箱' }
}
const order = ['cafe','loft','arcade','ice','ramen','jelly','cargo','arcade','loft','jelly','cafe','ice','ramen','cargo']
const foundation = {half:118, x:0, mu:0.82}

export class Round {
  constructor(duel = false, onEvent = () => {}, first = 0){
    this.duel = duel
    this.player = first
    this.event = onEvent
    this.stack = []
    this.turns = [0,0]
    this.time = this.stage = this.stop = this.sway = this.velocity = this.stress = 0
    this.combo = this.peak = this.score = this.rage = this.peakRage = 0
    this.wind = this.warning = this.lastWind = this.shake = this.scroll = 0
    this.effects = []
    this.falling = []
    this.popup = null
    this.prepare()
  }
  get n(){ return this.stack.length }
  get top(){ return this.stack[this.n-1] || foundation }
  get active(){ return this.state !== 'end' && this.state !== 'crash' }
  drift(i){
    if(!this.n || i < 0) return 0
    const ratio = clamp((i+1)/this.n)
    return this.sway * ratio * ratio
  }
  get target(){return this.top.x + this.drift(this.n-1)}
  prepare(){
    const n = this.n, type = order[n % order.length]
    this.state = 'swing'
    this.stage = 0
    this.phase = n ? -0.93 : -1.03
    this.side = n % 2 ? -1 : 1
    this.amplitude = n === 0 ? 109 : Math.min(151, 131+n*2)
    this.speed = 1.72 + Math.min(1.82, n * 0.115) + Math.min(0.88, n * 0.024)
    this.piece = { type, ...material[type], x:0, y:-304, angle:0, vx:0, vy:0, squash:0 }
    this.gust = n >= 3 && (n % 3 === 0 || n >= 7 && n % 2 === 0 || n >= 12)
    this.windDir = (Math.floor(n/3)+Math.floor(n/7)) % 2 ? -1 : 1
    this.windClock = 0
    this.lastWind = -1
    this.wind = this.warning = 0
    this.swing()
  }
  swing(){
    const p = this.piece
    p.x = this.side * this.amplitude * Math.sin(this.phase)
    p.y = -305 - 14 * Math.sin(this.phase)**2
    p.vx = this.side * this.amplitude * this.speed * Math.cos(this.phase) * 0.063
    p.angle = this.side * Math.sin(this.phase) * 0.09
  }
  release(){
    if(this.state !== 'swing') return false
    this.state = 'drop'
    this.stage = 0
    this.event('release')
    return true
  }
  breeze(dt){
    if(!this.gust) return
    const period = Math.max(2.95, 4.6 - this.n * 0.09)
    const cycle = Math.floor(this.windClock/period), s = this.windClock % period
    if(this.lastWind !== cycle && this.state === 'swing'){
      this.lastWind = cycle
      this.event('chime')
    }
    this.warning = s < 0.74 ? this.windDir : 0
    this.wind = this.windDir * clamp((s-0.74)*5) * clamp((2.44-s)*3) * (125 + Math.min(130, this.n*8))
    this.windClock += dt
  }
  // Each horizontal contact only carries loads inside its actual overlap.
  // Accumulate the moment of ALL higher floors, including off-center fixtures.
  balance(candidate){
    let load = 0, moment = 0, risk = 0, joint = 0, direction = 1
    for(let i=this.n; i>=0; i--){
      const b = i === this.n ? candidate : this.stack[i]
      const below = i === 0 ? foundation : this.stack[i-1]
      const x = b.x + this.drift(i)
      const support = below.x + this.drift(i-1)
      load += b.mass
      moment += b.mass * (x+b.com)
      const left = Math.max(support - below.half, x-b.half)
      const right = Math.min(support + below.half, x+b.half)
      const center = (left+right)*0.5
      const stress = (moment / load - center) / Math.max(0.001, (right-left)*0.5)
      if(Math.abs(stress) > risk || left >= right) {
        risk = left >= right ? 10 : Math.abs(stress)
        direction = Math.sign(stress || x-support) || 1
        joint = i
      }
    }
    return {risk, joint, direction}
  }
  contact(p){
    const delta = p.x - this.target
    if(Math.abs(delta) >= p.half + this.top.half) return this.crash(Math.sign(delta), this.n)
    p.y = 0
    this.shake = Math.max(this.shake, 0.55*p.mass)
    this.velocity += delta*p.mass*0.8
    this.burst(p.x,0,p.bounce ? 'pink' : 'dust', 13)
    if(!p.bounced && p.bounce){
      p.bounced = true
      p.vy *= -p.bounce
      p.vx += delta * 0.35
      p.squash = 1
      this.event('boing')
      return
    }
    this.event('thud')
    this.state = 'slide'
    this.stage = 0
    p.vy = 0
    p.squash = p.bounce ? 0.86 : 0.34
    p.x -= this.drift(this.n)
    p.muContact = Math.min(this.top.mu, p.mu)
    if(p.muContact < 0.2){
      p.vx = p.vx * 1.62 + delta*0.55
      this.event('skid')
    }
  }
  settle(p, result){
    const offset = p.x-this.top.x
    const perfect = Math.abs(offset) < Math.max(10, 17-this.n*0.4)
    const points = perfect ? (++this.combo)*50 : 10
    if(!perfect) this.combo = 0
    this.peak = Math.max(this.peak,this.combo)
    this.score += points
    this.turns[this.player]++
    this.stress = result.risk
    this.stack.push(p)
    this.scroll = H
    for (const e of this.effects) e.y += H
    this.state = 'settle'
    this.stage = 0
    this.piece = null
    this.stop = perfect ? 0.093 : 0
    this.shake = perfect ? 0.88 : 0.38
    this.velocity += clamp(offset*1.55,-128,128) + (perfect ? 19 : 0)
    this.popup = {perfect, points, age:0, x:p.x, close:result.risk > 0.65}
    this.burst(p.x,H,perfect?'gold':'dust',perfect ? 66 : 14)
    this.event(perfect ? 'perfect' : result.risk > 0.65 ? 'groan' : 'place',this.combo)
  }
  crash(dir, joint){
    this.state = 'crash'
    this.stage = 0
    this.shake = 1
    this.dir = dir
    this.heightLost = this.n*4
    this.finalRage = Math.min(100, Math.max(40, Math.round(this.peakRage)+39+this.n*3))
    this.warning = this.wind = 0
    const at = Math.min(6, this.n-joint) * H
    const support = joint===0 ? foundation : this.stack[joint-1]
    this.pivot = support.x + this.drift(joint-1) + dir*support.half
    this.breakY = (this.n-joint)*H
    const missed = Math.abs(this.piece.x-this.target) >= this.piece.half+this.top.half
    // A crack at the pivot, then the upper floors peel off in sequence.
    for(let i=Math.max(0,this.n-9);i<=this.n;i++){
      const b = i===this.n ? this.piece : this.stack[i]
      const x = b.x + this.drift(i)
      const dist = i-joint
      const y = (this.n-i)*H
      const launch = dist >= 0 ? dir : -dir*0.25
      this.falling.push({...b, x, y, start:dist>=0?0:0.53, angle:0,
        pivot:dist>=0 && !missed, x0:x, y0:y,
        vx:launch*(95+Math.min(8,Math.abs(dist))*22)+35*Math.sin(i*6.5),
        vy:dist>=0 ? -60-i%3*43 : 25, spin:launch*(1.2+0.55*Math.cos(i*4))})
    }
    this.piece = null
    this.burst(this.falling.at(-1).x,0,'shard',42)
    if(at) this.burst(this.target,at,'shard',45)
    this.event('break')
  }
  burst(x,y,kind,count){
    for(let i=0;i<count;i++){
      const angle = Math.random()*Math.PI*2, power = 100 + Math.random()*350
      const sign = Math.random()<0.5?-1:1, dust=kind==='dust'
      this.effects.push({x:x+sign*Math.random()*93, y:y-5, kind, age:0,
        life:dust ? 0.18+Math.random()*0.25 : 0.55+Math.random()*0.62,
        vx: dust ? sign*power*0.57 : power*Math.cos(angle),
        vy:dust ? -power*0.18 : -240+Math.sin(angle)*power,
        angle, size:3+Math.random()*(dust?10:8), id:i})
    }
  }
  tick(dt=STEP){
    if(this.state==='end') return
    this.time += dt
    this.shake = Math.max(0,this.shake-dt*2.4)
    if(this.popup && (this.popup.age+=dt)>0.88) this.popup=null
    const slow = this.state==='crash' && this.stage<0.84 ? 0.38 : 1
    this.effects = this.effects.filter(e=>{
      e.age += dt*slow
      e.x += e.vx * dt*slow
      e.y += e.vy * dt*slow
      e.vy += dt*slow * (e.kind==='dust'?80:840)
      return e.age < e.life
    })
    if(this.stop>0){this.stop-=dt; return}
    this.stage += dt
    if(this.state==='crash'){
      this.rage += (this.finalRage-this.rage)*(1-Math.exp(-dt*6))
      for(const b of this.falling){
        if(this.stage<b.start) continue
        // The upper section rotates around the failed edge until the joints separate.
        if(b.pivot && this.stage<0.60){
          const a = this.dir*0.23*(this.stage/0.60)**2
          const u=b.x0-this.pivot, v=b.y0-this.breakY
          b.x = this.pivot + u*Math.cos(a) - v*Math.sin(a)
          b.y = this.breakY + v*Math.cos(a) + u*Math.sin(a)
          b.angle = a
          continue
        }
        const t=dt*slow
        b.vy+=t*785
        b.y+=b.vy*t
        b.x+=b.vx*t
        b.angle+=b.spin*t
      }
      if(this.stage>=1.72){
        this.state='end'
        this.stage=0
        this.event('end')
      }
      return
    }
    if(this.state!=='settle') this.breeze(dt)
    const flex = Math.min(1,this.n/6)
    const lean = clamp(this.top.x*0.036,-4,4) + this.wind*0.034 + Math.sin(this.time*2.3)*1.8
    this.velocity += ((lean*flex-this.sway)*(100-32*flex)-this.velocity*(7.2-3.5*flex))*dt
    this.sway += this.velocity*dt
    const strain = clamp(this.stress*79 + Math.abs(this.sway)*1.3 + this.n*1.3 + Math.abs(this.wind)*0.048, 0, 99)
    this.rage += (strain-this.rage)*(1-Math.exp(-dt*7))
    this.peakRage = Math.max(this.peakRage,this.rage)
    const p = this.piece
    if(p) p.squash = Math.max(0, p.squash-dt*6)
    if(this.state==='swing'){
      this.phase += dt*this.speed
      this.swing()
    } else if(this.state==='drop'){
      p.vx += this.wind / p.mass * dt
      p.x += p.vx*dt
      p.vy += 2180*dt
      p.y += p.vy*dt
      p.angle *= Math.exp(-dt*4)
      if(p.y>=0) this.contact(p)
    } else if(this.state==='slide'){
      const v = p.vx + this.wind * dt * 0.24/p.mass
      p.vx = Math.sign(v)*Math.max(0,Math.abs(v)-dt*p.muContact*2100)
      p.x+=p.vx*dt
      const result = this.balance(p)
      p.angle = Math.max(0,result.risk-0.6)*result.direction*Math.min(this.stage,0.18)*0.42
      if(result.risk >= 1 && this.stage>0.075) this.crash(result.direction,result.joint)
      else if(this.stage>0.09 && (Math.abs(p.vx)<1 || this.stage>0.39)){
        this.settle(p,result)
      }
    } else if(this.state==='settle'){
      this.scroll = H*Math.pow(1-clamp(this.stage/0.32),3)
      if(this.stage>0.32){
        if(this.duel) this.player=1-this.player
        this.prepare()
        this.event('turn')
      }
    }
  }
}
