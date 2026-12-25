// The thirteen mini-games of the fishing line, each on the whole screen and played with one thumb.
// A trick knows nothing of the fight: update(dt, input) says 'ok', 'perfect', 'fail' or nothing yet.
// input: { downs, swipes, gestures, point, held, steer } in screen pixels. Drawing: tricksDraw.js reads `v`.
// Which fish brings which: public/data/tricks.json.
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const shuffle = (l) => [...l].sort(() => Math.random() - 0.5);

/** Shortest distance from a point to the piece a finger moved this frame. */
function toSegment(p, s) {
  const dx = s.x1 - s.x0, dy = s.y1 - s.y0, l = dx * dx + dy * dy;
  const k = l ? clamp(((p.x - s.x0) * dx + (p.y - s.y0) * dy) / l, 0, 1) : 0;
  return Math.hypot(p.x - s.x0 - dx * k, p.y - s.y0 - dy * k);
}
const touches = (p, r, inp) => inp.downs.some((d) => dist(d, p) < r) || inp.swipes.some((s) => toSegment(p, s) < r);
/** Spread points over the stage, never on top of each other. */
function spread(n, S, gap) {
  const out = [];
  for (let tries = 0; out.length < n && tries < 600; tries++) {
    const p = { x: S.x + rand(-1, 1) * S.w, y: S.y + rand(-1, 1) * S.h };
    if (out.every((q) => dist(p, q) > gap * (tries > 300 ? 0.6 : 1))) out.push(p);
  }
  return out;
}
const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

