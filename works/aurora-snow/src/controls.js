const el = (id) => document.getElementById(id);
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
const mix = (x, y, t) => x + (y - x) * t;

const profiles = {
  fjord: {
    title: 'Emerald Veil',
    lowColor: [0.012, 1.1, 0.206],
    middleColor: [0.018, 0.5, 0.86],
    highColor: [1.12, 0.027, 1.95],
    air: [0.047, 0.105, 0.119],
    phase: 0,
    moon: 0,
    storm: 0,
    exposure: 1,
  },
  iris: {
    title: 'Violet Hour',
    lowColor: [0.016, 0.66, 1],
    middleColor: [0.46, 0.108, 1.74],
    highColor: [1.58, 0.06, 0.64],
    air: [0.09, 0.07, 0.155],
    phase: 2.98,
    moon: 1,
    storm: 0,
    exposure: 1,
  },
  ember: {
    title: 'Solar Storm',
    lowColor: [0.155, 0.87, 0.475],
    middleColor: [1.26, 0.074, 0.21],
    highColor: [2.9, 0.026, 0.155],
    air: [0.118, 0.083, 0.107],
    phase: 7.9,
    moon: 0,
    storm: 1,
    exposure: 1,
  },
};
// Each view has its own yaw, pitch and focal length in both orientations.
const cameras = {
  lake:   [[0, 0.132, 2.026], [0.410, 0.132, 1.74]],
  cabin:  [[0.214, 0.098, 2.51], [0.492, 0.125, 1.91]],
  summit: [[-0.044, 0.234, 2.32], [0.394, 0.226, 1.58]],
  ice:    [[-0.008, 0.052, 1.92], [0.418, 0.052, 1.65]],
};

