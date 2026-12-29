import { V, cos, sin, clamp, mix } from './kit.js';

// azimuth, elevation, vertical span, point of interest
export const views = {
  overview: [0.214, 0.454, 15.027, 0, 2.51, 0],
  harbour: [0.434, 0.347, 8.68, 0.34, 1.671, 2.231],
  lighthouse: [-0.764, 0.305, 8.918, -1.966, 4.364, -1.013],
  overhead: [-0.54, 1.071, 15.918, 0, 0.973, 0],
};
export const looks = {
  dusk: [18 + 40 / 60, 'clear', 'overview'],
  dawn: [6.28, 'clear', 'overhead'],
  noon: [12.65, 'clear', 'overview'],
  sunset: [17.92, 'clear', 'overview'],
  midnight: [23, 'clear', 'overview'],
  rain: [19.36, 'rain', 'harbour'],
  snow: [16.96, 'snow', 'overview'],
};
const $ = (id) => document.getElementById(id);
const cameras = Object.keys(views);
const weathers = ['clear', 'rain', 'snow'];
const nice = (name) => name[0].toUpperCase() + name.slice(1);
// With controls on, look down past the gallery so the sail stays below frame.
export const interactiveViews = {
  ...views,
  lighthouse: [-0.764, 0.591, 6.94, -2.21, 4.364, -1.292],
  harbour: [0.434, 0.347, 8.68, 1.026, 1.671, 2.231],
};
const viewpoint = (name, clean) => (clean ? views : interactiveViews)[name];

export function initState(params) {
  const val = (key, def) => (params.has(key) && Number.isFinite(+params.get(key)) ? +params.get(key) : def);
  const look = looks[params.get('preset')] instanceof Array ? looks[params.get('preset')] : looks.dusk;
  let view = cameras.includes(params.get('cam')) ? params.get('cam') : look[2];
  let weather = weathers.includes(params.get('weather')) ? params.get('weather') : look[1];
  const clean = params.get('ui') === '0';
  let [a, e, z, x, y, d] = viewpoint(view, clean);
  let t = params.get('time') || '';
  let hour = t.match(/^\d\d?:\d\d$/) ? +t.split(':')[0] + t.split(':')[1] / 60 : val('time', look[0]);
  return {
    weather,
    view,
    framing: Object.fromEntries(cameras.map(name => [name, Number(view === name)])),
    seed: val('seed', 121),
    hour: clamp(hour, 0, 24),
    time: val('t', 0),
    rain: weather === 'rain' ? 1 : 0,
    snow: weather === 'snow' ? 1 : 0,
    azimuth: val('az', a),
    elevation: clamp(val('el', e), 0.097, 1.449),
    span: clamp(val('span', z), 3.9, 28),
    target: V(val('x', x), val('y', y), val('z', d)),
    spin: params.get('spin') === '1',
    cycle: params.get('cycle') === '1',
    frozen: params.has('t'),
    clean,
  };
}

