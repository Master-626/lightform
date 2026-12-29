import { renderer } from './render.js';
import { duration, fly, orient, pilot } from './camera.js';

// Sky time is in minutes. Each preset joins the same route at a different second.
const scenes = [
  { key: 'golden', title: 'Golden Hour', time: 1096, coverage: 52, wind: 12, at: 110 },
  { key: 'sunset', title: 'Afterglow', time: 1119, coverage: 53, wind: 20, at: 77 },
  { key: 'blue', title: 'Blue Hour', time: 1148, coverage: 47, wind: 8, at: 90 },
  { key: 'day', title: 'Daylight', time: 838, coverage: 51, wind: 18, at: 13 },
];
// Pixel budget, integration step multiplier and micro-erosion.
const levels = {
  auto: [697000, 1.08, 1],
  low: [270000, 1.8, 0],
  medium: [610000, 1.32, 1],
  high: [1380000, 0.9, 1],
  ultra: [4147200, 0.52, 1],
};
const $ = (id) => document.getElementById(id);
const canvas = $('scene'),
  params = new URLSearchParams(location.search);
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const num = (name, fallback) => {
  const v = Number(params.get(name));
  return params.has(name) && Number.isFinite(v) ? v : fallback;
};
const pad = (n) => ('0' + n).slice(-2);
const skyTime = (m) => pad(Math.floor(m / 60)) + ':' + pad(m % 60);
const elapsed = (s) => Math.floor(s / 60) + ':' + pad(Math.floor(s % 60));
const icon = (el, name) =>
  $(el)
    .querySelector('use')
    .setAttribute('href', '#i-' + name);
function ui(show) {
  document.body.classList.toggle('no-ui', !show);
  if (show) {
    clearTimeout(hintTimer);
    $('hint').hidden = true;
  }
}
const visible = () => !document.body.classList.contains('no-ui');
const updateBar = (el) =>
  el.style.setProperty('--value', (100 * (el.value - el.min)) / (el.max - el.min) + '%');
const keys = new Set();
const seed = clamp(num('seed', 0), -10000, 10000);
const detail = [(0.6157 * seed) % 10, (0.751 * seed) % 10, (0.33 * seed) % 10];
let slot = Math.max(
  0,
  scenes.findIndex((p) => p.key === params.get('preset'))
);
const preset = () => scenes[slot];
// Narrow screens see a little further up and down. Pan toward the solar
// azimuth so the bright opening between the towers survives a portrait crop.
function route(t) {
  const view = pilot(t);
  // With a deeper overcast the pilot climbs above the lowest banks. Leave
  // free flight untouched so the undersides and interiors remain accessible.
  const c = clamp((coverage - 58) / 42, 0, 1);
  const lift = c * c * (3 - 2 * c) * Math.max(0.3, (5.84 - view.eye[1]) * 0.61);
  view.eye[1] += lift;
  const portrait = clamp((1.15 - innerWidth / innerHeight) * 1.08, 0, 1);
  if (!portrait && !lift) return view;
  const fov = (Math.atan(view.fov) * 360) / Math.PI;
  return orient(
    view.eye,
    view.yaw + (-8.5 - view.yaw) * portrait,
    view.pitch - lift * 4.8,
    view.roll,
    fov + portrait * 9
  );
}
let time = clamp(Math.round(num('time', preset().time / 60) * 60), 720, 1164);
if (/^\d{1,2}:\d{2}$/.test(params.get('time'))) {
  const [h, m] = params.get('time').split(':').map(Number);
  time = clamp(60 * h + m, 720, 1164);
}
const cover = num('coverage', preset().coverage);
let coverage = clamp(Math.round(cover <= 1 ? 100 * cover : cover), 0, 100);
let wind = clamp(Math.round(num('wind', preset().wind)), 0, 48);
let quality = Object.hasOwn(levels, params.get('quality')) ? params.get('quality') : 'auto';
let position = clamp(num('t', 0), 0, 86400);
let clock = (position * wind) / 1000;
let paused = params.has('paused')
  ? params.get('paused') !== '0'
  : params.has('t') || matchMedia('(prefers-reduced-motion: reduce)').matches;
