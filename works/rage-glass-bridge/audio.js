// The synth is created lazily inside an input gesture.
let ctx, master, noise;
export function audioOn(mute) {
  if (!ctx && !mute) {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) return;
    ctx = new Context();
    master = ctx.createGain();
    master.gain.value = 0.56;
    master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (!ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  master.gain.setTargetAtTime(mute ? 0 : 0.56, ctx.currentTime, 0.009);
}
function tone(start, end, length, volume, delay = 0, type = 'sine') {
  const source = type === 'noise' ? ctx.createBufferSource() : ctx.createOscillator();
  const gain = ctx.createGain(),
    t = ctx.currentTime + delay;
  let frequency;
  if (type === 'noise') {
    source.buffer = noise;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 0.8;
    frequency = f.frequency;
    source.connect(f);
    f.connect(gain);
  } else {
    source.type = type;
    frequency = source.frequency;
    source.connect(gain);
  }
  frequency.setValueAtTime(start, t);
  frequency.exponentialRampToValueAtTime(end, t + length);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  gain.connect(master);
  source.start(t);
  source.stop(t + length + 0.01);
}
export function sfx(cue, k = 0) {
  if (!ctx) return;
  if (cue === 'start') {
    tone(440, 1050, 0.22, 0.2);
    tone(230, 72, 0.2, 0.42, 0, 'triangle');
  }
  if (cue === 'tap') tone(720, 490, 0.09, 0.16);
  if (cue === 'leap') {
    tone(550, 3700, 0.21, 0.17, 0, 'noise');
    tone(143, 510, 0.17, 0.09);
  }
  if (cue === 'land') {
    tone(154, 42, 0.17, 0.58);
    tone(2300, 390, 0.11, 0.14, 0, 'noise');
    tone(1050 + k * 46, 1044 + k * 46, 0.32, 0.14);
    tone(2590 + k * 37, 2585 + k * 37, 0.17, 0.041);
  }
  if (cue === 'pulse') {
    tone(108, 45, 0.21, 0.48);
    tone(81, 36, 0.19, 0.32, 0.136);
  }
  if (cue === 'warn') tone(1850, 1070, 0.06, 0.09);
  if (cue === 'shatter') {
    tone(151, 32, 0.44, 0.73, 0, 'triangle');
    tone(7300, 490, 0.4, 0.55, 0, 'noise');
    tone(4700, 1800, 0.63, 0.41, 0.14, 'noise');
    for (let i = 0; i < 24; i++) {
      const base = 1690 + Math.random() * 4700;
      tone(base, base * 0.87, 0.1 + Math.random() * 0.4, 0.073, 0.06 + Math.random() * 0.36);
    }
    tone(536, 47, 0.63, 0.29, 0.18, 'triangle');
  }
  if (cue === 'finish') {
    tone(300, 1820, 0.56, 0.28);
    tone(84, 40, 0.52, 0.72);
    tone(3000, 500, 0.67, 0.21, 0, 'noise');
  }
}
