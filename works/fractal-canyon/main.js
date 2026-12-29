import { makeRenderer } from './renderer.js';

const $ = id => document.getElementById(id);
const canvas = document.querySelector('canvas');
const params = new URLSearchParams(location.search);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const number = (key, fallback = 0) =>
  params.has(key) && Number.isFinite(+params.get(key)) ? +params.get(key) : fallback;
const flag = (key, fallback) => (params.has(key) ? params.get(key) !== '0' : fallback);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

const scenes = [
  { name: 'Solar Rift', key: 'solar', color: '#ffca8a' },
  { name: 'Icebound', key: 'ice', color: '#91e5ff' },
  { name: 'Red Transit', key: 'transit', color: '#ffada0' },
];
const cameras = ['Glide', 'Waterline', 'Overlook'];
const qualities = ['Auto', 'Economy', 'High', 'Ultra'];
const speeds = [0.25, 0.5, 1, 1.5, 2];
function choice(key, list) {
  const value = params.get(key)?.toLowerCase();
  const i = list.findIndex(s => s.toLowerCase() === value);
  return i >= 0 ? i : clamp(Math.floor(number(key)), 0, list.length - 1);
}
let camera = choice('cam', cameras);
let quality = choice('quality', qualities);
let speed = speeds.includes(number('speed')) ? number('speed') : 1;
let playing = flag('play', !params.has('time') && !reduced);
let visible = flag('ui', true);
let fly = null;
let contextLost = false;
const state = {
  time: Math.max(number('time'), 0),
  preset: choice(
    'preset',
    scenes.map(s => s.key),
  ),
  seed: clamp(number('seed'), -5000, 5000),
  zoom: clamp(number('zoom', 1), 0.66, 1.8),
  look: [clamp(number('yaw'), -1.27, 1.27), clamp(number('pitch'), -0.78, 0.85)],
  pan: [0, 0],
  angles: [+(camera === 1), +(camera === 2)],
};
const target = { look: [...state.look], pan: [0, 0], zoom: state.zoom };
const keys = new Set();
const pointers = new Map();
let menu = null;
let dirty = true;
let rafId;
const failures = {
  webgl: 'This is a still of Solar Rift. Enable WebGL2 to fly through the canyon.',
  asset: 'A shader could not load. Check the site files or connection and retry.',
  shader: 'The graphics driver could not compile a shader. Try an updated browser.',
  allocation: 'The renderer could not reserve graphics memory for this view. Try a smaller window.',
  lost: 'The graphics connection was lost. Waiting for it to return…',
};
function fail(error) {
  if (contextLost || fly?.gl.isContextLost()) error = { kind: 'lost' };
  cancelAnimationFrame(rafId);
  rafId = 0;
  fly = null;
  delete window.umbra;
  keys.clear();
  pointers.clear();
  clearTimeout(tapTimer);
  clearTimeout(idleTimer);
  hideMenu();
  if ($('controls').open) $('controls').close();
  canvas.inert = true;
  canvas.hidden = true;
  document.body.classList.remove('clean');
  $('interface').hidden = true;
  $('loading').hidden = true;
  $('reason').textContent = failures[error.kind] || 'The renderer stopped. Retry to restart the flight.';
  $('fallback').hidden = false;
  if (error.message) console.warn(error.message);
}

function update() {
  dirty = true;
  if (fly && !rafId) rafId = requestAnimationFrame(frame);
}

