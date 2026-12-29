export function randomStream(seed) {
  let x = (seed ^ 0x7fa6a933) >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}

// Wavelengths in metres. Overlap the bands with complementary power windows.
const tiles = [230, 32, 4.45];
function initial(n, seed) {
  const variance = [];
  const field = new Float32Array(n * n * 3 * 4);
  for (let layer = 0; layer < 3; layer++) {
    const random = randomStream(seed + layer * 54321);
    const cell = 2 * Math.PI / tiles[layer];
    const direction = [-0.52, -0.31, -0.42][layer];
    const spread = [4.35, 2.62, 1.61][layer];
    const windX = Math.sin(direction), windZ = -Math.cos(direction);
    const split = [6.0, 0.85];
    // Normalize spectral energy in slope space to keep the roughness predictable.
    let energy = 0, amplitude = 0;
    const offset = layer * n * n * 4;
    for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) {
      const i = offset + (v * n + u) * 4;
      const x = u < n / 2 ? u : u - n;
      const z = v < n / 2 ? v : v - n;
      const radius = Math.hypot(x, z);
      const k = cell * radius;
      if (!radius || radius >= n * .48) continue;
      const cos = (x * windX + z * windZ) / radius;
      const alignment = Math.max(cos, 0) ** spread + .045 * (1 - cos * cos);
      const window = boundary => 1 / (1 + (2 * Math.PI / (boundary * k)) ** 9);
      const low = layer ? window(split[layer - 1]) : Math.exp(-1.25 * (.134 / k) ** 2);
      const high = layer < 2 ? 1 - window(split[layer]) : Math.exp(-((k / 82) ** 2));
      const power = alignment * low * high / k ** 4;
      const phase = random() * 2 * Math.PI;
      const radiusGaussian = Math.sqrt(-2 * Math.log(Math.max(random(), 1e-10)));
      const magnitude = Math.sqrt(power) * radiusGaussian;
      field[i] = magnitude * Math.cos(phase);
      field[i + 1] = magnitude * Math.sin(phase);
      field[i + 2] = x / radius;
      field[i + 3] = z / radius;
      energy += .5 * magnitude ** 2 * k ** 2;
      amplitude += .5 * magnitude ** 2;
    }
    const gain = [0.146, 0.139, 0.092][layer] * 512 / Math.sqrt(energy);
    variance.push(amplitude * (gain/512)**2);
    for (let i = offset; i < offset + n * n * 4; i += 4) {
      field[i] *= gain;
      field[i + 1] *= gain;
    }
  }
  return {field, variance};
}

// Radix-2 decimation in time. Fold bit reversal into the first gather of each axis.
function butterflies(n, stages) {
  const table = new Float32Array(n * stages * 4);
  function reverse(x) {
    let y = 0;
    for (let j = 0; j < stages; j++) y = (y << 1) | ((x >> j) & 1);
    return y;
  }
  for (let stage = 0; stage < stages; stage++) {
    const stride = 1 << stage;
    for (let i = 0; i < n; i++) {
      const address = (stage * n + i) * 4;
      const a = i & ~stride;
      const b = a + stride;
      const angle = Math.PI * (i % (2 * stride)) / stride;
      table[address] = stage ? a : reverse(a);
      table[address + 1] = stage ? b : reverse(b);
      table[address + 2] = Math.cos(angle);
      table[address + 3] = Math.sin(angle);
    }
  }
  return table;
}

export function makeOcean(gpu, src, seed, n) {
  const {gl, program, texture, target, mipmap} = gpu;
  const stages = Math.log2(n);
  const stagesTex = texture(n, stages, {format: gl.RGBA32F, data: butterflies(n, stages), nearest: true});
  const {field, variance} = initial(n, seed);
  const spectrum = texture(n, 3 * n, {format: gl.RGBA32F, data: field, nearest: true});
  const ping = target(n, 3 * n), pong = target(n, 3 * n);
  const cascade = tiles.map(() => {
    const displacement = texture(n, n, {tile: true, mips: true});
    return [0, 1].map(() => target(n, n, {colors: [displacement, texture(n, n, {tile: true, mips: true})]}));
  });
  const evolve = program(src('evolve')), fft = program(src('fft')), derive = program(src('derive'));
  let frame = 0;
  return function simulate(t, dt, settings, reset) {
    const params = {t, dt, n, tiles, spectrum, stagesTex, ...settings};
    evolve(ping, params);
    for (let i = 0; i < stages * 2; i++) {
      params.axis = i < stages ? 0 : 1;
      params.stage = i % stages;
      params.field = (i % 2 ? pong : ping).tex;
      fft(i % 2 ? ping : pong, params);
    }
    const u = Math.min(1,settings.wind/6);
    const gain = (.18+.82*u*u*(3-2*u)) * Math.max(.04,settings.wind/12)**.46;
    // Four times the RMS elevation estimates significant height. Long waves
    // dominate the variance, so ignore the short-band roll-off in this readout.
    const height = 4 * Math.sqrt(variance[0]+variance[1]+variance[2]) * Math.min(1.86, gain*settings.scale);
    // Saturate horizontal travel before compressions from the three bands
    // stack up and turn a crest inside out. Keep the full force for foam.
    const drive = settings.chop*Math.min(1/.87,gain*settings.scale);
    params.travel = drive<=.92 ? 1 : (.92+.15*(1-Math.exp(-((drive-.92)/.15))))/drive;
    const output = {tiles, gridSize: n, height};
    for (let layer = 0; layer < 3; layer++) {
      const buffer = cascade[layer][frame];
      const oldFoam = cascade[layer][1 - frame].colors[1];
      derive(buffer, {...params, layer, field: ping.tex, oldFoam, reset: reset ? 1 : 0});
      buffer.colors.forEach(mipmap);
      output['disp' + layer] = buffer.colors[0];
      output['slope' + layer] = buffer.colors[1];
    }
    frame = 1 - frame;
    return output;
  };
}
