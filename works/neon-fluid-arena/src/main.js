import { Ink } from './ink.js';
import { paths, weave, spline, tones, titleArt, spark, halo } from './scene.js';
import { AudioFX } from './audio.js';
import { Arena, palettes } from './game.js';
import { render } from './render.js';

const $ = (s) => document.querySelector(s);
const app = $('#arena'),
  scene = $('#scene'),
  c = scene.getContext('2d', { willReadFrequently: true });
const ink = new Ink($('#ink')),
  sound = new AudioFX();
const panel = $('#dialog'),
  record = $('#record');
const g = new Arena(ink, sound, () => show('end'));
let w,
  h,
  s,
  trails,
  tex,
  t = 0,
  prev = 0,
  dirty = true,
  timeout,
  lastTap = -1;
let fallback;
const number = (n) => String(n).padStart(6, '0');
function sizeField() {
  g.size(w, h, parseFloat(getComputedStyle($('#tools')).top) || 0);
}
function layout() {
  w = innerWidth;
  h = innerHeight;
  s = Math.min(w, h);
  const dpr = Math.min(devicePixelRatio || 1, 2.5, 2304 / Math.max(w, h));
  scene.width = Math.round(w * dpr);
  scene.height = Math.round(h * dpr);
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  trails = paths(w, h);
  tex = weave(w, h, dpr);
  ink.resize(w, h, dpr, tex);
  if (!ink.ready) {
    fallback = document.createElement('canvas');
    fallback.width = w;
    fallback.height = h;
  }
  sizeField();
  dirty = true;
}
window.addEventListener('resize', () => {
  clearTimeout(timeout);
  timeout = setTimeout(layout, 96);
});
$('#ink').addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  if (g.mode !== 'title' && !g.over) show('pause');
});
$('#ink').addEventListener('webglcontextrestored', () => location.reload());
function label(button, name, icon) {
  button.setAttribute('aria-label', name);
  button.querySelector('use').setAttribute('href', '#' + icon);
}
function audioLabel() {
  label($('#audio'), sound.muted ? 'Unmute sound' : 'Mute sound', sound.muted ? 'silent' : 'volume');
  $('#audio').title = $('#audio').ariaLabel + ' (M)';
}
function mute() {
  sound.toggle();
  audioLabel();
}
function fullLabel() {
  const exit = !!document.fullscreenElement;
  label($('#fullBtn'), exit ? 'Exit full screen' : 'Full screen', exit ? 'exitFull' : 'full');
  $('#fullBtn').title = $('#fullBtn').ariaLabel + ' (F)';
}
async function fullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (app.requestFullscreen) await app.requestFullscreen();
  } catch {
    $('#fullBtn').hidden = true;
  }
  fullLabel();
}
function closePanel() {
  panel.hidden = true;
  g.paused = false;
  dirty = true;
  $('#tools').inert = false;
  $('#title').inert = false;
  $('#brushes').inert = false;
  document.activeElement.blur();
}
function start(mode) {
  closePanel();
  document.body.classList.remove('clean');
  document.body.dataset.screen = mode;
  g.saveScore();
  sizeField();
  g.start(mode);
  record.textContent = number(g.best);
  if (fallback) fallback.getContext('2d').clearRect(0, 0, w, h);
  sound.play('tap');
}
function show(type) {
  if (!panel.hidden) return;
  document.body.classList.remove('clean');
  const solo = g.mode === 'solo',
    end = type === 'end',
    help = type === 'help';
  g.paused = true;
  g.release();
  $('#tools').inert = true;
  $('#title').inert = true;
  $('#brushes').inert = true;
  $('#eyebrow').textContent = help
    ? 'Neon Fluid Arena'
    : solo
      ? end && g.best > g.bestAtStart
        ? 'New best!'
        : 'Solo challenge'
      : '2P friend battle';
  $('#heading').textContent = help
    ? 'How to play'
    : !end
      ? 'Paused'
      : solo
        ? g.reason === 'well'
          ? 'Well, ouch!'
          : 'Extra crispy!'
        : 'P' + (g.winner + 1) + ' wins!';
  panel.className = type;
  const controls = solo
    ? 'Drag or use WASD / arrows to steer. Tap to dash. Space targets the closest orb.'
    : 'Drag on your half and tap to pulse. P1 uses WASD + Space. P2 uses arrows + Enter.';
  const details = $('#details');
  details.replaceChildren();
  if (help) {
    details.innerHTML = `<p><b>Solo Challenge</b>Slice gold orbs before your combo fades. Dodge red wells and cross the current through its gap. Drag to steer, tap to dash. Space aims for gold.</p>
  <p><b>2P Friend Battle</b>Push the core into the rival goal. First to three wins. Drag your half and tap to pulse. P1 uses WASD + Space. P2 uses arrows + Enter.</p>
  <p><b>Zen Mode</b>Drag to paint. Tap for a ripple. Hide the controls with the eye, then double-tap to bring them back.</p>`;
  } else if (!end) details.textContent = controls;
  else {
    const portrait = document.createElement('canvas');
    portrait.width = 300;
    portrait.height = 144;
    portrait.style.cssText = 'width:48%;height:auto;';
    const ctx = portrait.getContext('2d');
    spark(ctx, 150, 73, 48, solo ? 0 : g.winner, 0.16, 0, solo ? 'out' : 'happy');
    details.appendChild(portrait);
    const result = document.createElement('div');
    details.appendChild(result);
    result.innerHTML = solo
      ? `<em>${number(g.score)}</em><small>BEST ${number(g.best)} &nbsp; / &nbsp; COMBO ×${g.peak}</small><p>${g.reason === 'well' ? 'That black hole took it personally.' : 'You were the brightest toast in town.'}</p>`
      : `<em>${g.points[0]} - ${g.points[1]}</em><p>P${2 - g.winner} got sent into orbit.</p>`;
  }
  $('#go span').textContent = end ? (solo ? 'Play again' : 'Rematch') : 'Resume';
  $('#go use').setAttribute('href', end ? '#retry' : '#play');
  $('#closeBtn').hidden = end;
  panel.hidden = false;
  (help ? $('#closeBtn') : $('#go')).focus({ preventScroll: true });
}
function pause() {
  if (g.mode === 'title') {
    if (panel.hidden) show('help');
    else closePanel();
  } else if (g.mode === 'zen') start('title');
  else if (g.over) start('title');
  else if (g.paused) closePanel();
  else show('pause');
}
function resume() {
  if (g.over) {
    const usingKeys = g.keyboardActive;
    start(g.mode);
    g.keyboardActive = usingKeys;
  } else closePanel();
}
function toggleUI() {
  document.body.classList.toggle('clean');
  lastTap = -1;
}
function zenClear() {
  ink.clear();
  g.effects = [];
  g.focus = null;
  g.zenIdle = 99;
  g.release();
  if (fallback) fallback.getContext('2d').clearRect(0, 0, w, h);
}
function changePalette(id) {
  g.palette = id;
  $('#palette select').selectedIndex = id;
  $('#palette span').textContent = $('#palette select').selectedOptions[0].textContent;
  const colors = palettes[id].map((a) => 'rgb(' + a.map((n) => n * 255).join(',') + ')');
  $('#palette i').style.background = 'conic-gradient(' + colors.join(',') + ')';
  zenClear();
  g.seedInk();
  sound.play('tap');
}
for (let btn of document.querySelectorAll('[data-mode]')) btn.onclick = () => start(btn.dataset.mode);
$('#menu').onclick = $('#leave').onclick = () => start('title');
$('#audio').onclick = mute;
$('#fullBtn').onclick = fullscreen;
if (!document.fullscreenEnabled) $('#fullBtn').hidden = true;
document.addEventListener('fullscreenchange', fullLabel);
$('#stop').onclick = pause;
$('#closeBtn').onclick = closePanel;
$('#go').onclick = resume;
$('#how').onclick = () => show('help');
panel.addEventListener('click', (event) => {
  if (event.target === panel && !g.over) closePanel();
});
$('#palette select').onchange = (e) => {
  changePalette(e.target.selectedIndex);
  e.target.blur();
};
$('#wave').onclick = () => g.zenFX('wave');
$('#vortex').onclick = () => g.zenFX('vortex');
$('#clear').onclick = zenClear;
$('#hide').onclick = toggleUI;

