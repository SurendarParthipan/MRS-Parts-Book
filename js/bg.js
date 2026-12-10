// Network ("constellation") background: slow drifting dots linked by faint
// lines, with a gentle pull toward the mouse. Light on the battery: about 30
// frames a second, fewer dots on small screens, stops when the tab is hidden,
// and stays still if the device asks for reduced motion.
export function startNetworkBg() {
  const cv = document.createElement('canvas');
  cv.className = 'net-bg';
  cv.setAttribute('aria-hidden', 'true');
  document.body.prepend(cv);
  const g = cv.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let W = 0, H = 0, dpr = 1, pts = [], raf = 0, last = 0;
  const mouse = { x: -9999, y: -9999 };
  const LINK = () => (W < 700 ? 135 : 150);

  const theme = () => document.documentElement.dataset.theme === 'light'
    ? { dot: '8, 145, 178', line: '8, 145, 178', a: 0.85 }
    : { dot: '34, 211, 238', line: '56, 189, 248', a: 1 };

  function size() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(90, Math.max(36, (W * H) / 15000)));
    while (pts.length < n) pts.push(dot());
    pts.length = n;
  }
  function dot() {
    const sp = 0.12 + Math.random() * 0.18, ang = Math.random() * Math.PI * 2;
    return { x: Math.random() * W, y: Math.random() * H, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, r: 0.8 + Math.random() * 1.4, tw: Math.random() * Math.PI * 2 };
  }
  function draw(t, move) {
    const c = theme(), L = LINK(), L2 = L * L;
    g.clearRect(0, 0, W, H);
    for (const p of pts) {
      if (move) {
        p.x += p.vx; p.y += p.vy;
        if (p.x < -20) p.x = W + 20; else if (p.x > W + 20) p.x = -20;
        if (p.y < -20) p.y = H + 20; else if (p.y > H + 20) p.y = -20;
        const dx = mouse.x - p.x, dy = mouse.y - p.y, d2 = dx * dx + dy * dy;
        if (d2 < 32000 && d2 > 400) { p.x += dx * 0.0025; p.y += dy * 0.0025; }
      }
    }
    g.lineWidth = 1;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      for (let j = i + 1; j < pts.length; j++) {
        const b = pts[j], dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
        if (d2 > L2) continue;
        g.strokeStyle = `rgba(${c.line}, ${(1 - Math.sqrt(d2) / L) * 0.3 * c.a})`;
        g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      }
      const mx = mouse.x - a.x, my = mouse.y - a.y, md = mx * mx + my * my;
      if (md < 32000) {
        g.strokeStyle = `rgba(${c.line}, ${(1 - Math.sqrt(md) / 179) * 0.35 * c.a})`;
        g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(mouse.x, mouse.y); g.stroke();
      }
    }
    for (const p of pts) {
      const tw = 0.55 + 0.45 * Math.sin(t / 900 + p.tw);
      g.fillStyle = `rgba(${c.dot}, ${0.75 * tw * c.a})`;
      g.beginPath(); g.arc(p.x, p.y, p.r, 0, Math.PI * 2); g.fill();
    }
  }
  function loop(t) {
    raf = requestAnimationFrame(loop);
    if (t - last < 33) return; // ~30 fps
    last = t;
    draw(t, true);
  }
  function start() {
    cancelAnimationFrame(raf);
    if (still.matches || document.hidden) { draw(0, false); return; }
    raf = requestAnimationFrame(loop);
  }
  addEventListener('resize', () => { size(); if (still.matches) draw(0, false); });
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mouse.x = e.clientX; mouse.y = e.clientY; } }, { passive: true });
  document.addEventListener('pointerleave', () => { mouse.x = mouse.y = -9999; });
  document.addEventListener('visibilitychange', start);
  still.addEventListener?.('change', start);
  new MutationObserver(() => { if (still.matches) draw(0, false); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  size();
  start();
}
