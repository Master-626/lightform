import { Display, sky, U, params, clamp, quality, smooth } from './graphics.js';
import { frameRacer } from './camera.js';
import { Canyon } from './canyon.js';
import { Racer } from './ship.js';
import { Course, Particles } from './objects.js';
import { Sound } from './audio.js';
import { Run } from './run.js';

const $ = (id) => document.getElementById(id);
const canvas = $('display');
const ui = $('interface');
const display = Display.create(canvas);
if (display) {
  startGame(display);
} else {
  ui.hidden = true;
  $('webgl').hidden = false;
}

function startGame(display) {
  const { scene, camera } = display;
  sky(scene);
  const canyon = new Canyon(scene),
    racer = new Racer(scene);
  const particles = new Particles(scene),
    audio = new Sound();
  const fixed = params.has('time'),
    pilot = params.get('pilot') === '1',
    view = params.get('cam') || '';
  const preset = params.get('preset');
  document.body.classList.toggle('fixed-clock', fixed);
  // A fixed time applies to the title first and then to the run after a start gesture.
  const chosenTime = clamp(Number(params.get('time')) || 0, 0, 180);
  const run = new Run(onGameEvent, pilot),
    course = new Course(scene, run);
  const input = { steer: 0, target: null, boost: false };
  const sampled = { ...input };
  const tap = { direction: 0, steerUntil: 0, boostUntil: 0 };
  const keys = new Set();
  let drag = null,
    pressedBoost = null,
    contextLost = false,
    accumulator = 0,
    last = performance.now(),
    lastHUD = '',
    best = 0,
    newBest = false;

  if (params.get('ui') === '0') ui.hidden = true;
  try {
    best = Number(localStorage.getItem('solarDrift.best')) || 0;
    audio.muted = localStorage.getItem('solarDrift.mute') === '1';
  } catch {}
  const pad = (n) => String(Math.floor(n)).padStart(6, '0');
  function label(node, text) {
    if (node.textContent !== text) node.textContent = text;
  }
  function button(id, icon, title) {
    const b = $(id);
    b.querySelector('use').setAttribute('href', '#' + icon);
    b.title = title;
    b.setAttribute('aria-label', title);
  }
  function soundIcon() {
    button('audio', audio.muted ? 'muted' : 'volume', audio.muted ? 'Unmute (M)' : 'Mute (M)');
  }
  soundIcon();

  function onGameEvent(name, item) {
    if (name === 'pickup') particles.burst(item.x, item.s, false);
    if (name === 'smash' || name === 'hit') particles.burst(item.x, run.s + 2.1, true, true);
    if (name === 'smash') particles.shatter(item.x, run.s + 2.1, run.speed);
    if (name === 'over') {
      newBest = run.total > best;
      if (newBest) best = run.total;
      if (newBest && !pilot && !fixed) {
        try {
          localStorage.setItem('solarDrift.best', String(best));
        } catch {}
      }
    }
    if (!fixed && !contextLost) audio.play(name, run.streak);
  }
  function hud() {
    const mode = run.mode;
    if (mode !== lastHUD) {
      document.body.dataset.state = mode;
      ui.inert = mode === 'crash' || contextLost;
      if (mode === 'crash') resetInput();
      label($('best'), pad(best));
      lastHUD = mode;
      if (mode === 'over') {
        label($('resultTag'), newBest ? 'Run over  /  New best' : 'Run over');
        label($('result'), pad(run.total));
        label($('endDist'), run.finalDistance + ' m');
        label($('endGems'), String(run.gems));
        label($('endSpeed'), Math.round(run.peak * 3.6) + ' km/h');
      }
      label($('pauseLabel'), mode === 'paused' ? 'Resume' : 'Pause');
      label($('actionLabel'), mode === 'over' ? 'Retry' : mode === 'paused' ? 'Resume' : 'Start run');
    }
    if (mode !== 'play') return;
    label($('score'), pad(run.total));
    label($('distance'), Math.floor(run.s) + ' M');
    label($('speed'), String(Math.round(run.speed * 3.6)).padStart(3, '0'));
    $('rpm').firstElementChild.style.transform = 'scaleX(' + clamp(run.speed / 109) + ')';
    $('cell').firstElementChild.style.transform = 'scaleX(' + run.charge + ')';
    $('double').style.visibility = run.boosting ? 'visible' : 'hidden';
    $('cell').style.color = run.lock ? '#ff6757' : run.boosting ? '#fff' : '';
    for (let i = 0; i < 3; i++) $('shields').children[i].classList.toggle('lost', run.health <= i);
    const n = $('notice');
    n.classList.toggle('loot', run.noticeKind === 'pickup');
    label($('noticeText'), run.notice);
    n.style.opacity = clamp((0.81 - run.age) * 3.6);
    n.style.setProperty('--float', -clamp(run.age) * 1.05 + 'em');
    n.style.color =
      run.noticeKind === 'hit' ? '#ffb699' : run.noticeKind === 'smash' ? 'var(--gold)' : 'var(--ice)';
  }

  function draw() {
    if (contextLost) return;
    // Changing the canvas dimensions clears it. Always follow a resize with
    // a full render in this same callback, including on a return to the menu.
    if (run.mode === 'title' || run.mode === 'over') display.setScale(1);
    frameRacer(camera, racer, run, view);
    const { s, boost, speed, hit, pickup, time: t } = run;
    // The two lighting phases span two circuits, with a long crossfade on each.
    const cycle = s % 2880;
    U.uNight.value =
      preset === 'night'
        ? 1
        : preset === 'sunset'
          ? 0
          : smooth((cycle - 965) / 425) * (1 - smooth((cycle - 2310) / 475));
    U.uTime.value = t;
    U.uDist.value = s;
    U.uSpeed.value = speed;
    U.uBoost.value = boost;
    U.uHit.value = hit;
    U.uPickup.value = pickup;
    U.uDark.value = run.mode === 'paused' ? 1 : 0;
    canyon.update(s);
    course.update(run);
    hud();
    audio.update(run);
    display.draw();
  }

  function resetInput() {
    keys.clear();
    tap.direction = tap.steerUntil = tap.boostUntil = 0;
    input.steer = 0;
    input.target = null;
    input.boost = false;
    drag = null;
    pressedBoost = null;
  }
  function readKeys() {
    input.steer =
      (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) -
      (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
    if (input.steer) input.target = null;
    input.boost =
      keys.has('Space') ||
      keys.has('ShiftLeft') ||
      keys.has('ShiftRight') ||
      keys.has('ArrowUp') ||
      keys.has('KeyW') ||
      pressedBoost !== null;
  }
  function activate() {
    if (contextLost || run.mode === 'crash' || run.mode === 'play') return;
    if (run.mode === 'paused') {
      pause();
      return;
    }
    audio.unlock();
    resetInput();
    particles.clear();
    accumulator = 0;
    qualityTime = samples = 0;
    run.begin();
    last = performance.now();
    if (fixed) advance(chosenTime);
    draw();
  }
  function pause() {
    if (contextLost || (run.mode !== 'paused' && run.mode !== 'play')) return;
    if (run.mode === 'paused') audio.unlock();
    resetInput();
    run.toggle();
    last = performance.now();
    draw();
  }
  function home() {
    if (contextLost || (run.mode !== 'paused' && run.mode !== 'over')) return;
    audio.unlock();
    particles.clear();
    run.reset();
    resetInput();
    if (fixed) run.time = chosenTime;
    onGameEvent('menu');
    draw();
  }
  function mute() {
    audio.unlock();
    audio.toggle();
    soundIcon();
    try {
      localStorage.setItem('solarDrift.mute', audio.muted ? '1' : '0');
    } catch {}
  }
  async function fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      $('full').hidden = true;
    }
  }

  window.addEventListener('pointerdown', () => {
    if (!ui.inert && run.mode !== 'paused') audio.unlock();
  }, { passive: true });
  for (const [id, action] of Object.entries({
    start: activate,
    pause,
    quit: home,
    full: fullscreen,
    audio: mute,
  })) {
    $(id).addEventListener('click', (e) => {
      if (ui.inert) return;
      e.currentTarget.blur();
      action();
    });
  }
  if (!document.fullscreenEnabled) $('full').hidden = true;
  document.addEventListener('fullscreenchange', () =>
    button(
      'full',
      document.fullscreenElement ? 'shrink' : 'expand',
      document.fullscreenElement ? 'Exit fullscreen (F)' : 'Fullscreen (F)',
    ),
  );
  addEventListener('keydown', (e) => {
    if (ui.inert || e.altKey || e.ctrlKey || e.metaKey) return;
    // Keyboard focus and pointer movement through a restored pause screen
    // should leave the suspended audio graph alone until the player acts.
    if (run.mode !== 'paused') audio.unlock();
    const k = e.code;
    if ((k === 'Enter' || k === 'Space') && e.target.tagName === 'BUTTON') return;
    if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter'].includes(k)) e.preventDefault();
    if (e.repeat) return;
    if (k === 'KeyM') {
      mute();
      return;
    }
    if (k === 'KeyF') {
      fullscreen();
      return;
    }
    if (k === 'KeyP' || k === 'Escape') {
      pause();
      return;
    }
    if ((k === 'Enter' || k === 'Space') && run.mode !== 'play') {
      activate();
      return;
    }
    if (run.mode === 'play') {
      keys.add(k);
      readKeys();
      // Keep short key taps that begin and end between two animation frames.
      if (['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].includes(k)) {
        tap.direction = input.steer;
        tap.steerUntil = run.time + 0.065;
      }
      if (input.boost) tap.boostUntil = run.time + 0.1;
    }
  });
  addEventListener('keyup', (e) => {
    keys.delete(e.code);
    readKeys();
  });
  canvas.addEventListener('pointerdown', (e) => {
    if (run.mode !== 'play' || drag !== null) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, start: run.x };
    input.target = run.x;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== drag?.id) return;
    input.target = clamp(drag.start + ((e.clientX - drag.x) * 37) / innerWidth, -8.18, 8.18);
  });
  $('mobileBoost').addEventListener('pointerdown', (e) => {
    if (run.mode !== 'play' || ui.inert) return;
    pressedBoost = e.pointerId;
    tap.boostUntil = run.time + 0.1;
    e.currentTarget.setPointerCapture(e.pointerId);
    readKeys();
  });
  function release(e) {
    if (e.pointerId === drag?.id) {
      drag = null;
      input.target = null;
    }
    if (e.pointerId === pressedBoost) {
      pressedBoost = null;
      readKeys();
    }
  }
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  addEventListener('blur', () => {
    resetInput();
    if (run.mode === 'play' && !fixed) pause();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (run.mode === 'play' && !fixed) pause();
      audio.ctx?.suspend();
    } else if (audio.ctx && !contextLost && run.mode !== 'paused') audio.unlock();
  });
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    contextLost = true;
    display.releaseTargets();
    resetInput();
    if (run.mode === 'play') run.toggle();
    hud();
    ui.inert = true;
    $('recovering').hidden = false;
    audio.ctx?.suspend();
  });
  // Three restores its GL resources first. Leave the run paused until a gesture.
  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    ui.inert = run.mode === 'crash';
    $('recovering').hidden = true;
    display.resize();
    last = performance.now();
    draw();
    if (audio.ctx && !document.hidden && run.mode !== 'paused') audio.unlock();
  });

  // One real-time driver and one deterministic driver share this fixed-step clock.
  const tick = 1 / 120;
  function advance(dt) {
    accumulator += dt;
    while (accumulator + 1e-8 >= tick) {
      sampled.target = input.target;
      sampled.steer = input.steer || (run.time < tap.steerUntil ? tap.direction : 0);
      sampled.boost = input.boost || run.time < tap.boostUntil;
      run.tick(tick, sampled);
      particles.update(tick);
      accumulator -= tick;
    }
  }
  let qualityTime = 0,
    samples = 0;
  function loop(now) {
    const dt = Math.max(0, (now - last) * 0.001);
    last = now;
    if (!contextLost && run.mode !== 'paused') {
      advance(Math.min(dt, 0.084));
      // Adjust resolution in small steps, with a dead band to prevent oscillation.
      if (run.mode === 'play' && quality === 'auto' && run.runTime > 1) {
        qualityTime += dt;
        samples++;
        if (qualityTime >= 2.4) {
          const fps = samples / qualityTime;
          const scale = clamp(display.scale + (fps < 41 ? -0.125 : fps > 57 ? 0.0625 : 0), 0.6, 1);
          display.setScale(scale);
          qualityTime = 0;
          samples = 0;
        }
      }
      draw();
    }
    requestAnimationFrame(loop);
  }
  addEventListener('resize', () => {
    if (contextLost) return;
    display.resize();
    draw();
  });
  if (fixed) {
    run.time = chosenTime;
    // An explicit fixed clock for frame-exact captures on both GPU and software WebGL.
    window.solar = {
      step(seconds) {
        if (contextLost) return;
        if (run.mode !== 'paused') advance(clamp(Number(seconds) || 0, 0, 180));
        draw();
      },
      state() {
        return {
          mode: run.mode,
          time: run.time,
          score: run.total,
          distance: run.health ? run.s : run.finalDistance,
          health: run.health,
          gems: run.gems,
          breaks: run.destroyed,
          v: run.vx,
          x: run.x,
          charge: run.charge,
          boost: run.boost,
          meshes: display.renderer.info.memory.geometries,
          textures: display.renderer.info.memory.textures,
        };
      },
    };
  }
  draw();
  document.body.classList.add('ready');
  if (!fixed) requestAnimationFrame(loop);
}
