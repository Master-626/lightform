import { hasJapanese } from './art.js';
import { camera } from './camera.js';
import { Renderer } from './renderer.js';
import { clamp } from './geometry.js';

const $ = (selector) => document.querySelector(selector);
const canvas = $('#city');
const params = new URLSearchParams(location.search);
const preset = params.get('preset');
const quality = params.get('quality');
const stillSamples = [2, 4].includes(Number(params.get('samples'))) ? Number(params.get('samples')) : 1;
const times = { night: 1, day: 0, sunset: 0.46, dusk: 0.635, blue: 0.736 };
const setting = params.get('time')?.trim() || (times[preset] ?? times.dusk);
const modes = ['fly', 'orbit', 'street'];
const defaultMode = { skyline: 'orbit', crossing: 'street' }[preset] ?? 'fly';
const requestedSeed = Number(params.get('seed') ?? 831);
const seed = Number.isSafeInteger(requestedSeed) ? requestedSeed : 831;
let hour = clamp(Number(times[setting] ?? setting));
if (!Number.isFinite(hour)) hour = times.dusk;
let mode = params.get('cam') || defaultMode;
if (!modes.includes(mode)) mode = 'fly';

let renderer, last, fence, frameRequest;
let revision = 0, lost = false;
let adaptive = 1, slow = 0, fast = 0;
const automatic = !['native', 'low', 'high'].includes(quality);
const greenOffset = 11.2;
let time = clamp(Number(params.get('t')) || 0, 0, 3600);
let paused = params.has('t') || params.get('paused') === '1';
let hidden = params.get('ui') === '0';
let dirty = true,
  pendingResize = true;
let offset = 0,
  yaw = 0,
  pitch = 0,
  zoom = 1;

function resize() {
  const megapixels = Math.max(0.001, (innerWidth * innerHeight) / 1e6);
  const normal = Math.min(devicePixelRatio, 1.5, Math.sqrt(2.31 / megapixels));
  const scale =
    quality === 'low'
      ? Math.min(0.62, normal)
      : quality === 'high'
        ? Math.min(1.5, Math.sqrt(6 / megapixels))
        : quality === 'native'
          ? 1
          : normal * (paused ? 1 : adaptive);
  renderer.resize(Math.max(1, Math.round(innerWidth * scale)), Math.max(1, Math.round(innerHeight * scale)));
  pendingResize = false;
}

function draw(samples = 1) {
  if (pendingResize) resize();
  const gl = renderer.gl;
  if (fence) gl.deleteSync(fence);
  const view = camera(mode, time - offset, canvas.width / canvas.height, yaw, pitch, zoom);
  // The opening shot starts partway through the first green phase.
  renderer.render(view, time + greenOffset, hour, samples);
  fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  dirty = false;
}

function schedule() {
  if (window.ready && frameRequest == null && (!paused || dirty)) frameRequest = requestAnimationFrame(frame);
}
function invalidate() {
  dirty = true;
  schedule();
}
function frame(now) {
  frameRequest = null;
  // Avoid queueing stale camera poses behind a slow frame. Polling with
  // zero timeout keeps input responsive even on a software rasterizer.
  const gl = renderer.gl;
  if ((!paused || dirty) && (!fence || gl.clientWaitSync(fence, 0, 0) !== gl.TIMEOUT_EXPIRED)) {
    if (!paused && last != null) {
      const elapsed = now - last;
      time += clamp(elapsed / 1000, 0, 0.125);
      if (automatic) {
        slow = elapsed > 74 ? slow + 1 : 0;
        fast = elapsed < 31 ? fast + 1 : 0;
        if ((slow >= 7 && adaptive > 0.6) || (fast >= 90 && adaptive < 1)) {
          adaptive = clamp(adaptive + (slow ? -0.2 : 0.2), 0.6, 1);
          pendingResize = true;
          slow = fast = 0;
        }
      }
    }
    last = now;
    draw();
  }
  schedule();
}

function updateControls() {
  $('#interface').hidden = hidden;
  $('#pauseIcon').toggleAttribute('hidden', paused);
  $('#startIcon').toggleAttribute('hidden', !paused);
  $('#play').setAttribute('aria-label', paused ? 'Play' : 'Pause');
  $('#play').title = (paused ? 'Play' : 'Pause') + ' (Space)';
  document.querySelectorAll('[data-mode]').forEach((button) => {
    button.setAttribute('aria-pressed', mode === button.dataset.mode);
  });
  $('#time').value = Math.round(hour * 1000);
  const mins = Math.round(15 * 60 + 360 * hour);
  $('output').value = Math.floor(mins / 60) + ':' + String(mins % 60).padStart(2, '0');
  $('#time').setAttribute('aria-valuetext', $('output').value);
  invalidate();
}

function selectMode(name) {
  mode = name;
  offset = time;
  yaw = pitch = 0;
  zoom = 1;
  updateControls();
}