function setIcon(button, id, text, key) {
  button.querySelector('use').setAttribute('href', '#' + id);
  button.setAttribute('aria-label', text);
  button.title = text + ' (' + key + ')';
}
function showState() {
  if (!fly) return;
  const preset = scenes[state.preset];
  document.documentElement.style.setProperty('--tint', preset.color);
  $('name').textContent = preset.name;
  $('num').textContent = '0' + (state.preset + 1);
  document.querySelector('.rail i').style.transform = 'translateX(' + state.preset * 100 + '%)';
  $('angle').textContent = cameras[camera];
  $('rate').textContent = speed + '×';
  setIcon($('toggle'), playing ? 'pause' : 'play', playing ? 'Pause' : 'Play', 'Space');
  $('interface').hidden = !visible;
  document.body.classList.toggle('clean', !visible);
  wakeCursor();
}
function hideMenu(focus = false) {
  if (!menu) return;
  $(menu + 'Menu').setAttribute('aria-expanded', 'false');
  if (focus) $(menu + 'Menu').focus({ preventScroll: true });
  $('options').hidden = true;
  menu = null;
}
function selectScene(n) {
  state.preset = (n + scenes.length) % scenes.length;
  showState();
  update();
}
function setSpeed(value) {
  speed = value;
  showState();
}
function selectCamera(value) {
  camera = value;
  reset();
  showState();
}
function setQuality(value) {
  quality = value;
  autoLevel = initialLevel;
  allocationLimit = Infinity;
  measureFrom = 0;
  update();
}
const settings = {
  speed: {
    title: 'Flight speed',
    labels: speeds.map(x => x + '×'),
    value: () => speeds.indexOf(speed),
    select: i => setSpeed(speeds[i]),
  },
  cam: { title: 'Camera', labels: cameras, value: () => camera, select: selectCamera },
  quality: { title: 'Render quality', labels: qualities, value: () => quality, select: setQuality },
};
function showMenu(id) {
  const old = menu;
  hideMenu();
  if (id === old) return;
  menu = id;
  const panel = $('options');
  const config = settings[id];
  const trigger = $(id + 'Menu');
  trigger.setAttribute('aria-expanded', 'true');
  const title = document.createElement('div');
  title.className = 'menu-label';
  title.textContent = config.title;
  panel.replaceChildren(title);
  const value = config.value();
  config.labels.forEach((label, i) => {
    const btn = document.createElement('button');
    btn.textContent = label;
    btn.setAttribute('aria-pressed', i === value);
    if (i === value)
      btn.insertAdjacentHTML('beforeend', '<svg aria-hidden="true"><use href="#check"/></svg>');
    btn.onclick = () => {
      config.select(i);
      hideMenu(true);
    };
    panel.append(btn);
  });
  panel.hidden = false;
  const box = trigger.getBoundingClientRect();
  const dock = $('dock').getBoundingClientRect();
  panel.style.right =
    clamp(
      dock.right - box.x - box.width / 2 - panel.offsetWidth / 2,
      0,
      dock.width - panel.offsetWidth,
    ) + 'px';
  panel.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
}
function toggleUI() {
  if (!fly) return;
  visible = !visible;
  hideMenu();
  showState();
}
function pause() {
  playing = !playing;
  measureFrom = 0;
  showState();
  update();
}
function reset() {
  target.look = [0, 0];
  target.pan = [0, 0];
  target.zoom = 1;
  update();
}
function fullscreen() {
  const action = document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen?.();
  action?.catch(() => {
    $('screen').hidden = true;
  });
}
function help() {
  hideMenu();
  keys.clear();
  if ($('controls').open) $('controls').close();
  else $('controls').showModal();
}

// Read the clean canvas in the same task as the draw. This works with a
// transient drawing buffer, including when the flight has been paused.
let photoPending = false;
let statusTimer;
function saveFrame() {
  if (!fly || $('save').disabled) return;
  hideMenu();
  clearTimeout(statusTimer);
  $('saveStatus').textContent = 'Preparing PNG…';
  $('save').disabled = true;
  photoPending = true;
  update();
}
function downloadFrame() {
  photoPending = false;
  const filename = 'umbra-' + scenes[state.preset].key + '-' + state.time.toFixed(2) + 's.png';
  canvas.toBlob(blob => {
    if (!fly) return;
    if (blob) {
      const link = document.createElement('a');
      link.download = filename;
      link.href = URL.createObjectURL(blob);
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    }
    $('save').disabled = false;
    $('saveStatus').textContent = blob ? 'PNG ready' : 'Could not save frame';
    statusTimer = setTimeout(() => { $('saveStatus').textContent = ''; }, 2000);
  });
}

