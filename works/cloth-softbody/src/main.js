import { Fabric, studies, dt, decodePoses } from './physics.js';
import { homeCamera, frameStudy } from './framing.js';
import { advanceBatched } from './seek.js';
import { Renderer, dyes } from './renderer.js';
import { pick, cameraFrame, unit, dot } from './surface.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const number = (k, d) => (params.has(k) && Number.isFinite(+params.get(k)) ? +params.get(k) : d);
const stage = $('stage');
const panels = $('panel');
const guide = $('guide');
let viewport, slowFrames = 0, economical = false;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let preset = Math.max(
  0,
  studies.findIndex((s) => s.id === params.get('preset'))
);
let camera, fabric, dye, speed, gloss, renderer, poses;
const initialPoses = fetch(new URL('poses.bin', import.meta.url))
  .then((response) => response.arrayBuffer())
  .then(decodePoses)
  .catch(() => []); // A missing cache only adds a short settle at startup.
let dirty = true,
  running = false,
  accumulator = 0;
const pointers = new Map();
let gesture = null;
let last = 0,
  keyboardFocus = false;
const stepper = ['wind', 'speed', 'bend', 'gloss', 'pressure'];
const clean = document.documentElement.classList;

function home(useQuery = false) {
  camera = homeCamera(preset);
  camera.custom = useQuery && ['cam', 'pitch', 'yaw', 'zoom', 'target'].some((key) => params.has(key));
  if (useQuery) {
    switch (params.get('cam')) {
      case 'side':
        camera.yaw += 0.91;
        camera.pitch = 0.28;
        break;
      case 'detail':
        camera.distance *= 0.641;
        camera.yaw -= 0.31;
        camera.pitch = 0.18;
        break;
      case 'top':
        camera.pitch = 1.2;
        camera.distance *= 1.06;
        break;
      case 'low':
        camera.pitch = -0.36;
        camera.yaw -= 0.22;
        break;
    }
    const target = params.get('target')?.split(',').map(Number);
    if (target?.length === 3 && target.every(Number.isFinite)) {
      camera.target = target.map((v) => clamp(v, -5, 5));
    }
    camera.yaw = number('yaw', camera.yaw);
    camera.pitch = clamp(number('pitch', camera.pitch), -1.5, 1.5);
    camera.distance = clamp(camera.distance / clamp(number('zoom', 1), 0.55, 1.8), 6, 22);
  }
  dirty = true;
}

// Read layout only on UI or viewport changes. Use the actual header, title,
// controls and sheet boxes so font metrics and safe-area insets are respected.
function layout() {
  const width = innerWidth, height = innerHeight;
  const hidden = clean.contains('clean');
  const gap = clamp(height * 0.017, 9, 20);
  const side = Math.max(15, width * 0.035);
  const edges = { width, height, clean: hidden, left: side, right: width - side, top: gap, bottom: height - gap };
  if (!hidden) {
    edges.top = document.querySelector('header').getBoundingClientRect().bottom + gap;
    edges.bottom = $('dock').getBoundingClientRect().top - gap;
    if (getComputedStyle($('study')).visibility !== 'hidden') {
      edges.bottom = Math.min(edges.bottom, $('study').offsetTop - gap);
    }
    if (getComputedStyle($('colors')).flexDirection === 'column' && getComputedStyle($('colors')).visibility !== 'hidden') {
      edges.right = $('colors').getBoundingClientRect().left - gap;
    }
    if (!panels.hidden) {
      const bounds = panels.getBoundingClientRect();
      if (getComputedStyle(panels).getPropertyValue('--layout').trim() === 'bottom')
        edges.bottom = bounds.top - gap * 1.5;
      else edges.right = bounds.left - gap * 2;
    }
  }
  edges.right = Math.max(edges.right, edges.left + 64);
  edges.bottom = Math.max(edges.bottom, edges.top + 64);
  viewport = edges;
  dirty = true;
}

