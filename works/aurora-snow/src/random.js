// Deterministic stream shared by the renderer and the optional pine baker.
export function generator(seed) {
  // Xorshift's all-zero state is absorbing. Scramble the requested zero seed.
  let n = (seed | 0) || 0x6d2b79f5;
  return function () {
    n ^= n << 13;
    n ^= n >>> 17;
    n ^= n << 5;
    return (n >>> 0) / 4294967296;
  };
}
