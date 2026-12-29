import { makeRenderer, RendererError } from './renderer.js';
import { installInterface } from './interface.js';

const canvas = document.querySelector('#sky');
const params = new URLSearchParams(location.search);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const degree = Math.PI / 180;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const presets = [
  { id:'horizon', name:'Event Horizon', palette:0, yaw:0, elevation:6.2, roll:12.5, zoom:1,
    exposure:1, stars:1, bloom:1, beaming:0.83 },
  { id:'blueshift', name:'Blue Shift', palette:1, yaw:3, elevation:13, roll:-28, zoom:0.97,
    exposure:0.95, stars:1.2, bloom:1.23, beaming:1 },
  { id:'plasma', name:'Plasma Veil', palette:2, yaw:-2, elevation:34, roll:43, zoom:0.90,
    exposure:1.05, stars:1, bloom:1.24, beaming:0.97 },
  { id:'photon', name:'Photon Ring', palette:3, yaw:-6, elevation:2.3, roll:3, zoom:1.19,
    exposure:0.59, stars:1.33, bloom:1.43, beaming:0.67 }
];

// Linear-light colors for cool gas, warm streams, and the hottest edges.
const spectra = [
  [1,.063,.024, 1,.302,.089, 1,.76,.534],
  [.13,.20,1, .08,.49,1, .59,.91,1],
  [.12,.029,1, .92,.063,.19, 1,.50,.16],
  [.34,.46,.65, .73,.8,.96, 1,1,1]
];
const presetId = params.get('preset');
const selected = presets.findIndex((p,i) => p.id === presetId || Number(presetId) === i+1);
const index = Math.max(0,selected);
const target = { ...presets[index] };
const camera = params.get('cam')?.split(',').map(Number);
if (camera?.length === 4 && camera.every(Number.isFinite)) {
  target.yaw = camera[0] % 360;
  target.elevation = clamp(camera[1], 2, 88);
  target.roll = clamp(camera[2], -90, 90);
  target.zoom = clamp(camera[3], 0.4, 2.2);
}
const rates = [0.25, 0.5, 1, 2, 4];
const levels = ['auto','high','ultra','low'];
const state = {
  index, presets, target, rates,
  time: clamp(Number(params.get('time')) || 0,0,86400),
  playing: params.has('play') ? params.get('play') === '1' : !params.has('time') && !reducedMotion,
  speed: rates.includes(Number(params.get('speed'))) ? Number(params.get('speed')) : 1,
  orbit: params.get('orbit') === '1',
  quality: levels.includes(params.get('quality')) ? params.get('quality') : 'auto',
  hidden: params.get('ui') === '0'
};
const view = {...target, spectrum:spectra[target.palette].slice()};
const cameraKeys = ['yaw','roll','elevation','zoom'];
const motionKeys = [...cameraKeys,'exposure','stars','bloom','beaming'];
document.body.classList.toggle('clean',state.hidden);

const controls = document.querySelector('#ui');
const saveButton = document.querySelector('#save');
const errorBox = document.querySelector('#error');
const message = document.querySelector('#message');
let engine, fence, initializing, animation, messageTimeout;
let needsFrame = true, last, pass = 0, ready = false, safeScale = 1;
let measured = 0, frames = 0, auto = 1;
let tour = 0, transition;
const ui = installInterface(state,{request,preset,save});

function schedule() {
  if (engine && !document.hidden && !animation) animation = requestAnimationFrame(tick);
}

// Keep the latest input while a frame is in flight. A change invalidates
// accumulated samples, even if the new view has the same pixel dimensions.
function request() {
  pass = 0;
  needsFrame = true;
  schedule();
}

function preset(step, resetOnly = false) {
  state.index = (step + presets.length) % presets.length;
  const p = presets[state.index];
  if(resetOnly) for (const key of cameraKeys) target[key] = p[key];
  else Object.assign(target, p);
  // Follow the short arc when coming back from a long auto orbit.
  view.yaw += Math.round((target.yaw-view.yaw)/360)*360;
  if (!reducedMotion) transition = {previous:{...view}, elapsed:0};
  ui.sync();
  request();
}

function resize() {
  if (!engine) return;
  const {limit} = engine;
  const factor = Math.min(devicePixelRatio, 2, limit/Math.max(innerWidth,innerHeight),
                          Math.sqrt(5200000/(innerWidth*innerHeight)));
  canvas.width = Math.max(2, Math.round(innerWidth*factor));
  canvas.height = Math.max(2, Math.round(innerHeight*factor));
  auto = safeScale = 1;
  measured = frames = 0;
  last = undefined;
  request();
}

