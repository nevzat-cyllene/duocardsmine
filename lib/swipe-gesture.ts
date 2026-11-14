/** Deck swipe thresholds. A flick can be shorter than a full drag. */
export function swipeResult(dx: number, velocity: number): "correct" | "again" | null {
  const flick = Math.abs(velocity) > 0.32 && Math.abs(dx) > 16;
  if (dx > 55 || (flick && velocity > 0)) return "correct";
  if (dx < -55 || (flick && velocity < 0)) return "again";
  return null;
}

export type SwipeGesture = {
  active: boolean;
  x: number;
  startX: number;
  samples: Array<{ t: number; x: number }>;
};

export function beginSwipe(clientX: number, now: number): SwipeGesture {
  return { active: true, x: 0, startX: clientX, samples: [{ t: now, x: 0 }] };
}

/** Returns the offset while the finger is down. Null once the gesture has ended. */
export function moveSwipe(gesture: SwipeGesture, clientX: number, now: number): number | null {
  if (!gesture.active) return null;
  const x = clientX - gesture.startX;
  gesture.x = x;
  gesture.samples.push({ t: now, x });
  if (gesture.samples.length > 12) gesture.samples.shift();
  return x;
}

export function swipeVelocity(samples: Array<{ t: number; x: number }>): number {
  if (samples.length < 2) return 0;
  const latest = samples[samples.length - 1];
  const windowMs = 80;
  let earliest = samples[0];
  for (let i = samples.length - 2; i >= 0; i -= 1) {
    if (latest.t - samples[i].t > windowMs) break;
    earliest = samples[i];
  }
  const dt = Math.max(16, latest.t - earliest.t);
  return (latest.x - earliest.x) / dt;
}

/** One gesture commits once. A second pointer-up is ignored. */
export function endSwipe(gesture: SwipeGesture): "correct" | "again" | null {
  if (!gesture.active) return null;
  gesture.active = false;
  return swipeResult(gesture.x, swipeVelocity(gesture.samples));
}