const KINDS = {
  /** Touch every one before it is gone. One may escape. */
  pop(p, S, ease) {
    const life = (p.life ?? 1.6) * ease, items = spread(p.n, S, 74).map((q, i) => ({ ...q, at: i * life * 0.42, t: 0, state: 'wait', seed: Math.random() * 9 }));
    const v = { verb: 'Tap!', look: p.look, items, life };
    let t = 0;
    return { v, update(dt, inp, hit) {
      t += dt;
      for (const b of items) {
        if (b.state === 'wait' && t >= b.at) b.state = 'on';
        if (b.state !== 'on') { b.t += dt; continue; }
        b.t = t - b.at;
        if (touches(b, 44, inp)) { b.state = 'hit'; b.t = 0; hit(true); } else if (b.t > life) { b.state = 'gone'; b.t = 0; hit(false); }
      }
      if (items.some((b) => b.state === 'wait' || b.state === 'on')) return null;
      const lost = items.filter((b) => b.state === 'gone').length;
      return lost === 0 ? 'perfect' : lost === 1 ? 'ok' : 'fail';
    } };
  },
  /** It watches you: thumb off the glass until its eye closes. */
  freeze(p, S) {
    const v = { verb: "Don't touch!", k: 0, x: S.x, y: S.y, r: Math.min(S.w, S.h) * 0.62, caught: false };
    let t = 0, off = 0, late = false;
    return { v, update(dt, inp, hit) {
      t += dt; v.open = clamp(t / 0.3, 0, 1);
      if (inp.held || inp.downs.length) {
        if (off > 0.12) { v.caught = true; hit(false); return 'fail'; }   // it was still, and you touched
        if (t > 0.75) late = true;
        if (t > 1.5) { v.caught = true; hit(false); return 'fail'; }
        return null;
      }
      off += dt; v.k = clamp(off / p.time, 0, 1);
      return off >= p.time ? (late ? 'ok' : 'perfect') : null;
    } };
  },
  /** Arrows, one after the other. */
  swipe(p, S, ease) {
    const keys = p.dirs ?? Object.keys(DIRS), each = (p.each ?? 1.5) * ease;
    const v = { verb: 'Swipe!', arrows: Array.from({ length: p.n }, () => keys[Math.floor(Math.random() * keys.length)]), i: 0, k: 1, x: S.x, y: S.y, pop: 0 };
    let left = each, slow = false;
    const done = new Set();
    return { v, update(dt, inp, hit) {
      left -= dt; v.k = clamp(left / each, 0, 1); v.pop = Math.max(0, v.pop - dt * 4);
      const want = DIRS[v.arrows[v.i]];
      // a swipe counts while the finger moves, once per touch
      const o = inp.origin, p1 = inp.point;
      if (o && p1 && !done.has(o.id)) {
        const dx = p1.x - o.x, dy = p1.y - o.y, l = Math.hypot(dx, dy);
        if (l > 46) {
          done.add(o.id);
          if ((dx * want[0] + dy * want[1]) / l < 0.68) { hit(false); return 'fail'; }
          if (left < each * 0.45) slow = true;
          hit(true); v.i++; v.pop = 1; left = each;
          if (v.i >= v.arrows.length) return slow ? 'ok' : 'perfect';
        }
      }
      return left <= 0 ? 'fail' : null;
    } };
  },
  /** Hold: the pointer climbs. Let go in the gold. */
  release(p, S, ease) {
    const zone = (p.zone ?? 0.26) * ease, v = { verb: 'Hold...', k: 0, a: 0, b: 0, i: 0, n: p.n, x: S.x, y: S.y, r: Math.min(S.w, S.h) * 0.66, ok: 0 };
    const aim = () => { v.a = rand(0.5, 0.97 - zone); v.b = v.a + zone; v.k = 0; };
    aim();
    let on = false, fresh = false, idle = 0, sloppy = false;
    return { v, update(dt, inp, hit) {
      v.ok = Math.max(0, v.ok - dt * 3);
      if (!inp.held) fresh = true;
      if (inp.held && fresh) { on = true; v.k += (p.speed ?? 1) * dt / ease; v.verb = v.k >= v.a ? 'Let go!' : 'Hold...'; }
      if (on && (!inp.held || v.k > 1.02)) {
        on = false; v.verb = 'Hold...';
        const good = v.k >= v.a - 0.03 && v.k <= v.b + 0.03;
        hit(good);
        if (!good) return 'fail';
        if (Math.abs(v.k - (v.a + v.b) / 2) > zone * 0.32) sloppy = true;
        v.ok = 1; v.i++; idle = 0;
        if (v.i >= p.n) return sloppy ? 'ok' : 'perfect';
        aim(); fresh = !inp.held;
      }
      if (!on) idle += dt;
      return idle > 5 ? 'fail' : null;
    } };
  },
  /** Slash through every strand. */
  cut(p, S, ease) {
    const strands = Array.from({ length: p.n }, (_, i) => {
      const y = S.y - S.h + ((i + 0.5) / p.n) * S.h * 2, tilt = rand(-0.35, 0.35) * S.h;
      return { x0: S.x - S.w * 1.25, y0: y - tilt, x1: S.x + S.w * 1.25, y1: y + tilt, cut: null, t: 0, seed: Math.random() * 9 };
    });
    const total = (1.1 + p.n * 0.75) * ease, v = { verb: 'Slash!', look: p.look, strands, k: 1, trail: [] };
    let left = total;
    const cross = (s, q) => {
      const d = (s.x1 - s.x0) * (q.y1 - q.y0) - (s.y1 - s.y0) * (q.x1 - q.x0); if (Math.abs(d) < 1e-3) return null;
      const a = ((q.x0 - s.x0) * (q.y1 - q.y0) - (q.y0 - s.y0) * (q.x1 - q.x0)) / d, b = ((q.x0 - s.x0) * (s.y1 - s.y0) - (q.y0 - s.y0) * (s.x1 - s.x0)) / d;
      return a > 0 && a < 1 && b >= -0.05 && b <= 1.05 ? a : null;
    };
    return { v, update(dt, inp, hit) {
      left -= dt; v.k = clamp(left / total, 0, 1);
      for (const q of inp.swipes) v.trail.push({ ...q, t: 0 });
      for (const q of v.trail) q.t += dt;
      v.trail = v.trail.filter((q) => q.t < 0.22);
      for (const s of strands) {
        if (s.cut !== null) { s.t += dt; continue; }
        for (const q of inp.swipes) { const a = cross(s, q); if (a !== null) { s.cut = a; hit(true); break; } }
      }
      if (strands.every((s) => s.cut !== null)) return v.k > 0.35 ? 'perfect' : 'ok';
      return left <= 0 ? 'fail' : null;
    } };
  },
  /** One line through the dots, 1 2 3 4. */
  trace(p, S, ease) {
    const a0 = rand(0, 6.28), order = shuffle(Array.from({ length: p.n }, (_, i) => i));
    const dots = order.map((k) => ({ x: S.x + Math.cos(a0 + (k / p.n) * 6.283) * S.w * 0.82, y: S.y + Math.sin(a0 + (k / p.n) * 6.283) * S.h * 0.82 }));
    const total = (1.6 + p.n * 0.8) * ease, v = { verb: 'Join the dots!', dots, i: 0, k: 1, point: null };
    let left = total, lifted = 0, was = false;
    return { v, update(dt, inp, hit) {
      left -= dt; v.k = clamp(left / total, 0, 1); v.point = v.i > 0 && inp.held ? inp.point : null;
      if (was && !inp.held && v.i > 0) lifted++;
      was = inp.held;
      while (v.i < dots.length && touches(dots[v.i], 38, inp)) { v.i++; hit(true); }
      if (v.i >= dots.length) return lifted ? 'ok' : 'perfect';
      return left <= 0 ? 'fail' : null;
    } };
  },
  /** Keep the marker in the middle by leaning the thumb. */
  steer(p, S, ease) {
    const v = { verb: 'Steer!', m: 0, zone: 0.32 * ease, k: 0, x: S.x, y: S.y, w: S.w };
    let d = (Math.random() < 0.5 ? -1 : 1) * 1.05, t = 0, out = false, steered = false;
    return { v, update(dt, inp, hit) {
      t += dt; steered ||= Math.abs(inp.steer) > 0.05; // luck alone does not land it
      if (Math.random() < dt * 0.8) d = -d * rand(0.85, 1.2);
      d = clamp(d, -1.4, 1.4);
      v.m = clamp(v.m + (d / ease + inp.steer * 2.6) * dt, -1.05, 1.05);
      if (steered && Math.abs(v.m) <= v.zone) v.k = Math.min(1, v.k + dt / p.time); else if (v.k > 0.08) out = true;
      if (v.k >= 1) return out ? 'ok' : 'perfect';
      if (t > p.time * 3.2) { hit(false); return 'fail'; }
      return null;
    } };
  },
  /** Keep the finger on the runaway fish. */
  follow(p, S, ease) {
    const v = { verb: 'Follow it!', k: 0, on: false, x: S.x, y: S.y, a: 0, trail: [], left: 1 };
    const at = (u) => (p.path === 'eight' ? { x: S.x + Math.sin(u) * S.w * 0.85, y: S.y + Math.sin(u * 2) * S.h * 0.62 } : { x: S.x + Math.sin(u) * S.w * 0.88, y: S.y + Math.sin(u * 1.7 + 0.6) * S.h * 0.6 });
    let u = rand(0, 6), t = 0, touched = false, lost = 0;
    const total = p.time * 2.6 + 1.2;
    return { v, update(dt, inp) {
      t += dt; v.left = clamp(1 - t / total, 0, 1);
      if (touched) u += dt * 1.9 * (p.speed ?? 1) / ease;       // it waits until you have it
      const q = at(u), n = at(u + 0.05); v.x = q.x; v.y = q.y; v.a = Math.atan2(n.y - q.y, n.x - q.x);
      v.on = Boolean(inp.held && inp.point && dist(inp.point, q) < 62 * ease);
      if (v.on) { touched = true; v.k = Math.min(1, v.k + dt / p.time); } else if (touched) lost += dt;
      v.trail.push({ x: q.x, y: q.y }); if (v.trail.length > 14) v.trail.shift();
      if (v.k >= 1) return lost < 0.35 ? 'perfect' : 'ok';
      return t > total ? 'fail' : null;
    } };
  },
  /** Rub it all away. */
  scrub(p, S, ease) {
    const spots = spread(p.n, { ...S, w: S.w * 1.05 }, 60).map((q) => ({ ...q, r: rand(46, 66), dirt: 1, seed: Math.random() * 9 }));
    const total = (1.6 + p.n * 0.5) * ease, v = { verb: 'Rub!', look: p.look, spots, k: 1 };
    let left = total;
    return { v, update(dt, inp, hit) {
      left -= dt; v.k = clamp(left / total, 0, 1);
      for (const s of spots) {
        if (s.dirt <= 0) continue;
        for (const q of inp.swipes) if (toSegment(s, q) < s.r) s.dirt -= Math.hypot(q.x1 - q.x0, q.y1 - q.y0) / 150;
        if (s.dirt <= 0) { s.dirt = 0; hit(true); }
      }
      if (spots.every((s) => s.dirt <= 0)) return v.k > 0.3 ? 'perfect' : 'ok';
      return left <= 0 ? 'fail' : null;
    } };
  },
  /** Watch the lanterns, then tap them in the same order. */
  memory(p, S, ease) {
    const lamps = [[-1, -0.7], [1, -0.7], [-1, 0.7], [1, 0.7]].map(([x, y]) => ({ x: S.x + x * Math.min(S.w * 0.62, 150), y: S.y + y * Math.min(S.h * 0.75, 130), lit: 0 }));
    const order = []; while (order.length < p.n) { const k = Math.floor(Math.random() * 4); if (k !== order[order.length - 1]) order.push(k); }
    const v = { verb: 'Watch...', lamps, i: 0, n: p.n, k: 1, turn: false }, beat = 0.55;
    let t = 0, left = (1 + p.n * 1.1) * ease;
    const total = left;
    return { v, update(dt, inp, hit) {
      t += dt;
      for (const l of lamps) l.lit = Math.max(0, l.lit - dt * 2.6);
      if (!v.turn) {
        const k = Math.floor(t / beat), was = Math.floor((t - dt) / beat);
        if (k !== was && k >= 1 && k <= p.n) lamps[order[k - 1]].lit = 1;
        if (t > beat * (p.n + 1.4)) { v.turn = true; v.verb = 'Your turn!'; }
        return null;
      }
      left -= dt; v.k = clamp(left / total, 0, 1);
      for (const d of inp.downs) {
        const at = lamps.findIndex((l) => dist(l, d) < 66); if (at < 0) continue;
        if (at !== order[v.i]) { hit(false); return 'fail'; }
        lamps[at].lit = 1; v.i++; hit(true);
        if (v.i >= p.n) return v.k > 0.4 ? 'perfect' : 'ok';
      }
      return left <= 0 ? 'fail' : null;
    } };
  },
  /** It pulls to one side: tap the other. */
  sides(p, S, ease) {
    const each = (p.each ?? 1.1) * ease, v = { verb: 'Tap the light!', side: Math.random() < 0.5 ? -1 : 1, i: 0, n: p.n, k: 1, pop: 0, W: S.W, H: S.H, y: S.y };
    let left = each * 1.5, miss = 0;
    const next = () => { v.i++; v.side = Math.random() < 0.72 ? -v.side : v.side; left = each; };
    return { v, update(dt, inp, hit) {
      left -= dt; v.k = clamp(left / each, 0, 1); v.pop = Math.max(0, v.pop - dt * 4);
      const d = inp.downs[0];
      if (d) { const good = Math.sign(d.x - S.W / 2) === v.side; hit(good); if (good) v.pop = 1; else miss++; next(); } else if (left <= 0) { miss++; hit(false); next(); }
      if (miss > 1) return 'fail';
      return v.i >= p.n ? (miss ? 'ok' : 'perfect') : null;
    } };
  },
  /** Tap when the ring closes on the fish. */
  pump(p, S, ease) {
    const period = p.period ?? 0.8, win = 0.17 * ease, v = { verb: 'Tap on the beat!', k: 0, i: 0, n: p.n, hits: 0, x: S.x, y: S.y, r: Math.min(S.w, S.h) * 0.62, pop: 0 };
    let t = -0.45, judged = false;
    return { v, update(dt, inp, hit) {
      t += dt; v.k = clamp(t / period, 0, 1.25); v.pop = Math.max(0, v.pop - dt * 4);
      const off = t - period;
      if (!judged && inp.downs.length && off > -win * 2.2) { judged = true; const ok = Math.abs(off) <= win; if (ok) { v.hits++; v.pop = 1; } hit(ok); }
      if (!judged && off > win) { judged = true; hit(false); }
      if (t > period + win + 0.05) { v.i++; t = 0; judged = false; if (v.i >= p.n) return v.hits === p.n ? 'perfect' : v.hits >= p.n - 1 ? 'ok' : 'fail'; }
      return null;
    } };
  },
  /** Round and round with the finger. */
  circle(p, S, ease) {
    const total = (1.6 + p.turns * 1.05) * ease, v = { verb: 'Draw circles!', k: 0, left: 1, a: 0, x: S.x, y: S.y, r: Math.min(S.w, S.h) * 0.66, dir: Math.random() < 0.5 ? -1 : 1 };
    let t = 0, sum = 0;
    return { v, update(dt, inp, hit) {
      t += dt; v.left = clamp(1 - t / total, 0, 1);
      for (const q of inp.swipes) {
        const a = Math.atan2(q.y0 - S.y, q.x0 - S.x), b = Math.atan2(q.y1 - S.y, q.x1 - S.x), d = Math.atan2(Math.sin(b - a), Math.cos(b - a));
        if (Math.hypot(q.x1 - S.x, q.y1 - S.y) < 18) continue;
        const was = Math.floor(sum / 6.283); sum = Math.max(0, sum + d * v.dir); v.a = b;
        if (Math.floor(sum / 6.283) > was) hit(true);
      }
      v.k = clamp(sum / (p.turns * 6.283), 0, 1);
      if (v.k >= 1) return v.left > 0.3 ? 'perfect' : 'ok';
      return t > total ? 'fail' : null;
    } };
  },
};
export const TRICK_KINDS = Object.keys(KINDS);

/** size: { W, H } of the panel, in the game's own units. ease > 1 makes it more forgiving (new players). */
export function createTrick(kind, params, { W, H }, ease = 1) {
  const top = 92, low = 26;    // the words above
  const S = { W, H, x: W / 2, y: (top + H - low) / 2, w: W * 0.37, h: (H - top - low) * 0.38 };
  const game = KINDS[kind](params, S, ease);
  return { kind, view: Object.assign(game.v, { kind, stage: S }), update: game.update };
}