function view() {
  return frameStudy(fabric, camera, viewport);
}

function draw() {
  const settings = view();
  renderer.render(fabric, settings, dye, gloss, running && economical);
  if (fabric.grab) {
    const { eye, axis, scale, shift } = cameraFrame(settings, innerWidth / innerHeight);
    const delta = eye.map((v, i) => fabric.pos[fabric.grab.index + i] - v);
    const depth = -dot(delta, axis.slice(6));
    const x = (1 + shift[0] + (dot(delta, axis) * scale[0]) / depth) * innerWidth * 0.5;
    const y = (1 - shift[1] - (dot(delta, axis.slice(3)) * scale[1]) / depth) * innerHeight * 0.5;
    $('point').style.transform = 'translate(' + x + 'px,' + y + 'px)';
    $('point').hidden = false;
  } else $('point').hidden = true;
  dirty = false;
}

function status() {
  const dragging = !!fabric?.grab && !running;
  document.body.classList.toggle('dragging', dragging);
  $('status').lastElementChild.textContent = dragging ? 'Pulling' : running ? 'Live' : 'Paused';
}

function play(value) {
  running = value;
  dirty = true;
  document.body.classList.toggle('paused', !value);
  status();
  const label = value ? 'Pause' : 'Play';
  $('toggle').title = label + ' (Space)';
  $('toggle').setAttribute('aria-label', label);
  last = 0;
}

function updateInput(id, val) {
  const slider = $(id);
  if (val !== undefined) slider.value = val;
  const x = +slider.value;
  document.querySelector('output[for="' + id + '"]').value = x + '%';
  slider.style.setProperty('--p', ((x - slider.min) / (slider.max - slider.min)) * 100 + '%');
  switch (id) {
    case 'wind':
      fabric.wind = x;
      break;
    case 'bend':
      fabric.bend = 0.14 + (1.72 * x) / 100;
      break;
    case 'gloss':
      gloss = x / 65;
      break;
    case 'speed':
      speed = x / 100;
      break;
    case 'pressure':
      fabric.pressure = x / 100;
      break;
  }
  dirty = true;
}

function defaults() {
  const values = [studies[preset].wind, 100, 50, 65, 100];
  stepper.forEach((key, i) => updateInput(key, values[i]));
}

function setDye(item) {
  dye = item;
  for (const swatch of $('colors').children)
    swatch.setAttribute('aria-pressed', swatch.dataset.id === item.id);
  document.documentElement.dataset.dye = item.id;
  $('dyeLabel').textContent = item.name;
  dirty = true;
}

function select(index, useQuery = false) {
  release();
  preset = (index + studies.length) % studies.length;
  const s = studies[preset];
  $('hint').lastElementChild.textContent = ['Drag the silk to pull', 'Pull a corner of the veil', 'Drag inward to squeeze'][preset];
  const wind = useQuery ? clamp(number('wind', s.wind), 0, 100) : s.wind;
  const drop = useQuery && preset === 1 && params.get('drop') === '1';
  fabric = new Fabric(preset, wind, drop ? null : poses[preset]);
  $('drop').hidden = preset !== 1;
  defaults();
  if (useQuery) stepper.forEach((id) => updateInput(id, number(id, +$(id).value)));
  renderer.rebuild(fabric);
  home(useQuery);
  const color = useQuery ? dyes.find((x) => x.id === params.get('color')) : null;
  setDye(color || dyes[s.color]);
  $('pressureControl').hidden = !fabric.closed;
  $('ordinal').textContent = String(preset + 1).padStart(2, '0');
  $('total').textContent = String(studies.length).padStart(2, '0');
  $('study').style.setProperty('--fraction', (preset + 1) / studies.length);
  const title = document.querySelector('h1');
  title.firstElementChild.textContent = s.name[0];
  title.lastElementChild.textContent = s.name[1];
  if (!useQuery && !reduced.matches)
    title.animate(
      [
        { opacity: 0, transform: 'translateY(8px)' },
        { opacity: 1, transform: 'translateY(0)' }
      ],
      { duration: 380, easing: 'ease-out' }
    );
  last = 0;
  accumulator = 0;
  layout();
}

