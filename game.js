const W = 120, H = 160;
const cv = document.getElementById('game'), ctx = cv.getContext('2d');
const fx = document.getElementById('fx'), fctx = fx.getContext('2d');
const $ = id => document.getElementById(id);
const bg = new Image(); bg.src = 'assets/bg.png';
const song = new Audio('assets/song.mp3');
const music = new Audio('assets/background.mp3'); music.loop = true; music.volume = .5;
// tenta tocar ao abrir; se o navegador bloquear, toca no primeiro toque/tecla
let musicOn = false;
function startMusic() {
  if (musicOn || state === 'won') return;
  music.play().then(() => { musicOn = true; }).catch(() => {});
}
['pointerdown', 'keydown', 'touchstart'].forEach(ev => addEventListener(ev, startMusic, { once: false }));
// latido 8-bit sintetizado (onda quadrada com queda de tom)
let ac = null;
function bark(f) {
  if (!ac) return;
  const one = (delay, fr, dur) => {
    const t = ac.currentTime + delay;
    // voz: serra com contorno de tom (sobe rapido, cai) passando por filtro de formante que "fecha" (au)
    const o = ac.createOscillator(), bp = ac.createBiquadFilter(), g = ac.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(fr * .9, t); o.frequency.linearRampToValueAtTime(fr * 1.25, t + .025); o.frequency.exponentialRampToValueAtTime(fr * .6, t + dur);
    bp.type = 'bandpass'; bp.Q.value = 2.5;
    bp.frequency.setValueAtTime(1500, t); bp.frequency.exponentialRampToValueAtTime(700, t + dur);
    g.gain.setValueAtTime(.001, t); g.gain.exponentialRampToValueAtTime(.5, t + .012); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    o.connect(bp).connect(g).connect(ac.destination); o.start(t); o.stop(t + dur + .02);
    // ataque ruidoso (o "ruff")
    const n = ac.createBufferSource(), nb = ac.createBuffer(1, ac.sampleRate * .08, ac.sampleRate), d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    n.buffer = nb;
    const hp = ac.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 2200; hp.Q.value = .8;
    const ng = ac.createGain(); ng.gain.setValueAtTime(.35, t); ng.gain.exponentialRampToValueAtTime(.001, t + .07);
    n.connect(hp).connect(ng).connect(ac.destination); n.start(t);
  };
  one(0, f, .16);
  if (Math.random() < .5) one(.2, f * .95, .14);
}
let barkT = 2;
const clickSfx = new Audio('assets/click.mp3');
const click = () => { clickSfx.currentTime = 0; clickSfx.play().catch(() => {}); };

const MINX = 7, MAXX = W - 7, MINY = 80, MAXY = H - 4;
const NINA_SPEED = 34, RUTH_FLEE = 30, RUTH_WANDER = 17, FLEE_DIST = 45;

let state = 'idle'; // idle | playing | won
let nina, ruth, last = 0, confetti = [];
const keys = new Set();

function reset() {
  nina = { x: 30, y: 130, face: 1, moving: false };
  ruth = { x: 90, y: 130, face: -1, moving: false, dx: 0, dy: 0, t: 0 };
  confetti = [];
}
reset();

// ---------- desenho (canvas 240x320; coordenadas do mundo em unidades de 120x160, meio-pixel de precisao) ----------
const hp = v => Math.round(v * 2) / 2;
const R = (c, x, y, w, h) => { ctx.fillStyle = c; ctx.fillRect(hp(x), hp(y), w, h); };

function shadow(x, y, w) { ctx.globalAlpha = .3; R('#000', x - w / 2, y - 1.5, w, 3); ctx.globalAlpha = 1; }

function label(txt, x, y) {
  ctx.font = 'bold 6px monospace'; ctx.textAlign = 'center';
  ctx.fillStyle = '#000'; ctx.fillText(txt, x + .5, y + .5);
  ctx.fillStyle = '#fff'; ctx.fillText(txt, x, y);
}