$('prev').onclick = () => selectScene(state.preset - 1);
$('forward').onclick = () => selectScene(state.preset + 1);
$('toggle').onclick = pause;
$('hide').onclick = toggleUI;
$('save').onclick = saveFrame;
$('help').onclick = $('closeHelp').onclick = help;
$('screen').hidden = !document.fullscreenEnabled;
$('screen').onclick = fullscreen;
$('controls').addEventListener('click', event => {
  if (event.target !== $('controls')) return;
  const { left, top, right, bottom } = $('controls').getBoundingClientRect();
  if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom)
    help();
});
for (const id of Object.keys(settings)) {
  $(id + 'Menu').onclick = () => showMenu(id);
}
document.addEventListener('fullscreenchange', () => {
  const on = !!document.fullscreenElement;
  setIcon($('screen'), on ? 'shrink' : 'expand', on ? 'Exit full screen' : 'Full screen', 'F');
});
document.addEventListener('pointerdown', e => {
  if (menu && !e.target.closest('#options, [aria-controls="options"]')) hideMenu();
});
document.addEventListener('focusin', e => {
  if (menu && !e.target.closest('#options, [aria-controls="options"]')) hideMenu();
});

let gesture, tapTimer, idleTimer;
function wakeCursor() {
  clearTimeout(idleTimer);
  canvas.classList.remove('idle');
  if (fly && !visible) idleTimer = setTimeout(() => canvas.classList.add('idle'), 1600);
}
const separation = () => {
  const [a, b] = [...pointers.values()];
  return Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1]));
};
canvas.addEventListener('pointerdown', e => {
  if (!fly || e.button !== 0) return;
  clearTimeout(tapTimer);
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  canvas.setPointerCapture(e.pointerId);
  if (pointers.size === 1) gesture = { moved: 0, start: performance.now(), menu: !!menu };
  else gesture.moved = 50;
});
canvas.addEventListener('pointermove', e => {
  if (!fly) return;
  wakeCursor();
  const last = pointers.get(e.pointerId);
  if (!last) return;
  const dx = e.clientX - last[0],
    dy = e.clientY - last[1];
  gesture.moved += Math.hypot(dx, dy);
  const gap = pointers.size === 2 ? separation() : 0;
  pointers.set(e.pointerId, [e.clientX, e.clientY]);
  if (gap) target.zoom = clamp((target.zoom * separation()) / gap, 0.66, 1.8);
  else {
    const radians = 1.4 / (Math.min(innerHeight, innerWidth * 1.27) * target.zoom);
    target.look[0] = clamp(target.look[0] - dx * radians, -1.27, 1.27);
    target.look[1] = clamp(target.look[1] + dy * radians, -0.78, 0.85);
  }
  $('hint').classList.add('used');
  update();
});
canvas.addEventListener('pointerup', e => {
  if (!pointers.delete(e.pointerId)) return;
  if (!gesture.menu && !pointers.size && gesture.moved < 7 && performance.now() - gesture.start < 400) {
    // Allow a double-click to recenter without flashing the controls.
    tapTimer = setTimeout(toggleUI, 235);
  }
});
canvas.addEventListener('lostpointercapture', e => pointers.delete(e.pointerId));
canvas.addEventListener('dblclick', () => {
  if (!fly) return;
  clearTimeout(tapTimer);
  reset();
});
canvas.addEventListener(
  'wheel',
  e => {
    if (!fly) return;
    e.preventDefault();
    target.zoom = clamp(target.zoom * Math.exp(-e.deltaY * (e.deltaMode ? 0.035 : 0.001)), 0.66, 1.8);
    update();
  },
  { passive: false },
);