window.addEventListener('pointerdown', () => sound.unlock(), { capture: true });
window.addEventListener('click', (e) => {
  if (e.detail > 0) e.target.closest('button')?.blur();
});
app.addEventListener('contextmenu', (e) => e.preventDefault());
scene.addEventListener('pointerdown', (e) => {
  if (!panel.hidden) return;
  e.preventDefault();
  if (e.isTrusted) scene.setPointerCapture(e.pointerId);
  document.activeElement.blur();
  if (document.body.classList.contains('clean')) {
    if (lastTap >= 0 && e.timeStamp - lastTap < 345) {
      toggleUI();
      return;
    }
    lastTap = e.timeStamp;
  }
  g.touchStart(e.pointerId, e.clientX / g.scale, e.clientY / g.scale);
  if (g.mode === 'title')
    ink.splash(e.clientX, e.clientY, s * 0.068, tones[+(e.clientX > w / 2)].ink, 1.4, 0, 0, 1.5, 1.3);
});
scene.addEventListener('pointermove', (e) => {
  const p = g.touches.get(e.pointerId);
  if (!p) return;
  p.x = e.clientX / g.scale;
  p.y = e.clientY / g.scale;
  if (g.mode === 'title')
    ink.splash(
      e.clientX,
      e.clientY,
      s * 0.043,
      tones[+(e.clientX > w / 2)].ink,
      0.74,
      e.movementX * 0.036,
      e.movementY * 0.036,
      0,
      0.25
    );
});
for (const ev of ['pointercancel', 'pointerup', 'lostpointercapture'])
  scene.addEventListener(ev, (e) => g.touchEnd(e.pointerId, ev !== 'pointerup'));
