import { ambientField } from './occlusion.js';
import { controls, initState, views, interactiveViews } from './controls.js';
import { life } from './life.js';
import { T, sin, cos, max, min, clamp, reseed, Batch } from './kit.js';
import { terrain, seasideGarden } from './land.js';
import { lighthouse, cottages } from './architecture.js';
import { sloop, buoy, pier, dockCat } from './harbour.js';
import { lampField, globals, setLight, solidMaterial, createShadow } from './light.js';
import { sea, rx, rz } from './sea.js';
import { post } from './post.js';

const qs = new URLSearchParams(location.search);
const requested = qs.get('quality')?.trim().toLowerCase();
const quality = ['low', 'high'].includes(requested) ? requested : 'auto';
const budget = { low: 1600000, auto: 3200000, high: Infinity }[quality];
const state = initState(qs);
const canvas = document.querySelector('#view');
let renderer;
try {
  renderer = new T.WebGLRenderer({
    canvas,
    powerPreference: 'high-performance',
    alpha: false,
    antialias: false,
  });
} catch {
  document.getElementById('interface').hidden = true;
  canvas.hidden = true;
  document.getElementById('startup').hidden = true;
  document.getElementById('unsupported').hidden = false;
}
if (renderer) run();

function run() {
  renderer.autoClear = false;
  renderer.setClearColor(0x000000, 0);
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 64),
    mirror = camera.clone();
  camera.layers.enable(1);
  camera.layers.enable(2);
  mirror.layers.enable(2);
  const pipeline = post(renderer, quality);
  const lights = [],
    smoke = [],
    foam = { loops: [], rocks: [] };
  const material = solidMaterial();
  reseed(state.seed);
  function landscape() {
    const b = new Batch(lights);
    terrain(b, foam);
    lighthouse(b);
    cottages(b, smoke);
    b.snow(0.36, () => pier(b, foam));
    seasideGarden(b);
    b.snow(0, dockCat);
    globals.uDensity.value = ambientField(b);
    scene.add(b.build(material));
  }
  function model(make) {
    const b = new Batch();
    b.snow(0.15, make);
    const mesh = b.build(material);
    mesh.layers.set(2);
    scene.add(mesh);
    return mesh;
  }
  landscape();
  const boat = model(sloop);
  const floats = [
    [-5.487, 3.588],
    [5.001, 3.971],
    [0.011, 5.52],
  ].map(([x, z]) => {
    let obj = model(buoy);
    obj.position.set(x, 0, z);
    return obj;
  });
  lampField(lights);
  const animateLife = life(scene, material, smoke);
  scene.add(sea(foam, pipeline.reflection));
  const shadow = createShadow(renderer, scene, quality === 'low' ? 1024 : 2048);
  let refreshShadow = true;
  let aspect = 1,
    scheduled = false,
    mirrorKey = '';
  const dock = document.querySelector('.dock');
  const header = document.querySelector('header');
  let dockTop, headingBottom;
  function measure() {
    if (!state.clean) {
      dockTop = dock.getBoundingClientRect().top;
      headingBottom = header.getBoundingClientRect().bottom;
    } else dockTop = undefined;
    invalidate();
  }
  const layout = new ResizeObserver(measure);
  layout.observe(dock);
  layout.observe(header);
  function resize() {
    // Keep subpixel trim legible on dense, small displays. Only an explicit
    // high setting may exceed the normal budget on a large display.
    const ratio = quality === 'low' ? min(devicePixelRatio * 0.85, 1.25) : min(devicePixelRatio, 2);
    const dpr = min(ratio, Math.sqrt(budget / (innerWidth * innerHeight)));
    mirrorKey = '';
    let w = max(8, Math.floor(innerWidth * dpr)),
      h = max(8, Math.floor(innerHeight * dpr));
    aspect = w / h;
    renderer.setSize(w, h, false);
    pipeline.resize(w, h);
    measure();
  }
  resize();
  addEventListener('resize', resize);
  const dist = 30;
  function setCamera() {
    // Restoring the controls may precede the next ResizeObserver callback.
    if (!state.clean && dockTop === undefined) measure();
    const a = state.azimuth,
      e = state.elevation;
    const R = Math.hypot(rx * sin(a), rz * cos(a));
    const gap = clamp(innerHeight * .022, 10, 23);
    const footer = state.clean ? .047 : clamp(1 - (dockTop - gap) / innerHeight, 0, .45);
    const narrow = aspect < .94;
    const head = !state.clean && narrow ? (headingBottom + gap) / innerHeight : .05;
    let scale = 0, offset = 0;
    // Project the flag and the nearest point on the elliptical plinth relative
    // to each preset's *unzoomed* focus. Blend the fits during camera flights.
    for (const [name, weight] of Object.entries(state.framing)) {
      if (weight < .000001) continue;
      const [, , initial, x, y, z] = (state.clean ? views : interactiveViews)[name];
      const depth = x * sin(a) + z * cos(a);
      const flag = (7.945 - y) * cos(e) + (2.42 * sin(a) + 1.53 * cos(a) + depth) * sin(e);
      const bottom = (1.074 + y) * cos(e) + (R - depth) * sin(e);
      let fit = max(1, 1.214 / aspect);
      let lift = state.clean ? 0 : clamp((footer - head) / 2, .025, .115);
      if (name === 'overview' || name === 'overhead') {
        const top = max(flag, R * sin(e) - y * cos(e));
        fit = max(fit, top / ((.5 - head - lift) * initial), bottom / ((.5 + lift - footer) * initial));
      } else if (!state.clean && name === 'harbour') {
        fit = max(1.26 / aspect, 1.105, .922 / (1 - footer));
        lift = max(lift, bottom / (initial * fit) + footer - .5);
      } else if (!state.clean && name === 'lighthouse') {
        const padding = max(.079, 33 / innerHeight, head);
        fit = max(1, .47 / aspect, .842 / (1 - footer));
        lift = min(lift, .5 - padding - flag / (initial * fit));
      }
      scale += fit * weight;
      offset += lift * weight;
    }
    const span = state.span * scale,
      shift = span * offset;
    for (let cam of [camera, mirror]) {
      cam.top = span / 2;
      cam.bottom = -span / 2;
      cam.right = (span * aspect) / 2;
      cam.left = -cam.right;
      cam.updateProjectionMatrix();
      let focus = state.target.clone(),
        dy = sin(e) * dist;
      focus.y -= shift * cos(e);
      focus.z += shift * sin(e) * cos(a);
      focus.x += shift * sin(e) * sin(a);
      if (cam === mirror) {
        focus.y *= -1;
        dy *= -1;
      }
      cam.position.set(sin(a) * cos(e) * dist, dy, cos(a) * cos(e) * dist).add(focus);
      cam.lookAt(focus);
    }
    return span;
  }
  let veil, brightFloor;
  function frame() {
    const t = state.time;
    animateLife(state);
    boat.position.set(-2.5, 0.018 + 0.028 * sin(t * 1.28), 4.26);
    boat.rotation.set(0.041 * cos(t * 1.526), -0.271 + 0.026 * sin(t * 0.66), 0.029 * sin(t * 1.658));
    floats.forEach((f, i) => {
      f.position.y = 0.036 * sin(t * 1.869 + i);
      f.rotation.z = 0.118 * cos(t * 1.726 - i);
    });
    setLight(state);
    const shade = Math.round(100 * max(globals.uDay.value, state.view === 'overview' ? .25 : .82));
    if (shade !== veil && !state.clean) {
      document.documentElement.style.setProperty('--veil', shade / 100);
      veil = shade;
    }
    const bright = globals.uDay.value > .79 && state.snow + state.rain < .31 && state.view !== 'lighthouse';
    if (bright !== brightFloor && !state.clean) {
      document.documentElement.classList.toggle('daylight', bright);
      brightFloor = bright;
    }
    const span = setCamera();
    // At anchor, small changes in the reflected sail are mostly lost in
    // surface ripples. Update on every camera, light or weather change.
    const next = [
      ...mirror.position.toArray(),
      state.azimuth,
      state.hour,
      span,
      state.snow,
      state.rain,
      Math.floor(t * 5),
    ].join(',');
    shadow(refreshShadow);
    refreshShadow = false;
    pipeline.render(scene, camera, mirror, span, dist, next !== mirrorKey);
    mirrorKey = next;
  }
  const gl = renderer.getContext();
  let last,
    sync = null;
  function invalidate() {
    if (!scheduled) {
      scheduled = true;
      requestAnimationFrame(tick);
    }
  }
  const step = controls(canvas, state, invalidate);
  canvas.addEventListener('webglcontextrestored', () => {
    sync = null;
    mirrorKey = '';
    refreshShadow = true;
    invalidate();
  });
  function tick(now) {
    scheduled = false;
    if (gl.isContextLost()) return;
    // Avoid a queue of stale frames on software or power-constrained GPUs.
    if (sync) {
      if (gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED) {
        invalidate();
        return;
      }
      gl.deleteSync(sync);
      sync = null;
    }
    const dt = last === undefined ? 0 : clamp((now - last) / 1000, 0.001, 0.12);
    if (last === undefined) document.getElementById('startup').hidden = true;
    last = now;
    const active = step(dt);
    frame();
    if (active) {
      sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      invalidate();
    }
  }
  window.bay = { state, frame };
  invalidate();
}