document.addEventListener('keydown', e => {
  if (!fly || e.altKey || e.ctrlKey || e.metaKey) return;
  clearTimeout(tapTimer);
  if ($('controls').open) {
    if (e.key === '?') help();
    return;
  }
  if (menu) {
    if (e.key === 'Escape') {
      hideMenu(true);
      return;
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const items = [...$('options').querySelectorAll('button')];
      const next = items.indexOf(document.activeElement) + (e.key === 'ArrowUp' ? -1 : 1);
      items[(next + items.length) % items.length].focus();
      e.preventDefault();
      return;
    }
    if (e.key === ' ' || e.key === 'Enter') return;
  }
  const k = e.key.toLowerCase();
  if (['a', 'd', 'w', 's'].includes(k)) {
    if (!keys.has(k)) {
      keys.add(k);
      // Preserve short keystrokes even if the last frame is still rendering.
      move(0.06);
      update();
    }
    return;
  }
  if (e.repeat) return;
  switch (k) {
    case ' ':
      pause();
      break;
    case 'arrowleft':
      selectScene(state.preset - 1);
      break;
    case 'arrowright':
      selectScene(state.preset + 1);
      break;
    case 'arrowup':
    case 'arrowdown':
      setSpeed(speeds[clamp(speeds.indexOf(speed) + (k === 'arrowup' ? 1 : -1), 0, speeds.length - 1)]);
      break;
    case '1':
    case '2':
    case '3':
      selectScene(Number(k) - 1);
      break;
    case 'c':
      hideMenu(true);
      selectCamera((camera + 1) % cameras.length);
      break;
    case 'f':
      fullscreen();
      break;
    case 'p':
      saveFrame();
      break;
    case 'h':
      toggleUI();
      break;
    case 'r':
      reset();
      break;
    case '?':
      help();
      break;
    case 'escape':
      if (!visible) toggleUI();
      else reset();
      break;
    default:
      return;
  }
  e.preventDefault();
});
window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => {
  keys.clear();
  pointers.clear();
  clearTimeout(tapTimer);
});
window.addEventListener('resize', () => {
  hideMenu();
  update();
});
canvas.addEventListener('webglcontextlost', e => {
  e.preventDefault();
  contextLost = true;
  fail({ kind: 'lost' });
});
canvas.addEventListener('webglcontextrestored', () => location.reload());

// Render at native size for a paused Auto view. For moving frames, use a
// pixel budget and a GPU fence so input cannot get stuck behind queued draws.
const budgets = [640 * 360, 768 * 432, 960 * 540, 1152 * 648, 1440 * 810, 1600 * 900, 1920 * 1080];
const initialLevel = 4;
let autoLevel = initialLevel;
let allocationLimit = Infinity;
let lastTime = 0,
  fence = null,
  frames = 0,
  measureFrom = 0;
