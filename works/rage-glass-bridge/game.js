import { canvas, c, clamp, sin, PI, min, max, mix, ease, seed } from './draw.js';
import { scene } from './scene.js';
import { drawUI } from './interface.js';
import { sfx, audioOn } from './audio.js';
const main = document.querySelector('main'),
  output = document.querySelector('output');
const get = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem('dash.' + key)) ?? fallback;
  } catch {
    return fallback;
  }
};
const save = (key, x) => {
  try {
    localStorage.setItem('dash.' + key, JSON.stringify(x));
  } catch {}
};
const state = {
  mode: 'menu',
  panel: '',
  mute: get('mute', false),
  zh: get('zh', navigator.language.startsWith('zh')),
  deaths: get('deaths', 0),
  best: get('best', 0),
  winner: -1,
  runners: [],
  clock: 0,
  tie: false,
};
// Identical numeric links give creators and friends a repeatable course.
const course = new URLSearchParams(location.search).get('seed');
let w,
  h,
  dpr,
  phone,
  runSeed = 0;
document.documentElement.lang = state.zh ? 'zh-Hans' : 'en';
function resize() {
  w = innerWidth;
  h = innerHeight;
  dpr = min(devicePixelRatio || 1, 2, Math.sqrt(4400000 / (w * h)));
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  c.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  c.lineCap = c.lineJoin = 'round';
  phone = w / h < 1.14;
}
resize();
window.addEventListener('resize', resize);
// Generate each stage independently. A retry never re-rolls a revealed route.
function racer(id, stage = 1) {
  const count = state.mode === 'menu' ? 18 : state.mode === 'battle' ? 12 : 10;
  const rng = seed(runSeed + stage * 50207),
    route = [0];
  for (let i = 1; i <= count; i++) {
    let d = rng() < 0.5 ? -1 : 1;
    if (route[i - 1] === d && route[i - 2] === d && route[i - 3] === d) d = -d;
    route.push(d);
  }
  return {
    id,
    stage,
    count,
    route,
    pos: 0,
    row: 0,
    x: 0,
    air: 0,
    lean: 0,
    to: 0,
    from: 0,
    hop: 0,
    travel: 0,
    since: 10,
    fail: -1,
    broken: -1,
    misses: 0,
    combo: 0,
    score: (stage - 1) * 10,
    queued: 0,
    limit: max(0.82, 3.4 * 0.79 ** (stage - 1)),
    beat: 0,
    late: false,
    finished: false,
  };
}
function announce(en, zh) {
  output.textContent = state.zh ? zh : en;
}
function start(mode, retry = false) {
  state.mode = mode;
  state.winner = -1;
  state.tie = false;
  state.panel = '';
  state.clock = 0;
  if (!retry)
    runSeed =
      mode === 'menu'
        ? 50217
        : course !== null && /^\d{1,9}$/.test(course)
          ? Number(course)
          : (Math.random() * 0x7fffffff) | 0;
  state.runners = mode === 'battle' ? [racer(0), racer(1)] : [racer(0)];
  if (mode !== 'menu') sfx('start');
  announce(
    mode === 'menu' ? 'Main menu' : mode === 'battle' ? 'Friend battle' : 'Follow the glowing arrows',
    mode === 'menu' ? '主菜单' : mode === 'battle' ? '双人对战' : '跳向发光的箭头',
  );
}
// One buffered input allows fast alternation without an unlimited jump queue.
function leap(r, side) {
  if (!r || r.fail >= 0 || r.finished || state.winner >= 0 || r.row >= r.count) return;
  if (r.travel) {
    if (r.hop / r.travel > 0.33) r.queued = side;
    return;
  }
  r.travel = max(0.217, 0.325 - 0.009 * (r.stage - 1) - 0.005 * min(r.combo, 8));
  r.hop = 0;
  r.to = side;
  r.from = r.x;
  sfx('leap');
}
function crash(r, late = false) {
  r.fail = 0;
  r.late = late;
  r.broken = r.row + (late ? 0 : 1);
  r.queued = 0;
  r.misses++;
  r.combo = 0;
  if (state.mode === 'solo') {
    state.deaths++;
    save('deaths', state.deaths);
  }
  sfx('shatter');
  announce('Glass shattered! ' + r.score, '玻璃碎了！' + r.score);
}
function land(r) {
  r.travel = 0;
  r.air = 0;
  r.lean = 0;
  r.pos = r.row + 1;
  if (r.row === r.count) {
    r.finished = true;
    r.since = 0;
    sfx('finish');
    if (state.mode === 'battle') {
      state.winner = r.id;
      announce('Player ' + (r.id + 1) + ' wins', '玩家 ' + (r.id + 1) + ' 获胜');
    }
    return;
  }
  if (r.route[r.row + 1] !== r.to) {
    crash(r);
    return;
  }
  r.row++;
  r.score++;
  r.combo = r.since < 1.42 ? r.combo + 1 : 1;
  if (state.mode === 'solo' && r.score > state.best) {
    state.best = r.score;
    save('best', state.best);
  }
  sfx('land', min(r.combo, 14));
  r.since = 0;
  r.late = false;
  if (r.queued && r.row < r.count) {
    const dir = r.queued;
    r.queued = 0;
    leap(r, dir);
  }
}
function tick(r, dt) {
  r.since += dt;
  if (r.finished) {
    if (state.mode === 'solo' && r.since > 0.77) {
      const next = racer(0, r.stage + 1);
      next.combo = r.combo;
      next.since = 0;
      state.runners[0] = next;
    }
    return;
  }
  if (r.fail >= 0) {
    r.fail += dt;
    if (state.mode === 'battle' && r.fail > 1.14) {
      r.pos = r.row;
      r.x = (r.route[r.row] || 0) * 1.058;
      r.to = r.route[r.row] || 0;
      r.combo = 0;
      r.fail = -1;
      r.since = 0;
      r.hop = 0;
    }
    return;
  }
  if (r.travel) {
    r.hop += dt;
    const a = clamp(r.hop / r.travel);
    r.pos = r.row + ease(a);
    r.x = mix(r.from, r.to * 1.058, ease(a));
    r.air = sin(PI * a);
    r.lean = (r.to * 1.058 - r.from) * 0.42 * r.air;
    if (a === 1) land(r);
    return;
  }
  if (r.row === r.count) {
    if (r.since > 0.09) {
      r.to = 0;
      r.from = r.x;
      r.hop = 0;
      r.travel = 0.33;
    }
    return;
  }
  if (r.combo && r.since > 1.42) r.combo = 0;
  const deadline = state.mode === 'solo' && r.row > 0;
  if (deadline && r.since >= r.limit) {
    crash(r, true);
    return;
  }
  if (deadline && r.since >= r.limit - 0.78 && !r.late) {
    sfx('warn');
    r.late = true;
  }
  if ((r.combo >= 3 || r.late) && (r.beat -= dt) <= 0) {
    r.beat = r.late ? 0.34 : 1 / min(2.1, 1.25 + r.combo * 0.052);
    sfx('pulse');
  }
}
start('menu');
function update(dt) {
  if (state.panel) return;
  state.clock += dt;
  if (state.mode === 'menu') return;
  // Give each racer the same small time steps, including the finish frame.
  if (state.winner >= 0) {
    for (const r of state.runners) if (r.finished) r.since += dt;
    return;
  }
  while (dt > 1e-8) {
    const slice = min(1 / 120, dt);
    for (const r of state.runners) tick(r, slice);
    dt -= slice;
    if (state.winner >= 0) {
      state.tie = state.runners.every((r) => r.finished);
      if (state.tie) announce('Dead heat!', '平局！');
      break;
    }
  }
}
let keys = new Map(),
  seen = new Set(),
  hover = '',
  pressed = new Map();
