// Unit of length = horizon radius. The observer stays at R and zoom changes
// the field of view. Spherical symmetry lets all camera angles share one atlas.
export const R = 100;
export const critical = Math.sqrt(27) / 2;
export const steps = 192;
export const maxImpact = R / Math.sqrt(1 - 1 / R);

// Integrate the orbit equation u'' = 3u²/2 − u, with u = 1/r and
// polar angle as independent variable. Only the escaping ray needs an
// asymptote. The last row stores its angle or zero for captured light.
export function rayAtlas(width = 3073) {
  const height = 3 * steps + 2;
  const data = new Float32Array(width * height);
  const h = Math.PI / steps;
  const curvature = u => u * (1.5 * u - 1);

  for (let column = 0; column < width; column++) {
    // Split the domain at b_crit. Power spacing concentrates samples
    // where the winding angle grows logarithmically.
    const p = 1.25 * column / (width - 1) - 0.25;
    const b = critical + (p < 0 ? -critical * 16 : maxImpact - critical) * p * p;
    let u = 1 / R;
    let v = Math.sqrt(Math.max(0, 1 / Math.max(1e-12, b*b) - u*u*(1-u)));
    let exit = 0;
    for (let i = 0; i <= 3 * steps; i++) {
      data[i * width + column] = u;
      if (u <= 0 || u >= 1) continue;
      const a = curvature(u);
      const vB = v + 0.5 * h * a, bB = curvature(u + 0.5 * h * v);
      const vC = v + 0.5 * h * bB, bC = curvature(u + 0.5 * h * vB);
      const vD = v + h * bC, bD = curvature(u + h * vC);
      const advance = h * (v + 2 * vB + 2 * vC + vD) / 6;
      v += h * (a + 2 * bB + 2 * bC + bD) / 6;
      if (u + advance <= 0) exit = (i - u / advance) * h;
      u = Math.min(1, Math.max(0, u + advance));
    }
    data[(height - 1) * width + column] = exit;
  }
  return { width, height, data };
}

export function randomField(seed, n = 512) {
  const bytes = new Uint8Array(n * n * 4);
  let s = seed | 0;
  for (let i = 0; i < bytes.length; i++) {
    s = (s + 0x23f23491) | 0;
    let k = Math.imul(s ^ (s >>> 16), 0x75314a67);
    k = Math.imul(k ^ (k >>> 12), 0x59457aef);
    bytes[i] = (k ^ (k >>> 15)) & 255;
  }
  return bytes;
}
