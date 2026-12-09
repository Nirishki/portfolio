{
// Live pixel-art sea behind the page (WebGL fragment shader).
// Rendered at one pixel per 3 CSS px and scaled up with hard edges. A dusk sea in a five-colour
// palette, ordered (Bayer) dithering between the tones, a slow net of light lines, parallax
// with scroll, the warm
// cursor lamp from Lumen turning nearby pixels gold, and ripples: a trail while the cursor moves,
// a ring on click, and a splash when a card is dropped (event "water:splash").
// Reduced motion gets one still frame. No WebGL: CSS fallback colour.
const canvas = document.querySelector('canvas.water');
const gl = canvas && canvas.getContext('webgl', { antialias: false, alpha: false, premultipliedAlpha: false });

if (gl) {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const PIXEL = 3;                  // CSS px per sea pixel
  const SCALE = 1 / PIXEL;
  const MAX_RIPPLES = 10;

  const vert = `attribute vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }`;
  const frag = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;        // canvas size in sea pixels
uniform float uScale;     // sea pixels per CSS px
uniform float uTime; uniform float uScroll;
uniform vec2 uMouse;                      // CSS px, GL orientation
uniform vec4 uRip[${MAX_RIPPLES}];        // x, y (CSS px, GL orientation), start time, strength

float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y);
}
float bayer2(vec2 a){ a = floor(a); return fract(a.x / 2. + a.y * a.y * .75); }
float bayer4(vec2 a){ return bayer2(.5 * a) * .25 + bayer2(a); }

void main(){
  vec2 cell = floor(gl_FragCoord.xy);
  vec2 pc = (cell + .5) / uScale;           // this sea pixel's centre in CSS px
  float H = uRes.y / uScale;
  vec2 uv = gl_FragCoord.xy / uRes;

  // ripples, in CSS px
  float ring = 0.; vec2 disp = vec2(0.);
  for (int i = 0; i < ${MAX_RIPPLES}; i++) {
    vec4 r = uRip[i];
    float age = uTime - r.z;
    if (r.w <= 0. || age < 0. || age > 3.) continue;
    vec2 d = pc - r.xy; float dist = length(d);
    float x = dist - age * 220.;
    float env = exp(-age * 1.5) * exp(-x * x / 700.) * r.w;
    float wv = sin(x * .12) * env;
    ring += wv; disp += d / (dist + 1.) * wv;
  }

  float k = 3.2 / H;
  vec2 p = pc * k + disp * k * 10.;
  p.y -= uScroll * k * .35;
  float t = uTime * .06;

  // base tone: a dusk gradient plus slow swell
  float tone = .28 + uv.y * .22 + (n(p * vec2(.4, .9) + vec2(t, 0.)) - .5) * .35;

  // light net: thin lines where warped noise crosses its middle
  vec2 q = p * vec2(.6, 1.1) + vec2(t * .8, t * .25);
  vec2 w = q + vec2(n(q * .8 + vec2(0., t * 1.3)), n(q * .8 + vec2(5.1, -t))) * 1.2;
  float v = n(w * 1.8);
  float lines = step(abs(v - .5), .007);   // about one sea pixel wide
  lines *= step(.5, n(w * 2.5 + 7.));       // broken, like pixel glints on water

  // the lamp: warm light around the cursor
  float md = length(pc - uMouse) / H;
  float lamp = exp(-md * md * 10.);

  // quantise with ordered dithering into the palette
  float b4 = bayer4(cell) - .5;
  float lvl = clamp(floor(tone * 4. + b4 * .9 + ring * 1.5 + lamp * .55), 0., 3.);

  vec3 c0 = vec3(.043, .078, .125), c1 = vec3(.063, .125, .184), c2 = vec3(.086, .188, .267), c3 = vec3(.122, .267, .345);
  vec3 foamC = vec3(.561, .827, .780);      // teal from Lumen
  vec3 gold = vec3(.914, .788, .561);       // the lamp

  vec3 col = lvl < .5 ? c0 : (lvl < 1.5 ? c1 : (lvl < 2.5 ? c2 : c3));
  float hi = lines;
  vec3 hiC = mix(foamC * .5, gold, step(.35 - b4 * .3, lamp));   // dim teal, gold under the lamp
  col = mix(col, hiC, hi * .9);
  col = mix(col, foamC, step(.3, ring) * .7);

  gl_FragColor = vec4(col, 1.);
}`;

  const sh = (type, src) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn('water shader:', gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, vert));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, frag));
  gl.linkProgram(prog);

  if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const U = (name) => gl.getUniformLocation(prog, name);
    const uRes = U('uRes'), uScale = U('uScale'), uTime = U('uTime'), uScroll = U('uScroll');
    const uMouse = U('uMouse'), uRip = U('uRip');

    const ripples = new Float32Array(MAX_RIPPLES * 4);
    let ri = 0;
    const t0 = performance.now();
    const now = () => ((performance.now() - t0) / 1000) % 1000;

    const resize = () => {
      canvas.width = Math.max(1, Math.ceil(innerWidth * SCALE));
      canvas.height = Math.max(1, Math.ceil(innerHeight * SCALE));
      gl.viewport(0, 0, canvas.width, canvas.height);
      // whole sea pixels: the canvas is a few px larger than the window, anchored top-left
      canvas.style.width = `${canvas.width * PIXEL}px`;
      canvas.style.height = `${canvas.height * PIXEL}px`;
    };
    resize();
    addEventListener('resize', () => { resize(); if (reduceMotion) draw(); }, { passive: true });

    // CSS px (top-left origin) -> CSS px with the canvas's bottom-left origin
    const H = () => canvas.height / SCALE;
    const toGL = (x, y) => [x, H() - y];
    const splash = (x, y, strength) => {
      ripples.set([...toGL(x, y), now(), strength], ri * 4);
      ri = (ri + 1) % MAX_RIPPLES;
    };
    const mouse = { x: innerWidth * .62, y: innerHeight * .3 }, lampPos = { ...mouse };
    const draw = () => {
      lampPos.x += (mouse.x - lampPos.x) * .12;
      lampPos.y += (mouse.y - lampPos.y) * .12;
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uScale, SCALE);
      gl.uniform1f(uTime, reduceMotion ? 12 : now());
      gl.uniform1f(uScroll, scrollY);
      gl.uniform2f(uMouse, ...toGL(lampPos.x, lampPos.y));
      gl.uniform4fv(uRip, ripples);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    draw();
    canvas.classList.add('on');

    if (reduceMotion) {
      addEventListener('scroll', draw, { passive: true });
    } else {
      let lastTrail = { x: 0, y: 0, t: 0 };
      addEventListener('pointermove', (e) => {
        mouse.x = e.clientX; mouse.y = e.clientY;
        if (e.pointerType !== 'mouse') return;
        const t = performance.now();
        if (Math.hypot(e.clientX - lastTrail.x, e.clientY - lastTrail.y) > 90 && t - lastTrail.t > 110) {
          splash(e.clientX, e.clientY, .3);
          lastTrail = { x: e.clientX, y: e.clientY, t };
        }
      }, { passive: true });
      addEventListener('pointerdown', (e) => splash(e.clientX, e.clientY, .7), { passive: true });
      addEventListener('water:splash', (e) => splash(e.detail.x, e.detail.y, e.detail.strength ?? 1));
      const loop = () => { draw(); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    }
  }
}
}