// Match semantic buttons to the canvas artwork. Keep covered controls out of the tab order.
function control(key, label, x, y, width, height) {
  if (state.panel && !(state.panel === 'help' ? key === 'close' : ['home', 'help', 'close'].includes(key)))
    return {};
  if (
    (state.winner >= 0 || (state.mode === 'solo' && state.runners[0].fail >= 0.71)) &&
    !['retry', 'home'].includes(key)
  )
    return {};
  seen.add(key);
  let b = keys.get(key);
  if (!b) {
    b = document.createElement('button');
    b.type = 'button';
    b.dataset.key = key;
    keys.set(key, b);
    main.appendChild(b);
  }
  if (b.ariaLabel !== label) b.ariaLabel = label;
  const style = 'left:' + x + 'px;top:' + y + 'px;width:' + width + 'px;height:' + height + 'px';
  if (b.layout !== style) {
    b.layout = style;
    b.style.cssText = style;
  }
  return { hover: hover === key, down: [...pressed.values()].includes(key) };
}
function draw() {
  const dual = state.mode === 'battle',
    sw = dual ? w * 0.5 : w;
  for (const r of state.runners) {
    c.save();
    c.translate(r.id * sw, 0);
    scene(sw, h, state.clock, r, state.mode === 'menu', phone, dual);
    c.restore();
  }
  seen.clear();
  drawUI(w, h, phone, state, state.clock, control);
  for (const [key, b] of keys)
    if (!seen.has(key)) {
      b.remove();
      keys.delete(key);
    }
}
let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) * 0.001, 0, 0.18);
  last = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

