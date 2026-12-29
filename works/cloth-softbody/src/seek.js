import { dt } from './physics.js';

// Yield to input and painting between small batches. Account for work in
// integer ticks so the result is independent of the browser's frame clock.
export async function advanceBatched(fabric, seconds, report) {
  const total = Math.round(seconds / dt);
  let count = 0;
  while (count < total) {
    const until = performance.now() + 12;
    const end = Math.min(total, count + 8);
    do {
      fabric.step();
      count++;
    } while (count < end && performance.now() < until);
    report(count / total);
    // A timer gives ordinary queued tasks a turn too. A chain of boosted
    // scheduler continuations can starve timers during a long capture.
    if (count < total) await new Promise((resolve) => setTimeout(resolve, 0));
  }
}
