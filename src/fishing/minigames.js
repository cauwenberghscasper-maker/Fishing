// The tricks a fish plays while it is on the line (public/data/tricks.json): when they start, what winning
// and losing does. The games themselves are tricks.js, their looks tricksDraw.js.
import { createTrick } from './tricks.js';

const FALLBACK = { name: 'It fights back!', c1: '#ffc93c', c2: '#fff3d6', play: [['swipe', { n: 3 }]] };
const READY = 0.4, SHOW = 0.75;       // seconds: the shapes come in; "Got it!" goes out
const SCALE = 0.72;                    // the games are written for a big stage: this is how small they are drawn
/** The panel on the screen, low and small, so the sea and the fish stay in view. */
export function panelOf({ W, H }) {
  const flat = H < 480, w = Math.min(W - 28, 304), h = flat ? Math.min(H - 40, 290) : Math.min(H * 0.38, 296);
  return { x: flat ? W - w - 14 : (W - w) / 2, y: flat ? (H - h) / 2 : H - h - Math.max(58, H * 0.08), w, h, k: SCALE };
}
export const tricksOf = (state, id) => state.data?.tricks?.fish?.[id] ?? FALLBACK;

export function createMinigames({ state, fight, fishId, ease = 1, count = 9, size, hooks }) {
  const own = tricksOf(state, fishId), win = { stamina: 0.2, failTension: 0.22, failStamina: 0.1, ...state.data?.tricks?.win };
  const queue = own.play.slice(0, count);
  let wait = 1.3 + Math.random() * 0.5, now = null, t = 0, flash = null, first = true, panel = panelOf(size());

  function start([kind, params]) {
    panel = panelOf(size());
    now = createTrick(kind, params, { W: panel.w / SCALE, H: panel.h / SCALE }, ease);
    t = 0;
    hooks.start?.(kind, first);
    first = false;
  }
  function end(result) {
    const s = fight.state, ok = result !== 'fail';
    if (ok) s.stamina = Math.max(0.02, s.stamina - win.stamina);
    else { s.tension = Math.min(0.9, s.tension + win.failTension); s.stamina = Math.min(1, s.stamina + win.failStamina); }
    flash = { ok, perfect: result === 'perfect', t: 0, stage: now.view.stage, c1: own.c1 };
    now = null;
    wait = 1.1 + Math.random() * 0.5;
    hooks.end(ok, result === 'perfect');
  }

  /** Screen points -> points in the panel's own little world. */
  function inside(input) {
    const X = (x) => (x - panel.x) / SCALE, Y = (y) => (y - panel.y) / SCALE, P = (p) => p && { ...p, x: X(p.x), y: Y(p.y) };
    return { ...input, point: P(input.point), origin: P(input.origin), downs: input.downs.map(P), swipes: input.swipes.map((q) => ({ x0: X(q.x0), y0: Y(q.y0), x1: X(q.x1), y1: Y(q.y1) })) };
  }

  return {
    /** input: { downs, swipes, point, origin, held, steer } */
    update(dt, input) {
      if (flash) { flash.t += dt; if (flash.t > SHOW) flash = null; }
      const s = fight.state;
      if (!now) {
        if (!queue.length || s.status !== 'fighting' || s.tell || s.move) return;
        wait -= dt;
        if (wait <= 0) start(queue.shift());
        return;
      }
      t += dt;
      if (t < READY) return;
      const r = now.update(dt, inside(input), (ok) => hooks.hit(ok));
      if (r) end(r);
    },
    get busy() { return Boolean(now); },
    /** Something is still to come: the fish does not give up before its game was played. */
    get pending() { return Boolean(now || queue.length); },
    get view() { return now || flash ? { trick: now?.view ?? null, name: own.name, c1: own.c1, c2: own.c2, t, ready: Math.min(1, t / READY), flash, panel } : null; },
    /** Tests: play this kind now. */
    force(kind, params) { const p = own.play.find(([k]) => k === kind); start([kind, params ?? p?.[1] ?? { n: 4, time: 1.8, turns: 2 }]); return true; },
    finish(result = 'perfect') { if (!now) return false; end(result); return true; },
  };
}