export function controls(canvas, params, shared) {
  const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const names = Object.keys(profiles);
  let index = Math.max(0, names.indexOf(params.get('preset')));
  const views = Object.keys(cameras);
  let cameraIndex = Math.max(0, views.indexOf(params.get('cam')));
  const target = [], current = [];
  let change = true,
    transition = 1,
    from;
  let running = !(params.has('time') || reduced);
  let snow = params.get('snow') !== '0';
  function reset() {
    const [wide, tall] = cameras[views[cameraIndex]];
    // Interpolate the corrections along with the orbit when switching cameras.
    target.splice(0, target.length, ...wide, tall[0] - wide[0], tall[1] - wide[1], tall[2] / wide[2]);
    change = true;
  }
  reset();
  current.push(...target);
  function updateView(t) {
    const [angle, elevation, zoom, turn, tilt, lens] = current;
    const drift = 0.073 * t;
    const portrait = clamp((1.3 - shared.aspect) / 0.85, 0, 1);
    const yaw = angle + portrait * turn + 0.014 * Math.sin(drift * 0.83);
    const pitch = elevation + portrait * tilt + 0.0052 * Math.sin(drift * 1.21);
    const c = Math.cos(yaw),
      s = Math.sin(yaw),
      u = Math.cos(pitch),
      v = Math.sin(pitch);
    const pivot = 7.5;
    shared.yaw = yaw;
    shared.time = t;
    // Place the moon in the open sky over the valley, independent of orbit.
    shared.lunarAzimuth = mix(-0.181, 0.334, portrait);
    shared.basis = [c, 0, -s, -s * v, u, -v * c, s * u, v, c * u];
    shared.eye = [
      -s * u * pivot + 0.55 * Math.sin(drift),
      4.7 - v * pivot + 0.065 * Math.sin(1.3 * drift),
      pivot * (1 - u * c) + 0.31 * Math.sin(drift * 0.78),
    ];
    shared.zoom = Math.max(zoom * mix(1, lens, portrait), shared.aspect * 0.79);
    if (shared.aspect < 1.25) {
      // Keep some of both shores on narrow screens.
      shared.eye[0] += 1.5 * (1 - shared.aspect / 1.25);
      shared.zoom *= clamp(shared.aspect / 0.45, 0.78, 1);
    }
    shared.snow = snow;
  }
  function tick(dt, settle = false) {
    let dirty = change;
    change = false;
    for (let i = 0; i < target.length; i++) {
      if (current[i] === target[i]) continue;
      current[i] =
        settle || reduced || Math.abs(target[i] - current[i]) < 0.00001
          ? target[i]
          : mix(current[i], target[i], 1 - Math.exp(-dt * 16));
      dirty = true;
    }
    if (transition < 1) {
      transition = settle ? 1 : Math.min(1, transition + dt * 0.72);
      const blend = transition * transition * (3 - 2 * transition);
      const to = profiles[names[index]];
      for (const key of ['lowColor', 'middleColor', 'highColor', 'air'])
        shared[key] = to[key].map((v, i) => mix(from[key][i], v, blend));
      for (const key of ['phase', 'moon', 'storm']) shared[key] = mix(from[key], to[key], blend);
      dirty = true;
    }
    return dirty || running;
  }
  const controls = el('ui'),
    picker = el('picker');
  function showUI(show) {
    controls.classList.toggle('quiet', !show);
    controls.inert = !show;
    if (!show) canvas.focus({ preventScroll: true });
    menu(false);
  }
  function menu(show) {
    picker.hidden = !show;
    el('preset').setAttribute('aria-expanded', String(show));
  }
  function select(n, instant = false) {
    index = (names.length + n) % names.length;
    const key = names[index];
    const profile = profiles[key];
    if (instant || !running || reduced) {
      Object.assign(shared, profile);
      transition = 1;
    } else {
      from = { ...shared };
      transition = 0;
    }
    change = true;
    el('name').textContent = profile.title;
    controls.dataset.sky = key;
    el('preset').firstElementChild.className = 'swatch ' + key;
    names.forEach((k, i) => picker.children[i].setAttribute('aria-pressed', String(index === i)));
    menu(false);
  }
  names.forEach((key, i) => {
    const item = document.createElement('button');
    const dot = document.createElement('span');
    dot.className = 'swatch ' + key;
    item.append(dot, profiles[key].title);
    item.onclick = () => {
      select(i);
      el('preset').focus();
    };
    picker.append(item);
  });
  function sync() {
    el('play').classList.toggle('paused', !running);
    const label = running ? 'Pause' : 'Play';
    el('play').title = label + ' (Space)';
    el('play').setAttribute('aria-label', label);
    el('snow').setAttribute('aria-pressed', String(snow));
    change = true;
  }
  function snapshot() {
    canvas.toBlob((blob) => {
      if (!blob) return;
      const link = document.createElement('a');
      link.download = 'still-north-' + names[index] + '.png';
      link.href = URL.createObjectURL(blob);
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    }, 'image/png');
  }
  async function full() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      /* Some embedded browsers disallow fullscreen. */
    }
  }
  if (!document.fullscreenEnabled) el('expand').hidden = true;
  let labelTimer;
  function cameraLabel() {
    const current = views[cameraIndex];
    const next = views[(cameraIndex + 1) % views.length];
    el('viewLabel').textContent = current[0].toUpperCase() + current.slice(1);
    const label = el('viewLabel').textContent + ' view. Switch to ' + next + ' view';
    el('camera').setAttribute('aria-label', label);
    el('camera').title = label + ' (C)';
  }
  cameraLabel();
  el('camera').onclick = () => {
    cameraIndex = (cameraIndex + 1) % views.length;
    reset();
    cameraLabel();
    const view = views[cameraIndex];
    el('viewName').textContent = view[0].toUpperCase() + view.slice(1) + ' view';
    el('viewName').classList.add('visible');
    clearTimeout(labelTimer);
    labelTimer = setTimeout(() => el('viewName').classList.remove('visible'), 1600);
  };
  // Pointer clicks return Space to playback. Tab/Enter/Space keep native button focus.
  controls.addEventListener('click', (e) => {
    if (e.detail && picker.hidden) canvas.focus({ preventScroll: true });
  });
  el('play').onclick = () => {
    running = !running;
    sync();
  };
  el('prev').onclick = () => select(index - 1);
  el('next').onclick = () => select(index + 1);
  el('preset').onclick = () => menu(picker.hidden);
  el('snow').onclick = () => {
    snow = !snow;
    sync();
  };
  el('hide').onclick = () => showUI(false);
  el('expand').onclick = full;
  el('photo').onclick = snapshot;
  document.addEventListener('fullscreenchange', () => {
    const on = Boolean(document.fullscreenElement);
    el('expand')
      .querySelector('path')
      .setAttribute('d', on ? 'M9 4v5H4m11-5v5h5M4 15h5v5m6 0v-5h5' : 'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5');
    el('expand').setAttribute('aria-label', on ? 'Exit fullscreen' : 'Fullscreen');
  });
  document.addEventListener('pointerdown', (e) => {
    if (!picker.contains(e.target) && !el('preset').contains(e.target)) menu(false);
  });
  const actions = {
    Space: 'play',
    ArrowLeft: 'prev',
    ArrowRight: 'next',
    KeyP: 'photo',
    KeyF: 'expand',
    KeyS: 'snow',
    KeyC: 'camera',
  };
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.code === 'ArrowDown' || e.code === 'ArrowUp') &&
        (!picker.hidden || e.target === el('preset'))) {
      e.preventDefault();
      const active = [...picker.children].indexOf(document.activeElement);
      const next = active < 0 ? index : active + (e.code === 'ArrowDown' ? 1 : -1);
      menu(true);
      picker.children[(next + names.length) % names.length].focus();
    } else if (e.code === 'KeyH') showUI(controls.inert);
    else if (e.code === 'Escape') {
      if (!picker.hidden) el('preset').focus();
      showUI(true);
    } else if (e.code === 'KeyR') reset();
    else if (e.code === 'Equal' || e.code === 'Minus') scale(e.code === 'Equal' ? 1.1 : 1 / 1.1);
    else if (/^Digit[123]$/.test(e.code)) select(Number(e.code.slice(-1)) - 1);
    else if (e.code in actions) {
      if (e.code === 'Space' && e.target.tagName === 'BUTTON') return;
      e.preventDefault();
      if (!e.repeat) el(actions[e.code]).click();
    }
  });
  const touches = new Map();
  const separation = () => {
    const [a, b] = touches.values();
    return Math.max(10, Math.hypot(b.x - a.x, b.y - a.y));
  };
  const scale = (factor) => {
    target[2] = clamp(target[2] * factor, 1.76, 3.36);
  };
  const compact = matchMedia('(max-width: 840px), (max-height: 480px), (orientation: portrait)');
  let tap, lastClick = -1000;
  const stationary = (e) => tap && tap.id === e.pointerId &&
    Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 6;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // The pointer may already have been released.
    }
    const point = { x: e.clientX, y: e.clientY };
    tap = touches.size ? null : { ...point, id: e.pointerId };
    touches.set(e.pointerId, point);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!touches.has(e.pointerId)) return;
    if (!stationary(e)) tap = null;
    const last = touches.get(e.pointerId);
    const before = touches.size === 2 ? separation() : 0;
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (before) scale(separation() / before);
    else {
      const k = 1.84 / (innerHeight * (shared.zoom ?? target[2]));
      target[0] = clamp(target[0] - (e.clientX - last.x) * k, -0.36, 0.395);
      target[1] = clamp(target[1] + (e.clientY - last.y) * k, -0.039, 0.326);
    }
  });
  canvas.addEventListener('pointerup', (e) => {
    touches.delete(e.pointerId);
    if (stationary(e) && !touches.size) {
      if (e.pointerType === 'touch' || compact.matches) showUI(controls.inert);
      else if (controls.inert) showUI(true);
      else if (e.timeStamp - lastClick < 340) reset();
      lastClick = e.timeStamp;
    }
    tap = null;
  });
  function cancel(e) {
    if (touches.delete(e.pointerId)) tap = null;
  }
  canvas.addEventListener('pointercancel', cancel);
  canvas.addEventListener('lostpointercapture', cancel);
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      scale(Math.exp(-0.00105 * e.deltaY * (e.deltaMode === 1 ? 20 : 1)));
    },
    { passive: false }
  );
  select(index, true);
  sync();
  showUI(params.get('ui') !== '0');
  controls.hidden = false;
  return {
    tick,
    updateView,
    get playing() {
      return running;
    },
  };
}