function reset(drop = false) {
  release();
  fabric = new Fabric(preset, fabric.wind, drop ? null : poses[preset]);
  stepper.forEach((id) => updateInput(id));
  home();
  if (!reduced.matches)
    $('reset').firstElementChild.animate(
      { transform: ['rotate(0)', 'rotate(-360deg)'] },
      { duration: 480, easing: 'ease-out' }
    );
  last = 0;
  accumulator = 0;
}

function loop(t) {
  // A real pointer pull can animate a paused pose. A scripted grip in a
  // fixed-step capture must only advance on explicit calls to advance().
  if ((running && !guide.open) || (fabric.grab && gesture?.mode === 'pull')) {
    const elapsed = last ? clamp((t - last) * 0.001, 0, 0.05) : 0;
    // Hysteresis keeps auto from switching quality on isolated slow frames.
    if (running && last && renderer.quality === 'auto') {
      slowFrames = clamp(slowFrames + (elapsed > 0.041 ? 1 : elapsed < 0.024 ? -0.2 : 0), 0, 12);
      if (slowFrames >= 12) economical = true;
      if (slowFrames === 0) economical = false;
    }
    accumulator += elapsed * speed;
    while (accumulator >= dt) {
      fabric.step();
      accumulator -= dt;
      dirty = true;
    }
  }
  if (dirty) draw();
  last = t;
  requestAnimationFrame(loop);
}
function resize() {
  renderer.resize(innerWidth, innerHeight);
  layout();
}

function ray(x, y) {
  const { axis, eye, scale, shift } = cameraFrame(view(), innerWidth / innerHeight);
  const sx = ((2 * x) / innerWidth - 1 - shift[0]) / scale[0],
    sy = (1 - (2 * y) / innerHeight - shift[1]) / scale[1];
  return { eye, dir: unit(eye.map((_, i) => axis[i] * sx + axis[i + 3] * sy - axis[i + 6])) };
}
function distanceBetween() {
  const [a, b] = pointers.values();
  return Math.max(2, Math.hypot(a.x - b.x, a.y - b.y));
}

function press(e) {
  if (e.button !== 0 && e.button !== 2) return;
  $('hint').classList.add('dismissed');
  stage.setPointerCapture(e.pointerId);
  const x = e.clientX,
    y = e.clientY;
  pointers.set(e.pointerId, { x, y });
  stage.classList.add('pulling');
  if (pointers.size >= 2) {
    gesture = { mode: 'zoom', gap: distanceBetween(), distance: camera.distance };
    fabric.grab = null;
    status();
    dirty = true;
    return;
  }
  const r = ray(x, y);
  const hit = e.button === 0 && !e.shiftKey ? pick(fabric, r) : null;
  if (hit) {
    const target = Array.from(fabric.pos.subarray(hit.index, hit.index + 3));
    gesture = {
      target,
      mode: 'pull',
      index: hit.index,
      x,
      y,
      depth: hit.depth,
      offset: target.map((v, i) => v - r.eye[i] - r.dir[i] * hit.depth)
    };
  } else {
    gesture = { mode: 'orbit', x, y, yaw: camera.yaw, pitch: camera.pitch };
  }
}