const over = () => state.winner >= 0 || (state.mode === 'solo' && state.runners[0].fail >= 0.42);
function choose(key) {
  audioOn(state.mute);
  if (key === 'sound') {
    state.mute = !state.mute;
    save('mute', state.mute);
    audioOn(state.mute);
    sfx('tap');
    return;
  }
  if (state.panel) {
    if (key === 'home') return start('menu');
    if (key === 'help') state.panel = 'help';
    if (key === 'close') state.panel = state.panel === 'help' && state.mode !== 'menu' ? 'pause' : '';
    sfx('tap');
    return;
  }
  if (key === 'home') return start('menu');
  if (key === 'lang') {
    state.zh = !state.zh;
    document.documentElement.lang = state.zh ? 'zh-Hans' : 'en';
    save('zh', state.zh);
    sfx('tap');
    return;
  }
  if (key === 'help' || key === 'pause') {
    if (!over() && state.runners.every((r) => r.fail < 0 || state.mode === 'battle')) {
      state.panel = key;
      sfx('tap');
    }
    return;
  }
  if (key === 'solo' || key === 'battle') return start(key);
  if (key === 'retry' && over()) return start(state.mode, state.mode === 'solo');
  if (state.mode === 'menu' || over()) return;
  if (key.startsWith('left') || key.startsWith('right'))
    leap(state.runners[+key.slice(-1)], key.startsWith('left') ? -1 : 1);
}
main.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  e.preventDefault();
  const key = e.target.dataset.key;
  if (key) {
    pressed.set(e.pointerId, key);
    choose(key);
    return;
  }
  if (state.panel || state.mode === 'menu') return;
  if (over()) {
    choose('retry');
    return;
  }
  const side = state.mode === 'battle' ? w / 2 : w;
  choose((e.clientX % side < side * 0.5 ? 'left' : 'right') + Math.floor(e.clientX / side));
});
main.addEventListener('click', (e) => {
  if (e.detail === 0 && e.target.dataset.key) choose(e.target.dataset.key);
});
main.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse') hover = e.target.dataset.key || '';
});
for (const event of ['pointerup', 'pointercancel'])
  window.addEventListener(event, (e) => pressed.delete(e.pointerId));
window.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  const k = e.code;
  if (
    ![
      'Escape',
      'Enter',
      'Space',
      'KeyM',
      'KeyP',
      'KeyR',
      'ArrowRight',
      'ArrowLeft',
      'KeyA',
      'KeyD',
      'Digit1',
      'Digit2',
    ].includes(k)
  )
    return;
  e.preventDefault();
  if (e.repeat) return;
  if (
    (k === 'Enter' || k === 'Space') &&
    document.activeElement.dataset.key &&
    seen.has(document.activeElement.dataset.key)
  ) {
    choose(document.activeElement.dataset.key);
    document.activeElement.blur();
    return;
  }
  if (k === 'KeyM') {
    choose('sound');
    return;
  }
  if (state.panel) {
    if (['Space', 'Enter', 'KeyP', 'Escape'].includes(k)) choose('close');
    return;
  }
  if (k === 'Escape' || k === 'KeyP') {
    if (state.mode !== 'menu') choose(over() ? 'home' : 'pause');
    return;
  }
  const dir = ['ArrowLeft', 'KeyA'].includes(k) ? 'left' : ['ArrowRight', 'KeyD'].includes(k) ? 'right' : '';
  if (state.mode === 'menu') {
    if (k === 'Digit2') return choose('battle');
    if (['Space', 'Enter', 'Digit1'].includes(k) || dir) choose('solo');
  }
  if (over() && ['Space', 'Enter', 'KeyR'].includes(k)) return choose('retry');
  if (dir) choose(dir + (state.mode === 'battle' && k.startsWith('Arrow') ? 1 : 0));
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.mode !== 'menu' && !state.panel && !over()) state.panel = 'pause';
  last = performance.now();
});
