import { renderer } from './renderer.js';
import { add, sub, mul, cross } from './mesh.js';

const presets = [
  ['Midnight Alley', [0.07, 1.28, -0.93], [-0.22, 1.97, 10.3], 55, 0.82],
  ['Puddle Reflection Low-Angle', [0.114, 0.227, 2.739], [0.52, 0.131, 10.346], 54, 0.88],
  ['Neon Overpass', [1.35, 6.247, 16.259], [-0.43, 0.581, 9.19], 56, 0.88],
  ['Steam & Drizzle', [-2.01, 1.402, 5.141], [-0.693, 1.317, 10.71], 48, 1.04],
];
const $ = (id) => document.getElementById(id);
const view = $('view'),
  query = new URLSearchParams(location.search);
let index = 0,
  yaw,
  pitch,
  radius,
  target,
  dirty = true,
  paused = query.has('t'),
  time = Number(query.get('t')) || 0;
if (!Number.isFinite(time)) time = 0;
// Optional frame increment for offline captures on software rasterizers.
const step = Math.min(0.1, Math.max(0, Number(query.get('step')) || 0));
let quality = ['high', 'eco'].includes(query.get('quality')) ? query.get('quality') : 'auto',
  factor = 1,
  engine;
const buttons = presets.map(([label], i) => {
  const b = document.createElement('button');
  b.title = label + ' (' + (i + 1) + ')';
  b.setAttribute('aria-label', label);
  b.onclick = () => select(i);
  document.querySelector('nav').append(b);
  return b;
});
function select(i) {
  index = (i + 4) % 4;
  const [title, p, at] = presets[index],
    v = sub(at, p);
  target = [...at];
  radius = Math.hypot(...v);
  pitch = Math.asin(v[1] / radius);
  yaw = Math.atan2(v[0], v[2]);
  $('number').textContent = '0' + (index + 1);
  document.querySelector('h1').textContent = title;
  buttons.forEach((b, i) => b.setAttribute('aria-current', i === index));
  dirty = true;
}
function camera() {
  // Orbit the selected target. At a wall the eye stops translating,
  // leaving the full look-around motion available.
  const cp = Math.cos(pitch),
    sp = Math.sin(pitch),
    cy = Math.cos(yaw),
    sy = Math.sin(yaw);
  const ahead = [sy * cp, sp, cy * cp],
    right = [cy, 0, -sy],
    up = cross(ahead, right);
  let eye = sub(target, mul(ahead, radius));
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  eye = [clamp(eye[0], -2.04, 2.04), clamp(eye[1], 0.13, 9), clamp(eye[2], -4, 31)];
  const aspect = innerWidth / innerHeight;
  const lens = Math.min(1, Math.sqrt(aspect / 1.23)) / Math.tan((presets[index][3] * Math.PI) / 360);
  return { eye, right, ahead, up, lens: [lens / aspect, lens], haze: presets[index][4], mode: index };
}
function resize() {
  const f =
    (quality === 'high' ? 1 : quality === 'auto' ? factor : 0.64) *
    Math.min(devicePixelRatio, 1.7, 2048 / innerWidth, 1440 / innerHeight);
  engine.resize(Math.max(2, Math.round(innerWidth * f)), Math.max(2, Math.round(innerHeight * f)), quality);
  $('quality').querySelector('span').textContent = { high: 'High', auto: 'Auto', eco: 'Eco' }[quality];
  dirty = true;
}
function toggleQuality() {
  quality = { high: 'eco', eco: 'auto', auto: 'high' }[quality];
  factor = 1;
  elapsed = samples = 0;
  resize();
}
function motion() {
  paused = !paused;
  $('motion')
    .querySelector('use')
    .setAttribute('href', paused ? '#play' : '#pause');
  $('motion').title = (paused ? 'Resume' : 'Pause') + ' rain (Space)';
  $('motion').setAttribute('aria-label', $('motion').title);
}
function save() {
  engine.draw(camera(), time, dirty);
  view.toBlob((blob) => {
    if (!blob) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'neon-rain-0' + (index + 1) + '.png';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
  });
}
function full() {
  (document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen()
  ).catch(() => {});
}
function hide() {
  document.body.classList.toggle('clean');
}
$('back').onclick = () => select(index - 1);
$('forward').onclick = () => select(index + 1);
$('motion').onclick = motion;
$('save').onclick = save;
$('quality').onclick = toggleQuality;
$('screen').onclick = full;
$('hide').onclick = hide;
if (!document.fullscreenEnabled) $('screen').style.display = 'none';
const held = new Set(),
  pointers = new Map();