// pessoa: P() usa meio-pixels relativos ao canto (20x36)
function person(x, y, p, name, phase) {
  const ox = x - 5, oy = y - 18;
  let by = -Math.round((Math.sin(performance.now() / 600 + phase) * .5 + .5) * 2) / 2; // respiracao: 0, -.5, -1
  const P = (c, a, b, w, h) => R(c, ox + a / 2, oy + b / 2 + by, w / 2, h / 2);
  by = 0; P(p.shirtD, 4, 26, 12, 4); by = -Math.round((Math.sin(performance.now() / 600 + phase) * .5 + .5) * 2) / 2;
  shadow(x, y, 11);
  if (p.long) { P(p.hair, 2, 4, 16, 6); P(p.hairD, 2, 10, 3, 14); P(p.hair, 3, 10, 2, 14); P(p.hairD, 15, 10, 3, 14); P(p.hair, 15, 10, 2, 14); }
  P(p.hair, 3, 1, 14, 6);                                  // topo do cabelo
  P(p.hairD, 3, 5, 14, 2);
  P(p.skin, 4, 6, 12, 11);                                 // rosto
  P(p.skinD, 4, 15, 12, 2);                                // sombra queixo
  P(p.hair, 4, 6, 12, 2); P(p.hair, 4, 7, 2, 3); P(p.hair, 14, 7, 2, 3); // franja e costeletas
  if (p.spiky) { P(p.hair, 5, 0, 3, 2); P(p.hair, 9, 0, 4, 2); P(p.hair, 13, 1, 3, 1); }
  P(p.brow, 6, 8, 3, 1); P(p.brow, 11, 8, 3, 1);           // sobrancelhas
  P('#fff', 6, 9, 3, 2); P('#fff', 11, 9, 3, 2);
  P(p.eye, 7, 9, 2, 2); P(p.eye, 12, 9, 2, 2);             // olhos
  P(p.skinD, 10, 12, 1, 1);                                // nariz
  P('#e0968a', 5, 12, 2, 1); P('#e0968a', 13, 12, 2, 1);   // bochechas
  if (p.mustache) { P('#2a1a12', 7, 13, 6, 1); P('#7a3b3b', 8, 14, 4, 1); }
  else P('#c0504d', 8, 14, 4, 1);
  if (p.flower) { P('#fff', 14, 3, 3, 3); P('#ffd23f', 15, 4, 1, 1); }
  P(p.skinD, 8, 17, 4, 2);                                 // pescoco
  P(p.shirt, 4, 19, 12, 9); P(p.shirtD, 4, 26, 12, 2);     // tronco
  P(p.scarf, 6, 19, 8, 3); P(p.scarf, 7, 22, 6, 2); P(p.scarf, 8, 24, 4, 2); // bandana
  P(p.scarfD, 6, 21, 8, 1); P(p.scarfD, 9, 22, 2, 1);
  if (p.sleeves) { P(p.shirt, 2, 20, 2, 4); P(p.shirt, 16, 20, 2, 4); P(p.skin, 2, 24, 2, 5); P(p.skin, 16, 24, 2, 5); }
  else { P(p.skin, 2, 20, 2, 9); P(p.skin, 16, 20, 2, 9); }
  by = 0;
  P(p.pants, 5, 28, 4, 6); P(p.pants, 11, 28, 4, 6);       // pernas
  P(p.pantsD, 5, 32, 4, 2); P(p.pantsD, 11, 32, 4, 2);
  P('#2a2a2a', 4, 34, 5, 2); P('#2a2a2a', 11, 34, 5, 2);   // sapatos
  label(name, x, oy - 2);
}

const CAMILA = { hair: '#efca64', hairD: '#c9a03c', skin: '#f6d5b5', skinD: '#dcae8c', brow: '#b08a3a', eye: '#3a86e0',
  shirt: '#222', shirtD: '#111', scarf: '#c0305a', scarfD: '#8a1f40', pants: '#4a5b86', pantsD: '#37466b', long: true, flower: true };
const RODRIGO = { hair: '#3a2415', hairD: '#27160b', skin: '#c98f60', skinD: '#a46d44', brow: '#2a1a12', eye: '#1a1a1a',
  shirt: '#f2f2f2', shirtD: '#c9c9d4', scarf: '#5a479a', scarfD: '#3d2f70', pants: '#2f3a5e', pantsD: '#222b47', mustache: true, spiky: true, sleeves: true };

