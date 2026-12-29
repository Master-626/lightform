// A periodic 3D density texture. Build it once, then sample it in hardware
// during the cloud integration. Each octave doubles the number of cells.
import {randomStream} from './spectrum.js';

export function volume({gl, create}, seed) {
  const rng = randomStream(seed * 1341);
  const N = 128;
  const field = new Float32Array(N * N * N);
  let gain = 97;
  for (let n = 4; n <= N; n *= 2) {
    const lattice = new Float32Array(n*n*n);
    const ratio = n / N;
    for (let i=0; i<lattice.length; i++) lattice[i] = gain * (rng()*2-1);
    const index = new Int32Array(N);
    const weight = new Float32Array(N);
    for (let i=0; i<N; i++) {
      const x=i*ratio;
      index[i]=x|0;
      const f=x-index[i];
      weight[i]=f*f*(3-2*f);
    }
    const row = new Float32Array(n);
    let offset = 0;
    for (let z=0;z<N;z++) {
      const a = index[z]*n*n;
      const b = ((index[z]+1) % n)*n*n;
      const s = weight[z];
      for (let y=0;y<N;y++) {
        const top = index[y]*n, below = ((index[y]+1)%n)*n;
        const t = weight[y];
        for (let x=0;x<n;x++) {
          row[x] = (1-s)*((1-t)*lattice[x+a+top]+t*lattice[x+a+below])
                 + s*((1-t)*lattice[x+b+top]+t*lattice[x+b+below]);
        }
        for(let x=0;x<N;x++) {
          field[offset++] += (1-weight[x])*row[index[x]] + weight[x]*row[(index[x]+1)%n];
        }
      }
    }
    gain *= .58;
  }
  const bytes = new Uint8Array(field.length);
  for(let i=0;i<field.length;i++) bytes[i] = Math.max(0,Math.min(255,128+field[i]*.74));
  const density = create('Texture');
  gl.bindTexture(gl.TEXTURE_3D, density);
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, N, N, N, 0, gl.RED,gl.UNSIGNED_BYTE,bytes);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return density;
}