window.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.target.tagName === 'SELECT') return;
  const k = e.code;
  if (e.target.tagName === 'BUTTON' && (k === 'Enter' || k === 'Space') && e.target.matches(':focus-visible'))
    return;
  if (k === 'Tab') return;
  if (['Space', 'ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Enter'].includes(k)) e.preventDefault();
  if (e.repeat) return;
  sound.unlock();
  if (k === 'KeyM') {
    mute();
    return;
  }
  if (k === 'KeyF') {
    fullscreen();
    return;
  }
  if (k === 'Escape' || k === 'KeyP') {
    pause();
    return;
  }
  if (!panel.hidden) {
    if (k === 'Space' || k === 'Enter') resume();
    return;
  }
  g.keys.add(k);
  if (g.mode === 'title') {
    if (['Space', 'Enter', 'Digit1'].includes(k)) {
      start('solo');
      g.keyboardActive = true;
    }
    if (k === 'Digit2') {
      start('duel');
      g.keyboardActive = true;
    }
    if (k === 'Digit3' || k === 'KeyZ') start('zen');
  } else if (g.mode === 'solo' || g.mode === 'duel') {
    if (/^(Key[WASD]|Arrow(Up|Down|Left|Right)|Space|Enter)$/.test(k)) g.keyboardActive = true;
    if (k === 'Space' || k === 'Enter') {
      if (g.mode === 'solo') g.dash();
      else g.pulse(+(k === 'Enter'));
    }
  } else if (g.mode === 'zen') {
    if (k === 'Space') g.zenFX('wave');
    if (k === 'KeyV') g.zenFX('vortex');
    if (k === 'KeyH') toggleUI();
    if (k === 'KeyC') zenClear();
    if (/^Digit[1-4]$/.test(k)) changePalette(+k.at(-1) - 1);
  }
});
window.addEventListener('keyup', (e) => g.keys.delete(e.code));
window.addEventListener('blur', () => g.release());
document.addEventListener('visibilitychange', () => {
  if (document.hidden && ['solo', 'duel'].includes(g.mode) && !g.paused && !g.over) show('pause');
  prev = performance.now();
});

function fallbackFrame(dt) {
  const f = fallback.getContext('2d');
  if (g.mode !== 'zen') {
    c.globalAlpha = g.mode === 'title' ? 1 : 0.33;
    c.drawImage(tex, 0, 0, w, h);
    c.globalAlpha = 1;
  }
  f.globalCompositeOperation = 'destination-out';
  f.fillStyle = 'rgba(0,0,0,' + dt * 0.7 + ')';
  f.fillRect(0, 0, w, h);
  f.globalCompositeOperation = 'lighter';
  for (let { x, y, r, rgb, power } of ink.queue) {
    const color =
      '#' +
      rgb
        .map((n) =>
          Math.round(255 * n)
            .toString(16)
            .padStart(2, '0')
        )
        .join('');
    halo(f, x, y, r * 1.9, color, Math.min(1, power));
  }
  ink.queue.length = 0;
  c.drawImage(fallback, 0, 0);
}
function frame(ms) {
  const dt = Math.min(0.05, Math.max(0.001, (ms - prev) / 1000));
  prev = ms;
  if (!g.paused || g.mode === 'title' || dirty) {
    dirty = false;
    t += dt;
    c.clearRect(0, 0, w, h);
    if (g.mode === 'title') {
      for (let i = 0; i < 2; i++) {
        const f = 1.35 + Math.sin(t * 1.55 + i * 0.6) * 0.83;
        const [x, y] = spline(trails[i], f),
          [x1, y1] = spline(trails[i], f - 0.15);
        ink.splash(
          x,
          y,
          s * 0.068,
          tones[i].ink,
          0.95 * dt,
          ((x1 - x) * dt * 22) / s,
          ((y1 - y) * dt * 22) / s,
          0,
          dt * 2.3
        );
      }
    } else {
      g.update(dt);
      g.fields(dt);
    }
    if (g.mode === 'duel') {
      const b = g.core;
      $('#tools').style.opacity = b.x > g.w - 125 && b.y < 125 ? 0.25 : 1;
    } else $('#tools').style.opacity = '';
    ink.step(dt, t, g.mode);
    if (!ink.ready) fallbackFrame(dt);
    if (g.mode === 'title') titleArt(c, w, h, t, trails);
    else render(c, g);
  }
  requestAnimationFrame(frame);
}
record.textContent = number(g.best);
audioLabel();
layout();
// Paint the opening frame while the GPU finishes its first shader draws.
c.drawImage(tex, 0, 0, w, h);
titleArt(c, w, h, 0, trails);
requestAnimationFrame(() => requestAnimationFrame(frame));
