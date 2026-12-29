// Track coordinates use +Z downriver. The final control point joins the first one.
export const length = 96
export const duration = 80
export const wrap = (a, n = length) => a - Math.floor(a / n) * n
export const mix = (a, b, t) => a + (b - a) * t
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const track = [
  // distance, lateral, height, yaw, pitch, bank
  [0, 0, 1.52, 0, .075, 0],
  [5, .38, 1.4, -.092, .097, .012],
  [10, .54, 1.12, -.05, .06, .018],
  [15, -.06, .94, -.02, .115, -.015],
  [20, .5, 1.32, .024, .16, -.03],
  [25, 2.58, 2.03, .103, .066, -.025],
  [29, 3.93, 2.36, -.002, -.055, .007],
  [33, 3.8, 1.85, -.22, .024, .04],
  [41, 1.5, 1.18, -.347, .1, .023],
  [48, -1.23, 1.03, -.275, .115, .004],
  [54, -3.25, 1.62, -.19, .15, -.02],
  [60, -4.72, 2.6, .095, .001, -.038],
  [65, -4.05, 1.83, .31, .074, -.018],
  [69, -2.79, 1.32, .344, .18, -.026],
  [73, -1.23, 1.09, .285, .364, -.018],
  [78, .64, 1.35, .104, .462, .019],
  [81, 1.53, 1.65, -.018, .31, .03],
  [86, 1.95, 1.96, -.143, .049, .024],
  [92, .52, 1.76, -.145, .068, .007]
]
export function rail(s) {
  s = wrap(s)
  let i = track.findIndex(p => p[0] > s)
  if (i < 0) i = track.length
  const a = track[wrap(i - 2, track.length)], b = track[i - 1]
  const c = track[i % track.length], d = track[(i + 1) % track.length]
  const h = wrap(c[0] - b[0]), t = (s - b[0]) / h, u = 1 - t
  const sample = k => mix(b[k], c[k], t*t*(3-2*t)) + t*u*h*(
    u*(c[k]-a[k])/wrap(c[0]-a[0]) - t*(d[k]-b[k])/wrap(d[0]-b[0]))
  // Widen the view as the camera tilts up under the high vault.
  const lift=clamp(1-Math.abs(s-75.5)/10.5,0,1)
  const lens=59+17*lift*lift*(3-2*lift)
  return [sample(1), sample(2), s, sample(3), sample(4), sample(5), lens]
}

export const chapters = ['Glasswater', 'Orchid Hollow', 'The Cathedral']
export const chapterTime = i => i * duration / chapters.length
