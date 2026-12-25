// How the mini-games look (tricks.js): bold inked shapes in the fish's own two colours, big enough for a
// phone held at arm's length. Pure canvas: nothing to load.
const INK = '#0f2429', CREAM = '#fff3d6', GOLD = '#ffc93c', RED = '#ff5136', MINT = '#6ff5dc', TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pop = (k) => { const x = clamp(k, 0, 1) - 1; return 1 + 2.4 * x * x * x + 1.4 * x * x; };      // comes in, overshoots, sits

export function createTricksDraw(g, font) {
  const shape = (fill, w = 5, stroke = INK) => { g.lineJoin = g.lineCap = 'round'; if (w) { g.strokeStyle = stroke; g.lineWidth = w; g.stroke(); } if (fill) { g.fillStyle = fill; g.fill(); } };
  const disc = (x, y, r, fill, w = 5, stroke = INK) => { g.beginPath(); g.arc(x, y, Math.max(0.1, r), 0, TAU); shape(fill, w * 2, stroke); };
  const arc = (x, y, r, a, b, col, w) => { g.beginPath(); g.arc(x, y, r, a, b); g.lineCap = 'round'; g.strokeStyle = col; g.lineWidth = w; g.stroke(); };
  const path = (pts, close = true) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (close) g.closePath(); };
  const at = (x, y, s, a, fn) => { g.save(); g.translate(x, y); if (a) g.rotate(a); if (s !== 1) g.scale(s, s); fn(); g.restore(); };
  /** A shape with a dark foot, a flat face and one lighter top: the look of every button here. */
  const coin = (x, y, r, c1, c2) => { disc(x, y + 5, r, INK, 4); disc(x, y, r, c1, 4); g.beginPath(); g.ellipse(x, y - r * 0.26, r * 0.74, r * 0.5, 0, 0, TAU); g.fillStyle = c2; g.globalAlpha *= 0.55; g.fill(); g.globalAlpha /= 0.55; };
  function text(str, x, y, size, fill, { alpha = 1, stroke = INK } = {}) {
    g.save(); g.globalAlpha *= alpha; g.font = `${size}px ${font()}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = size * 0.28; g.strokeStyle = stroke; g.strokeText(str, x, y + size * 0.05); g.fillStyle = fill; g.fillText(str, x, y); g.restore();
  }
  const fishShape = (l, c1, c2) => {
    g.beginPath(); g.moveTo(l * 0.55, 0); g.quadraticCurveTo(l * 0.15, -l * 0.42, -l * 0.35, -l * 0.06); g.lineTo(-l * 0.62, -l * 0.28); g.quadraticCurveTo(-l * 0.5, 0, -l * 0.62, l * 0.28); g.lineTo(-l * 0.35, l * 0.06); g.quadraticCurveTo(l * 0.15, l * 0.42, l * 0.55, 0); g.closePath();
    shape(c1, 9); g.save(); g.clip(); g.fillStyle = c2; g.beginPath(); g.ellipse(l * 0.02, l * 0.24, l * 0.5, l * 0.2, 0, 0, TAU); g.fill(); g.restore();
    disc(l * 0.28, -l * 0.07, l * 0.085, CREAM, 2); disc(l * 0.3, -l * 0.07, l * 0.035, INK, 0);
  };
  const arrow = (s, fill) => { path([[s, 0], [s * 0.1, -s * 0.78], [s * 0.1, -s * 0.34], [-s * 0.82, -s * 0.34], [-s * 0.82, s * 0.34], [s * 0.1, s * 0.34], [s * 0.1, s * 0.78]]); shape(fill, 10); };
  const eye = (r, open, look, c1) => {
    g.beginPath(); g.moveTo(-r * 1.25, 0); g.quadraticCurveTo(0, -r * 1.5 * open, r * 1.25, 0); g.quadraticCurveTo(0, r * 1.3 * open, -r * 1.25, 0); g.closePath();
    shape(CREAM, 14); g.save(); g.clip(); disc(look * r * 0.35, 0, r * 0.56, c1, 4); g.beginPath(); g.ellipse(look * r * 0.35, 0, r * 0.15, r * 0.46, 0, 0, TAU); shape(INK, 0); g.restore();
  };
  const timeBar = (S, k, y) => { const w = Math.min(190, S.W * 0.46), x = S.W / 2 - w / 2; g.lineCap = 'round'; for (const [c, l, t] of [[INK, w, 16], ['#2f5f62', w, 8], [k < 0.3 ? RED : MINT, w * k, 8]]) { if (l <= 0) continue; g.strokeStyle = c; g.lineWidth = t; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y); g.stroke(); } };

  const DRAW = {
    pop(v, c1, c2) {
      for (const b of v.items) {
        if (b.state === 'wait') continue;
        const gone = b.state !== 'on', k = gone ? b.t / 0.3 : b.t / v.life; if (gone && k > 1) continue;
        const s = gone ? (b.state === 'hit' ? 1 + k * 0.7 : 1 - k) : pop(b.t / 0.22);
        g.save(); g.globalAlpha = gone ? 1 - k : 1;
        at(b.x, b.y, s, 0, () => {
          if (b.state === 'on') arc(0, 0, 44, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - k), INK, 12), arc(0, 0, 44, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - k), k > 0.65 ? RED : c2, 5);
          if (v.look === 'fish') at(0, 0, 1, Math.sin(b.seed + b.t * 5) * 0.4, () => fishShape(52, c1, c2));
          else if (v.look === 'flame') { const w = Math.sin(b.t * 14 + b.seed) * 3; g.beginPath(); g.moveTo(w, -32); g.quadraticCurveTo(26, -2, 16, 18); g.quadraticCurveTo(0, 32, -16, 18); g.quadraticCurveTo(-24, -4, w, -32); shape(c1, 9); g.beginPath(); g.moveTo(w * 0.5, -8); g.quadraticCurveTo(12, 8, 0, 20); g.quadraticCurveTo(-12, 8, w * 0.5, -8); shape(c2, 0); } else { const n = 9, p = []; for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * TAU + b.seed, r = i % 2 ? 20 : 34; p.push([Math.cos(a) * r, Math.sin(a) * r]); } path(p); shape(c1, 9); disc(-5, -6, 9, c2, 0); }
        });
        g.restore();
      }
    },
    freeze(v, c1) {
      const r = v.r, look = Math.sin(performance.now() / 420);
      arc(v.x, v.y, r * 1.55, 0, TAU, INK, 18); arc(v.x, v.y, r * 1.55, 0, TAU, '#2f5f62', 9); if (v.k) arc(v.x, v.y, r * 1.55, -Math.PI / 2, -Math.PI / 2 + TAU * v.k, MINT, 9);
      at(v.x, v.y, 1, 0, () => eye(r, Math.max(0.08, (v.open ?? 0) * (1 - v.k * 0.75)), look, v.caught ? RED : c1));
    },
    swipe(v, c1, c2) {
      const rot = { up: -Math.PI / 2, down: Math.PI / 2, left: Math.PI, right: 0 }[v.arrows[v.i] ?? 'up'], big = Math.min(92, v.stage.h * 0.62), push = (performance.now() % 700) / 700;
      arc(v.x, v.y, big * 1.45, 0, TAU, INK, 18); arc(v.x, v.y, big * 1.45, 0, TAU, '#2f5f62', 9); arc(v.x, v.y, big * 1.45, -Math.PI / 2, -Math.PI / 2 + TAU * v.k, v.k < 0.35 ? RED : c2, 9);
      if (v.i < v.arrows.length) at(v.x + Math.cos(rot) * push * 16, v.y + Math.sin(rot) * push * 16, 1 + v.pop * 0.35, rot, () => arrow(big, c1 === CREAM ? GOLD : c1));
      const n = v.arrows.length; for (let i = 0; i < n; i++) disc(v.x + (i - (n - 1) / 2) * 26, v.y + big * 1.45 + 34, 7, i < v.i ? MINT : INK, 3, i < v.i ? INK : CREAM);
    },
    release(v, c1, c2) {
      const a0 = Math.PI * 0.75, len = Math.PI * 1.5, r = v.r * 1.3, inGold = v.k >= v.a && v.k <= v.b;
      arc(v.x, v.y, r, a0, a0 + len, INK, 46); arc(v.x, v.y, r, a0, a0 + len, '#2f5f62', 32);
      arc(v.x, v.y, r, a0 + len * v.a, a0 + len * v.b, GOLD, 32);
      const a = a0 + len * Math.min(1, v.k);
      at(v.x, v.y, 1, a, () => { path([[r + 24, 0], [r - 34, -13], [r - 34, 13]]); shape(inGold ? MINT : CREAM, 9); });
      at(v.x, v.y, 1 + (inGold ? 0.08 : 0) + v.ok * 0.25, 0, () => { coin(0, 0, v.r * 0.7, inGold ? MINT : '#2f7f86', inGold ? CREAM : '#58b3b5'); const pull = Math.sin(performance.now() / 26) * 3 * Math.min(1, v.k); g.translate(pull, 0); fishShape(v.r * 0.92, c1, c2); });
      for (let i = 0; i < v.n && v.n > 1; i++) disc(v.x + (i - (v.n - 1) / 2) * 26, v.y + r * 0.92, 7, i < v.i ? MINT : INK, 3, i < v.i ? INK : CREAM);
    },
    cut(v, c1, c2) {
      for (const s of v.strands) {
        const k = s.cut === null ? 0 : clamp(s.t / 0.5, 0, 1); if (k >= 1) continue;
        g.save(); g.globalAlpha = 1 - k; const mx = (a) => s.x0 + (s.x1 - s.x0) * a, my = (a) => s.y0 + (s.y1 - s.y0) * a + Math.sin(a * 9 + s.seed + performance.now() / 500) * 7;
        const bit = (a, b, drop) => { const pts = []; for (let i = 0; i <= 16; i++) { const u = a + ((b - a) * i) / 16; pts.push([mx(u), my(u) + drop * Math.abs(i / 16 - (a ? 1 : 0)) * 60]); } for (const [c, w] of [[INK, v.look === 'kelp' ? 24 : 17], [c1, v.look === 'kelp' ? 15 : 9], [c2, 3]]) { path(pts, false); g.lineCap = 'round'; g.strokeStyle = c; g.lineWidth = w; g.stroke(); } if (v.look === 'kelp') for (let i = 1; i < 16; i += 2) at(pts[i][0], pts[i][1], 1, i % 4 === 1 ? -0.9 : 0.9 + Math.PI, () => { g.beginPath(); g.ellipse(14, 0, 14, 6, 0, 0, TAU); shape(c1, 5); }); };
        if (s.cut === null) bit(0, 1, 0); else { bit(0, s.cut, k); bit(s.cut, 1, k); }
        g.restore();
      }
      for (const q of v.trail) { g.save(); g.globalAlpha = 1 - q.t / 0.22; g.lineCap = 'round'; g.strokeStyle = CREAM; g.lineWidth = 12 * (1 - q.t / 0.22); g.beginPath(); g.moveTo(q.x0, q.y0); g.lineTo(q.x1, q.y1); g.stroke(); g.restore(); }
    },
    trace(v, c1, c2) {
      const line = v.dots.slice(0, v.i).map((d) => [d.x, d.y]); if (v.point) line.push([v.point.x, v.point.y]);
      if (line.length > 1) for (const [c, w] of [[INK, 20], [c2, 11]]) { path(line, false); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = c; g.lineWidth = w; g.stroke(); }
      v.dots.forEach((d, i) => { const next = i === v.i; at(d.x, d.y, next ? 1.12 + Math.sin(performance.now() / 130) * 0.07 : 1, 0, () => { coin(0, 0, 29, i < v.i ? MINT : next ? GOLD : c1, CREAM); }); text(String(i + 1), d.x, d.y, 30, i < v.i ? INK : CREAM, i < v.i ? { stroke: MINT } : {}); });
    },
    steer(v, c1, c2) {
      const w = v.w, y = v.y, inside = Math.abs(v.m) <= v.zone; g.lineCap = 'round';
      for (const [c, l, t] of [[INK, w, 54], ['#2f5f62', w, 40], [inside ? MINT : GOLD, w * v.zone, 40]]) { g.strokeStyle = c; g.lineWidth = t; g.beginPath(); g.moveTo(v.x - l, y); g.lineTo(v.x + l, y); g.stroke(); }
      at(v.x + v.m * w, y, 1.15, v.m * 0.5, () => { path([[0, -58], [34, 20], [0, 6], [-34, 20]]); shape(c1, 10); path([[0, -58], [0, 6], [-34, 20]]); shape(c2, 0); });
      timeBar(v.stage, v.k, y + 74);
    },
    follow(v, c1, c2) {
      v.trail.forEach((q, i) => { g.save(); g.globalAlpha = (i / v.trail.length) * 0.5; disc(q.x, q.y, 6 + i, c2, 0); g.restore(); });
      arc(v.x, v.y, 62, 0, TAU, INK, 16); arc(v.x, v.y, 62, 0, TAU, v.on ? '#2f5f62' : CREAM, 7); arc(v.x, v.y, 62, -Math.PI / 2, -Math.PI / 2 + TAU * v.k, MINT, 9);
      at(v.x, v.y, 1, v.a, () => { if (Math.cos(v.a) < 0) g.scale(1, -1); fishShape(64, c1, c2); });
    },
    scrub(v, c1, c2) {
      for (const s of v.spots) {
        if (s.dirt <= 0) continue; g.save(); g.globalAlpha = 0.35 + s.dirt * 0.65; const k = 0.7 + s.dirt * 0.3, n = v.look === 'rock' ? 7 : 22, p = [];
        for (let i = 0; i < n; i++) { const a = (i / n) * TAU + s.seed, r = s.r * k * (v.look === 'rock' ? 0.92 : 0.88 + 0.11 * Math.sin(a * 3 + s.seed * 5) + 0.07 * Math.sin(a * 5 + s.seed)); p.push([s.x + Math.cos(a) * r, s.y + Math.sin(a) * r]); }
        g.beginPath(); p.forEach(([x, y], i) => { const [nx, ny] = p[(i + 1) % n], cx = (x + nx) / 2, cy = (y + ny) / 2; if (!i) { const [lx, ly] = p[n - 1]; g.moveTo((lx + x) / 2, (ly + y) / 2); } if (v.look === 'rock') g.lineTo(x, y); else g.quadraticCurveTo(x, y, cx, cy); }); g.closePath(); shape(c1, 9);
        g.globalAlpha *= 0.6; for (const [dx, dy, r] of [[-0.3, -0.35, 0.2], [0.25, -0.1, 0.12], [-0.05, 0.3, 0.14]]) { g.beginPath(); g.arc(s.x + dx * s.r, s.y + dy * s.r, s.r * r * k, 0, TAU); g.fillStyle = c2; g.fill(); } g.restore();
      }
    },
    memory(v, c1, c2) {
      v.lamps.forEach((l) => { const on = l.lit > 0.02; if (on) { const gr = g.createRadialGradient(l.x, l.y, 10, l.x, l.y, 96); gr.addColorStop(0, c1); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.save(); g.globalAlpha = l.lit * 0.75; g.fillStyle = gr; g.fillRect(l.x - 96, l.y - 96, 192, 192); g.restore(); }
        at(l.x, l.y, 1 + l.lit * 0.14, 0, () => { g.beginPath(); g.arc(0, -50, 13, Math.PI, 0); g.strokeStyle = INK; g.lineWidth = 8; g.stroke(); g.beginPath(); g.roundRect(-34, -44, 68, 88, 20); shape(on ? c1 : '#2f5f62', 11); g.beginPath(); g.roundRect(-20, -28, 40, 56, 14); shape(on ? c2 : '#1d4347', 0); }); });
      for (let i = 0; i < v.n; i++) disc(v.stage.x + (i - (v.n - 1) / 2) * 26, v.stage.y, 7, i < v.i ? MINT : INK, 3, i < v.i ? INK : CREAM);
    },
    sides(v, c1, c2) {
      const x0 = v.side < 0 ? 0 : v.W / 2, gr = g.createLinearGradient(v.side < 0 ? 0 : v.W, 0, v.W / 2, 0); gr.addColorStop(0, c1); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.save(); g.globalAlpha = 0.6; g.fillStyle = gr; g.fillRect(x0, 0, v.W / 2, v.H); g.restore();
      const x = v.W / 2 + v.side * v.W * 0.27, r = Math.min(66, v.W * 0.16);
      arc(x, v.y, r * 1.3, 0, TAU, INK, 16); arc(x, v.y, r * 1.3, -Math.PI / 2, -Math.PI / 2 + TAU * v.k, v.k < 0.35 ? RED : c2, 8);
      at(x, v.y, 1 + v.pop * 0.25, 0, () => { coin(0, 0, r, '#2f7f86', '#58b3b5'); g.scale(v.side, 1); g.rotate(Math.sin(performance.now() / 60) * 0.18); fishShape(r * 1.25, c1, c2); });
      for (let i = 0; i < v.n; i++) disc(v.W / 2 + (i - (v.n - 1) / 2) * 24, v.y + r * 2.1, 6, i < v.i ? MINT : INK, 3, i < v.i ? INK : CREAM);
    },
    pump(v, c1, c2) {
      const r = v.r, ring = r * (2.35 - 1.35 * Math.min(1.12, v.k)), near = Math.abs(v.k - 1) < 0.2;
      arc(v.x, v.y, ring, 0, TAU, INK, 18); arc(v.x, v.y, ring, 0, TAU, near ? MINT : CREAM, 9);
      at(v.x, v.y, 1 + v.pop * 0.18, 0, () => { coin(0, 0, r * 0.92, '#2f7f86', '#58b3b5'); const puff = 0.9 + 0.22 * Math.min(1, v.k) ** 3; g.scale(puff, puff * (0.9 + 0.2 * v.k)); fishShape(r * 1.12, c1, c2); });
      for (let i = 0; i < v.n; i++) disc(v.x + (i - (v.n - 1) / 2) * 28, Math.min(v.stage.H - 18, v.y + r * 2.35 + 24), 7, i < v.i ? MINT : INK, 3, i < v.i ? INK : CREAM);
    },
    circle(v, c1, c2) {
      const r = v.r, spin = (performance.now() / 420) * v.dir;
      arc(v.x, v.y, r, 0, TAU, INK, 48); arc(v.x, v.y, r, 0, TAU, '#2f5f62', 34); arc(v.x, v.y, r, -Math.PI / 2, -Math.PI / 2 + TAU * v.k * v.dir || 0.001, MINT, 34);
      for (let i = 0; i < 3; i++) { const a = spin + (i / 3) * TAU; at(v.x + Math.cos(a) * r, v.y + Math.sin(a) * r, 1, a + (Math.PI / 2) * v.dir, () => arrow(15, CREAM)); }
      at(v.x, v.y, 1, v.k * 14 * v.dir, () => fishShape(r * 0.95, c1, c2));
    },
  };

  /** What the thumb holds: a ring for the tension, wherever it is. { x, y, held, tension, danger, go } */
  function ring(p) {
    const R = 58, shake = p.danger > 0.02 ? Math.sin(performance.now() / 14) * 3.5 * p.danger : 0, x = p.x + shake, y = p.y, A = (k) => -Math.PI / 2 + TAU * Math.min(1, k);
    const [lo, hi] = p.zone, col = p.tension > hi ? RED : p.perfect ? MINT : GOLD, beat = p.perfect ? 0.5 + 0.5 * Math.sin(performance.now() / 90) : 0;
    g.save(); g.globalAlpha = p.held ? 1 : 0.78;
    arc(x, y, R, 0, TAU, 'rgba(15, 36, 41, 0.62)', 19);
    // The perfect stretch: keep the ball in it and the money grows.
    arc(x, y, R, A(lo), A(hi), INK, 31); arc(x, y, R, A(lo), A(hi), CREAM, 25); arc(x, y, R, A(lo), A(hi), p.perfect ? MINT : '#1d8f7c', 18);
    if (p.tension > 0.015) arc(x, y, R, A(0), A(p.tension), INK, 13), arc(x, y, R, A(0), A(p.tension), p.perfect ? CREAM : col, 7);
    const a = A(p.tension); disc(x + Math.cos(a) * R, y + Math.sin(a) * R, 11 + beat * 3, p.tension > hi ? RED : CREAM, 4);
    if (!p.held) { const k = (performance.now() % 1100) / 1100; if (!p.go) { g.globalAlpha = 1 - k; arc(x, y, 14 + k * 26, 0, TAU, CREAM, 5); g.globalAlpha = 1; disc(x, y, 14, CREAM, 3); } } else { g.globalAlpha = 0.3; disc(x, y, 30, CREAM, 0); }
    g.globalAlpha = 1;
    if (!p.go) text(p.perfect ? `Perfect x${p.mult.toFixed(1)}` : `x${p.mult.toFixed(1)}`, x, y - R - 34, 24 + beat * 2, p.perfect ? MINT : CREAM);
    if (p.teach && p.held && !p.go) text('Keep it in the green', x, y + R + 36, 20, CREAM);
    g.restore();
  }
  /** The fish's strength, over the fish. */
  function strength(x, y, k) { const w = 70; g.lineCap = 'round'; for (const [c, l, t] of [[INK, w, 15], ['#2f5f62', w, 7], [CREAM, w * k, 7]]) { if (l < 1) continue; g.strokeStyle = c; g.lineWidth = t; g.beginPath(); g.moveTo(x - w / 2, y); g.lineTo(x - w / 2 + l, y); g.stroke(); } }

  function trick(m) {
    const v = m.trick, P = m.panel, W = P.w / P.k, H = P.h / P.k, S = v?.stage ?? m.flash.stage;
    g.save(); g.translate(P.x, P.y); g.scale(P.k, P.k);
    if (v) {
      const s = 0.9 + 0.1 * pop(m.ready);
      g.save(); g.globalAlpha = Math.min(1, m.ready * 2); g.translate(W / 2, H / 2); g.scale(s, s); g.translate(-W / 2, -H / 2);
      g.save(); g.globalAlpha *= 0.8; g.beginPath(); g.roundRect(0, 0, W, H, 34); g.fillStyle = '#0a3338'; g.fill(); g.restore();
      g.save(); g.beginPath(); g.roundRect(0, 0, W, H, 34); g.clip(); DRAW[v.kind](v, m.c1, m.c2); g.restore();
      g.beginPath(); g.roundRect(0, 0, W, H, 34); g.lineWidth = 9; g.strokeStyle = INK; g.stroke(); g.lineWidth = 4; g.strokeStyle = m.c1; g.stroke();
      const line = (str, y, max, fill) => { g.font = `${max}px ${font()}`; const wide = g.measureText(str).width; text(str, W / 2, y, Math.min(max, (max * (W - 44)) / wide), fill); };
      line(m.name, 27, 33, CREAM); line(v.verb, 57, 27, v.verb.startsWith("Don't") || v.verb === 'Let go!' ? '#ff9c86' : GOLD);
      if (['cut', 'scrub', 'trace'].includes(v.kind) || (v.kind === 'memory' && v.turn)) timeBar(S, v.k, 80); else if (v.kind === 'follow' || v.kind === 'circle') timeBar(S, v.left, 80);
      g.restore();
    }
    const f = m.flash;
    if (f && !v) {
      const k = f.t / 0.75, s = pop(f.t / 0.2), col = f.ok ? (f.perfect ? GOLD : MINT) : '#ff9c86';
      g.save(); g.globalAlpha = 1 - clamp((k - 0.6) / 0.4, 0, 1);
      if (f.ok) for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + 0.2, r = 50 + k * 100; at(S.x + Math.cos(a) * r, S.y + Math.sin(a) * r, 1 - k * 0.6, a, () => { g.beginPath(); g.roundRect(-13, -5, 26, 10, 5); shape(i % 2 ? f.c1 : col, 6); }); }
      at(S.x, S.y, s, f.ok ? -0.05 : Math.sin(f.t * 40) * 0.05 * (1 - k), () => text(f.ok ? (f.perfect ? 'Perfect!' : 'Got it!') : 'Missed!', 0, 0, 62, col)); g.restore();
    }
    g.restore();
  }
  return { ring, strength, trick };
}
