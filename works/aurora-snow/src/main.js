import { generator } from './random.js';
import { controls } from './controls.js';
import { weather, layerDepths } from './weather.js';
import { landscape, landVertex, landFragment, winterLight } from './land.js';
import { treeVertex, treeFragment } from './forest.js';
import { renderer } from './engine.js';
import { footprint, integrate, irradiance, sky } from './sky.js';
import { ice, down, up, finish } from './passes.js';

const params = new URLSearchParams(location.search);
const canvas = document.querySelector('canvas'),
  message = document.querySelector('#message');
const retry = document.querySelector('#retry');
function status(text, recover = false) {
  message.querySelector('span').textContent = text;
  message.hidden = false;
  retry.hidden = !recover;
  if (recover) document.querySelector('#ui').hidden = true;
}
retry.onclick = () => {
  const url = new URL(location.href);
  url.searchParams.set('quality', 'low');
  if (url.href === location.href) location.reload();
  else location.replace(url);
};
async function main() {
  const level = params.get('quality');
  const quality = ['low', 'high'].includes(level) ? level : 'auto';
  const loop = params.get('loop') === '1';
  const steps = quality === 'low' ? 72 : quality === 'high' ? 164 : 100;
  const engine = renderer(canvas, steps);
  const { gl, program, texture, target, shared } = engine;
  const textureLimit = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  const surfaceLimit = Math.min(textureLimit, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
  const fromImage = async (path) => {
    const img = new Image();
    img.src = path;
    await img.decode();
    const fit = textureLimit / Math.max(img.width, img.height);
    if (fit < 1) {
      const buffer = document.createElement('canvas');
      buffer.width = Math.floor(img.width * fit);
      buffer.height = Math.floor(img.height * fit);
      buffer.getContext('2d').drawImage(img, 0, 0, buffer.width, buffer.height);
      return texture(buffer, false, true);
    }
    return texture(img, false, true);
  };
  const mountains = fromImage('assets/ridges.png'),
    pines = fromImage('assets/pines.png');
  const field = target(),
    lights = target(),
    bounce = target(),
    view = target(true),
    frame = target(true);
  const blur = Array.from({ length: 5 }, () => target());
  const glow = Array.from({ length: 4 }, () => target());
  const excite = program(footprint),
    march = program(integrate),
    scatter = program(irradiance),
    background = program(sky);
  const lake = program(ice),
    reduce = program(down),
    combine = program(up),
    present = program(finish);
  const ground = program(landFragment, landVertex),
    trees = program(winterLight + treeFragment, treeVertex);
  const world = landscape(engine.mesh, generator(123), layerDepths);
  const vapor = weather(engine, generator(831));
  [shared.mountains, shared.needles] = await Promise.all([mountains, pines]);
  function terrain(flip) {
    shared.flip = flip;
    gl.enable(gl.DEPTH_TEST);
    ground({}, world.ground);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    world.woods.forEach((stand, i) => {
      trees({}, stand);
      vapor(i);
    });
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
  }
  const random = generator(Number(params.get('seed') ?? 786));
  shared.randomMap = texture(
    Uint8Array.from({ length: 4 * 256 * 256 }, () => random() * 256),
    true
  );
  const input = controls(canvas, params, shared);
  shared.field = field;
  shared.lights = lights;
  shared.view = view;
  shared.bounce = bounce;
  // Allocate the aurora at a separate angular resolution. Depth is needed
  // for the mirrored and direct scene, but not for the other passes.
  let budget = 1,
    ceiling = 1;
  function resize() {
    const megapixels = quality === 'high' ? 8.4 : quality === 'low' ? 0.62 : 2.4;
    const scale = Math.min(
      devicePixelRatio,
      2,
      surfaceLimit / Math.max(innerWidth, innerHeight),
      Math.sqrt((megapixels * 1e6) / Math.max(1, innerWidth * innerHeight))
    ) * Math.sqrt(budget);
    canvas.width = Math.max(1, Math.round(innerWidth * scale));
    canvas.height = Math.max(1, Math.round(innerHeight * scale));
    // Spend the remaining high-quality pixel budget on supersampling the
    // near geometry. Keep the drawing buffer at the requested export size.
    const supersample =
      quality === 'high' && ceiling === 1
        ? Math.max(
            1,
            Math.min(
              1.4,
              surfaceLimit / Math.max(canvas.width, canvas.height),
              Math.sqrt((megapixels * 1e6) / (canvas.width * canvas.height))
            )
          )
        : 1;
    const w = Math.round(canvas.width * supersample);
    const h = Math.round(canvas.height * supersample);
    shared.resolution = [w, h];
    shared.aspect = w / h;
    const density = quality === 'low' ? 0.82 : quality === 'high' ? 1.43 : 1.11;
    const desiredCols = Math.max(840 * Math.sqrt(budget), Math.max(w, h) * density);
    const cols = Math.min(surfaceLimit, 3072, Math.round(desiredCols));
    bounce.resize(64, 1);
    const depth = budget === 1 ? steps : Math.round(50 + (steps - 50) * budget);
    field.resize(cols, depth);
    lights.resize(cols, Math.round(Math.max(196, cols * (quality === 'high' ? 0.23 : 0.177))));
    view.resize(w, h);
    frame.resize(w, h);
    for (const set of [blur, glow])
      set.forEach((b, i) => b.resize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1))));
  }
  function render(t) {
    shared.loopTime = loop ? ((t % 6) + 6) % 6 : -1;
    input.updateView(loop ? 24.95 : t);
    if (loop) shared.time = 24.95 + 1.04 * Math.sin(shared.loopTime * Math.PI / 3);
    // One volume integration supplies the direct sky, ice and snow lighting.
    field.use();
    excite();
    lights.use();
    march();
    bounce.use();
    scatter();
    // Reflected geometry is distorted by ice before drawing the real shore.
    view.use();
    background();
    terrain(-1);
    frame.use();
    lake();
    terrain(1);
    let src = frame;
    blur.forEach((b, i) => {
      b.use();
      reduce({ frame: src, first: i === 0 ? 1 : 0 });
      src = b;
    });
    for (let i = 3; i >= 0; --i) {
      glow[i].use();
      combine({
        level: blur[i],
        smaller: src,
        weight: [0.081, 0.111, 0.136, 0.156][i],
        gain: i === 3 ? 0.225 : 1,
      });
      src = glow[i];
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    present({ frame, bloom: src });
  }
  let t = params.has('time') ? Number(params.get('time')) : loop ? 0 : 23.15;
  if (!Number.isFinite(t)) t = 0;
  let slow = 0,
    healthy = 0,
    previous;
  let changed = true,
    stopped = false;
  const fences = [];
  function adapt(elapsed) {
    if (quality !== 'auto' || !input.playing || changed) {
      slow = healthy = 0;
      return;
    }
    // Require more than one slow sample. Use wall time even when simulation
    // time is clamped, and wait much longer before increasing detail again.
    slow = elapsed > 0.042 ? slow + Math.min(0.56, elapsed) : Math.max(0, slow - elapsed * 2);
    healthy = elapsed > 0 && elapsed < 0.023 ? healthy + elapsed : 0;
    // Keep the cabin legible on small screens. A large view can save more pixels.
    const nativePixels = (canvas.width * canvas.height) / budget;
    const floor = Math.min(ceiling, 0.72, Math.max(0.25, 380000 / nativePixels));
    if (slow >= 1.1 && budget > floor) {
      budget = Math.max(floor, budget * 0.66);
    } else if (healthy >= 6 && budget < ceiling) {
      budget = Math.min(ceiling, budget * 1.2);
    } else return;
    changed = true;
    slow = healthy = 0;
  }
  function draw() {
    if (stopped || gl.isContextLost()) return false;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        if (changed) resize();
        render(t);
        changed = false;
        message.hidden = true;
        return true;
      } catch (error) {
        if (gl.isContextLost()) return false;
        if (attempt === 0) {
          ceiling = budget = budget * 0.5;
          changed = true;
          continue;
        }
        stopped = true;
        for (const fence of fences) gl.deleteSync(fence);
        fences.length = 0;
        status(error.message, true);
        return false;
      }
    }
  }
  function tick(now) {
    if (stopped || gl.isContextLost()) return;
    if (!document.hidden) {
      // Keep one GPU frame in flight while submitting the next one.
      while (fences.length && gl.clientWaitSync(fences[0], 0, 0) !== gl.TIMEOUT_EXPIRED)
        gl.deleteSync(fences.shift());
      if (fences.length < 2) {
        const elapsed = previous === undefined ? 0 : (now - previous) / 1000;
        previous = now;
        const dt = Math.min(0.16, elapsed);
        if (input.tick(dt) || changed) {
          adapt(elapsed);
          if (input.playing) t += dt;
          if (draw()) {
            const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
            if (fence) fences.push(fence);
            gl.flush();
          }
        }
      }
    }
    if (!stopped) requestAnimationFrame(tick);
  }
  document.addEventListener('visibilitychange', () => {
    previous = undefined;
    slow = healthy = 0;
  });
  addEventListener('resize', () => {
    changed = true;
  });
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    status('Graphics interrupted. Waiting for the browser to restore the scene.');
  });
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  // For scripted frame sequences, load with ?time=0 to suspend the clock.
  window.renderAt = (seconds) => {
    if (!Number.isFinite(seconds)) throw new TypeError('Expected time in seconds.');
    input.tick(0, true);
    t = seconds;
    return draw();
  };
  requestAnimationFrame(tick);
}
main().catch((error) => status(error.message, true));
