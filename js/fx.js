// Coins, confetti and sound.
const Fx = (() => {
  const cv = document.createElement('canvas'); cv.id = 'fx'; cv.setAttribute('aria-hidden', 'true'); document.body.append(cv);
  const c = cv.getContext('2d'), calm = matchMedia('(prefers-reduced-motion: reduce)'); let P = [], on = false, last = 0;
  const mid = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  function start() { if (on) return; on = true; const d = Math.min(2, devicePixelRatio || 1); cv.width = innerWidth * d; cv.height = innerHeight * d; c.setTransform(d, 0, 0, d, 0, 0); last = performance.now(); requestAnimationFrame(tick); }
  function tick(now) {
    const dt = Math.min(0.04, (now - last) / 1000); last = now; c.clearRect(0, 0, innerWidth, innerHeight);
    P = P.filter(p => (p.t += dt) < p.life);
    for (const p of P) {
      if (p.t < 0) continue;
      if (p.to) { const t = p.t / p.life, e = t * t * (3 - 2 * t), x = p.x + (p.to[0] - p.x) * e + Math.sin(t * Math.PI) * p.bx, y = p.y + (p.to[1] - p.y) * e + Math.sin(t * Math.PI) * p.by, w = Math.abs(Math.cos(p.t * 11 + p.s)); c.fillStyle = '#b87400'; c.beginPath(); c.ellipse(x, y + 1.5, 8 * w + 1.5, 9, 0, 0, 7); c.fill(); c.fillStyle = '#ffcf4a'; c.beginPath(); c.ellipse(x, y, 7.5 * w + 1, 8, 0, 0, 7); c.fill(); continue; }
      p.vy += 620 * dt; p.vx *= 1 - 1.4 * dt; p.vy *= 1 - 1.4 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      c.save(); c.globalAlpha = Math.min(1, (p.life - p.t) * 2.5); c.translate(p.x, p.y); c.rotate(p.s + p.t * p.r); c.scale(1, Math.cos(p.t * 9 + p.s)); c.fillStyle = p.col; c.fillRect(-5, -3, 10, 6); c.restore();
    }
    if (P.length) requestAnimationFrame(tick); else { on = false; c.clearRect(0, 0, innerWidth, innerHeight); }
  }
  return {
    // Coins fly from one element (or point) to the cash counter.
    coins(from, n = 10) { const to = document.querySelector('#top .cash'); if (!to || calm.matches) return; const a = from.getBoundingClientRect ? mid(from) : from, r = to.getBoundingClientRect(), b = [r.left + 20, r.top + r.height / 2]; for (let i = 0; i < n; i++) P.push({ x: a[0] + (Math.random() - 0.5) * 30, y: a[1] + (Math.random() - 0.5) * 16, to: b, bx: (Math.random() - 0.5) * 160, by: 30 + Math.random() * 90, s: Math.random() * 6, t: -i * 0.045, life: 0.75 }); start(); setTimeout(() => { to.classList.remove('hit'); void to.offsetWidth; to.classList.add('hit'); }, 700); },
    confetti(from, n = 70) { if (calm.matches) return; const a = from && from.getBoundingClientRect ? mid(from) : [innerWidth / 2, innerHeight * 0.4], cs = getComputedStyle(document.documentElement), cols = [cs.getPropertyValue('--cta').trim() || '#ff9a3d', '#ffcf4a', '#ffffff', cs.getPropertyValue('--p').trim() || '#0b5563', '#5fe39a']; for (let i = 0; i < n; i++) { const t = Math.random() * 6.283, v = 160 + Math.random() * 420; P.push({ x: a[0], y: a[1], vx: Math.cos(t) * v, vy: Math.sin(t) * v - 220, r: (Math.random() - 0.5) * 12, s: Math.random() * 6, col: cols[i % cols.length], t: 0, life: 1.3 + Math.random() * 0.9 }); } start(); },
  };
})();
let actx = null;
function tone(f, at = 0, len = 0.5, vol = 0.07, type = 'sine', slide) {
  if (!ui.prefs.sound) return;
  try { actx = actx || new AudioContext(); const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0005, t + len); o.connect(g).connect(actx.destination); o.start(t); o.stop(t + len + 0.05); } catch (e) { /* no sound device */ }
}
const chime = notes => notes.forEach((f, i) => tone(f, i * 0.09));
const Sound = {
  tap: () => tone(520, 0, 0.06, 0.03, 'triangle', 380), open: () => tone(300, 0, 0.14, 0.035, 'triangle', 520),
  coin: () => { for (let i = 0; i < 4; i++) { tone(1320 + i * 90, 0.45 + i * 0.07, 0.16, 0.035, 'square'); } }, stamp: () => { tone(150, 0, 0.16, 0.2, 'sine', 55); tone(90, 0, 0.1, 0.09, 'square', 50); },
  level: () => { [523, 659, 784, 1047, 1319].forEach((f, i) => { tone(f, i * 0.1, 0.6, 0.06, 'triangle'); tone(f / 2, i * 0.1, 0.5, 0.04); }); }, pay: () => { tone(988, 0, 0.12, 0.035, 'square'); tone(1319, 0.09, 0.35, 0.035, 'square'); }, no: () => chime([180, 140]),
};