function move(e) {
  if (!pointers.has(e.pointerId) || !gesture) return;
  const x = e.clientX,
    y = e.clientY;
  pointers.set(e.pointerId, { x, y });
  if (gesture.mode === 'pull') {
    if (!fabric.grab) {
      if (Math.hypot(x - gesture.x, y - gesture.y) < 3) return;
      fabric.hold(gesture.index, gesture.target);
      status();
      last = 0;
    }
    const r = ray(x, y);
    const lift = 0.78 * (1 - Math.exp((-Math.hypot(x - gesture.x, y - gesture.y) * 7) / innerHeight));
    fabric.grab.target = r.eye.map((v, i) =>
      clamp(v + r.dir[i] * (gesture.depth - lift) + gesture.offset[i], -5.3, 5.3)
    );
  } else if (gesture.mode === 'orbit') {
    camera.yaw = gesture.yaw + (gesture.x - x) * 0.006;
    camera.pitch = clamp(gesture.pitch + (y - gesture.y) * 0.006, -1.5, 1.5);
  } else if (pointers.size === 2)
    camera.distance = clamp((gesture.distance * gesture.gap) / distanceBetween(), 6, 22);
  dirty = true;
}

function release() {
  if (fabric) fabric.grab = null;
  status();
  $('point').hidden = true;
  pointers.clear();
  gesture = null;
  stage.classList.remove('pulling');
}

function panel(open) {
  if (!open && panels.contains(document.activeElement)) $('tune').focus({ preventScroll: true });
  panels.hidden = !open;
  $('overlay').classList.toggle('tuning', open);
  $('tune').setAttribute('aria-expanded', open);
  if (open) $('hint').classList.add('dismissed');
  endAdjust();
  layout();
}

function endAdjust() {
  panels.classList.remove('adjusting');
  panels.querySelector('.active')?.classList.remove('active');
}

function help() {
  panel(false);
  if (guide.open) guide.close();
  else guide.showModal();
}
async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (document.fullscreenEnabled) await document.documentElement.requestFullscreen();
  } catch {
    $('full').hidden = true;
  }
  dirty = true;
}
function toggleUI() {
  clean.toggle('clean');
  panel(false);
  dirty = true;
}
function setup() {
  for (const item of dyes) {
    const button = document.createElement('button');
    button.className = 'swatch';
    button.dataset.id = item.id;
    button.title = item.name;
    button.setAttribute('aria-label', item.name + ' color');
    button.onpointerenter = button.onfocus = () => { $('dyeLabel').textContent = item.name; };
    button.onpointerleave = button.onblur = () => { $('dyeLabel').textContent = dye.name; };
    button.onclick = () => setDye(item);
    $('colors').appendChild(button);
  }
  $('previous').onclick = () => select(preset - 1);
  $('next').onclick = () => select(preset + 1);
  $('toggle').onclick = () => play(!running);
  $('reset').onclick = () => reset();
  $('drop').onclick = () => {
    reset(true);
    panel(false);
    play(true);
  };
  $('recenter').onclick = () => home();
  $('defaults').onclick = defaults;
  $('full').onclick = fullscreen;
  if (!document.fullscreenEnabled) $('full').hidden = true;
  $('help').onclick = help;
  $('close').onclick = help;
  $('tune').onclick = () => panel(panels.hidden);
  for (const id of stepper) $(id).oninput = () => updateInput(id);
  panels.addEventListener('pointerdown', (e) => {
    if (!(e.target instanceof HTMLInputElement)) return;
    endAdjust();
    e.target.closest('label').classList.add('active');
    panels.classList.add('adjusting');
  });
  for (const type of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(type, endAdjust);
  guide.addEventListener('click', (e) => {
    const rect = guide.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)
      guide.close();
  });
  document.addEventListener('fullscreenchange', () => {
    const full = !!document.fullscreenElement;
    $('full').setAttribute('aria-label', full ? 'Exit fullscreen' : 'Enter fullscreen');
    $('full')
      .querySelector('path')
      .setAttribute(
        'd',
        full
          ? 'M4 9h5V4M15 4v5h5M20 15h-5v5M9 20v-5H4'
          : 'M8.6 4H4v4.6M15.4 4H20v4.6M20 15.4V20h-4.6M8.6 20H4v-4.6'
      );
  });
  document.addEventListener('pointerdown', (e) => {
    keyboardFocus = false;
    if (!panels.hidden && !panels.contains(e.target) && !$('tools').contains(e.target) && e.target !== stage)
      panel(false);
  });
  stage.addEventListener('pointerdown', press);
  stage.addEventListener('pointermove', move);
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);
  stage.addEventListener('lostpointercapture', (e) => {
    if (pointers.has(e.pointerId)) release();
  });
  stage.addEventListener('contextmenu', (e) => e.preventDefault());
  stage.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      camera.distance = clamp(camera.distance * Math.exp(0.001 * e.deltaY), 6, 22);
      dirty = true;
    },
    { passive: false }
  );
  stage.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    play(false);
  });
  stage.addEventListener('webglcontextrestored', () => location.reload());
  let resizeTicket;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(resizeTicket);
    resizeTicket = requestAnimationFrame(resize);
  });
  window.addEventListener('blur', release);
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    const key = e.key.toLowerCase();
    if (key === 'tab') keyboardFocus = true;
    if (guide.open) {
      if (key === '?') help();
      return;
    }
    if (key === 'escape') {
      if (!panels.hidden) panel(false);
      else if (clean.contains('clean')) toggleUI();
      return;
    }
    if (e.target instanceof HTMLInputElement && key.startsWith('arrow')) return;
    if (key === ' ' && keyboardFocus && e.target instanceof HTMLButtonElement) return;
    if (key === ' ') play(!running);
    else if (key === 'r') reset();
    else if (key === '0') home();
    else if (key === 'c') setDye(dyes[(dyes.indexOf(dye) + 1) % dyes.length]);
    else if (key === 'h') toggleUI();
    else if (key === 'f') fullscreen();
    else if (key === '?') help();
    else if (key === 'arrowright') select(preset + 1);
    else if (key === 'arrowleft') select(preset - 1);
    else if (['1', '2', '3'].includes(key)) select(+key - 1);
    else return;
    e.preventDefault();
  });
}

