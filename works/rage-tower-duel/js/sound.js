// UI and physics foley. Every voice is short and created on demand.
let audio, output, noise
export function unlock(){
  const Audio=window.AudioContext || window.webkitAudioContext
  if(!Audio)return
  if(!audio){
    audio = new Audio()
    output = audio.createGain()
    output.gain.value=0.55
    output.connect(audio.destination)
    noise=audio.createBuffer(1,audio.sampleRate,audio.sampleRate)
    const samples=noise.getChannelData(0)
    for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
  }
  if(audio.state==='suspended')audio.resume().catch(()=>{})
}
export function silence(mute){
  if(output)output.gain.setTargetAtTime(mute?0:0.55,audio.currentTime,0.008)
}
function sound(wave,from,to,sec,level,delay=0,attack=0.006){
  const now=audio.currentTime+delay
  const gain=audio.createGain()
  let s, parameter
  if(wave==='noise'){
    s=audio.createBufferSource()
    s.buffer=noise
    const filter=audio.createBiquadFilter()
    filter.type='lowpass'
    parameter=filter.frequency
    s.connect(filter)
    filter.connect(gain)
  }else{
    s=audio.createOscillator()
    s.type=wave
    parameter=s.frequency
    s.connect(gain)
  }
  parameter.setValueAtTime(from,now)
  parameter.exponentialRampToValueAtTime(to,now+sec)
  gain.gain.setValueAtTime(0.0001,now)
  gain.gain.linearRampToValueAtTime(level,now+attack)
  gain.gain.exponentialRampToValueAtTime(0.0001,now+sec)
  gain.connect(output)
  s.start(now)
  s.stop(now+sec+0.01)
}
export function fx(type,n){
  if(!audio)return
  switch(type){
    case 'release':
      sound('triangle',780,290,0.12,0.24)
      sound('noise',2800,600,0.32,0.16,0.01,0.05)
      break
    case 'thud':
      sound('sine',160,34,0.31,0.74)
      sound('noise',1550,230,0.2,0.56)
      break
    case 'groan':
      sound('sawtooth',138,40,0.55,0.084,0,0.075)
      sound('triangle',250,80,0.38,0.16,0.09)
      break
    case 'perfect': {
      const f=905+Math.min(n,10)*53
      sound('sine',f,f*1.02,0.42,0.42)
      sound('sine',f*2,f*2.03,0.27,0.14)
      sound('triangle',560,1940,0.13,0.22,0.03)
      sound('noise',6000,550,0.26,0.12)
      break
    }
    case 'skid':sound('noise',5800,1200,0.43,0.25,0,0.05);break
    case 'boing':
      sound('sine',150,540,0.14,0.5)
      sound('sine',535,188,0.24,0.28,0.126)
      break
    case 'chime':
      for(const d of [0,0.19])sound('sine',1360,1250,0.19,0.24,d)
      sound('noise',3660,330,0.98,0.2,0.44,0.25)
      break
    case 'break':
      sound('noise',4200,90,0.84,0.66)
      sound('triangle',149,30,0.96,0.48)
      for(let i=0;i<7;i++)sound('noise',3600-i*271,180,0.26,0.4,0.14*i)
      // Cartoon yowl, sliding down into the lower register.
      sound('triangle',610,120,0.85,0.28,0.21,0.11)
      sound('sine',890,179,0.76,0.18,0.23,0.1)
      break
    case 'end':sound('sine',275,82,0.45,0.34);break
    case 'place':sound('triangle',500,270,0.14,0.17);break
    default:sound('sine',425,840,0.105,0.28)
  }
}