// cachorro olhando para a direita; D() usa meio-pixels, origem nos pes
function dog(d, c, cD, cL, ear, accent, name, long) {
  const step = d.moving ? Math.floor(performance.now() / 110) % 2 : 0;
  const bob = d.moving && step ? 1 : 0;
  shadow(d.x, d.y, 17);
  ctx.save(); ctx.translate(hp(d.x), hp(d.y)); ctx.scale(d.face, 1);
  const D = (col, a, b, w, h) => R(col, a / 2, b / 2, w / 2, h / 2);
  // patas
  const lf = step ? 2 : 0, lb = step ? -2 : 0;
  D(cD, -12 + lb, -4, 4, 4); D(cD, -7 - lb, -4, 4, 4); D(cD, 5 + lf, -4, 4, 4); D(cD, 9 - lf, -4, 4, 4);
  D('#1a0f0a', -12 + lb, -1, 4, 1); D('#1a0f0a', 5 + lf, -1, 4, 1);
  // rabo
  D(c, -20, -18 - bob, 3, 8); D(cD, -19, -19 - bob, 2, 3);
  if (long) { D(cL, -21, -14 - bob, 2, 6); }
  // corpo
  D(c, -16, -14 - bob, 28, 10); D(cL, -14, -14 - bob, 24, 2); D(cD, -16, -7 - bob, 28, 3);
  if (long) { for (let i = 0; i < 7; i++) D(cL, -15 + i * 4, -5 - bob, 3, 3 + (i % 2)); } // franja de pelo
  D(accent, 7, -12 - bob, 4, 9);                                       // colar / agasalho
  // cabeca
  D(c, 11, -20 - bob, 11, 10); D(cL, 12, -20 - bob, 8, 2);
  D(cD, 19, -15 - bob, 7, 5); D('#111', 25, -15 - bob, 2, 2);          // focinho + nariz
  D('#fff', 18, -18 - bob, 3, 3); D('#111', 19, -18 - bob, 2, 3); D('#fff', 20, -18 - bob, 1, 1); // olho
  D('#7a2a2a', 20, -11 - bob, 5, 1);                                   // boca
  D(ear, 9, -19 - bob, long ? 6 : 5, long ? 15 : 11); D(cD, 9, -9 - bob, long ? 6 : 5, long ? 2 : 1); // orelha
  ctx.restore();
  label(name, d.x, d.y - 13);
  if (d.bark > 0) { ctx.fillStyle = '#ffd23f'; ctx.font = 'bold 7px monospace'; ctx.textAlign = 'center'; ctx.fillText('AU!', d.x + d.face * 12, d.y - 20); }
}

function draw() {
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.imageSmoothingEnabled = false;
  if (bg.complete) ctx.drawImage(bg, 0, 0, W, H); else R('#3a7a3a', 0, 0, W, H);
  const items = [
    [118, () => person(14, 118, CAMILA, 'Camila', 0)],
    [118, () => person(106, 118, RODRIGO, 'Rodrigo', 2)],
    [nina.y, () => dog(nina, '#4e2616', '#33170c', '#7a4128', '#2e130a', '#e58fb0', 'Nina', true)],
    [ruth.y, () => dog(ruth, '#c9651f', '#9a4a14', '#e0924a', '#8a3d12', '#d63a3a', 'Ruth', false)],
  ].sort((a, b) => a[0] - b[0]);
  items.forEach(i => i[1]());
}

// ---------- logica ----------
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function update(dt) {
  // Nina
  let vx = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
  let vy = (keys.has('down') ? 1 : 0) - (keys.has('up') ? 1 : 0);
  nina.moving = !!(vx || vy);
  if (nina.moving) {
    const l = Math.hypot(vx, vy);
    nina.x = clamp(nina.x + vx / l * NINA_SPEED * dt, MINX, MAXX);
    nina.y = clamp(nina.y + vy / l * NINA_SPEED * dt, MINY, MAXY);
    if (vx) nina.face = vx > 0 ? 1 : -1;
  }
  // latidos aleatorios
  nina.bark = Math.max(0, (nina.bark || 0) - dt); ruth.bark = Math.max(0, (ruth.bark || 0) - dt);
  barkT -= dt;
  if (barkT <= 0) {
    barkT = 2 + Math.random() * 4;
    const nd = Math.random() < .5, d = nd ? nina : ruth;
    bark(nd ? 560 : 400); d.bark = .6;
  }
  // Ruth
  const ex = ruth.x - nina.x, ey = ruth.y - nina.y, d = Math.hypot(ex, ey) || 1;
  let dx, dy, sp;
  if (d < FLEE_DIST) {
    dx = ex / d; dy = ey / d; sp = RUTH_FLEE;
    // perto da parede: tende ao centro para nao ficar presa
    const w = Math.max(0, 1 - Math.min(ruth.x - MINX, MAXX - ruth.x, ruth.y - MINY, MAXY - ruth.y) / 14);
    if (w > 0) {
      const cx = (W / 2 - ruth.x), cy = (118 - ruth.y), cl = Math.hypot(cx, cy) || 1;
      dx += cx / cl * w * 1.2; dy += cy / cl * w * 1.2;
      const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    }
    ruth.t = 0;
  } else {
    ruth.t -= dt;
    if (ruth.t <= 0) {
      const a = Math.random() * Math.PI * 2;
      ruth.dx = Math.cos(a); ruth.dy = Math.sin(a); ruth.t = 0.6 + Math.random();
      if (Math.random() < .25) { ruth.dx = 0; ruth.dy = 0; }
    }
    dx = ruth.dx; dy = ruth.dy; sp = RUTH_WANDER;
  }
  ruth.moving = !!(dx || dy);
  ruth.x = clamp(ruth.x + dx * sp * dt, MINX, MAXX);
  ruth.y = clamp(ruth.y + dy * sp * dt, MINY, MAXY);
  if (dx) ruth.face = dx > 0 ? 1 : -1;
  if (ruth.x <= MINX || ruth.x >= MAXX) ruth.dx *= -1;
  if (ruth.y <= MINY || ruth.y >= MAXY) ruth.dy *= -1;

  if (Math.hypot(ruth.x - nina.x, (ruth.y - nina.y) * 1.5) < 9) win();
}

