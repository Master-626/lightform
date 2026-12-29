// Distance is in metres. Simulation steps are independent of the display rate.
import { clamp, damp, mix, rng, seed, smooth } from './graphics.js';

const rows = 7,
  cells = 5,
  width = 4.66667;
const formations = [
  [0, 2, 4],
  [1, 2],
  [0, 1, 3],
  [2, 3],
  [1, 3],
  [0, 2, 3],
  [1, 2, 4],
  [0, 1, 4],
  [0, 3, 4],
  [0, 1, 2],
  [2, 3, 4],
];
const messages = { pickup: '', hit: 'SHIELD LOST', smash: 'BREAK', empty: 'BOOST EMPTY' };

export class Run {
  constructor(emit, pilot = false) {
    this.emit = emit;
    this.pilot = pilot;
    // Each row owns exactly three barriers and five collectible slots.
    this.waves = Array.from({ length: rows }, () => ({
      s: 0,
      gap: 0,
      blocks: Array.from({ length: 3 }, () => ({ x: 0, active: false })),
      gems: Array.from({ length: cells }, () => ({ x: 0, s: 0, active: false })),
    }));
    this.reset();
  }
  reset() {
    Object.assign(this, {
      mode: 'title',
      time: 0,
      runTime: 0,
      modeTime: 0,
      menu: 1,
      s: 0,
      x: 0,
      vx: 0,
      camX: 0,
      speed: 0,
      peak: 0,
      boost: 0,
      boosting: false,
      lock: false,
      charge: 0.57,
      health: 3,
      hit: 0,
      pickup: 0,
      shake: 0,
      points: 0,
      total: 0,
      gems: 0,
      streak: 0,
      notice: '',
      age: 1,
      destroyed: 0,
      waveNumber: 0,
      lastGap: 0,
      lastWave: 0,
      finalDistance: 0,
      invincible: 0,
      slow: 0,
      bank: 0,
    });
    this.rand = rng(seed + 13);
    for (const row of this.waves) this.place(row);
  }
  place(row) {
    const i = this.waveNumber++;
    const diff = smooth(i / 24);
    const span = i === 0 ? 136 : mix(115, 84, diff) + this.rand() * 16;
    row.s = this.lastWave + span;
    const lane = (n) => clamp((n - 2) * width, -8.72, 8.72);
    let layout;
    if (i < 6) layout = [[2], [1], [3, 2], [4, 0], [1, 2], [3, 1]][i];
    else {
      layout = formations[Math.floor(this.rand() * formations.length)];
      // Late waves always leave at least two paths open.
      if (i < 10 && layout.length === 3) layout = layout.slice(1);
      if (i > 16 && layout.length === 2) layout = formations[5 + (i % 6)];
    }
    row.blocks.forEach((b, j) => {
      b.active = j < layout.length;
      b.x = b.active ? lane(layout[j]) : 0;
    });
    const possible = [];
    for (let k = 0; k < 5; k++) if (!layout.includes(k)) possible.push(lane(k));
    let safe = possible.filter(
      (v) => Math.abs(v - this.lastGap) <= width * 2.02 && Math.abs(v - this.lastGap) > 1,
    );
    if (!safe.length) safe = possible.filter((v) => Math.abs(v - this.lastGap) < width * 2.02);
    if (!safe.length) safe = possible;
    row.gap = i < 6 ? lane([1, 3, 4, 2, 3, 2][i]) : safe[Math.floor(this.rand() * safe.length)];
    row.from = this.lastGap;
    row.start = this.lastWave;
    for (let j = 0; j < cells; j++) {
      const g = row.gems[j];
      g.s = row.start + span * (0.25 + j * 0.125);
      g.x = mix(this.lastGap, row.gap, smooth((g.s - row.start - span * 0.19) / (span * 0.45)));
      g.active = true;
    }
    this.lastGap = row.gap;
    this.lastWave = row.s;
  }
  begin() {
    this.reset();
    this.mode = 'play';
    this.speed = 22;
    this.emit('start');
  }
  toggle() {
    if (this.mode === 'paused' || this.mode === 'play') {
      this.mode = this.mode === 'play' ? 'paused' : 'play';
      this.emit(this.mode);
    }
  }
  show(name, value) {
    this.notice = (messages[name] + (value ? '  +' + value : '')).trim();
    this.noticeKind = name;
    this.age = 0;
  }
  take(g) {
    g.active = false;
    this.gems++;
    this.streak++;
    const pts = this.boosting ? 50 : 25;
    this.points += pts;
    this.pickup = 0.64;
    this.charge = Math.min(1, this.charge + 0.091);
    this.show('pickup', pts);
    this.emit('pickup', g);
  }
  crash(block) {
    block.active = false;
    if (this.boosting) {
      this.points += 100;
      this.destroyed++;
      this.shake = 0.112;
      this.pickup = 1.2;
      this.show('smash', 100);
      this.emit('smash', block);
      return;
    }
    if (this.invincible > 0) return;
    this.health--;
    this.invincible = 1.51;
    this.streak = 0;
    this.hit = 1;
    this.slow = 1;
    this.shake = 0.38;
    this.show('hit', 0);
    this.emit('hit', block);
    if (this.health === 0) {
      this.mode = 'crash';
      this.modeTime = 0;
      this.finalDistance = Math.floor(this.s);
      this.boosting = false;
      this.pickup = 0;
    }
  }
  autopilot(input) {
    let target = null;
    for (const row of this.waves) if (row.s > this.s && (!target || row.s < target.s)) target = row;
    if (!target) return;
    const q = (this.s - target.start + this.speed * 0.14) / (target.s - target.start);
    input.target = mix(target.from, target.gap, smooth((q - 0.19) / 0.45));
    input.boost = this.runTime > 4.4 && this.runTime % 8.3 < 6.17 && this.runTime % 8.3 > 4.4;
    // Drift into one block during the first overdrive.
    if (this.boosting && this.waveNumber === 8 && q > 0.62) input.target = -width;
  }
  tick(dt, input) {
    if (this.mode === 'paused') return;
    this.time += dt;
    this.modeTime += dt;
    this.hit = damp(this.hit, 0, 5.3, dt);
    this.pickup = damp(this.pickup, 0, 6.6, dt);
    this.shake = damp(this.shake, 0, 6.9, dt);
    this.age += dt;
    if (this.mode === 'title') return;
    if (this.mode === 'over') {
      this.menu = smooth((this.modeTime + 0.33) / 1.28);
      return;
    }
    if (this.mode === 'crash') {
      this.speed = damp(this.speed, 0, 5.5, dt);
      this.s += this.speed * dt;
      this.vx = damp(this.vx, 0, 6, dt);
      this.menu = smooth(Math.max(0, this.modeTime - 0.49) / 1.28);
      if (this.modeTime > 0.82) {
        this.mode = 'over';
        this.modeTime = 0;
        this.speed = 0;
        this.emit('over');
      }
      return;
    }
    this.menu = 1 - smooth(this.runTime / 0.94);
    this.runTime += dt;
    this.invincible = Math.max(0, this.invincible - dt);
    this.slow = damp(this.slow, 0, 3, dt);
    if (this.pilot) this.autopilot(input);
    if (this.charge > 0.18) this.lock = false;
    const firing = input.boost && !this.lock && this.charge > 0;
    if (firing && !this.boosting) {
      this.emit('boost');
      this.shake = 0.046;
    }
    this.boosting = firing;
    this.charge = clamp(this.charge + (firing ? -0.414 : 0.016) * dt);
    if (!this.charge) {
      this.lock = true;
      this.show('empty', 0);
    }
    this.boost = damp(this.boost, firing ? 1 : 0, firing ? 6 : 5, dt);
    const increase = 1 - Math.exp(-this.runTime / 37);
    const speed = (39 + 34 * increase) * (1 + 0.53 * this.boost) * (1 - 0.63 * this.slow);
    this.speed = damp(this.speed, speed, 3.4, dt);
    this.peak = Math.max(this.peak, this.speed);
    this.s += dt * this.speed;
    const steer = input.target === null ? input.steer : clamp((input.target - this.x) * 0.45, -1, 1);
    this.vx = damp(this.vx, steer * (16.2 + increase * 3.8), steer === 0 ? 16 : 11, dt);
    this.x = clamp(this.x + this.vx * dt, -8.18, 8.18);
    if (this.x * this.vx > 0 && Math.abs(this.x) >= 8.18) this.vx = 0;
    this.camX = damp(this.camX, this.x, 7.7, dt);
    this.bank = damp(this.bank, this.vx, 11, dt);
    // Crossing tests use a finite depth on each object. A fixed 1/120 s step
    // keeps the fastest boosted displacement smaller than the test window.
    for (const row of this.waves) {
      if (row.s < this.s - 22) {
        this.place(row);
        continue;
      }
      if (row.start > this.s + 2) continue;
      for (const g of row.gems)
        if (g.active && Math.abs(g.s - this.s) < 2.26) {
          if (Math.abs(g.x - this.x) < 1.97) this.take(g);
        }
      if (Math.abs(row.s - this.s) < 2.18) {
        for (const b of row.blocks)
          if (b.active && Math.abs(b.x - this.x) < 2.85) {
            this.crash(b);
            if (this.mode === 'crash') break;
          }
      }
    }
    this.total = Math.floor(this.s) + this.points;
  }
}
