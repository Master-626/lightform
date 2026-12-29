// Indexed, interleaved geometry. Each material interprets its own four surface coordinates.
export class Mesh {
  constructor() {
    this.vertices = []
    this.indices = []
  }
  vertex(p, n, color, a, b, c, d) {
    const v = this.vertices
    v.push(...p, ...n, ...color, a, b, c, d)
    return v.length / 13 - 1
  }
  tri(a,b,c) { this.indices.push(a,b,c) }
  quad(a,b,c,d) { this.indices.push(a,b,c,c,d,a) }
  // Close an unseamed ring at a single pole.
  fan(pole,start,n,reverse=false) {
    for(let i=0;i<n;i++){
      const a=start+i, b=start+(i+1)%n
      if(reverse)this.tri(pole,b,a)
      else this.tri(pole,a,b)
    }
  }
  // Link two consecutive rings, each with a duplicated seam vertex.
  join(start, n) {
    for (let i = start; i < start+n; i++) this.quad(i, i+1, i+n+2, i+n+1)
  }
}

export const tau = Math.PI * 2
export const add = (a,b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]]
export const mul = (a,b) => [a[0]*b, a[1]*b, a[2]*b]
export const sub = (a,b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]]
export const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
export const unit = a => mul(a,1/Math.max(1e-8, Math.hypot(...a)))
export function generator(seed) {
  let state = (seed | 0) || 123
  return () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return (state >>> 0) / 4294967296
  }
}
