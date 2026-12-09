// Showreel: the Vimeo player only loads when the visitor asks for it.
const stage = document.querySelector('[data-reel]');
stage?.querySelector('.play')?.addEventListener('click', () => {
  const frame = document.createElement('iframe');
  frame.src = `https://player.vimeo.com/video/${stage.dataset.reel}?autoplay=1&dnt=1&title=0&byline=0&portrait=0`;
  frame.title = 'Nehara Malkin, showreel';
  frame.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media';
  frame.allowFullscreen = true;
  stage.replaceChildren(frame);
  frame.focus();
}, { once: true });

// Effect demo slot (ink reveal). Stays hidden until media is filled in.
//   data-video  short silent MP4 loop  (+ data-poster still)
//   data-build  path to a Unity Web build's index.html; button only shows if the file exists.
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

document.querySelectorAll('[data-demo]').forEach(async (slot) => {
  const { video, poster, build, label } = slot.dataset;
  const controls = document.createElement('div');
  controls.className = 'demo-ctl';

  if (video) {
    const v = document.createElement('video');
    Object.assign(v, { src: video, muted: true, loop: true, playsInline: true, preload: 'metadata' });
    if (poster) v.poster = poster;
    v.setAttribute('aria-label', label || 'Effect clip');
    v.autoplay = !reduceMotion;
    const toggle = document.createElement('button');
    toggle.type = 'button';
    const sync = () => { toggle.textContent = v.paused ? 'Play' : 'Pause'; };
    toggle.addEventListener('click', () => { v.paused ? v.play() : v.pause(); });
    v.addEventListener('play', sync); v.addEventListener('pause', sync);
    sync();
    slot.append(v);
    controls.append(toggle);
  } else if (poster) {
    const img = document.createElement('img');
    img.src = poster; img.alt = label || '';
    slot.append(img);
  }

  if (build) {
    try {
      const res = await fetch(build, { method: 'HEAD' });
      if (res.ok) {
        const tryBtn = document.createElement('button');
        tryBtn.type = 'button';
        tryBtn.className = 'try';
        tryBtn.textContent = 'Try the effect';
        tryBtn.addEventListener('click', () => {
          const frame = document.createElement('iframe');
          frame.src = build;
          frame.title = label || 'Interactive effect demo';
          frame.allow = 'fullscreen';
          slot.replaceChildren(frame);
          frame.focus();
        }, { once: true });
        controls.prepend(tryBtn);
      }
    } catch { /* no build: keep the clip or still */ }
  }

  if (slot.childElementCount || controls.childElementCount) {
    if (controls.childElementCount) slot.append(controls);
    slot.hidden = false;
  }
});
