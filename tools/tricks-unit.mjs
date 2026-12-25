// Every fish's tricks, played by a good thumb and by nobody at all. No browser: node tools/tricks-unit.mjs
import { readFileSync } from 'node:fs';
import { panelOf } from '../src/fishing/minigames.js';
import { createTrick, TRICK_KINDS } from '../src/fishing/tricks.js';
const T = JSON.parse(readFileSync('public/data/tricks.json', 'utf8')), fish = JSON.parse(readFileSync('public/data/fish.json', 'utf8'));
let failed = 0; const check = (ok, t) => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${t}`); };
const DT = 1 / 60, blank = () => ({ downs: [], swipes: [], point: null, origin: null, held: false, steer: 0 });

/** What a good player does in this kind of game: returns the input of the next frame. */
function thumb(kind, v, m) {
  const inp = blank(), press = (p) => { inp.downs.push(p); };
  const drag = (to, speed = 1500) => { const p = m.p ?? to, d = Math.hypot(to.x - p.x, to.y - p.y), k = d ? Math.min(1, (speed * DT) / d) : 1, q = { x: p.x + (to.x - p.x) * k, y: p.y + (to.y - p.y) * k }; inp.held = true; inp.point = q; if (m.p) inp.swipes.push({ x0: p.x, y0: p.y, x1: q.x, y1: q.y }); m.p = q; return d < 6; };
  m.t = (m.t ?? 0) + DT;
  if (kind === 'pop') { const b = v.items.find((i) => i.state === 'on' && i.t > 0.3); if (b && m.t > (m.next ?? 0)) { press(b); m.next = m.t + 0.16; } }
  if (kind === 'swipe') { m.id ??= 1; const d = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[v.arrows[v.i]]; m.w = (m.w ?? 0) + DT; if (m.last !== v.i) { m.last = v.i; m.w = 0; m.id++; m.o = { x: 200, y: 400 }; } if (m.w > 0.35) { inp.origin = { ...m.o, id: m.id }; const l = Math.min(80, (m.w - 0.35) * 900); inp.point = { x: 200 + d[0] * l, y: 400 + d[1] * l }; inp.held = true; } }
  if (kind === 'release') { inp.held = m.t > 0.1 && v.k < (v.a + v.b) / 2; if (m.i !== v.i) { m.i = v.i; m.t = 0; inp.held = false; } }
  if (kind === 'cut') { const s = v.strands.find((x) => x.cut === null); if (s) { const x = (s.x0 + s.x1) / 2, y = (s.y0 + s.y1) / 2; m.p ??= { x, y: y - 60 }; drag({ x, y: y + 40 }, 1400); } }
  if (kind === 'trace') { const d = v.dots[v.i]; if (d) drag(d, 900); }
  if (kind === 'steer') { inp.held = true; inp.steer = Math.max(-1, Math.min(1, -v.m * 4)); }
  if (kind === 'follow') drag(v, 900);
  if (kind === 'scrub') { const s = v.spots.find((x) => x.dirt > 0); if (s) { m.side ??= 1; if (drag({ x: s.x + m.side * 30, y: s.y }, 1200)) m.side *= -1; } }
  if (kind === 'memory') { m.seen ??= []; v.lamps.forEach((l, i) => { if (!v.turn && l.lit === 1) m.seen.push(i); }); if (v.turn && m.t > (m.next ?? 0) && v.i < v.n) { press(v.lamps[m.seen[v.i]]); m.next = m.t + 0.35; } }
  if (kind === 'sides') { if (m.i !== v.i) { m.i = v.i; m.t = 0; } if (m.t > 0.35 && !m['d' + v.i]) { m['d' + v.i] = 1; press({ x: v.W / 2 + v.side * 90, y: v.y }); } }
  if (kind === 'pump') { if (v.k < 0.5) m.done = false; if (!m.done && v.k >= 0.98) { m.done = true; press({ x: v.x, y: v.y }); } }
  if (kind === 'circle') { m.a = (m.a ?? 0) + v.dir * DT * 9; drag({ x: v.x + Math.cos(m.a) * v.r, y: v.y + Math.sin(m.a) * v.r }, 4000); }
  return inp;
}
function play(kind, params, size, player, ease = 1) { const g = createTrick(kind, params, size, ease), m = {}; for (let t = 0; t < 30; t += DT) { const r = g.update(DT, player ? player(kind, g.view, m) : blank(), () => {}); if (r) return { r, t, g }; } return { r: 'stuck', t: 30, g }; }

const ids = Object.keys(fish).filter((k) => fish[k]?.tier), missing = ids.filter((k) => !T.fish[k]);
check(!missing.length, `every fish of the game has its own trick (${ids.length})${missing.length ? ': missing ' + missing : ''}`);
const sig = Object.entries(T.fish).map(([, f]) => JSON.stringify(f.play)); check(new Set(sig).size === sig.length && new Set(Object.values(T.fish).map((f) => f.name)).size === sig.length, 'no two fish play the same');
check(Object.values(T.fish).every((f) => f.play.every(([k]) => TRICK_KINDS.includes(k))) && TRICK_KINDS.every((k) => Object.values(T.fish).some((f) => f.play.some(([q]) => q === k))), `all ${TRICK_KINDS.length} kinds exist and are used`);
const SIZES = [[390, 844], [320, 568], [844, 390], [1366, 768]].map(([W, H]) => { const p = panelOf({ W, H }); if (p.x < 0 || p.y < 40 || p.x + p.w > W || p.y + p.h > H) check(false, `the panel fits on ${W}x${H}`); return { W: p.w / p.k, H: p.h / p.k }; });
for (const [id, f] of Object.entries(T.fish)) for (const [kind, p] of f.play) {
  let won = 0, longest = 0, out = false; const N = 40;
  for (let i = 0; i < N; i++) { const size = SIZES[i % 4], { r, t, g } = play(kind, p, size, thumb); if (r === 'ok' || r === 'perfect') won++; longest = Math.max(longest, t); const v = g.view; for (const q of [...(v.items ?? []), ...(v.dots ?? []), ...(v.lamps ?? []), ...(v.spots ?? [])]) if (q.x < 16 || q.y < 84 || q.x > size.W - 20 || q.y > size.H - 20) out = true; }
  const idle = play(kind, p, SIZES[0]), idleOk = kind === 'freeze' ? idle.r !== 'stuck' : idle.r === 'fail';
  const ok = won >= N * 0.9 && idleOk && longest < 12 && !out; if (!ok) check(false, `${id} ${kind}: won ${won}/${N}, longest ${longest.toFixed(1)} s, nobody plays: ${idle.r} after ${idle.t.toFixed(1)} s${out ? ', something off the screen' : ''}`);
}
check(!failed, 'each can be won by a good thumb on four screens, ends by itself when nobody plays, and stays on the screen');
process.exit(failed ? 1 : 0);