let settling = false;
function approach(x, goal, dt) {
  if (Math.abs(x - goal) < 0.0001 || reduced) return goal;
  settling = true;
  return goal + (x - goal) * Math.exp(-dt);
}
function move(dt) {
  const axis = (pos, neg) => Number(keys.has(pos)) - Number(keys.has(neg));
  target.pan[0] = clamp(target.pan[0] + axis('d', 'a') * dt * 1.2, -0.94, 0.94);
  target.pan[1] = clamp(target.pan[1] + axis('w', 's') * dt * 2.8, -1.7, 4);
}
// Match pose() in world.glsl as the camera changes height, including
// during transitions. Holding S should never build up invisible travel.
function panFloor() {
  const z = 10 + state.seed + state.time * 2.55;
  const [low, high] = state.angles;
  const lift = 2.55 + 0.8 * Math.sin(0.115 * z) + 0.41 * Math.sin(0.21 * z - 0.4);
  const height =
    lift * (1 - low) +
    low * (0.84 + 0.25 * Math.cos(0.114 * z)) +
    high * (3.9 + 1.2 * Math.cos(0.11 * z));
  return Math.max(-1.7, 0.45 - height);
}
function easeCamera(dt) {
  settling = false;
  for (let i = 0; i < 2; i++) {
    state.angles[i] = approach(state.angles[i], +(camera === i + 1), dt * 4.5);
    state.pan[i] = approach(state.pan[i], target.pan[i], dt * 10);
    state.look[i] = approach(state.look[i], target.look[i], dt * 16);
  }
  const floor = panFloor();
  target.pan[1] = Math.max(floor, target.pan[1]);
  state.pan[1] = Math.max(floor, state.pan[1]);
  state.zoom = approach(state.zoom, target.zoom, dt * 12);
}
function size(moving) {
  const dpr = Math.min(devicePixelRatio, 2);
  const limit = [moving ? budgets[autoLevel] : 3840 * 2160, 768 * 432, 3840 * 2160, 4096 * 2304][
    quality
  ];
  const scale = Math.min(
    quality === 3 ? dpr * 1.5 : dpr,
    Math.sqrt(Math.min(limit, allocationLimit) / Math.max(innerWidth * innerHeight, 1)),
    fly.maxSize / Math.max(innerWidth, innerHeight, 1),
  );
  let w = Math.max(1, Math.round(innerWidth * scale));
  let h = Math.max(1, Math.round(innerHeight * scale));
  for (let attempt = 0; ; attempt++) {
    try {
      fly.resize(w, h);
      return;
    } catch (error) {
      if (error.kind !== 'allocation' || attempt >= 3 || fly.gl.isContextLost()) throw error;
      w = Math.max(1, Math.floor(w * 0.7));
      h = Math.max(1, Math.floor(h * 0.7));
      allocationLimit = w * h;
    }
  }
}
function draw(moving, continuous = moving) {
  size(moving);
  state.economy = quality === 1 || (quality === 0 && moving && autoLevel < 2);
  fly.render(state, continuous);
}
function adapt(now) {
  if (quality !== 0 || !playing) return;
  if (!measureFrom) {
    measureFrom = now;
    frames = 0;
    return;
  }
  frames++;
  const elapsed = now - measureFrom;
  if (elapsed < 1400) return;
  const ms = elapsed / frames;
  if (ms > 44) autoLevel = Math.max(0, autoLevel - 1);
  if (ms < 22) autoLevel = Math.min(budgets.length - 1, autoLevel + 1);
  measureFrom = now;
  frames = 0;
}
function frame(now) {
  rafId = 0;
  if (!fly || document.hidden) return;
  try {
    tick(now);
  } catch (error) {
    fail(error);
  }
}
function tick(now) {
  const { gl } = fly;
  if (fence) {
    if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) {
      rafId = requestAnimationFrame(frame);
      return;
    }
    gl.deleteSync(fence);
    fence = null;
  }
  const elapsed = lastTime ? Math.max(0, (now - lastTime) / 1000) : 1 / 60;
  const dt = Math.min(0.11, elapsed);
  adapt(now);
  if (playing || dirty || settling || keys.size) {
    if (playing && lastTime && !photoPending) state.time += dt * speed;
    if (keys.size) move(dt);
    easeCamera(Math.max(elapsed, 1 / 240));
    const moving = playing || settling || !!keys.size;
    draw(moving && !photoPending);
    if (photoPending) downloadFrame();
    lastTime = now;
    fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    dirty = false;
  }
  if (playing || settling || keys.size) rafId = requestAnimationFrame(frame);
  else lastTime = 0;
}
document.addEventListener('visibilitychange', () => {
  lastTime = 0;
  measureFrom = 0;
  if (!document.hidden) update();
});

async function init() {
  fly = await makeRenderer(canvas);
  if (contextLost || fly.gl.isContextLost()) return fail({ kind: 'lost' });
  window.umbra = {
    // Capture one exact frame without waiting for a wall-clock animation tick.
    seek(t, continuous = false) {
      if (!fly || !Number.isFinite(t)) return;
      playing = false;
      state.time = Math.max(0, t);
      lastTime = 0;
      showState();
      try {
        draw(false, continuous);
        dirty = false;
      } catch (error) {
        fail(error);
      }
    },
    get time() {
      return state.time;
    },
  };
  canvas.inert = false;
  showState();
  frame(performance.now());
  $('loading').hidden = true;
}
init().catch(fail);