let hands = false,
  camera = route(position + preset().at);
const pose = params.get('cam')?.split(',').map(Number);
let customPose = pose?.length >= 5 && pose.length <= 7 && pose.every(Number.isFinite);
if (customPose) {
  camera = orient(
    [clamp(pose[0], -500, 500), clamp(pose[1], 0.08, 8.8), clamp(pose[2], -500, 500)],
    pose[3] % 360,
    clamp(pose[4], -88, 88),
    (pose[5] || 0) % 360,
    clamp(pose[6] || 52, 24, 94)
  );
  hands = true;
} else hands = params.get('cam') === 'free';

let engine, dragging, hintTimer, instructionsTimer, resizeTimer, lightTimer, frameId;
let still = 0,
  revision = 0,
  failed = false,
  sceneReady = false,
  currentFence = null,
  waiting = false;
let last = 0,
  lastDraw = 0,
  frameCost = 16,
  autoPixels = levels.auto[0],
  frames = 0;
function sampleCount() {
  return Math.round(clamp(num('spp', quality === 'ultra' ? 10 : 6), 1, 32));
}
let samples = sampleCount();
function resetTiming() {
  last = lastDraw = 0;
}
function schedule() {
  if (!failed && !frameId && sceneReady && !waiting && !resizeTimer && !document.hidden) {
    frameId = requestAnimationFrame(frame);
  }
}
// A pending edit invalidates the capture immediately, even if the actual
// draw has to wait for a debounce, a worker result or a previous GPU fence.
function changed() {
  ++revision;
  still = 0;
  delete document.documentElement.dataset.settled;
  schedule();
}
function invalidate() {
  engine?.invalidate();
  changed();
}
const tell = (message) => {
  $('hint').textContent = message;
  $('hint').hidden = false;
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => ($('hint').hidden = true), 2000);
};
function toggleUI() {
  const hide = visible();
  closePanels();
  ui(!hide);
  if (hide)
    tell(
      hands && matchMedia('(pointer:fine)').matches
        ? 'Press H to show controls'
        : 'Press H or tap to show controls'
    );
}
function panel(target) {
  for (const [content, trigger] of [
    ['modes', 'mode'],
    ['settings', 'tune'],
    ['scenes', 'browse'],
  ]) {
    const open = content === target && $(content).hidden;
    if (!open && $(content).contains(document.activeElement)) $(trigger).focus({ preventScroll: true });
    $(content).hidden = !open;
    $(trigger).setAttribute('aria-expanded', open);
    if (open && content === 'scenes') $(content).children[slot].focus({ preventScroll: true });
  }
}
function closePanels() {
  panel(null);
}
function updateInfo() {
  const height = Math.round(camera.eye[1] * 1000).toLocaleString('en-US') + ' M';
  if ($('altitude').textContent !== height) $('altitude').textContent = height;
  $('seek').value = position % duration;
  const counter = elapsed(position % duration);
  if ($('counter').textContent !== counter || !$('seek').hasAttribute('aria-valuetext')) {
    $('counter').textContent = counter;
    $('seek').setAttribute('aria-valuetext', counter + ' of ' + elapsed(duration));
  }
  updateBar($('seek'));
}
function updateWeather() {
  const scene = preset();
  const custom =
    customPose || time !== scene.time || coverage !== scene.coverage || wind !== scene.wind;
  const title = custom ? 'Custom Flight' : scene.title;
  if ($('name').textContent !== title) $('name').textContent = title;
  for (const [i, button] of Array.from($('scenes').children).entries()) {
    button.setAttribute('aria-pressed', i === slot && !custom);
  }
  document.body.classList.toggle('daylight', time < 1020);
  document.body.dataset.sky = time > 1130 ? 'blue' : time > 1105 ? 'rose' : time < 1020 ? 'day' : 'gold';
  $('stamp').textContent = skyTime(time);
  for (const [id, value, text] of [
    ['time', time, skyTime(time)],
    ['coverage', coverage, coverage + '%'],
    ['wind', wind, wind + ' m/s'],
  ]) {
    $(id).value = value;
    $(id + 'Out').value = text;
    $(id).setAttribute('aria-valuetext', text);
    updateBar($(id));
  }
  icon('weatherIcon', time > 1130 ? 'moon' : time > 1010 ? 'sun' : 'day');
  $('quality').value = quality;
  updateInfo();
}
function updatePlay() {
  icon('play', paused ? 'play' : 'pause');
  const label = paused ? 'Play' : 'Pause';
  $('play').setAttribute('aria-label', label);
  $('play').title = label + ' (Space)';
}
function play() {
  paused = !paused;
  updatePlay();
  resetTiming();
  invalidate();
}
function mode(free, notice = true) {
  hands = free;
  keys.clear();
  dragging = null;
  closePanels();
  document.body.classList.toggle('free', hands);
  $('mode').querySelector('span').textContent = hands ? 'Free flight' : 'Cinematic';
  $('mode').setAttribute('aria-label', hands ? 'Free flight camera' : 'Cinematic camera');
  icon('mode', hands ? 'orbit' : 'camera');
  $('pilot').setAttribute('aria-pressed', !hands);
  $('free').setAttribute('aria-pressed', hands);
  $('stick').hidden = !hands;
  $('instructions').hidden = !(hands && notice);
  clearTimeout(instructionsTimer);
  if (hands) instructionsTimer = setTimeout(() => ($('instructions').hidden = true), 6200);
  else {
    customPose = false;
    camera = route(position + preset().at);
  }
  updateWeather();
  invalidate();
}
function lighting(delay = 0) {
  clearTimeout(lightTimer);
  waiting = true;
  canvas.setAttribute('aria-busy', 'true');
  changed();
  const request = () => {
    lightTimer = null;
    engine.illuminate(time / 60, coverage / 100, (latest) => {
      // A newer input may still be in the debounce window.
      if (!latest || lightTimer || failed) return;
      sceneReady = true;
      waiting = false;
      resetTiming();
      invalidate();
    });
  };
  if (delay) lightTimer = setTimeout(request, delay);
  else request();
}
function changeScene(n) {
  slot = (n + scenes.length) % scenes.length;
  ({ time, coverage, wind } = preset());
  position = 0;
  clock = 0;
  mode(false);
  lighting();
}
function changeSetting(id) {
  if (id === 'time') time = +$('time').value;
  else if (id === 'wind') wind = +$('wind').value;
  else {
    coverage = +$('coverage').value;
    if (!hands) camera = route(preset().at + position);
  }
  updateWeather();
  if (id !== 'wind') lighting(85);
}
async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    tell('Full screen is unavailable in this view');
  }
}
function moveView(dx, dy) {
  const gain = 95 / Math.max(400, innerHeight);
  camera = orient(
    camera.eye,
    camera.yaw + dx * gain,
    clamp(camera.pitch - dy * gain, -88, 88),
    camera.roll,
    (Math.atan(camera.fov) * 360) / Math.PI
  );
  changed();
}
function setupScenes() {
  for (const [i, scene] of scenes.entries()) {
    const item = document.createElement('button');
    item.innerHTML = `<img loading="lazy" src="assets/${scene.key}.webp" alt="">
      <svg class="check"><use href="#i-check" /></svg>
      <span>${skyTime(scene.time)}</span><strong>${scene.title}</strong>`;
    item.title = scene.title + ' (' + (i + 1) + ')';
    item.onclick = () => changeScene(i);
    $('scenes').append(item);
  }
  $('browse').onclick = () => panel('scenes');
}
function previewTime(e) {
  const target = $('pointerTime');
  const track = $('seek').getBoundingClientRect();
  const percent = clamp((e.clientX - track.left - 4.5) / (track.width - 9), 0, 1);
  target.style.left = 4.5 + percent * (track.width - 9) + 'px';
  target.textContent = elapsed(percent * duration);
  target.hidden = false;
}
function bind() {
  $('mode').onclick = () => panel('modes');
  $('tune').onclick = () => panel('settings');
  $('close').onclick = closePanels;
  $('free').onclick = () => mode(true);
  $('pilot').onclick = () => mode(false);
  $('full').onclick = fullscreen;
  $('full').hidden = !document.fullscreenEnabled;
  document.addEventListener('fullscreenchange', () => {
    icon('full', document.fullscreenElement ? 'exit' : 'full');
    $('full').title = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
    $('full').setAttribute('aria-label', $('full').title);
  });
  $('play').onclick = play;
  $('prev').onclick = () => changeScene(slot - 1);
  $('next').onclick = () => changeScene(slot + 1);
  $('reset').onclick = () => changeScene(slot);
  $('hide').onclick = toggleUI;
  $('seek').onpointermove = $('seek').onpointerdown = previewTime;
  $('seek').onpointerleave = $('seek').onpointercancel = $('seek').onpointerup =
    () => ($('pointerTime').hidden = true);
  $('seek').oninput = () => {
    position = +$('seek').value;
    if (position === duration) position -= 0.001;
    clock = (position * wind) / 1000;
    camera = route(preset().at + position);
    updateInfo();
    invalidate();
  };
  for (const id of ['time', 'coverage', 'wind']) $(id).oninput = () => changeSetting(id);
  $('quality').onchange = () => {
    quality = $('quality').value;
    samples = sampleCount();
    autoPixels = levels.auto[0];
    frames = 0;
    frameCost = 16;
    resetTiming();
    invalidate();
  };
  document.addEventListener('pointerdown', (e) => {
    if (e.target instanceof Element && !e.target.closest('.popup,[aria-controls]')) closePanels();
  });
  canvas.onpointerdown = (e) => {
    if (!visible() && !hands) {
      toggleUI();
      return;
    }
    if (!visible() && hands && e.pointerType === 'touch') {
      toggleUI();
      return;
    }
    if (!hands || !e.isPrimary) return;
    canvas.setPointerCapture(e.pointerId);
    dragging = [e.clientX, e.clientY];
    changed();
    $('instructions').hidden = true;
  };
  canvas.onpointerup = canvas.onpointercancel = canvas.onlostpointercapture = () => (dragging = null);
  canvas.onpointermove = (e) => {
    if (!dragging || !e.isPrimary) return;
    moveView(e.clientX - dragging[0], e.clientY - dragging[1]);
    dragging = [e.clientX, e.clientY];
  };
  for (const el of document.querySelectorAll('[data-code]')) {
    el.onpointerdown = (e) => {
      el.setPointerCapture(e.pointerId);
      keys.add(el.dataset.code);
      changed();
    };
    el.onlostpointercapture = () => keys.delete(el.dataset.code);
  }
  window.addEventListener('keydown', (e) => {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.code === 'Escape') {
      closePanels();
      ui(true);
      return;
    }
    if (e.target instanceof Element) {
      if (e.target.matches('select,textarea,[contenteditable]')) return;
      if (e.target.matches('input') && e.code.startsWith('Arrow')) return;
      if (e.code === 'Space' && e.target.matches('button,input')) return;
    }
    if (
      hands &&
      ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ShiftLeft', 'ShiftRight'].includes(e.code)
    ) {
      if (!keys.has(e.code)) {
        keys.add(e.code);
        changed();
      }
      $('instructions').hidden = true;
      return;
    }
    if (e.repeat) return;
    if (/^Digit[1-4]$/.test(e.code)) {
      changeScene(Number(e.code.slice(-1)) - 1);
      return;
    }
    switch (e.code) {
      case 'KeyH':
        toggleUI();
        break;
      case 'KeyF':
        mode(!hands);
        break;
      case 'KeyM':
        panel('settings');
        break;
      case 'ArrowRight':
        changeScene(slot + 1);
        break;
      case 'ArrowLeft':
        changeScene(slot - 1);
        break;
      case 'Space':
        e.preventDefault();
        play();
        break;
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => {
    keys.clear();
    dragging = null;
  });
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resizeTimer = null;
      if (!hands) camera = route(preset().at + position);
      resetTiming();
      invalidate();
    }, 80);
    changed();
  });
  document.addEventListener('visibilitychange', () => {
    resetTiming();
    schedule();
  });
  canvas.addEventListener('webglcontextlost', () =>
    fail('Graphics context lost. Reload to restart the flight.')
  );
}