let lastTap = 0;
function zoom(r) {
  radius = Math.max(0.65, Math.min(14, r));
  dirty = true;
}
function gap() {
  const [a, b] = pointers.values();
  return Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1]));
}
view.addEventListener('pointerdown', (e) => {
  view.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  if (e.pointerType === 'touch') {
    const now = performance.now();
    if (pointers.size === 1 && lastTap && now - lastTap < 280) hide();
    lastTap = pointers.size === 1 ? now : 0;
  }
});
view.addEventListener('pointermove', (e) => {
  const old = pointers.get(e.pointerId);
  if (!old) return;
  const distance = pointers.size === 2 ? gap() : 0;
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  if (distance) {
    zoom((radius * distance) / gap());
    return;
  }
  yaw -= (e.clientX - old[0]) * 0.0031;
  pitch = Math.min(1.08, Math.max(-1.28, pitch + (e.clientY - old[1]) * 0.0027));
  dirty = true;
});
view.addEventListener('lostpointercapture', (e) => pointers.delete(e.pointerId));
view.addEventListener('wheel', (e) => zoom(radius * Math.exp(e.deltaY * 0.00082)), { passive: true });
const keys = {
  h: hide,
  q: toggleQuality,
  p: save,
  ' ': motion,
  f: full,
  r: () => select(index),
  arrowright: () => select(index + 1),
  arrowleft: () => select(index - 1),
};
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  const k = e.key.toLowerCase();
  if (k.length === 1 && 'wasdec'.includes(k)) held.add(k);
  if (e.repeat) return;
  if (/^[1-4]$/.test(k)) select(+k - 1);
  if (keys[k]) {
    e.preventDefault();
    keys[k]();
  }
});
window.addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => held.clear());
view.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  paused = true;
  $('alert').textContent = 'Restoring graphics…';
  $('alert').hidden = false;
});
view.addEventListener('webglcontextrestored', () => location.reload());
let last = 0,
  elapsed = 0,
  samples = 0;
function frame(now) {
  const dt = Math.min(0.1, Math.max(0, (now - last) * 0.001));
  last = now;
  if (held.size) {
    const { ahead, right, eye } = camera(),
      axis = (a, b) => Number(held.has(a)) - Number(held.has(b));
    target = add(
      add(eye, mul(ahead, radius)),
      mul(
        add(add(mul(ahead, axis('w', 's')), mul(right, axis('d', 'a'))), [0, axis('e', 'c'), 0]),
        dt * 2.5,
      ),
    );
    dirty = true;
  }
  if (!paused || dirty) {
    if (!paused) time += step || dt;
    engine.draw(camera(), time, dirty);
    dirty = false;
    if (quality === 'auto' && !paused) {
      elapsed += dt;
      if (++samples >= 58) {
        let f = factor;
        if (elapsed > 1.85) f = Math.max(0.55, factor - 0.15);
        if (elapsed < 1.12) f = Math.min(1, factor + 0.075);
        if (f !== factor) {
          factor = f;
          resize();
        }
        elapsed = samples = 0;
      }
    }
  }
  requestAnimationFrame(frame);
}
try {
  if (query.has('clean')) hide();
  select(Math.max(1, Math.min(4, parseInt(query.get('preset')) || 1)) - 1);
  if (paused) {
    paused = false;
    motion();
  }
  engine = renderer(view);
  if (!engine) throw Error('This scene requires a WebGL2 browser.');
  resize();
  window.addEventListener('resize', resize);
  requestAnimationFrame(frame);
} catch (e) {
  $('alert').hidden = false;
  $('alert').textContent = e.message;
  console.error(e);
}
