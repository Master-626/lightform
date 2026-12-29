import { tones, TAU, clamp, randomSource } from './scene.js';
import { read, save } from './audio.js';

export const palettes = [
  [
    [1, 0.016, 0.034],
    [1, 0.12, 0.005],
    [1, 0.42, 0.015],
    [1, 0, 0.17],
  ],
  [
    [0, 0.59, 1],
    [0, 0.12, 1],
    [0.015, 1, 0.72],
    [0.06, 0.27, 1],
  ],
  [
    [1, 0.46, 0.042],
    [0.33, 0.108, 0.009],
    [1, 0.74, 0.21],
    [0.43, 0.17, 0.02],
  ],
  [
    [0.13, 0.006, 1],
    [1, 0.009, 0.44],
    [0.5, 0.008, 1],
    [0.004, 0.65, 1],
    [0.01, 1, 0.56],
    [1, 0.28, 0.02],
  ],
];
const wakes = [
  [0, 0.17, 1],
  [0.73, 0.004, 1],
];
const gold = [1, 0.53, 0.031],
  red = [1, 0.004, 0.084];
const len = Math.hypot;
const dist = (a, b) => len(a.x - b.x, a.y - b.y);
const pilot = (id, x, y) => ({
  id,
  x,
  y,
  vx: 0,
  vy: 0,
  angle: id ? Math.PI : 0,
  r: 19,
  trail: [],
  cd: 0,
  dash: 0,
  blink: 0,
  target: null,
});
function limit(p, v) {
  let l = len(p.vx, p.vy);
  if (l > v) {
    p.vx *= v / l;
    p.vy *= v / l;
  }
}
function confine(p, x, y, w, h, damp = 0.78) {
  if (p.x < x || p.x > w) {
    p.x = clamp(p.x, x, w);
    p.vx *= -damp;
  }
  if (p.y < y || p.y > h) {
    p.y = clamp(p.y, y, h);
    p.vy *= -damp;
  }
}
export class Arena {
  constructor(ink, sound, onFinish) {
    this.ink = ink;
    this.sound = sound;
    this.finish = onFinish;
    this.best = +read('best', 0) || 0;
    this.palette = 3;
    this.keys = new Set();
    this.touches = new Map();
    this.mode = 'title';
    this.over = false;
    this.paused = false;
    this.pilots = [];
    this.effects = [];
    this.orbs = [];
    this.wells = [];
    this.time = 0;
    this.clock = 0;
    this.shake = 0;
    this.flash = 0;
  }
  size(width, height, inset = 0) {
    const oldW = this.w,
      oldH = this.h,
      wasWide = this.wide;
    this.scale = Math.min(width, height) / 540;
    this.w = width / this.scale;
    this.h = height / this.scale;
    this.wide = width >= height;
    this.long = Math.max(this.w, this.h);
    this.safeTop = Math.max(0, inset / this.scale - 20);
    this.top = 106 + this.safeTop;
    this.reach = this.long * 0.31 + 104;
    if (!oldW || this.mode === 'title') return;
    this.release();
    if (this.mode === 'duel' && this.wide !== wasWide) {
      this.serve();
      return;
    }
    for (let a of [
      ...this.pilots,
      ...this.orbs,
      ...this.wells,
      ...(this.mode === 'duel' ? [this.core] : []),
    ]) {
      a.x *= this.w / oldW;
      a.y *= this.h / oldH;
      if (this.mode === 'solo') a.y = clamp(a.y, this.top + 32, this.h - 34);
      if (a.trail) a.trail = [];
    }
    this.effects = [];
    this.beam = null;
    this.focus = null;
  }
  release() {
    this.keys.clear();
    this.touches.clear();
    for (let p of this.pilots) p.target = null;
  }
  start(mode) {
    this.release();
    this.keyboardActive = false;
    this.ink.clear();
    this.mode = mode;
    this.paused = false;
    this.over = false;
    this.score = 0;
    this.time = 0;
    this.clock = 0;
    this.stop = 0;
    this.shake = 0;
    this.flash = 0;
    this.bestAtStart = this.best;
    this.pilots = [];
    this.effects = [];
    this.orbs = [];
    this.wells = [];
    this.banner = null;
    this.focus = null;
    this.zenIdle = 0;
    this.brush = 0;
    this.rng = randomSource(4021);
    let w = this.w,
      h = this.h;
    if (mode === 'solo') {
      const p = pilot(0, 0.39 * w, this.top + (h - this.top) * 0.58);
      this.pilots = [p];
      p.vx = 122;
      p.vy = -95;
      this.lives = 3;
      this.combo = 0;
      this.comboTime = 0;
      this.peak = 0;
      this.rage = 0;
      this.fever = 0;
      this.dashCount = 0;
      this.wave = 1;
      this.nextWell = 3.5;
      this.nextBeam = 6.4;
      this.beam = null;
      const coords = [
        [0.56, 0.49],
        [0.74, 0.33],
        [0.28, 0.22],
        [0.16, 0.48],
        [0.31, 0.82],
        [0.7, 0.77],
      ];
      for (let [x, y] of coords) this.newOrb(w * x, this.top + (h - this.top) * y);
      this.addWell(0.77 * w, this.top + (h - this.top) * 0.6, 7.5, false);
      this.addWell(0.25 * w, this.top + (h - this.top) * 0.34, 5.8, false);
      this.burst(p, 0, 22, 0.3);
      this.dye(p, 37, tones[0].ink, 0.82, -0.8, 0.6, 0.2, 1);
    } else if (mode === 'duel') {
      this.points = [0, 0];
      this.afterGoal = 0;
      this.serve();
    } else if (mode === 'zen') this.seedInk();
  }
  serve() {
    this.core = { x: this.w / 2, y: this.h / 2, vx: 0, vy: 0, r: 19, trail: [], last: -1 };
    this.pilots = [0, 1].map((i) => {
      const at = i ? 0.758 : 0.242;
      const p = pilot(i, this.wide ? this.w * at : 270, this.wide ? 270 : this.h * (1 - at));
      p.r = 24;
      p.angle = this.wide ? (i ? Math.PI : 0) : (i ? 0.5 : -0.5) * Math.PI;
      this.dye(p, 42, tones[i].ink, 0.85, 0, 0, 0.68, i ? 1 : -1);
      return p;
    });

    this.burst(this.core, 2, 20, 0.3);
  }
  saveScore() {
    if (this.mode === 'solo' && this.score > this.best) {
      this.best = this.score;
      save('best', this.best);
    }
  }
  dye(p, r, color, power = 1, vx = 0, vy = 0, burst = 0, spin = 0) {
    this.ink.splash(p.x * this.scale, p.y * this.scale, r * this.scale, color, power, vx, vy, burst, spin);
  }
  burst(p, id, n, speed = 1) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU,
        v = (72 + Math.random() * 408) * speed;
      const life = 0.19 + Math.random() * 0.49;
      this.effects.push({
        type: 'chip',
        x: p.x,
        y: p.y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        id,
        r: 1.2 + Math.random() * 2.7,
        life,
        max: life,
      });
    }
  }
  ripple(p, id, r, life = 0.48) {
    this.effects.push({ type: 'ring', id, x: p.x, y: p.y, r, life, max: life });
  }
  pop(p, text, id = 2) {
    // A dash often exits through the top of the pickup. Put the award on
    // the open side of that path and keep the landing zone unobstructed.
    const pilot = this.pilots[0];
    const vertical = Math.abs(pilot.vy) > Math.abs(pilot.vx) * 0.6;
    const side = p.x < this.w * 0.5 ? 1 : -1;
    this.effects.push({
      type: 'pop',
      id,
      x: clamp(p.x + (vertical ? side * 99 : 0), 54, this.w - 54),
      y: p.y + (vertical ? -8 : p.y < this.top + 90 ? 90 : -53),
      text,
      life: 0.72,
      max: 0.72,
    });
  }
  impact(size, freeze) {
    this.shake = Math.max(this.shake, size);
    this.flash = Math.max(this.flash, size * 0.017);
    this.stop = Math.max(this.stop, freeze);
  }
  bannerFor(text, id, duration) {
    this.banner = { text, id, max: duration, time: duration };
  }
  update(real) {
    if (this.paused || this.over) return;
    this.clock += real;
    this.shake = Math.max(0, this.shake - real * 32);
    this.flash = Math.max(0, this.flash - real * 0.84);
    for (const a of this.effects) {
      a.life -= real;
      if (a.type === 'chip') {
        a.x += a.vx * real;
        a.y += a.vy * real;
        a.vx *= Math.exp(-4 * real);
        a.vy *= Math.exp(-4 * real);
      } else if (a.type === 'pop') a.y -= 56 * real;
    }
    this.effects = this.effects.filter((a) => a.life > 0);
    if (this.banner && (this.banner.time -= real) < 0) this.banner = null;
    if (this.stop > 0) {
      this.stop -= real;
      return;
    }
    // Short substeps keep fast dashes and goal crossings inside collision bounds.
    let steps = Math.ceil(real * 100);
    for (let i = 0; i < steps && !this.over && this.stop <= 0; i++) {
      const dt = real / steps;
      this.time += dt;
      if (this.mode === 'solo') this.solo(dt);
      if (this.mode === 'duel') this.duel(dt);
    }
    if (this.mode === 'zen') this.paint(real);
    for (const p of this.pilots) {
      const sign = p.id ? -1 : 1;
      const k = Math.min(1, len(p.vx, p.vy) / 200);
      const tint = this.mode === 'solo' && this.fever > 0 ? gold : tones[p.id].ink;
      const dx = p.vx * real * 0.021,
        dy = p.vy * real * 0.021;
      this.dye(
        p,
        p.dash ? 39 : 28,
        tint,
        real * (0.67 + 10 * k),
        -dx,
        -dy,
        0.65 * real,
        sign * real * (2.8 + k)
      );
      const a = this.time * 4.8 * sign;
      this.dye(
        { x: p.x + Math.cos(a) * 30, y: p.y + Math.sin(a) * 30 },
        14,
        tint === gold ? gold : wakes[p.id],
        real * 4.6,
        -dx * 0.4 - Math.sin(a) * real * 3,
        -dy * 0.4 + Math.cos(a) * real * 3,
        real,
        real * sign * 4
      );
    }
  }
  // Per-player target control and physical movement share the same bounds.
  drive(p, dt) {
    const duel = this.mode === 'duel';
    const { keys } = this;
    const key = (a, b) => +(keys.has(a) || (!duel && keys.has(b)));
    let dx = p.id
      ? +keys.has('ArrowRight') - keys.has('ArrowLeft')
      : key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft');
    let dy = p.id
      ? +keys.has('ArrowDown') - keys.has('ArrowUp')
      : key('KeyS', 'ArrowDown') - key('KeyW', 'ArrowUp');
    let speed = duel ? 329 : 270;
    if (!dx && !dy && p.target) {
      dx = p.target.x - p.x;
      dy = p.target.y - p.y;
      speed = Math.min(speed * 1.48, len(dx, dy) * 10);
    }
    const l = len(dx, dy) || 1;
    p.dash = Math.max(0, p.dash - dt);
    p.cd = Math.max(0, p.cd - dt);
    p.blink = Math.max(0, p.blink - dt);
    if (!p.dash) {
      if (dx || dy) {
        const follow = 1 - Math.exp(-dt * 15);
        p.vx += ((dx / l) * speed - p.vx) * follow;
        p.vy += ((dy / l) * speed - p.vy) * follow;
      } else {
        const drag = Math.exp(-dt * (duel ? 7 : 0.74));
        p.vx *= drag;
        p.vy *= drag;
        if (!duel && len(p.vx, p.vy) < 145) {
          p.vx += Math.cos(p.angle) * 110 * dt;
          p.vy += Math.sin(p.angle) * 110 * dt;
        }
      }
      limit(p, speed * 1.1);
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const r = p.r + 3;
    if (!duel) confine(p, r, this.top + r, this.w - r, this.h - r);
    else if (this.wide)
      confine(p, p.id ? this.w / 2 + r : r, r, p.id ? this.w - r : this.w / 2 - r, this.h - r, 0.28);
    else confine(p, r, p.id ? r : this.h / 2 + r, this.w - r, p.id ? this.h / 2 - r : this.h - r, 0.28);
    if (len(p.vx, p.vy) > 15) p.angle = Math.atan2(p.vy, p.vx);
    this.trace(p);
  }
  trace(p) {
    if (!p.trail.length || this.time - p.trail.at(-1).time > 0.012)
      p.trail.push({ x: p.x, y: p.y, time: this.time });
    while (p.trail.length && this.time - p.trail[0].time > 0.52) p.trail.shift();
  }
  newOrb(x, y) {
    if (x === undefined) {
      let r = this.rng,
        test;
      for (let n = 0; n < 48; n++) {
        x = 42 + r() * (this.w - 84);
        y = this.top + 45 + r() * (this.h - this.top - 115);
        test = { x, y };
        if (![...this.orbs, ...this.pilots, ...this.wells].some((a) => dist(a, test) < 110)) break;
      }
    }
    this.orbs.push({ x, y, a: this.rng() * TAU });
  }
  addWell(x, y, life, hunt) {
    this.wells.push({ x, y, r: 30, age: 0, life, hunt, angle: this.rng() * TAU });
  }
  nearestOrb() {
    const p = this.pilots[0];
    return this.orbs.reduce((a, b) => (dist(p, b) < dist(p, a) ? b : a));
  }
  dash(target) {
    let p = this.pilots[0];
    if (!p || p.cd > 0) return;
    if (!target) target = this.nearestOrb();
    const l = dist(p, target);
    if (l < 2) return;
    p.vx = ((target.x - p.x) / l) * 1260;
    p.vy = ((target.y - p.y) / l) * 1260;
    this.dashCount++;
    p.dash = clamp(l / 1260, 0.055, 0.183);
    p.cd = this.fever ? 0.18 : 0.43;
    this.burst(p, 0, 18, 0.8);
    this.ripple(p, 0, 77, 0.28);
    this.dye(p, 34, tones[0].ink, 1.04, -p.vx * 0.0009, -p.vy * 0.0009, 0.83, -1);
    this.sound.play('dash');
  }
  collect(orb) {
    this.combo = Math.min(12, this.combo + 1);
    this.peak = Math.max(this.peak, this.combo);
    this.comboTime = 2.7;
    let add = 100 * this.combo * (this.fever ? 2 : 1);
    this.score += add;
    if (!this.fever) this.rage = Math.min(100, this.rage + 13 + this.combo * 2);
    this.sound.play('orb', this.combo);
    this.burst(orb, 2, 31, 1.25);
    this.ripple(orb, 2, 92, 0.36);
    this.pop(orb, '+' + add);
    this.impact(2.2, 0.036);
    this.dye(orb, 30, gold, 1.03, 0, 0, 0.8, 0.81);
    if (this.rage >= 100 && !this.fever) {
      this.fever = 5;
      this.bannerFor('RAGE MODE!', 2, 1);
      this.impact(6, 0.079);
      this.sound.play('goal');
      this.ripple(orb, 2, 520, 0.8);
    }
    this.orbs.splice(this.orbs.indexOf(orb), 1);
    this.newOrb();
    this.saveScore();
  }
  hurt(reason) {
    const p = this.pilots[0];
    if (p.dash || p.blink || this.fever) return;
    this.lives--;
    p.blink = 1.55;
    this.combo = 0;
    this.comboTime = 0;
    this.rage = Math.max(0, this.rage - 23);
    this.burst(p, 1, 54, 1.5);
    this.ripple(p, 1, 150);
    this.impact(9, 0.09);
    this.dye(p, 46, red, 1.32, 0, 0, 1.25, -0.86);
    this.sound.play(this.lives ? 'ouch' : 'fail');
    if (this.lives) this.pop(p, 'OUCH!', 1);
    else {
      this.reason = reason;
      this.over = true;
      this.saveScore();
      this.finish();
    }
  }
  beamY(x) {
    const b = this.beam;
    return b.y + 13 * Math.sin(x / 89 + this.time * 3.2);
  }
  solo(dt) {
    const p = this.pilots[0];
    this.wave = 1 + Math.floor(this.time / 14);
    this.comboTime = Math.max(0, this.comboTime - dt);
    if (!this.comboTime) this.combo = 0;
    if (this.fever) {
      this.fever = Math.max(0, this.fever - dt);
      this.rage = this.fever * 20;
    }
    this.drive(p, dt);
    for (const orb of this.orbs) {
      if (dist(p, orb) < 37) {
        this.collect(orb);
        break;
      }
    }
    if (this.time > this.nextWell) {
      const a = this.rng() * TAU;
      const x = clamp(p.x + Math.cos(a) * 260, 54, this.w - 54);
      const y = clamp(p.y + Math.sin(a) * 260, this.top + 54, this.h - 54);
      this.addWell(x, y, 6.6, true);
      this.nextWell += Math.max(1.55, 3.38 - this.wave * 0.23);
    }
    for (let a of this.wells) {
      a.age += dt;
      const left = a.life - a.age;
      const f = clamp(a.age / 0.9, 0, 1) * clamp(left / 0.44, 0, 1);
      a.r = (36 + Math.min(15, this.wave * 2) + Math.cos(a.age * 3) * 2.5 + Math.max(0, 1 - left) * 35) * f;
      const dx = p.x - a.x,
        dy = p.y - a.y,
        l = len(dx, dy) || 0.1;
      if (a.hunt && a.age > 1.05) {
        const chase = dt * Math.min(143, 59 + this.wave * 10);
        a.x += (dx / l) * chase;
        a.y += (dy / l) * chase;
      }
      if (!p.dash && !this.fever) {
        const pull = Math.min(880, 13000000 / (l * l + 7400)) * dt * f;
        p.vx -= (dx / l) * pull;
        p.vy -= (dy / l) * pull;
      }
      if (l < 11 + a.r * 0.79 && a.age > 0.86) {
        this.hurt('well');
        p.vx = (dx / l) * 340;
        p.vy = (dy / l) * 340;
        a.age = a.life;
      }
      if (left <= 0) {
        this.burst(a, 1, 25);
        this.ripple(a, 1, 110);
        this.dye(a, 38, red, 0.77, 0, 0, 1.6, 0.6);
      }
    }
    this.wells = this.wells.filter((a) => a.life > a.age);
    if (this.time > this.nextBeam) {
      this.beam = { age: 0, gap: 100 + this.rng() * (this.w - 200), y: this.top + 22 };
      this.nextBeam += Math.max(3.4, 7.7 - 0.45 * this.wave);
      this.sound.play('swirl');
    }
    const b = this.beam;
    if (b) {
      b.age += dt;
      b.y =
        this.top + 22 + (Math.max(0, b.age - 1) * (this.h - this.top)) / Math.max(2, 3.6 - 0.18 * this.wave);
      if (b.age > 1 && Math.abs(p.x - b.gap) > 73 && Math.abs(p.y - this.beamY(p.x)) < 18) this.hurt('beam');
      if (b.y > this.h + 22) this.beam = null;
    }
  }
  // The mouths are in the middle of the short edges. X and Y exchange
  // roles on rotation. Positive attack always points toward the other goal.
  pulse(id) {
    const p = this.pilots[id],
      b = this.core;
    if (!p || p.cd || this.afterGoal > 0) return;
    p.cd = 0.68;
    this.ripple(p, id, this.reach, 0.69);
    this.burst(p, id, 27, 1.3);
    // Offset the three jets along a spiral. A stationary pilot should
    // read as the dark eye of a vortex even on consecutive pulses.
    const twist = id ? -1 : 1;
    this.dye(p, 30, tones[id].ink, 0.35, 0, 0, 0.15, twist);
    for (let i = 0; i < 3; i++) {
      const a = (TAU * i) / 3 + this.time * twist * 2.3;
      const r = 35 + 7 * i,
        heading = a + twist * 1.15;
      this.dye(
        { x: p.x + r * Math.cos(a), y: p.y + r * Math.sin(a) },
        18 + i * 3,
        tones[id].ink,
        1.46 - i * 0.22,
        1.48 * Math.cos(heading),
        1.48 * Math.sin(heading),
        0.14,
        twist * (0.9 + i * 0.16)
      );
    }
    this.sound.play('pulse');
    const l = dist(p, b);
    if (l > this.reach) return;
    const dx = (b.x - p.x) / (l || 1),
      dy = (b.y - p.y) / (l || 1);
    const sign = id ? -1 : 1;
    const mul = 1.12 - (0.51 * l) / this.reach;
    b.vx = b.vx * 0.37 + (dx * 693 + (this.wide ? sign * 200 : 0)) * mul + p.vx * 0.21;
    b.vy = b.vy * 0.37 + (dy * 693 - (this.wide ? 0 : sign * 200)) * mul + p.vy * 0.21;
    // Give straight serves a bank angle. Two idle pilots would otherwise
    // return a perfectly axial shot on the same line forever.
    const forward = this.wide ? b.vx : -b.vy,
      side = this.wide ? b.vy : b.vx;
    if (Math.abs(side) < Math.abs(forward) * 0.08) {
      const kick = ((forward * 216) / this.long) * ((this.points[0] + this.points[1]) % 2 ? 1 : -1);
      if (this.wide) b.vy = kick;
      else b.vx = kick;
    }
    b.last = id;
    this.burst(b, id, 19, 1.2);
    this.impact(4, 0.044);
  }
  goal(id) {
    this.points[id]++;
    const won = this.points[id] === 3;
    const b = this.core;
    this.dye(b, 69, tones[id].ink, 1.3, 0, 0, 1.7, 2);
    this.burst(b, id, 99, 2);
    this.ripple(b, id, 366, 0.84);
    this.impact(9, 0.098);
    this.sound.play('goal');
    this.bannerFor('P' + (id + 1) + ' SCORES!', id, 1.16);
    this.afterGoal = 1.18;
    if (won) this.winner = id;
  }
  duel(dt) {
    if (this.afterGoal > 0) {
      this.afterGoal -= dt;
      if (this.afterGoal <= 0) {
        if (this.points.includes(3)) {
          this.over = true;
          this.finish();
        } else this.serve();
      }
      return;
    }
    const b = this.core;
    for (let p of this.pilots) {
      this.drive(p, dt);
      const d = dist(p, b) || 0.01,
        dx = (b.x - p.x) / d,
        dy = (b.y - p.y) / d;
      if (d < b.r + p.r) {
        const into = (p.vx - b.vx) * dx + (p.vy - b.vy) * dy;
        b.x = p.x + (p.r + b.r) * dx;
        b.y = p.y + (p.r + b.r) * dy;
        if (into > 0) {
          const impulse = into * 1.7 + 57;
          b.vx += dx * impulse;
          b.vy += dy * impulse;
          b.last = p.id;
          this.burst(b, p.id, 12);
          this.sound.play('bump');
        }
      }
    }
    limit(b, 1140);
    const friction = Math.exp(-dt * 0.46);
    b.vx *= friction;
    b.vy *= friction;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    const along = this.wide ? b.x : this.h - b.y,
      cross = this.wide ? b.y : b.x;
    if ((along <= b.r || along >= this.long - b.r) && Math.abs(cross - 270) < 151)
      this.goal(along <= b.r ? 1 : 0);
    else {
      if (b.x < b.r || b.y < b.r || b.x > this.w - b.r || b.y > this.h - b.r) this.sound.play('bump');
      confine(b, b.r, b.r, this.w - b.r, this.h - b.r, 0.93);
    }
    this.trace(b);
  }
  fields(dt) {
    if (this.mode === 'solo') {
      for (const a of this.wells) {
        const f = a.age * 3 + a.angle;
        this.dye(
          { x: a.x + a.r * Math.cos(f), y: a.y + a.r * Math.sin(f) },
          33,
          red,
          dt * 4.22,
          -Math.sin(f) * dt * 6,
          Math.cos(f) * dt * 6,
          -dt * 3,
          dt * 5
        );
      }
      if (this.beam && this.beam.age > 1) {
        for (let x of [this.beam.gap - 80, this.beam.gap + 80])
          this.dye({ x, y: this.beamY(x) }, 28, red, 2.8 * dt, 0, 3 * dt);
      }
    } else if (this.mode === 'duel') {
      let b = this.core;
      if (b.last >= 0) this.dye(b, 21, tones[b.last].ink, dt * 3.3, -b.vx * dt * 0.01, -b.vy * dt * 0.01);
    }
  }
  seedInk() {
    const cols = palettes[this.palette];
    for (let i = 0; i < 6; i++) {
      const a = (i * TAU) / 6 + 0.38,
        f = 0.29 + 0.048 * Math.sin(a * 3.8);
      this.dye(
        { x: this.w / 2 + Math.cos(a) * this.w * f, y: this.h / 2 + Math.sin(a) * this.h * f },
        34,
        cols[i % cols.length],
        1.64,
        Math.sin(a) * 1.32,
        -Math.cos(a) * 1.32,
        0.04,
        i % 2 ? -0.82 : 0.64
      );
    }
    this.zenIdle = 0;
    this.brush = 0;
  }
  zenFX(kind, at) {
    const spot = at || this.focus || { x: this.w / 2, y: this.h / 2 };
    const colors = palettes[this.palette],
      spin = kind === 'vortex';
    const id = this.palette === 2 ? 2 : this.palette === 0 ? 1 : 0;
    for (let i = 0; i < 6; i++) {
      const a = (i * TAU) / 6;
      let x = Math.cos(a),
        y = Math.sin(a);
      this.dye(
        { x: spot.x + x * 64, y: spot.y + y * 64 },
        41,
        colors[(i + this.brush) % colors.length],
        0.94,
        spin ? -y * 1.45 : x * 1.8,
        spin ? x * 1.45 : y * 1.8,
        spin ? -0.4 : 1.26,
        spin ? 1.3 : 0.17
      );
    }
    if (!spin) {
      this.ripple(spot, id, 328, 0.81);
      this.burst(spot, id, 38, 2);
    }
    this.sound.play(spin ? 'swirl' : 'pulse');
    this.brush++;
  }
  paint(dt) {
    this.zenIdle += dt;
    const colors = palettes[this.palette];
    if (this.zenIdle < 6 && !this.touches.size) {
      const a = -this.time * 1.54;
      for (let i = 0; i < 2; i++) {
        const f = a + Math.PI * i,
          radius = 0.221 + 0.14 * Math.sin(this.time * 2.5);
        this.dye(
          { x: this.w * (0.5 + radius * Math.cos(f)), y: this.h * (0.5 + radius * Math.sin(f)) },
          30,
          colors[(i * 2 + Math.floor(-a * 1.7)) % colors.length],
          dt * 9,
          dt * 14 * Math.sin(f),
          -dt * 14 * Math.cos(f),
          dt * 1.2,
          dt * 4
        );
      }
    }
    for (const p of this.touches.values()) {
      const x = p.x - p.px,
        y = p.y - p.py,
        l = len(x, y),
        mag = Math.min(1.1, l * 0.022);
      const count = clamp(Math.ceil(l / 21), 1, 6);
      const color = colors[(p.pigment + Math.floor(p.travel / 128 + this.time * 1.5)) % colors.length];
      for (let j = 0; j < count; j++) {
        let a = { x: p.x - (x * j) / count, y: p.y - (y * j) / count };
        this.dye(
          a,
          24 + mag * 8,
          color,
          dt * 4.2 + mag * 0.51,
          (x / (l || 1)) * mag,
          (y / (l || 1)) * mag,
          dt * 4,
          (p.pigment % 2 ? -1 : 1) * dt * 7
        );
      }
      p.px = p.x;
      p.py = p.y;
      p.travel += l;
    }
  }
  touchStart(id, x, y) {
    this.keyboardActive = false;
    const at = { x, y, px: x, py: y, travel: 0, start: this.time, pigment: ++this.brush };
    if (this.mode === 'duel') {
      const index = +(this.wide ? x >= this.w / 2 : y < this.h / 2);
      at.owner = index;
      this.pilots[index].target = at;
      this.pulse(index);
    } else if (this.mode === 'solo') {
      this.pilots[0].target = at;
      this.dash(at);
    } else if (this.mode === 'zen') {
      this.focus = at;
      this.zenIdle = 99;
      const cols = palettes[this.palette];
      this.dye(at, 28, cols[this.brush % cols.length], 1, 0, 0, 0.66, 1.44);
    }
    this.touches.set(id, at);
  }
  touchEnd(id, cancel) {
    const p = this.touches.get(id);
    if (!p) return;
    if (this.mode === 'zen' && !cancel && p.travel < 8 && this.time - p.start < 0.25) this.zenFX('wave', p);
    for (let a of this.pilots) if (a.target === p) a.target = null;
    this.touches.delete(id);
  }
}
