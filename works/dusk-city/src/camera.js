import { View } from './renderer.js';
import { clamp, PI } from './geometry.js';

const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
export function camera(mode, t, aspect, yaw = 0, pitch = 0, zoom = 1) {
  let eye, target, fov;
  if (mode === 'orbit') {
    const a = 0.417 + t * 0.029 + yaw,
      d = 253;
    eye = [
      -32 + Math.sin(a) * d,
      clamp(166 + Math.sin(t * 0.058) * 11 + pitch * 92, 154, 260),
      -216 + Math.cos(a) * d,
    ];
    target = [-24, 97, -238];
    fov = clamp(53 * zoom, 28, 77);
  } else {
    const portrait = clamp((1 - aspect) / 0.55);
    if (mode === 'street') {
      // Back up in portrait so both signal housings fit between the edges.
      // The extra distance only becomes necessary on tall phone screens.
      const retreat = clamp((0.66 - aspect) / 0.20, 0, 1.68);
      eye = [-8.45 - .31 * portrait, 1.65, 17.94 + 2.54 * retreat];
      target = [1.24, 5.93 - .48 * portrait, -11];
      fov = 61;
    } else {
      // A closed crane move. Both the lift and the horizontal pan slow
      // down at the skyline, then return over the same avenue.
      const a = (t * 2 * PI) / 96 + 0.605;
      const u = 0.5 - 0.5 * Math.cos(a),
        lift = smooth((u - 0.081) / 0.121);
      const climb = smooth((u - 0.161) / 0.839);
      const side = 4.47 * (1 - smooth((u - 0.08) / 0.118)) + Math.sin(a * 4) * lift * 1.68;
      const height = 2.85 + 5.44 * lift + 89.5 * climb;
      eye = [side, height, 63 - 201 * u + 18 * climb];
      target = [-0.63 - 10.5 * climb, height + 3.81 - 2.57 * lift - 5.82 * climb, eye[2] - 67];
      fov = 52 + 6 * lift - 4.75 * climb;
    }
    const bias = mode === 'fly' ? -0.079 * portrait * (1 - smooth((eye[1] - 6) / 21)) : -0.11 * portrait;
    let bearing = Math.atan2(target[0] - eye[0], eye[2] - target[2]) + yaw + bias;
    let slope = Math.atan2(target[1] - eye[1], Math.hypot(target[0] - eye[0], target[2] - eye[2])) + pitch;
    target = [eye[0] + Math.sin(bearing), eye[1] + Math.tan(clamp(slope, -1.47, 1.47)), eye[2] - Math.cos(bearing)];
    fov = clamp(fov * zoom, 26, 95);
  }
  return new View(eye, target, fov + Math.max(0, 1.38 - aspect) * 19, aspect);
}
