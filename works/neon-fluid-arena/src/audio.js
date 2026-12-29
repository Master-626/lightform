// Small one-shot patches. All nodes have finite envelopes and a scheduled stop.
export function read(key, fallback) {
  try {
    return localStorage.getItem('arena.' + key) ?? fallback;
  } catch {
    return fallback;
  }
}
export function save(key, value) {
  try {
    localStorage.setItem('arena.' + key, String(value));
  } catch {}
}
export class AudioFX {
  muted = read('mute', '0') === '1';
  unlock() {
    if (this.muted) return;
    if (!this.ctx) {
      const Factory = window.AudioContext || window.webkitAudioContext;
      if (!Factory) return;
      this.ctx = new Factory();
      this.out = this.ctx.createGain();
      this.out.gain.value = 0.44;
      this.out.connect(this.ctx.destination);
      const n = this.ctx.sampleRate * 0.45;
      this.noise = this.ctx.createBuffer(1, n, this.ctx.sampleRate);
      let buf = this.noise.getChannelData(0),
        z = 0;
      for (let i = 0; i < n; i++) buf[i] = z = z * 0.69 + (Math.random() - 0.5) * 0.52;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }
  toggle() {
    this.muted = !this.muted;
    save('mute', +this.muted);
    if (this.out) this.out.gain.value = this.muted ? 0 : 0.44;
    this.unlock();
    this.play('tap');
  }
  play(event, n = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const sound = (wave, hz1, hz2, len, volume, delay = 0) => {
      let source, pitch;
      const amp = ctx.createGain(),
        t = ctx.currentTime + delay;
      if (wave === 'noise') {
        source = ctx.createBufferSource();
        source.buffer = this.noise;
        let filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        pitch = filter.frequency;
        source.connect(filter);
        filter.connect(amp);
      } else {
        source = ctx.createOscillator();
        source.type = wave;
        pitch = source.frequency;
        source.connect(amp);
      }
      pitch.setValueAtTime(hz1, t);
      pitch.exponentialRampToValueAtTime(hz2, t + len);
      amp.gain.setValueAtTime(0.0001, t);
      amp.gain.exponentialRampToValueAtTime(volume, t + 0.008);
      amp.gain.exponentialRampToValueAtTime(0.0001, t + len);
      amp.connect(this.out);
      source.start(t);
      source.stop(t + len + 0.02);
    };
    switch (event) {
      case 'tap':
        sound('sine', 420, 920, 0.12, 0.23);
        break;
      case 'orb':
        sound('sine', 540 + 70 * n, 990 + n * 119, 0.21, 0.32);
        sound('triangle', 1340 + n * 185, 1120 + n * 169, 0.31, 0.1, 0.035);
        break;
      case 'dash':
        sound('noise', 800, 8600, 0.21, 0.49);
        sound('triangle', 370, 80, 0.22, 0.19);
        break;
      case 'pulse':
        sound('sine', 255, 34, 0.47, 0.72);
        sound('noise', 4900, 90, 0.41, 0.44);
        break;
      case 'ouch':
        sound('sawtooth', 223, 47, 0.21, 0.24);
        sound('noise', 4500, 215, 0.26, 0.65);
        break;
      case 'fail':
        sound('square', 192, 57, 0.35, 0.17);
        sound('triangle', 144, 35, 0.65, 0.36, 0.15);
        break;
      case 'goal':
        sound('triangle', 225, 1230, 0.35, 0.35);
        sound('sine', 1400, 610, 0.53, 0.25, 0.12);
        sound('noise', 7930, 166, 0.32, 0.35);
        break;
      case 'bump':
        sound('sine', 360, 74, 0.12, 0.32);
        break;
      case 'swirl':
        sound('sine', 160, 690, 0.6, 0.19);
        sound('noise', 2100, 90, 0.4, 0.2);
        break;
    }
  }
}
