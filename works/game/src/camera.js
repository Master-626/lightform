import { clamp, mix } from './graphics.js';
import { roadX, roadY, bend, slope } from './canyon.js';

export function frameRacer(camera, racer, run, view) {
  const { s, camX, boost, speed, hit, shake, time: t, bank } = run;
  const x = run.x * (run.mode === 'over' || run.mode === 'crash' ? 1 - run.menu : 1);
  const title = run.menu,
    wide = clamp((camera.aspect - 0.74) / 0.986),
    tall = 1 - wide;
  const z = -s,
    ground = roadY(s),
    gx = roadX(s),
    grade = slope(s),
    turn = bend(s);
  const vibration = shake + 0.008 * boost;
  const shakeX = vibration * Math.sin(53 * t),
    shakeY = vibration * Math.sin(79 * t);
  const floatY = Math.sin(1.61 * t) * 0.062 + Math.sin(t * 3.28) * 0.019;
  const azimuth = 0.19 + 0.007 * Math.sin(0.57 * t);
  const above = 3.764 + Math.cos(0.83 * t) * 0.049;
  const phone = clamp((0.93 - camera.aspect) / 0.41);
  // Pivot around the parked racer so the sun and the road stay inside
  // the left edge on phones without pushing the wing into the right edge.
  const portrait = clamp((0.73 - camera.aspect) / 0.26);
  // Keep looking along the bend while reducing lateral lag on narrow screens.
  const follow = camX * mix(0.724, 0.92, phone);
  const pivot = mix(10.875, 14.4, phone);
  camera.fov = mix(56 + speed * 0.071 + boost * 7 + tall * 14, 49 + tall * 14, title);
  camera.position.set(
    gx + mix(follow - turn * pivot + shakeX, x - 5.03 - tall * 2.72 + portrait * 0.91, title),
    ground + mix(5.41 - grade * 8 + shakeY + 0.1 * boost, above + tall * 2.65, title),
    z + mix(12.78 + tall * 3.9 + phone * 0.68 + speed * 0.008, 10.22 + tall * 4.91, title),
  );
  camera.rotation.set(
    mix(-0.112 + grade * 0.54 + shakeY * 0.012, -0.098 + tall * 0.082 + portrait * 0.03, title),
    -mix(
      turn * 0.85 + (x - follow) * mix(0.029, 0.049, phone) + bank * 0.002 + shakeX * 0.02,
      azimuth + tall * 0.159 + phone * 0.139 - portrait * 0.054,
      title,
    ),
    mix(bank * -0.0028 - turn * 0.043 + shakeX * 0.032, -0.018 + Math.sin(t * 0.51) * 0.004, title),
    'YXZ',
  );
  const chase = run.mode === 'play' || run.mode === 'paused';
  if (view === 'low' && chase) {
    camera.position.y -= 1.73;
    camera.position.z -= 1.76;
    camera.rotation.x += 0.072;
  }
  if (view === 'wing' && chase) {
    const offset = clamp(7.1, 0, x + 9.85);
    camera.position.set(gx + x - offset - turn * 7, ground + 3.66, z + 7.22);
    camera.rotation.set(-0.102, -0.67 * Math.atan(offset / 7.22) - turn * 0.76, 0.073, 'YXZ');
    camera.fov = 56 + phone * 17;
  }
  camera.updateProjectionMatrix();
  racer.update(
    camera,
    gx + x,
    ground + 1.25 + floatY + shakeY * 0.37,
    z,
    grade + title * 0.053 + 0.011 * Math.sin(t * 2.02) - hit * 0.106,
    mix(-Math.atan(turn) - bank * 0.009, 0.331 + 0.019 * Math.sin(t * 0.4), title),
    mix(-bank * 0.017 + hit * 0.23, 0.103 + 0.018 * Math.sin(t * 0.74), title),
    ground,
    grade,
    boost,
    t,
    title,
  );
  racer.keepInFrame(camera);
}
