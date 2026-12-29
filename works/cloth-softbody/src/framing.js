// All extents are projected widths or heights in units of viewport height,
// at the home lens. Positive Y points up. Minima and maxima sampled at 10 Hz
// over ten seconds leave room for the moving hem without tracking each fold.
import { cameraFrame } from './surface.js';

const silk = [
  // roll, left, right, bottom, top
  [0, -0.73, 0.75, -0.25, 0.415],
  [0.35, -0.62, 0.70, -0.46, 0.60],
  [0.60, -0.54, 0.64, -0.59, 0.68],
  [0.85, -0.50, 0.53, -0.69, 0.74],
  [1.06, -0.44, 0.42, -0.74, 0.75]
];

export function homeCamera(preset) {
  return [
    { yaw: 0, pitch: 0.14, distance: 11.85, target: [-0.12, -0.28, 0], fit: 1.65, fov: 0.267 },
    { yaw: 0.38, pitch: 0.125, distance: 12.4, target: [0.88, -0.4, 0], fit: 1.22, fov: 0.267 },
    { yaw: 0.22, pitch: 0.025, distance: 13.28, target: [0.12, -0.17, 0], fit: 1.08, fov: 0.267 }
  ][preset];
}

function envelope(preset, roll, fall) {
  if (preset === 2) return [-0.405, 0.38, -0.30, 0.42];
  if (preset === 1) {
    // Before the fabric wraps, both back corners extend well past the ball.
    return [-0.45 - 0.39 * fall, 0.54 + 0.15 * fall, -0.40 + 0.25 * fall, 0.355 + 0.14 * fall];
  }
  const j = silk.findIndex((a, i) => i && roll <= a[0]);
  const a = silk[j - 1], b = silk[j];
  const t = (roll - a[0]) / (b[0] - a[0]);
  return a.slice(1).map((v, k) => v + (b[k + 1] - v) * t);
}

// Allow for excursions beyond the sampled envelope, e.g. at high wind.
// Measure on the home camera so deliberate zooms and orbits remain possible.
function extend(bounds, pose, p) {
  const { axis: a, eye: e, scale } = cameraFrame(pose, 1);
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i] - e[0], y = p[i + 1] - e[1], z = p[i + 2] - e[2];
    const s = -0.5 * scale[1] / (x * a[6] + y * a[7] + z * a[8]);
    const u = (x * a[0] + y * a[1] + z * a[2]) * s;
    const v = (x * a[3] + y * a[4] + z * a[5]) * s;
    bounds[0] = Math.min(bounds[0], u);
    bounds[1] = Math.max(bounds[1], u);
    bounds[2] = Math.min(bounds[2], v);
    bounds[3] = Math.max(bounds[3], v);
  }
}

export function frameStudy(fabric, camera, stage) {
  const { width, height, left, right, top, bottom, clean } = stage;
  const { preset, time } = fabric;
  const w = right - left, h = bottom - top;
  const fall = preset === 1 ? Math.max(0, 1 - time / 1.5) ** 2 : 0;
  // Keep the original full-frame lens for clean desktop stills and macros.
  const full = clean && width > height;
  if (full && (!fall || camera.custom)) return camera;
  const roll = preset === 0 ? Math.max(0, Math.min(1.06, (1.39 - w / h) * 1.12)) : 0;
  const pitch = camera.custom ? camera.pitch : camera.pitch + 0.265 * fall;
  const reference = homeCamera(preset);
  reference.pitch += 0.265 * fall;
  reference.fit = 0;
  reference.roll = roll;
  const bounds = envelope(preset, roll, fall);
  extend(bounds, reference, fabric.pos);
  const [x0, x1, y0, y1] = bounds;
  const size = Math.min(w / (x1 - x0), h / (y1 - y0), height);
  const cx = (right + left - size * (x1 + x0)) / 2;
  const cy = (bottom + top + size * (y1 + y0)) / 2;
  // Ease back to the full-frame lens when a clean drop has settled.
  const amount = full ? Math.min(1, Math.sqrt(fall) * 4) : 1;
  // Off-axis projection keeps the object centered in the free part of the
  // stage without rotating it or changing its reflection in the metal.
  return {
    ...camera, pitch, roll, fit: 0,
    distance: camera.distance * (1 + (1 - amount) * Math.max(0, camera.fit * height / width - 1)),
    fov: camera.fov * (1 + amount * (height / size - 1)),
    shift: [(2 * cx / width - 1) * amount, (1 - 2 * cy / height) * amount]
  };
}
