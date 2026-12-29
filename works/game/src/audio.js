// All sound is made at runtime. The persistent voices and noise buffer belong
// to one context, shared by every run. Transients stop and disconnect themselves.
export class Sound {
  constructor() {
    this.muted = false;
    this.disabled = false;
  }
  unlock() {
    if (this.disabled) return;
    if (!this.ctx) {
      try {
        this.build();
      } catch (e) {
        this.disabled = true;
        return;
      }
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }
  build() {
    const c = (this.ctx = new AudioContext());
    const master = (this.master = c.createGain());
    master.gain.value = this.muted ? 0 : 0.46;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 5;
    comp.connect(master).connect(c.destination);
    this.out = comp;
    const gain = (v, dst) => {
      const g = c.createGain();
      g.gain.value = v;
      g.connect(dst);
      return g;
    };
    const osc = (type, hz, dst) => {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = hz;
      o.connect(dst);
      o.start();
      return o;
    };
    const echo = (this.echo = c.createDelay(1));
    echo.delayTime.value = 0.273;
    const feedback = gain(0.265, echo);
    echo.connect(feedback);
    echo.connect(gain(0.21, comp));
    // A slow, beating suspended chord swells independently of the rotor.
    this.pad = gain(0.19, comp);
    const air = c.createBiquadFilter();
    air.frequency.value = 960;
    air.Q.value = 0.6;
    air.connect(this.pad);
    osc('sine', 0.068, gain(256, air.frequency));
    [110, 164.81, 220.53, 277.18, 329.62, 493.88].forEach((pitch, i) => {
      const amp = gain(0.21 - i * 0.014, air);
      osc(i === 0 ? 'triangle' : 'sine', pitch, amp);
      osc('sine', 0.044 + i * 0.022, gain(0.089, amp.gain));
      if (i % 2 === 0) osc('sine', pitch * 1.0039, gain(0.39, amp));
    });
    this.drive = gain(0.0, comp);
    const filter = (this.filter = c.createBiquadFilter());
    filter.frequency.value = 140;
    filter.Q.value = 1.13;
    filter.connect(this.drive);
    this.motor = [
      osc('sawtooth', 45, filter),
      osc('triangle', 90, filter),
      osc('sine', 132, gain(0.22, filter)),
    ];
    const wind = c.createBiquadFilter();
    wind.type = 'bandpass';
    wind.Q.value = 0.69;
    wind.frequency.value = 450;
    this.wind = wind;
    this.gust = gain(0, comp);
    wind.connect(this.gust);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const samples = this.noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    src.connect(wind);
    src.start();
  }
  update(run) {
    if (!this.ctx || this.disabled) return;
    const t = this.ctx.currentTime;
    const glide = (a, b, k = 0.075) => a.setTargetAtTime(b, t, k);
    const running = run.mode === 'play',
      playing = running || run.mode === 'crash';
    const v = playing ? run.speed / 93 : 0,
      b = running ? run.boost : 0;
    glide(this.drive.gain, playing ? 0.086 + v * 0.047 : 0);
    glide(this.filter.frequency, 125 + 255 * v + b * 231);
    for (let i = 0; i < 3; i++) glide(this.motor[i].frequency, (i + 1) * (36 + v * 56) + i * 1.22 + 2 * b);
    glide(this.gust.gain, 0.013 + 0.103 * v + 0.121 * b);
    glide(this.wind.frequency, 330 + v * 550 + b * 730);
    glide(this.pad.gain, run.mode === 'paused' ? 0.06 : running ? 0.206 : 0.169, 0.28);
  }
  toggle() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.46, this.ctx.currentTime, 0.017);
  }
  voice(type, hz, end, level, time, delay = 0, wet = 0) {
    const c = this.ctx,
      t = c.currentTime + delay;
    const amp = c.createGain(),
      src = type === 'noise' ? c.createBufferSource() : c.createOscillator();
    let f, filter;
    if (type === 'noise') {
      src.buffer = this.noise;
      filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 0.78;
      f = filter.frequency;
      src.connect(filter).connect(amp);
    } else {
      src.type = type;
      f = src.frequency;
      src.connect(amp);
    }
    f.setValueAtTime(hz, t);
    f.exponentialRampToValueAtTime(end, t + time * 0.86);
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.linearRampToValueAtTime(level, t + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + time);
    amp.connect(this.out);
    const send = wet ? c.createGain() : null;
    if (send) {
      send.gain.value = wet;
      amp.connect(send).connect(this.echo);
    }
    src.onended = () => {
      src.disconnect();
      amp.disconnect();
      filter?.disconnect();
      send?.disconnect();
    };
    src.start(t);
    src.stop(t + time + 0.03);
  }
  play(event, combo = 0) {
    if (!this.ctx || this.disabled || this.muted || document.hidden) return;
    const tone = (...a) => this.voice(...a);
    switch (event) {
      case 'start':
      case 'boost':
        tone('sine', event === 'start' ? 84 : 115, 436, 0.22, 0.512, 0, 0.42);
        tone('noise', 180, 4750, 0.36, 0.79, 0.0, 0.11);
        tone('triangle', 293, 687, 0.051, 0.61, 0.082);
        break;
      case 'pickup': {
        const f = [660, 740, 830, 988, 1108][(combo - 1) % 5];
        tone('sine', f, f * 1.006, 0.184, 0.392, 0, 0.54);
        tone('sine', f * 1.5, f * 2, 0.057, 0.253, 0.041, 0.3);
        break;
      }
      case 'smash':
      case 'hit':
        tone('noise', event === 'smash' ? 6200 : 2800, 68, 0.92, 0.72);
        tone('triangle', 172, 32, 0.72, 0.57);
        if (event === 'hit') tone('sawtooth', 238, 41, 0.136, 0.42, 0.047);
        else tone('sine', 587, 1174, 0.15, 0.25, 0.046, 0.46);
        break;
      case 'over':
        tone('sine', 220, 164, 0.35, 0.68, 0, 0.42);
        tone('sine', 110, 82, 0.38, 1.22, 0.167, 0.59);
        break;
      case 'paused':
      case 'play':
      case 'menu':
        tone('sine', 440, event === 'paused' ? 330 : 880, 0.12, 0.21, 0, 0.24);
    }
  }
}