function frame(ts) {
  frameId = null;
  if (failed || !sceneReady || waiting || resizeTimer || document.hidden) return;
  const gl = engine.gl;
  const moving = hands && (keys.size > 0 || !!dragging);
  // Limit the queue on slow devices so camera input is never many frames old.
  if (currentFence) {
    const { sync, version } = currentFence;
    const status = gl.clientWaitSync(sync, 0, 0);
    if (status === gl.TIMEOUT_EXPIRED) return schedule();
    gl.deleteSync(sync);
    currentFence = null;
    if (status === gl.WAIT_FAILED) return fail('Could not complete this frame. Reload to restart the flight.');
    if (version === revision) {
      canvas.removeAttribute('aria-busy');
      if (paused && !moving && still >= samples) document.documentElement.dataset.settled = 'true';
    }
  }
  if (paused && !moving && still >= samples) {
    resetTiming();
    return;
  }
  // Cap travel across a late frame to avoid a large jump through the volume.
  const dt = last ? clamp((ts - last) * 0.001, 0, 0.20) : 0;
  last = ts;
  if (!paused) {
    clock += (dt * wind) / 1000;
    if (!hands) {
      position += dt;
      camera = route(preset().at + position);
    }
  }
  if (hands && (moving || !paused)) {
    camera = fly(camera, keys, dt);
    // Free flight is in world space. The pilot travels with the air mass.
    if (!paused) camera.eye[0] -= wind * 0.001 * dt;
  }
  updateInfo();
  let [pixels, step, detailLevel] = levels[quality];
  // Let the GPU settle before changing resolution again. Use different
  // thresholds for increasing and decreasing the pixel budget.
  if (quality === 'auto') {
    if (lastDraw && frames > 2 && !paused) {
      frameCost = 0.84 * frameCost + 0.16 * (ts - lastDraw);
      if (frames % 12 === 0) {
        if (frameCost > 37) autoPixels = Math.max(355000, autoPixels * 0.71);
        else if (frameCost < 21) autoPixels = Math.min(1850000, autoPixels * 1.16);
      }
    }
    pixels = autoPixels;
    if (pixels < 500000) step = 1.39;
  }
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const w = Math.max(1, Math.round(innerWidth * dpr)),
    h = Math.max(1, Math.round(innerHeight * dpr));
  const scale = Math.min(1, Math.sqrt(pixels / (w * h)));
  if (!engine.resize(w, h, scale)) return fail('Unable to allocate the cloud view. Try a smaller window.');
  engine.render(camera, clock, detail, step, detailLevel, paused && !moving);
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!sync) return fail('Graphics context unavailable. Reload to restart the flight.');
  currentFence = { sync, version: revision };
  gl.flush();
  lastDraw = paused ? 0 : ts;
  frames++;
  if (paused && !moving) still++;
  else still = 0;
  if (frames === 1) {
    document.documentElement.dataset.started = 'true';
    $('load')?.remove();
  }
  schedule();
}
function fail(message) {
  failed = true;
  delete document.documentElement.dataset.settled;
  canvas.removeAttribute('aria-busy');
  cancelAnimationFrame(frameId);
  clearTimeout(lightTimer);
  clearTimeout(resizeTimer);
  $('error').hidden = false;
  $('error').textContent = message;
  console.error(message);
}
async function init() {
  ui(params.get('ui') !== '0');
  // This placeholder is a small encoding of the preset's own opening render.
  // It is removed on the first draw, including for custom camera poses.
  $('load').style.backgroundImage = 'url("assets/' + preset().key + '.webp")';
  setupScenes();
  $('endTime').textContent = elapsed(duration);
  updatePlay();
  mode(hands, !pose?.length);
  engine = await renderer(canvas, fail);
  bind();
  lighting();
}
init().catch((e) => fail(e.message));
