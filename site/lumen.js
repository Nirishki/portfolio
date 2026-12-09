{
// Cursor as a practical light, with a game-feel follow:
// the light aims at where the cursor was a moment ago (a short hesitation),
// then the head chases it home with a critically damped SmoothDamp (Unity's Mathf.SmoothDamp
// algorithm: fast, no overshoot). Trail points ease after the head with exponential smoothing.
// Touch devices and reduced motion keep the default positions in lumen.css.
const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

if (finePointer && !reduceMotion) {
  const root = document.documentElement;
  const frames = [...document.querySelectorAll('.lit')];

  const DELAY = 140;        // ms the light hesitates behind the cursor
  const POINTS = 6;         // head + 5 trail points (CSS reads --m0..--m5 and --l0..--l3)
  const SMOOTH = 0.085;      // s, SmoothDamp smooth time for the head (lower = snappier chase)
  const TRAIL_A = 0.38;      // per-step pull of each trail point toward the one ahead
  const STEP = 1000 / 60;    // fixed 60 Hz steps, same feel on 60/120/144 Hz screens

  // Unity-style SmoothDamp on one axis; vel is { v } in px/s
  const smoothDamp = (cur, target, vel, st, dt) => {
    const o = 2 / st, x = o * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const c = cur - target, tmp = (vel.v + o * c) * dt;
    vel.v = (vel.v - o * tmp) * e;
    let out = target + (c + tmp) * e;
    if ((target - cur > 0) === (out > target)) { out = target; vel.v = 0; }
    return out;
  };

  const start = { x: innerWidth * 0.62, y: innerHeight * 0.3 };
  const history = [{ t: 0, ...start }];   // recent cursor samples
  const pts = Array.from({ length: POINTS }, () => ({ ...start }));
  const hv = { x: { v: 0 }, y: { v: 0 } }; // head velocity
  let running = false, last = 0, acc = 0;

  // cursor position as it was DELAY ms ago (linear between samples)
  const delayed = (now) => {
    const t = now - DELAY;
    while (history.length > 2 && history[1].t <= t) history.shift();
    const [a, b] = history;
    if (!b || t <= a.t) return a;
    if (t >= b.t) return b;
    const f = (t - a.t) / (b.t - a.t);
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
  };

  const step = (goal) => {
    const dt = STEP / 1000;
    pts[0].x = smoothDamp(pts[0].x, goal.x, hv.x, SMOOTH, dt);
    pts[0].y = smoothDamp(pts[0].y, goal.y, hv.y, SMOOTH, dt);
    for (let i = 1; i < POINTS; i++) {
      pts[i].x += (pts[i - 1].x - pts[i].x) * TRAIL_A;
      pts[i].y += (pts[i - 1].y - pts[i].y) * TRAIL_A;
    }
  };

  const rel = (v, s, size) => Math.min(Math.max((v - s) / size, -0.25), 1.25) * 100;

  const paint = () => {
    pts.forEach((p, i) => {
      root.style.setProperty(`--m${i}x`, `${p.x}px`);
      root.style.setProperty(`--m${i}y`, `${p.y}px`);
    });
    for (const el of frames) {
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) continue;
      for (let i = 0; i < 4; i++) {
        el.style.setProperty(`--l${i}x`, `${rel(pts[i].x, r.left, r.width)}%`);
        el.style.setProperty(`--l${i}y`, `${rel(pts[i].y, r.top, r.height)}%`);
      }
    }
  };

  const frame = (now) => {
    acc += Math.min(now - (last || now), 100);
    last = now;
    const goal = delayed(now);
    while (acc >= STEP) { step(goal); acc -= STEP; }
    paint();
    const cur = history[history.length - 1];
    const tail = pts[POINTS - 1];
    const settled = now - cur.t > DELAY + 50 &&
      Math.abs(cur.x - tail.x) + Math.abs(cur.y - tail.y) < 0.3;
    if (!settled) requestAnimationFrame(frame);
    else { running = false; last = 0; acc = 0; }
  };
  const kick = () => { if (!running) { running = true; requestAnimationFrame(frame); } };

  addEventListener('pointermove', (e) => {
    const now = performance.now(), prev = history[history.length - 1];
    // after a pause, re-anchor the last position at "now" so the hesitation always starts fresh
    if (now - prev.t > DELAY) history.push({ t: now - 1, x: prev.x, y: prev.y });
    history.push({ t: now, x: e.clientX, y: e.clientY });
    if (history.length > 120) history.splice(0, history.length - 120);
    kick();
  }, { passive: true });
  addEventListener('scroll', () => { paint(); kick(); }, { passive: true });
}
}