function advance(dt) {
  if(state.playing) {
    state.time += dt * state.speed;
    if(state.orbit) {
      const previousTour = tour;
      tour += dt * state.speed;
      const height = (t) => 3.5 * Math.sin(t*0.12);
      target.yaw += dt * state.speed * 1.28;
      target.elevation = clamp(target.elevation+height(tour)-height(previousTour), 2, 88);
      if (ui.editing()) ui.updateInputs();
    }
  }
  let moving = false;
  const easing = reducedMotion ? 1 : 1 - Math.exp(-dt * (ui.dragging() ? 40 : 12));
  if (ui.dragging()) transition = null;
  if (transition) {
    transition.elapsed += dt;
    const x = Math.min(transition.elapsed/0.88,1);
    const blend = x*x*(3-2*x);
    for (const key of motionKeys) {
      const origin = transition.previous[key];
      view[key] = origin + (target[key]-origin)*blend;
    }
    if (x >= 1) transition = null;
    else moving = true;
  } else for (const key of motionKeys) {
    const distance = target[key]-view[key];
    if(Math.abs(distance) < 0.00015 || easing === 1) {
      view[key] = target[key];
    } else {
      view[key] += distance*easing;
      moving = true;
    }
  }
  const spectrum = spectra[target.palette];
  for (let i=0; i<spectrum.length; i++) {
    const d = spectrum[i] - view.spectrum[i];
    if (Math.abs(d) < 0.001 || reducedMotion) view.spectrum[i] = spectrum[i];
    else {
      view.spectrum[i] += d * (1-Math.exp(-dt*8));
      moving = true;
    }
  }
  return moving;
}

function stillSamples() {
  return state.quality === 'ultra' ? 8 : 4;
}

function quality(ms, moving) {
  const area = canvas.width*canvas.height;
  const still = !moving && !state.playing && !ui.dragging();
  if (state.quality === 'low') return [Math.min(.54,Math.sqrt(420000/area)),1];
  if (still) return [1,stillSamples()];
  if (state.quality === 'ultra') return [1,2];
  if (state.quality === 'high') return [1,1];

  // Two expensive frames are enough to reduce the pixel budget. Increase
  // resolution much more cautiously to avoid constant reallocations.
  const ceiling = Math.min(1,Math.sqrt(2000000/area));
  const floor = Math.min(ceiling,Math.max(.30,Math.sqrt(330000/area)));
  if (ms > 0) {
    measured = measured ? 0.67*measured+0.33*Math.min(ms,300) : Math.min(ms,300);
    if (++frames >= (measured > 80 ? 2 : 12)) {
      if (measured > 32) auto *= measured > 80 ? .62 : .84;
      if (measured < 20) auto *= 1.09;
      frames = 0;
    }
  }
  auto = clamp(auto,floor,ceiling);
  const interaction = ui.dragging() || transition || (moving && !state.orbit);
  if (interaction && measured > 60) {
    return [Math.min(auto,Math.sqrt((measured > 140 ? 150000 : 250000)/area)),1];
  }
  return [auto,1];
}

function draw(scale,samples,progressive=false,exporting=false) {
  const camera = {
    ...view,
    yaw:(view.yaw%360)*degree, elevation:view.elevation*degree, roll:view.roll*degree, zoom:view.zoom*2.57
  };
  const {gl} = engine;
  const size = exporting ? 1 : Math.min(safeScale,scale);
  try {
    try {
      engine.render(camera,state.time,size,samples,progressive ? pass : undefined);
    } catch (error) {
      if (gl.isContextLost()) throw error;
      // Drop the old cache before the single, smaller retry. Stay at the
      // working resolution until resize instead of failing on every frame.
      engine.clearTargets();
      safeScale = Math.min(safeScale,size*0.55);
      pass = 0;
      engine.render(camera,state.time,safeScale,samples,progressive ? 0 : undefined);
      if (exporting) notify('Graphics memory is limited. The image was rendered at reduced detail.');
    }
    if (fence) gl.deleteSync(fence);
    fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
    if (!fence) throw new RendererError('The graphics driver could not finish this frame.');
    gl.flush();
    schedule();
    return true;
  } catch (error) {
    unavailable(error);
    return false;
  }
}

