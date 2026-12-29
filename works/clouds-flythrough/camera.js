const rad = Math.PI / 180;
export function orient(eye, yaw, pitch, roll = 0, fov = 52) {
  const cy = Math.cos(yaw * rad),
    sy = Math.sin(yaw * rad);
  const cp = Math.cos(pitch * rad),
    sp = Math.sin(pitch * rad);
  const cr = Math.cos(roll * rad),
    sr = Math.sin(roll * rad);
  const side = [cy, 0, -sy],
    up = [-sp * sy, cp, -sp * cy];
  const basis = [
    ...side.map((x, i) => x * cr + up[i] * sr),
    ...up.map((x, i) => x * cr - side[i] * sr),
    sy * cp,
    sp,
    cy * cp,
  ];
  return { eye, basis, yaw, pitch, roll, fov: Math.tan(0.5 * fov * rad) };
}
// A repeating 24 km flight. Keyframes are equally spaced in northing.
// East, altitude, azimuth, elevation, bank and vertical field of view.
const track = [
  [0, 3.48, 4, -2, 1, 56],
  [0.05, 3.49, 6, -2, 0, 56],
  [0.24, 3.46, -3, 1, 0, 53],
  [0.04, 3.62, -12, -1, -4, 49],
  [-0.35, 3.47, -14, -5, -2, 52],
  [-0.77, 3.07, -6, -5, 1.5, 54],
  [-1.42, 2.71, 6, 2, 4, 56],
  [-1.16, 2.67, 13, 8, 3, 54],
  [-0.48, 3.18, 22, 6, 1, 52],
  [0.21, 3.56, 19, 3, -3, 53],
  [0.02, 3.77, 0, 0, -5, 54],
  [-0.86, 3.94, -26, -6, -2, 53],
  [-1.74, 4.88, -31, -11, 2, 53],
  [-2.08, 5.51, -19, -12, 4, 54],
  [-1.29, 5.23, -6, -11, 5, 54],
  [-0.52, 4.56, 9, -3, 2, 55],
  [-0.2, 4.16, 16, -1, -2, 53],
  [0.04, 4.02, 9, 0, -1, 53],
  [0.16, 3.7, 6, 0, 0, 54],
  [0.12, 3.49, 2, -1, 1, 55],
  [-0.05, 3.12, -9, -2, 2, 54],
  [-0.18, 2.67, -8, 3, 3, 54],
  [-0.25, 2.97, -3, 5, 2, 53],
  [-0.12, 3.32, 2, 0, 1, 55],
];
export const duration = 144;
export function pilot(seconds) {
  const z = (seconds * 24) / duration;
  const index = Math.floor(z);
  const t = z - index;
  const key = (k) => track[(((k + index) % 24) + 24) % 24];
  const [x, y, yaw, pitch, roll, fov] = key(0).map((b, i) => {
    const a = key(-1)[i],
      c = key(1)[i],
      d = key(2)[i];
    return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  });
  return orient([x, y, z], yaw, pitch, roll, fov);
}

export function fly(camera, keys, dt) {
  const move = (pos, neg) => Number(keys.has(pos)) - Number(keys.has(neg));
  const f = move('KeyW', 'KeyS'),
    s = move('KeyD', 'KeyA'),
    a = move('KeyE', 'KeyQ');
  const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1.05 : 0.265;
  const len = Math.max(1, Math.hypot(f, s, a));
  const { basis, yaw, pitch, eye } = camera;
  const pos = eye.map(
    (x, i) => x + (dt * speed * (f * basis[i + 6] + s * basis[i] + (i === 1 ? a : 0))) / len
  );
  pos[1] = Math.min(8.8, Math.max(0.08, pos[1]));
  return orient(pos, yaw, pitch, camera.roll * Math.exp(-dt * 3), (Math.atan(camera.fov) * 2) / rad);
}
