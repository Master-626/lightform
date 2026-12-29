let ctx,out,echo,beat=0,next=0
export const sound={
  on:true,
  unlock(){
    if(!this.on||!window.AudioContext)return
    if(ctx){ctx.resume();return}
    ctx=new AudioContext()
    out=ctx.createGain()
    out.gain.value=.28
    out.connect(ctx.destination)
    echo=ctx.createDelay()
    echo.delayTime.value=.387
    let feed=ctx.createGain()
    feed.gain.value=.31
    echo.connect(feed);feed.connect(echo);feed.connect(out)
    this.tone(660,.96,.38)
  },
  toggle(){
    this.on=!this.on
    this.unlock()
    if(ctx)out.gain.setTargetAtTime(this.on?.28:0,ctx.currentTime,.04)
  },
  tone(hz,duration,vol=.25,delay=0,end=hz,attack=.016,type='sine'){
    if(!ctx||!this.on)return
    const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime+delay
    o.type=type
    o.frequency.setValueAtTime(hz,t)
    o.frequency.exponentialRampToValueAtTime(end,t+duration*.77)
    g.gain.setValueAtTime(.001,t)
    g.gain.exponentialRampToValueAtTime(vol,t+attack)
    g.gain.exponentialRampToValueAtTime(.0001,t+duration)
    o.connect(g);g.connect(out);g.connect(echo)
    o.start(t);o.stop(t+duration+.04)
  },
  score(level){
    if(!ctx||!this.on)return
    let now=ctx.currentTime
    if(next>now+.16)return
    next=Math.max(now,next)
    let wait=next-now,base=[146.83,123.47,164.81][level]
    if(beat%8===0){
      let low=base*[1,.75,.667,.887][(beat/8)%4]
      for(let k of [.5,1,1.5,2.003])this.tone(low*k,6,.19,wait,low*k*.997,1.1)
    }
    let k=[0,3,7,10,12,14,19,22][(beat*3+Math.floor(beat/7)+level)%8]
    if(beat%3===0||beat%8===1){
      const pitch=base*2**(k/12)
      this.tone(pitch,2.7,.19,wait)
      this.tone(pitch*2.006,1.35,.047,wait)
      this.tone(pitch*3.99,.35,.025,wait)
    }
    beat++;next+=.39+level*.022
  }
}