export function controls(canvas, state, invalidate) {
  const pointers = new Map(),
    opts = $('options');
  let goal = { azimuth: state.azimuth, elevation: state.elevation, span: state.span, target: state.target.clone() };
  let v = 0,
    dragTime = 0,
    moved = false,
    started = 0,
    tap = 0,
    shown = !state.clean;
  const pressed = (el, b) => el.setAttribute('aria-pressed', String(b));
  const use = (id, sym) =>
    $(id)
      .querySelector('use')
      .setAttribute('href', '#' + sym);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function visible(on) {
    shown = on;
    state.clean = !on;
    document.documentElement.classList.toggle('clean', !on);
    $('show').hidden = on;
    menu(false);
    invalidate();
  }
  function menu(open) {
    opts.hidden = !open;
    $('presets').setAttribute('aria-expanded', String(open));
  }
  function clock() {
    let m = Math.round(state.hour * 60),
      h = Math.floor(m / 60);
    $('time').textContent = String(h % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
    $('hour').value = m;
    $('hour').setAttribute('aria-valuetext', $('time').textContent);
    $('hourIcon').setAttribute(
      'href',
      state.hour < 5 || state.hour >= 20 ? '#moon' : state.hour < 7 || state.hour > 17 ? '#sunset' : '#sun'
    );
  }
  function cycle(on) {
    state.cycle = on;
    pressed($('cycle'), on);
    use('cycle', on ? 'pause' : 'play');
    const text = on ? 'Pause day cycle' : 'Play day cycle';
    $('cycle').dataset.tip = text + ' (Space)';
    $('cycle').setAttribute('aria-label', text);
    invalidate();
  }
  function spin(on) {
    state.spin = on;
    v = 0;
    pressed($('rotate'), on);
    invalidate();
  }
  function weather(name) {
    state.weather = name;
    for (let b of document.querySelectorAll('[data-weather]')) pressed(b, b.dataset.weather === name);
    invalidate();
  }
  function view(name) {
    let [a, e, s, x, y, z] = viewpoint(name, state.clean);
    state.view = name;
    goal.azimuth = state.azimuth + Math.atan2(sin(a - state.azimuth), cos(a - state.azimuth));
    goal.elevation = e;
    goal.span = s;
    goal.target.set(x, y, z);
    spin(false);
    menu(false);
    updateName();
    invalidate();
  }
  function updateName() {
    $('cameraName').textContent = nice(state.view);
    $('presets').setAttribute('aria-label', 'Camera presets, ' + nice(state.view));
    for (let el of opts.children) pressed(el, el.dataset.view === state.view);
  }
  function toggleScreen() {
    if (!document.fullscreenEnabled) return;
    const action = document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen();
    action.catch(() => {
      $('fullscreen').hidden = true;
    });
  }
  document.addEventListener('fullscreenchange', () => {
    let fullscreen = !!document.fullscreenElement;
    use('fullscreen', fullscreen ? 'shrink' : 'expand');
    $('fullscreen').dataset.tip = fullscreen ? 'Exit full screen (F)' : 'Full screen (F)';
    $('fullscreen').setAttribute('aria-label', fullscreen ? 'Exit full screen' : 'Full screen');
  });
  $('fullscreen').hidden = !document.fullscreenEnabled;
  $('fullscreen').onclick = toggleScreen;
  $('cycle').onclick = () => cycle(!state.cycle);
  $('rotate').onclick = () => spin(!state.spin);
  $('hide').onclick = () => visible(false);
  $('show').onclick = () => visible(true);
  $('hour').oninput = (e) => {
    state.hour = +e.target.value / 60;
    cycle(false);
    clock();
  };
  for (let b of document.querySelectorAll('[data-weather]')) b.onclick = () => weather(b.dataset.weather);
  $('presets').onclick = () => menu(opts.hidden);
  for (let [i, name] of cameras.entries()) {
    let btn = document.createElement('button');
    btn.dataset.view = name;
    btn.innerHTML = nice(name) + '<span>' + (i + 1) + '</span>';
    btn.onclick = () => {
      view(name);
      $('presets').focus({ preventScroll: true });
    };
    opts.append(btn);
  }
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('.views')) menu(false);
  });
  document.addEventListener('focusin', (e) => {
    if (!e.target.closest('.views')) menu(false);
  });
  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (
      e.target.tagName === 'INPUT' &&
      ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)
    )
      return;
    if (e.target.tagName === 'BUTTON' && e.key === ' ') return;
    if (e.key === 'Escape') {
      if (!shown) visible(true);
      if (!opts.hidden) {
        menu(false);
        $('presets').focus();
      }
      return;
    }
    let k = e.key.toLowerCase();
    if (k === 'h') visible(!shown);
    else if (k === 'r') spin(!state.spin);
    else if (k === 'f') toggleScreen();
    else if (k === ' ') cycle(!state.cycle);
    else if (k === 'w') weather(weathers[(weathers.indexOf(state.weather) + 1) % 3]);
    else if (cameras[+k - 1]) view(cameras[+k - 1]);
    else if (k === 'arrowleft' || k === 'arrowright') {
      spin(false);
      goal.azimuth += k === 'arrowleft' ? -0.174 : 0.174;
    } else if (k === 'arrowup' || k === 'arrowdown') {
      goal.elevation = clamp(goal.elevation + (k === 'arrowup' ? 0.111 : -0.111), 0.097, 1.449);
    } else if (k === '+' || k === '=' || k === '-') zoom(k === '-' ? 1.125 : 1 / 1.125);
    else return;
    e.preventDefault();
    invalidate();
  });
  function zoom(f) {
    goal.span = clamp(goal.span * f, 3.9, 28);
    invalidate();
  }
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 17 : 1) * 0.00108, -0.27, 0.27)));
    },
    { passive: false }
  );
  const span = () => {
    let [a, b] = Array.from(pointers.values());
    return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
  };
  canvas.oncontextmenu = (e) => e.preventDefault();
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    canvas.classList.add('dragging');
    v = 0;
    moved = false;
    started = dragTime = performance.now();
    if (pointers.size > 1) moved = true;
  };
  canvas.onpointermove = (e) => {
    if (!pointers.has(e.pointerId)) return;
    let before = pointers.size > 1 ? span() : null;
    let p = pointers.get(e.pointerId),
      dx = e.clientX - p.x,
      dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (dx === 0 && dy === 0) return;
    moved = true;
    if (before) {
      zoom(before / span());
      return;
    }
    let now = performance.now();
    if (e.buttons === 2 || e.shiftKey) {
      const f = goal.span / innerHeight;
      goal.target.x = clamp(goal.target.x - f * dx * cos(state.azimuth), -5.8, 5.8);
      goal.target.z = clamp(goal.target.z + f * dx * sin(state.azimuth), -4.6, 4.6);
      goal.target.y = clamp(goal.target.y + f * dy, -1, 6);
    } else {
      if (state.spin) spin(false);
      let da = (-dx * 4.5) / Math.max(500, innerWidth);
      goal.azimuth += da;
      goal.elevation = clamp(goal.elevation + (dy * 2.53) / innerHeight, 0.097, 1.449);
      v = mix(v, (da * 1000) / Math.max(9, now - dragTime), 0.58);
    }
    dragTime = now;
    invalidate();
  };
  canvas.onpointerup = canvas.onpointercancel = (e) => {
    pointers.delete(e.pointerId);
    if (!pointers.size) canvas.classList.remove('dragging');
    let now = performance.now();
    if (!moved && now - started < 412) {
      if (!shown) visible(true);
      else if (now - tap < 322) view('overview');
      tap = now;
    }
    if (now - dragTime > 76 || reduced.matches) v = 0;
    invalidate();
  };
  updateName();
  clock();
  cycle(state.cycle);
  weather(state.weather);
  spin(state.spin);
  return function step(dt) {
    if (!state.frozen) state.time += dt;
    if (state.cycle) {
      state.hour = (state.hour + dt * 0.318) % 24;
      clock();
    }
    if (state.spin) goal.azimuth += dt * 0.116;
    if (!pointers.size && Math.abs(v) > 0.002) {
      goal.azimuth += clamp(v, -1.69, 1.69) * dt;
      v *= Math.exp(-7.1 * dt);
    }
    let u = reduced.matches ? 1 : 1 - Math.exp(-(pointers.size ? 26 : 7.41) * dt);
    for (let field of ['azimuth', 'elevation', 'span']) state[field] = mix(state[field], goal[field], u);
    for (const name of cameras) state.framing[name] = mix(state.framing[name], Number(name === state.view), u);
    state.target.lerp(goal.target, u);
    let unsettled = false;
    for (let k of ['rain', 'snow']) {
      let target = state.weather === k ? 1 : 0;
      state[k] = mix(state[k], target, 1 - Math.exp(-5.119 * dt));
      if (Math.abs(target - state[k]) < 0.003) state[k] = target;
      else unsettled = true;
    }
    return (
      !state.frozen ||
      state.spin ||
      state.cycle ||
      unsettled ||
      Math.abs(v) > 0.003 ||
      state.target.distanceTo(goal.target) +
        Math.abs(state.span - goal.span) +
        Math.abs(state.elevation - goal.elevation) +
        Math.abs(state.azimuth - goal.azimuth) >
        0.0001
    );
  };
}
