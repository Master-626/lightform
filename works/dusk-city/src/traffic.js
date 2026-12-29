import { STEP, PI, random, clamp, mod } from './geometry.js';

const HALF = 12,
  GO = 8,
  CAUTION = 2.3;
export const signalCode = `
float signal(float offset) {
  float t=mod(uTime+offset,${HALF * 2}.0);
  return t<${GO}.0 ? 0.0 : (t<${GO + CAUTION} ? 1.0 : 2.0);
}
vec3 lampColor(float lamp) {
  if(lamp<.5) return vec3(.014,1.,.5);
  if(lamp<1.5) return vec3(1.,.39,.004);
  return vec3(1.,.023,.008);
}`;
// Give the two roads opposite halves of the cycle, with an all-red
// clearance before the other approach gets a green.
export function phase(i, j, east) {
  return mod(16 + i * 5.4 - j * 6.9 + (east ? HALF : 0), HALF * 2);
}
const END = STEP * 6.5,
  LENGTH = 2 * END,
  DT = 1 / 30,
  START = -36 / DT,
  INTERVAL = 60 / DT;

// Queue ordinary tasks, not prioritized continuations that can starve the
// browser's load event. Closing the ports also lets offline scripts exit.
const yieldInput = () => new Promise((resolve) => {
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = () => {
    port1.close();
    port2.close();
    resolve();
  };
  port2.postMessage(null);
});
const paints = [
  [0.88, 0.87, 0.8],
  [0.7, 0.76, 0.79],
  [0.028, 0.04, 0.065],
  [0.12, 0.165, 0.24],
  [0.65, 0.05, 0.045],
  [0.14, 0.36, 0.39],
  [0.027, 0.026, 0.03],
  [0.24, 0.26, 0.3],
  [0.04, 0.075, 0.19],
  [0.41, 0.43, 0.46],
];
export class Traffic {
  vehicles = [[], [], []];
  glows = [];
  pools = [];
  checkpoints = new Map();
  constructor(seed) {
    this.seed = seed;
    this.reset();
  }
  reset() {
    const rng = random(this.seed + 1617);
    this.lanes = [];
    let id = 0;
    for (let east = 0; east < 2; east++)
      for (let road = -5; road <= 5; road++)
        for (const dir of [-1, 1])
          for (const outside of [0, 1]) {
            const line = [],
              count = Math.floor((road === 0 ? 26 : 17) + rng() * 9 - outside * 4),
              interval = LENGTH / count,
              start = rng() * interval;
            for (let n = 0; n < count; n++) {
              const style = rng() < 0.14 ? 2 : rng() < 0.31 ? 1 : 0;
              const color =
                style === 2
                  ? rng() < 0.6
                    ? [1, 0.42, 0.022]
                    : [0.026, 0.055, 0.074]
                  : paints[Math.floor(rng() * paints.length)];
              line.push({
                plate: mod(this.seed % 10000 + 7291 * ++id, 10000),
                distance: 0,
                s: mod(start + interval * (n + rng() * 0.58), LENGTH) - END,
                v: 7,
                top: 9 + rng() * 4.2 - outside * 1.3,
                braking: false,
                style,
                color,
                delta: 0,
              });
            }
            this.lanes.push({
              line,
              east,
              dir,
              road,
              // The next stop line ranges from junction -6 through +7.
              phases: Array.from({ length: 14 }, (_, j) =>
                east ? phase((j - 6) * dir, road, true) : phase(road, (j - 6) * dir, false)),
              across: road * STEP + (east ? -dir : dir) * (outside ? 6 : 2.05),
              yaw: east ? (-dir * PI) / 2 : dir < 0 ? 0 : PI,
            });
          }
    this.count = id;
    this.tick = START;
    this.checkpoints.clear();
    this.save();
  }
  save() {
    // Only these four values per car survive between decision steps. Keep
    // full precision so cache hits take exactly the same path as cold seeks.
    const data = new Float64Array(4 * this.count);
    let i = 0;
    for (const { line } of this.lanes) {
      for (const car of line) {
        data[i++] = car.s;
        data[i++] = car.v;
        data[i++] = car.distance;
        data[i++] = +car.braking;
      }
    }
    this.checkpoints.set(this.tick, data);
  }
  restore(tick) {
    const data = this.checkpoints.get(tick);
    let i = 0;
    for (const { line } of this.lanes) {
      for (const car of line) {
        car.s = data[i++];
        car.v = data[i++];
        car.distance = data[i++];
        car.braking = !!data[i++];
      }
    }
    this.tick = tick;
  }
  step() {
    const time = this.tick * DT;
    for (const lane of this.lanes) {
      const { line, phases } = lane;
      // All drivers decide from the same snapshot before anyone advances.
      for (let n = 0; n < line.length; n++) {
        const car = line[n],
          lead = line[(n + 1) % line.length];
        const gap = mod(lead.s - car.s, LENGTH) - 6.28;
        const junction = Math.ceil((car.s + 16.7) / STEP),
          left = Math.max(0, junction * STEP - 16.7 - car.s);
        const p = phases[junction + 6];
        const t = mod(time + p, 2 * HALF);
        let limit = Math.min(
          car.top,
          Math.sqrt(Math.max(0, lead.v ** 2 + 6.5 * gap)),
          Math.max(0, lead.v + gap * 0.76 - 1.35),
        );
        let stop = Infinity;
        if (t >= GO + CAUTION || (t >= GO && left >= car.v ** 2 / 8.8 - 1e-6)) {
          stop = left;
          limit = Math.min(limit, Math.sqrt(7.8 * left));
        }
        const v = clamp(limit, Math.max(0, car.v - 5 * DT), car.v + 2.85 * DT);
        car.delta = Math.max(0, Math.min(gap + 0.45, stop, v * DT));
        car.braking = car.v > v + 0.02 || v < 0.5;
        car.next = car.delta / DT;
      }
      for (const c of line) {
        c.s += c.delta;
        c.distance += c.delta;
        c.v = c.next;
        if (c.s >= END) c.s -= LENGTH;
      }
    }
    this.tick++;
    // One per minute of the documented seek range, even for indefinite playback.
    if (this.tick % INTERVAL === 0 && this.tick <= 60 * INTERVAL && !this.checkpoints.has(this.tick))
      this.save();
  }
  async seek(time, progress = () => {}, cancelled = () => false) {
    if (!Number.isFinite(time) || time < START * DT) throw new RangeError('Invalid simulation time');
    let best = START;
    for (const tick of this.checkpoints.keys()) {
      if (tick * DT <= time && tick > best) best = tick;
    }
    if (time < this.tick * DT || best > this.tick) this.restore(best);
    const start = this.tick;
    let deadline = performance.now() + 6;
    while ((this.tick + 1) * DT <= time) {
      this.step();
      if (performance.now() >= deadline) {
        progress((this.tick - start) / (time / DT - start));
        await yieldInput();
        if (cancelled()) return false;
        deadline = performance.now() + 6;
      }
    }
    return true;
  }
  async update(time, view, test) {
    await this.seek(time);
    this.frame(time, view, test);
  }
  frame(time, view, test) {
    // Synchronous draw calls may only advance a few ticks. Loading and
    // scrubbing prepare longer jumps with seek() before submitting a frame.
    if (time < this.tick * DT || time > (this.tick + 8) * DT)
      throw new RangeError('Seek before rendering a distant frame');
    while ((this.tick + 1) * DT <= time) this.step();
    for (const v of this.vehicles) v.length = 0;
    this.glows.length = this.pools.length = 0;
    const range = 305 + clamp((view.eye[1] - 51) / 100) * 164;
    for (const { line, dir, east, across, yaw } of this.lanes) {
      for (const car of line) {
        const partial = car.v * (time - this.tick * DT);
        const along = dir * (car.s + partial),
          x = east ? along : across,
          z = east ? across : along;
        if (!view.visible(x, 0.75, z, 5, range) || !test(x, 0.85, z, 2.6, 0.91)) continue;
        const brake = car.braking ? 1 : 0.23;
        const spin = mod((car.distance + partial) / 0.336, PI * 2);
        this.vehicles[car.style].push(x, 0, z, yaw, 1, 1, 1, 0, ...car.color, brake, car.plate, spin, car.style, 0);
        const dx = east ? dir : 0,
          dz = east ? 0 : dir;
        const front = (view.eye[0] - x) * dx + (view.eye[2] - z) * dz > 0;
        for (let side of [-0.63, 0.63]) {
          const d = front ? 2.27 : -2.26;
          this.glows.push(
            x + dx * d + dz * side,
            0.69,
            z + dz * d - dx * side,
            yaw + (front ? PI : 0),
            front ? 2.7 : 1.9,
            2,
            1,
            1,
            ...(front ? [0.74, 0.88, 1] : [1, 0.014, 0.003]),
            front ? 1.85 : brake + 0.45,
            0,
            0,
            0,
            0,
          );
        }
        this.pools.push(x, 0.022, z, yaw, 3, 1, 1, 0, 1, 0.05, 0.014, brake, 0, 0, 0, 0);
      }
    }
  }
}
