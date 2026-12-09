{
// Floating pieces. Each one sits on a soft spring in water: an irregular swell pushes it
// (never a looped sine on the position itself, so it drifts rather than ticks), the cursor
// stirs whatever it passes close to, and scrolling makes a wake.
// With a mouse, the cards and the reel can be grabbed: they lag behind the hand a little,
// as if pulled through water, tilt with the motion, and when let go they keep their momentum
// and drift home on a mooring line. A click without a drag still opens links as usual.
// Off for reduced motion; no grabbing on touch screens (scrolling stays normal).
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

if (!reduceMotion) {
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const root = document.documentElement;
  const STEP = 1 / 60;

  const make = (sel, weight, grab) => [...document.querySelectorAll(sel)].map((el, i) => {
    el.classList.add('floaty');
    if (grab && finePointer) el.classList.add('grab');
    const rnd = (a, b) => a + Math.random() * (b - a);
    return {
      el, weight, grab: grab && finePointer,
      x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0,
      // three incommensurate swell components per piece
      f: [rnd(.17, .23), rnd(.29, .37), rnd(.43, .55)].map((v) => v * Math.PI * 2),
      ph: [rnd(0, 6.3), rnd(0, 6.3), rnd(0, 6.3)],
      drag: null, adrift: 0,
    };
  });

  const items = [
    ...make('.screen', 1, true),
    ...make('.stage, .fx, .dev-grid article', 1, true),
    ...make('.select li', .6, false),
    ...make('.section-title, .hero h1', .4, false),
  ];

  // spring in water: soft and a little underdamped, so pieces settle with a slow sway
  const K = 2.2, C = 1.15;          // position
  const KR = 2.8, CR = 1.3;         // rotation
  const K_HOME = 1.3, C_HOME = 1.7; // after a throw: gentler pull home
  const SWELL = 6;                  // px/s^2 at full energy
  const ROLL = .7;                  // deg/s^2 at full energy (rolling is what makes people queasy: kept low)
  // Sea state: the swell starts gentle and calms down on its own, toward an almost-still floor.
  // Scrolling or stirring wakes it a little; then it settles again.
  const CALM_FLOOR = .12;           // the sea never goes fully dead
  const CALM_TIME = 7;              // s, time constant of calming
  let energy = .6;
  const STIR = coarseSafe(0.9);     // cursor push
  const MAX_THROW = 1800;           // px/s
  function coarseSafe(v) { return finePointer ? v : 0; }

  const pointer = { x: -9999, y: -9999, vx: 0, vy: 0, t: 0 };
  let lastY = scrollY, scrollV = 0;
  let t = 0, last = 0, acc = 0;

  const step = () => {
    t += STEP;
    const y = scrollY;
    scrollV += ((y - lastY) / STEP - scrollV) * .2;   // px/s, smoothed
    lastY = y;
    pointer.vx *= .9; pointer.vy *= .9;                // stirring fades when the cursor rests
    energy += (CALM_FLOOR - energy) * (STEP / CALM_TIME);
    const stir = Math.min(Math.abs(scrollV) / 2500 + Math.hypot(pointer.vx, pointer.vy) / 9000, 1);
    energy = Math.min(.6, energy + stir * STEP * .8);
    const e = energy;

    for (const it of items) {
      if (it.drag) {
        // pulled through water: follow the hand with lag, tilt with the motion
        const tx = it.drag.px - it.drag.ox, ty = it.drag.py - it.drag.oy;
        const nx = it.x + (tx - it.x) * .28, ny = it.y + (ty - it.y) * .28;
        it.vx = (nx - it.x) / STEP; it.vy = (ny - it.y) / STEP;
        it.x = nx; it.y = ny;
        const tilt = Math.max(-7, Math.min(7, it.vx * .012));
        it.vr += ((tilt - it.r) * 14 - it.vr * 6) * STEP;
        it.r += it.vr * STEP;
        continue;
      }

      const w = it.weight;
      const s = (k) => Math.sin(it.f[k] * t + it.ph[k]);
      let ax = SWELL * e * w * .45 * (s(1) * .7 + s(2) * .3);
      let ay = SWELL * e * w * (s(0) + s(1) * .55 + s(2) * .3);
      let ar = ROLL * e * w * (s(1) * .6 + s(2) * .4) * 1.6;

      // wake from scrolling: dip in the direction of travel and rock a little
      ay += Math.max(-900, Math.min(900, scrollV)) * .028 * w;
      ar += Math.max(-900, Math.min(900, scrollV)) * .0012 * w * (it.ph[0] > 3.1 ? 1 : -1);

      // the cursor stirs the water around a piece
      if (STIR && (pointer.vx || pointer.vy)) {
        const b = it.rect;
        if (b) {
          const cx = Math.max(b.left, Math.min(pointer.x, b.right));
          const cy = Math.max(b.top, Math.min(pointer.y, b.bottom));
          const d = Math.hypot(pointer.x - cx, pointer.y - cy);
          if (d < 140) {
            const fall = (1 - d / 140) ** 2 * STIR * w;
            const cl = (v) => Math.max(-1500, Math.min(1500, v));
            ax += cl(pointer.vx) * fall * .35; ay += cl(pointer.vy) * fall * .35;
            // push off-centre turns the piece
            const ox = (pointer.x - (b.left + b.right) / 2) / Math.max(b.width, 1);
            ar += (cl(pointer.vy) * ox) * fall * .006;
          }
        }
      }

      const k = it.adrift > 0 ? K_HOME : K, c = it.adrift > 0 ? C_HOME : C;
      it.vx += (-k * it.x - c * it.vx + ax) * STEP;
      it.vy += (-k * it.y - c * it.vy + ay) * STEP;
      it.vr += (-KR * it.r - CR * it.vr + ar) * STEP;
      it.x += it.vx * STEP; it.y += it.vy * STEP; it.r += it.vr * STEP;

      if (it.adrift > 0 && Math.hypot(it.x, it.y) < 6) {
        it.adrift = 0; it.el.classList.remove('adrift');
      }
    }
  };

  const paint = () => {
    for (const it of items) {
      const b = it.el.getBoundingClientRect();
      it.rect = b;
      if (!it.drag && !it.adrift && (b.bottom < -120 || b.top > innerHeight + 120)) continue;
      it.el.style.transform = `translate3d(${it.x.toFixed(2)}px, ${it.y.toFixed(2)}px, 0) rotate(${it.r.toFixed(3)}deg)`;
      if (it.cardShadow) {
        // shadow on the water: longer when the card rides up a swell, much longer when lifted by the hand
        it.lift += ((it.drag ? 1 : 0) - it.lift) * .12;
        const up = Math.max(-4, Math.min(8, -it.y * .7));
        const off = 10 + up + it.lift * 22;
        it.el.style.setProperty('--sx', `${(off * .85).toFixed(1)}px`);
        it.el.style.setProperty('--sy', `${off.toFixed(1)}px`);
      }
    }
  };
  for (const it of items) { it.cardShadow = it.el.matches('.screen, .stage, .fx, .dev-grid article'); it.lift = 0; }

  const frame = (now) => {
    acc += Math.min((now - (last || now)) / 1000, .1);
    last = now;
    while (acc >= STEP) { step(); acc -= STEP; }
    paint();
    requestAnimationFrame(frame);
  };
  for (const it of items) it.el.style.willChange = 'transform';
  requestAnimationFrame(frame);

  // pointer tracking for stirring
  addEventListener('pointermove', (e) => {
    const now = performance.now(), dt = Math.max(now - pointer.t, 8) / 1000;
    if (pointer.t && now - pointer.t < 100) {
      pointer.vx = (e.clientX - pointer.x) / dt;
      pointer.vy = (e.clientY - pointer.y) / dt;
    }
    pointer.x = e.clientX; pointer.y = e.clientY; pointer.t = now;
  }, { passive: true });

  // grabbing
  if (finePointer) {
    let pending = null, justDragged = false;

    for (const it of items.filter((i) => i.grab)) {
      it.el.addEventListener('dragstart', (e) => e.preventDefault());
      it.el.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || e.pointerType !== 'mouse') return;
        if (e.target.closest('iframe, video, input, textarea')) return;
        pending = { it, id: e.pointerId, sx: e.clientX, sy: e.clientY };
      });
    }

    addEventListener('pointermove', (e) => {
      if (pending && !pending.it.drag) {
        if (Math.hypot(e.clientX - pending.sx, e.clientY - pending.sy) < 6) return;
        const it = pending.it;
        it.drag = { ox: pending.sx - it.x, oy: pending.sy - it.y, px: e.clientX, py: e.clientY, hist: [] };
        it.adrift = 0;
        it.el.classList.add('dragging');
        it.el.classList.remove('adrift');
        root.classList.add('is-dragging');
        try { it.el.setPointerCapture(pending.id); } catch { /* fine without capture */ }
      }
      if (pending && pending.it.drag) {
        const d = pending.it.drag;
        d.px = e.clientX; d.py = e.clientY;
        d.hist.push({ x: e.clientX, y: e.clientY, t: performance.now() });
        if (d.hist.length > 8) d.hist.shift();
      }
    });

    const release = (e) => {
      if (!pending) return;
      const it = pending.it;
      pending = null;
      if (!it.drag) return;
      // throw with the hand's recent velocity
      const h = it.drag.hist, a = h[0], b = h[h.length - 1];
      if (a && b && b.t - a.t > 10 && performance.now() - b.t < 80) {
        const dt = (b.t - a.t) / 1000;
        const cl = (v) => Math.max(-MAX_THROW, Math.min(MAX_THROW, v));
        it.vx = cl((b.x - a.x) / dt) * .8; it.vy = cl((b.y - a.y) / dt) * .8;
      }
      it.drag = null;
      it.adrift = 1;
      it.el.classList.remove('dragging');
      it.el.classList.add('adrift');
      root.classList.remove('is-dragging');
      const speed = Math.hypot(it.vx, it.vy);
      dispatchEvent(new CustomEvent('water:splash', { detail: { x: e.clientX, y: e.clientY, strength: .7 + Math.min(speed / 1500, 1) } }));
      justDragged = true;
      setTimeout(() => { justDragged = false; }, 0);
    };
    addEventListener('pointerup', release);
    addEventListener('pointercancel', release);

    // a drag must not also count as a click on a link inside the card
    addEventListener('click', (e) => {
      if (justDragged) { e.preventDefault(); e.stopPropagation(); justDragged = false; }
    }, true);
  }
}
}