// ---------- fluxo ----------
function start() {
  reset(); barkT = 1.5;
  ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume();
  song.play().then(() => { song.pause(); song.currentTime = 0; }).catch(() => {}); // libera audio no mobile
  state = 'playing';
  music.currentTime = 0; startMusic();
  $('start').classList.add('hidden'); $('win').classList.add('hidden');
  state = 'playing';
}

function win() {
  state = 'won'; keys.clear(); pressedUI();
  $('win').classList.remove('hidden');
  music.pause(); musicOn = false;
  song.currentTime = 0; song.play().catch(() => {});
  for (let i = 0; i < 160; i++) confetti.push(piece(true));
}

const COLORS = ['#ff4d6d', '#ffd23f', '#4dd2ff', '#7dff6b', '#c77dff', '#ff9f1c'];
function piece(init) {
  return { x: Math.random() * fx.width, y: init ? -Math.random() * fx.height : -10, w: 6 + Math.random() * 6, h: 4 + Math.random() * 6,
    vy: 90 + Math.random() * 140, vx: (Math.random() - .5) * 60, c: COLORS[(Math.random() * COLORS.length) | 0], r: Math.random() * 6 };
}
function drawConfetti(dt) {
  fctx.clearRect(0, 0, fx.width, fx.height);
  if (state !== 'won') return;
  confetti.forEach(p => {
    p.y += p.vy * dt; p.x += p.vx * dt; p.r += dt * 6;
    if (p.y > fx.height + 10) Object.assign(p, piece(false), { x: Math.random() * fx.width });
    fctx.save(); fctx.translate(p.x, p.y); fctx.rotate(p.r); fctx.fillStyle = p.c; fctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); fctx.restore();
  });
}
function resize() { fx.width = innerWidth; fx.height = innerHeight; }
addEventListener('resize', resize); resize();

function loop(t) {
  const dt = Math.min(.05, (t - last) / 1000 || 0); last = t;
  if (state === 'playing') update(dt);
  draw(); drawConfetti(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// ---------- controles ----------
function pressedUI() { document.querySelectorAll('#pad button').forEach(b => b.classList.toggle('on', keys.has(b.dataset.d))); }
document.querySelectorAll('#pad button').forEach(b => {
  const d = b.dataset.d;
  const down = e => { e.preventDefault(); keys.add(d); pressedUI(); };
  const up = e => { e.preventDefault(); keys.delete(d); pressedUI(); };
  b.addEventListener('pointerdown', down);
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, up));
});
const KEYMAP = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
addEventListener('keydown', e => { if (KEYMAP[e.key]) { e.preventDefault(); keys.add(KEYMAP[e.key]); pressedUI(); } });
addEventListener('keyup', e => { if (KEYMAP[e.key]) { keys.delete(KEYMAP[e.key]); pressedUI(); } });
$('btnStart').addEventListener('click', () => { click(); start(); });
$('btnAgain').addEventListener('click', () => { click(); song.pause(); start(); });
startMusic();
