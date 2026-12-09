{
// Effects tiles. Each [data-fx] tile can carry:
//   data-video   short silent MP4 loop (plays only while on screen, with a pause button)
//   data-poster  still frame for the clip (also used on its own if there is no video)
//   data-build   Unity Web build index.html; "Try the effect" shows only if the file exists
//   data-slot    where the clip is expected; shown in draft view (?draft) as a hint
// Tiles with data-placeholder and no media are removed from the public page.
// A real tile with no media yet (like the ink reveal) is shown as a text-only note.
const draft = new URLSearchParams(location.search).has('draft');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const section = document.querySelector('.fx-section');
const tiles = [...document.querySelectorAll('[data-fx]')];

const io = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
  for (const { target: v, isIntersecting } of entries) {
    if (v.dataset.userPaused) continue;
    if (isIntersecting) v.play().catch(() => {}); else v.pause();
  }
}, { threshold: 0.4 }) : null;

const button = (text, cls) => {
  const b = document.createElement('button');
  b.type = 'button'; b.textContent = text; if (cls) b.className = cls;
  return b;
};

for (const tile of tiles) {
  const { video, poster, build, label = 'Effect', slot = '' } = tile.dataset;
  const media = tile.querySelector('.fx-media');
  const ctl = document.createElement('div');
  ctl.className = 'fx-ctl';

  if (!video && !poster) {
    if (draft) {
      tile.classList.add('fx--draft');
      const hint = document.createElement('p');
      hint.className = 'px fx-slot';
      hint.textContent = slot ? `Clip goes here: ${slot}` : 'Clip goes here';
      media.append(hint);
    } else if ('placeholder' in tile.dataset) {
      tile.remove();
      continue;
    } else {
      tile.classList.add('fx--text');
      media.remove();
      continue;
    }
  }

  if (video) {
    const v = document.createElement('video');
    Object.assign(v, { src: video, muted: true, loop: true, playsInline: true, preload: 'metadata' });
    v.setAttribute('aria-label', label);
    if (poster) v.poster = poster;
    const toggle = button(reduceMotion ? 'Play' : 'Pause');
    const sync = () => { toggle.textContent = v.paused ? 'Play' : 'Pause'; };
    toggle.addEventListener('click', () => {
      if (v.paused) { delete v.dataset.userPaused; v.play().catch(() => {}); }
      else { v.dataset.userPaused = '1'; v.pause(); }
    });
    v.addEventListener('play', sync); v.addEventListener('pause', sync);
    media.append(v);
    ctl.append(toggle);
    if (!reduceMotion && io) io.observe(v);
  } else if (poster) {
    const img = document.createElement('img');
    img.src = poster; img.alt = label; img.loading = 'lazy';
    media.append(img);
  }

  if (ctl.childElementCount) media.append(ctl);

  if (build) {
    fetch(build, { method: 'HEAD' }).then((res) => {
      if (!res.ok) return;
      const tryBtn = button('Try the effect', 'try');
      tryBtn.addEventListener('click', () => {
        const frame = document.createElement('iframe');
        frame.src = build; frame.title = `${label}, interactive demo`; frame.allow = 'fullscreen';
        media.replaceChildren(frame);
        frame.focus();
      }, { once: true });
      if (!ctl.isConnected) media.append(ctl);
      ctl.prepend(tryBtn);
    }).catch(() => { /* no build: keep the clip or still */ });
  }
}

// nothing to show at all: hide the section and its nav link
if (section && !section.querySelector('[data-fx]')) {
  section.hidden = true;
  document.querySelector('a[href="#effects"]')?.remove();
}
}