const pointers = new Map();
let drag, pinch, tapped;
function span() {
  const [a, b] = pointers.values();
  return Math.max(1, Math.hypot(b[0] - a[0], b[1] - a[1]));
}
canvas.onpointerdown = (e) => {
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  canvas.setPointerCapture(e.pointerId);
  tapped = pointers.size === 1;
  if (tapped) drag = [e.clientX, e.clientY, yaw, pitch];
  if (pointers.size === 2) {
    drag = null;
    pinch = zoom * span();
  }
};
canvas.onpointermove = (e) => {
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  if (pointers.size === 2) {
    zoom = clamp(pinch / span(), 0.53, 1.52);
  } else if (drag) {
    yaw = drag[2] - ((e.clientX - drag[0]) / innerHeight) * 1.36;
    pitch = clamp(drag[3] + ((e.clientY - drag[1]) / innerHeight) * 1.36, -1.1, 1.1);
  }
  invalidate();
};
canvas.onpointerup = canvas.onpointercancel = (e) => {
  if (!pointers.delete(e.pointerId)) return;
  if (hidden && tapped && e.type === 'pointerup' && drag && Math.hypot(e.clientX - drag[0], e.clientY - drag[1]) < 4) {
    hidden = false;
    updateControls();
  }
  tapped = false;
  drag = pointers.size === 1 ? [...pointers.values().next().value, yaw, pitch] : null;
  if (pointers.size === 2) pinch = zoom * span();
};
canvas.onwheel = (e) => {
  zoom = clamp(zoom * Math.exp(e.deltaY * 0.001), 0.53, 1.52);
  invalidate();
};
canvas.ondblclick = () => selectMode(mode);

$('#play').onclick = () => {
  paused = !paused;
  if (automatic && adaptive < 1) pendingResize = true;
  last = null;
  updateControls();
};
$('#hide').onclick = () => {
  hidden = !hidden;
  updateControls();
};
$('#time').oninput = (e) => {
  hour = e.target.value / 1000;
  updateControls();
};
$('#fullscreen').hidden = !document.fullscreenEnabled;
$('#fullscreen').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    // Embedded browser previews may disallow fullscreen.
    $('#fullscreen').hidden = true;
  }
};
document.onfullscreenchange = () => {
  $('#fullscreen').setAttribute('aria-label', document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen');
};
document.querySelectorAll('[data-mode]').forEach((button) => {
  button.onclick = () => selectMode(button.dataset.mode);
});
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || e.defaultPrevented) return;
  const k = e.key.toLowerCase();
  if (k === ' ') {
    if (e.target.closest?.('button, input, select, textarea, [contenteditable]')) return;
    e.preventDefault();
    $('#play').click();
  }
  if (k === 'h') $('#hide').click();
  if (k === 'f' && !$('#fullscreen').hidden) $('#fullscreen').click();
  if (['1', '2', '3'].includes(k)) selectMode(modes[Number(k) - 1]);
  if (k === 'r') selectMode(mode);
});
window.addEventListener('resize', () => {
  pendingResize = true;
  invalidate();
});
document.addEventListener('visibilitychange', () => {
  last = null;
});

async function seekAndDraw(capture = false, samples = stillSamples) {
  const id = ++revision;
  const cancelled = () => lost || id !== revision;
  window.ready = false;
  cancelAnimationFrame(frameRequest);
  last = frameRequest = null;
  updateControls();
  const loading = $('#loading');
  const start = performance.now();
  let percent = -1;
  const progress = (p) => {
    const next = Math.floor(p * 100);
    if (next !== percent && performance.now() - start > 280) {
      percent = next;
      loading.hidden = false;
      loading.textContent = 'Setting traffic… ' + percent + '%';
    }
  };
  await renderer.traffic.seek(time + greenOffset, progress, cancelled);
  if (cancelled()) return false;
  draw(paused ? samples : 1);
  loading.hidden = true;
  if (capture) {
    const gl = renderer.gl;
    while (!cancelled() && gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) {
      await new Promise((resolve) => setTimeout(resolve, 12));
    }
    if (cancelled()) return false;
  }
  window.ready = true;
  schedule();
  return true;
}

window.captureFrame = (seconds, samples = stillSamples) => {
  if (!renderer || lost) throw new Error('The renderer is unavailable');
  if (!Number.isFinite(seconds)) throw new TypeError('Expected a time in seconds');
  if (![1, 2, 4].includes(samples)) throw new RangeError('Expected 1, 2 or 4 samples');
  if (!paused && adaptive < 1) pendingResize = true;
  paused = true;
  time = clamp(seconds, 0, 3600);
  offset = 0;
  return seekAndDraw(true, samples);
};

// A suspended tab can lose all its WebGL objects. Rebuild the GPU state
// from the seed and keep the traffic, camera and clock intact.
async function initialize() {
  try {
    lost = false;
    renderer = new Renderer(canvas, seed, renderer?.traffic);
    pendingResize = true;
    $('.brand span').hidden = !hasJapanese();
    await seekAndDraw();
  } catch (error) {
    $('#loading').textContent = error.message;
    throw error;
  }
}
canvas.addEventListener('webglcontextlost', (event) => {
  event.preventDefault();
  lost = true;
  revision++;
  cancelAnimationFrame(frameRequest);
  frameRequest = null;
  window.ready = false;
  last = fence = null;
  $('#loading').textContent = 'Restoring the city…';
  $('#loading').hidden = false;
});
canvas.addEventListener('webglcontextrestored', initialize);
initialize();