function tick(now) {
  animation = null;
  if (!engine || document.hidden || engine.gl.isContextLost()) return;
  const gl = engine.gl;
  if (fence) {
    const status = gl.clientWaitSync(fence,0,0);
    if (status === gl.TIMEOUT_EXPIRED) return schedule();
    if (status === gl.WAIT_FAILED) return unavailable(new RendererError('The graphics driver stopped responding.'));
    gl.deleteSync(fence);
    fence = null;
    if (!ready) {
      ready = true;
      document.body.classList.remove('loading');
      controls.inert = false;
      saveButton.disabled = false;
    }
  }
  if (!needsFrame && !state.playing) {
    last = undefined;
    return;
  }
  const ms = last === undefined ? 0 : now-last;
  last = now;
  const moving = advance(Math.min(ms,350)/1000);
  const [scale,samples] = quality(ms,moving);
  const progressive = state.quality === 'auto' && samples > 1;
  if (!draw(scale,samples,progressive)) return;
  needsFrame = moving || (progressive && ++pass < samples);
}

function notify(text) {
  clearTimeout(messageTimeout);
  message.textContent = text;
  message.hidden = false;
  messageTimeout = setTimeout(() => { message.hidden = true; },4000);
}

function saving(active) {
  saveButton.disabled = active || !ready;
  saveButton.querySelector('span').textContent = active ? 'Saving…' : 'Save image';
}

function save() {
  if (!ready || saveButton.disabled) return;
  const current = engine, filename = 'umbra-'+target.id+'.png';
  saving(true);
  // Export the current instant at drawing-buffer size, even during
  // playback or on Low. toBlob snapshots the pixels before returning.
  if (!draw(1,stillSamples(),false,true)) return;
  try {
    canvas.toBlob(blob => {
      if (current !== engine) return;
      saving(false);
      if (!blob) return notify('Could not create the PNG. Try saving again.');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.download = filename;
      a.href = url;
      a.click();
      setTimeout(()=>URL.revokeObjectURL(url),3000);
    });
  } catch {
    saving(false);
    notify('Could not create the PNG. Try saving again.');
  }
  // A completed full-size still supersedes any partial accumulation.
  if (pass) needsFrame = false;
  pass = 0;
  if (state.quality === 'low' || safeScale < 1) request();
  last = undefined;
}

// A synchronous timeline for the offline preview and repeatable browser tests.
function seek(seconds, options={}, samples) {
  if (!engine) return;
  state.playing = false;
  state.time = seconds;
  transition = null;
  Object.assign(view,target,options);
  view.spectrum = spectra[view.palette].slice();
  needsFrame = false;
  pass = 0;
  ui.sync();
  draw(1,[1,2,4,8].includes(samples) ? samples : quality(0,false)[1]);
}

function stop() {
  initializing?.abort();
  cancelAnimationFrame(animation);
  if (engine && !engine.gl.isContextLost()) {
    if (fence) engine.gl.deleteSync(fence);
    engine.dispose();
  }
  engine = fence = animation = null;
  ready = false;
  controls.inert = true;
  saving(false);
  message.hidden = true;
}

function unavailable(error) {
  // A modal in the browser's top layer would otherwise block Try again.
  document.querySelector('#about').close();
  stop();
  document.body.classList.remove('loading');
  document.body.classList.add('failed');
  errorBox.querySelector('p').textContent = error instanceof RendererError
    ? error.message : 'Could not render this view. Try again or use a smaller window.';
  errorBox.hidden = false;
  document.querySelector('#retry').focus({preventScroll:true});
}

async function start() {
  stop();
  const controller = new AbortController();
  initializing = controller;
  errorBox.hidden = true;
  document.body.classList.remove('failed');
  document.body.classList.add('loading');
  try {
    engine = await makeRenderer(canvas,Number(params.get('seed') ?? 67),controller.signal);
    window.umbra = {seek};
    resize();
  } catch (error) {
    if (!controller.signal.aborted) unavailable(error);
  }
}

window.addEventListener('resize',resize);
document.addEventListener('visibilitychange',()=>{
  last = undefined;
  if (!document.hidden) request();
});
document.querySelector('#retry').addEventListener('click',start);
canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  unavailable(new RendererError('Graphics connection lost. Your view will return when the connection recovers.'));
});
canvas.addEventListener('webglcontextrestored',start);
start();