async function seek(seconds) {
  const progress = $('progress');
  const label = $('seek').querySelector('output');
  const link = new URL(location.href);
  link.searchParams.delete('time');
  $('skip').href = link.href;
  $('overlay').inert = true;
  $('seek').hidden = false;
  $('status').lastElementChild.textContent = 'Seeking';
  document.body.classList.add('seeking');
  draw();
  await advanceBatched(fabric, seconds, (fraction) => {
    const value = Math.floor(fraction * 100);
    if (label.value === value + '%') return;
    progress.value = fraction;
    label.value = value + '%';
  });
  document.body.classList.remove('seeking');
  $('seek').hidden = true;
  $('overlay').inert = false;
  if (innerWidth !== viewport.width || innerHeight !== viewport.height) resize();
}

try {
  renderer = new Renderer(stage, params.get('quality') || 'auto');
  poses = await initialPoses;
  resize();
  select(preset, true);
  const seconds = clamp(number('time', 0), 0, 60);
  if (seconds > 0.3) await seek(seconds);
  else fabric.advance(seconds);
  setup();
  setDye(dye);
  layout();
  play(params.has('play') ? params.get('play') === '1' : !params.has('time') && !reduced.matches);
  draw();
  document.body.classList.add('ready');
  // A capture driver can advance an exact number of simulation ticks between
  // draws, independently of GPU speed, refresh rate or time spent encoding.
  window.velum = {
    advance(seconds) {
      fabric.advance(clamp(seconds, 0, 60));
      draw();
    },
    play,
    select,
    draw,
    get fabric() {
      return fabric;
    },
    get view() {
      return view();
    },
    get camera() {
      return camera;
    }
  };
  requestAnimationFrame(loop);
} catch (error) {
  $('error').textContent = 'The studio needs a browser with WebGL 2 and hardware acceleration enabled.';
  $('error').hidden = false;
  throw error;
}
