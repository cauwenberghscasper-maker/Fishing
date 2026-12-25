// What the overlay canvas shows this frame (hudDraw.js): world things turned into screen points.
import * as THREE from 'three';

const V = new THREE.Vector3();

export function frameFor(ctx) {
  const { input, aim, player, fishSystem, lure, line, screenOf, session, cast, intro, mode, modal, sea } = ctx;
  const frame = {};
  // Hot spots (sea.js): a label over each on screen, an arrow at the screen edge for the rest.
  // Not in the first session, and never during a fight: one thing at a time.
  if (sea?.spots.length && (mode === 'explore' || mode === 'aim') && !modal && !intro.active) {
    frame.hotspots = sea.spots.map((s) => {
      const p = screenOf(V.set(s.x, 0.2, s.z));
      return { x: p.x, y: p.y, visible: p.visible, label: s.label, color: s.color, kind: s.kind, fade: Math.min(1, s.t / 1.5, Math.max(0, s.dur - s.t) / 3) };
    });
  }
  const j = input.joystick;
  if (j.active && !j.fixed) frame.joystick = { active: true, ox: j.ox, oy: j.oy, vx: j.vx, vy: j.vy, radius: input.JOY_RADIUS };
  if (mode === 'aim' && !aim.direct) {
    const info = aim.info;
    frame.aim = {
      drag: aim.dragVector, dragLength: aim.dragLength, deadZone: aim.deadZone, maxDrag: aim.maxDrag, power: aim.power, centre: aim.centre, moved: aim.moved,
      fisher: screenOf(V.set(player.position.x, player.position.y + 0.9, player.position.z)),
      hasAim: info.hasAim, valid: info.valid, band: info.band.name, depth: info.depth, fish: info.fishInside,
      reticle: info.hasAim ? screenOf(aim.target) : null, perfect: aim.perfectNow,
    };
  }
  const bp = mode === 'wait' && !cast.busy && fishSystem.biteProgress();
  if (bp) { const s = screenOf(lure.pos); frame.bite = { x: s.x, y: s.y, remaining: bp.remaining, window: bp.window }; }
  const fight = session.chain?.phase === 'fight' ? session.fight : null;
  if (!fight) return frame;

  const fp = fight.fishPoint();
  const fish = screenOf(V.set(fp.x, 0, fp.z));
  frame.fight = { fish, lateral: fight.lateral, bowWindow: fight.state.bowWindow, good: fight.state.good, arrow: fight.state.count > 1 };
  const mv = session.minigames?.view;
  if (mv) frame.minigame = mv;
  if (!mv?.trick) {
    const s = fight.state, th = ctx.controls.thumb;
    frame.ring = { x: th.x, y: th.y, held: th.held, tension: s.tension, danger: Math.min(1, s.overload / s.snapTime), zone: s.zone, perfect: s.inZone, mult: fight.holdMult, teach: !ctx.state.profile.howto?.perfect, go: session.cue === 'letgo' };
    if (s.hold.in > 4) (ctx.state.profile.howto ||= {}).perfect = true;   // got the hang of it
    if (fish.visible) frame.strength = { x: Math.max(50, Math.min(ctx.hudRoot.clientWidth - 50, fish.x)), y: Math.max(92, fish.y - 52), k: s.stamina };
  }
  const pw = fight.power;
  if (pw && pw.phase !== 'cooldown') {
    const d = pw.detail || {};
    const px = (v) => screenOf(V.set(v.x, 0.05, v.z));
    const radiusPx = (v, r) => { const a = px(v); const b = screenOf(V.set(v.x + r, 0.05, v.z)); return Math.abs(b.x - a.x); };
    frame.power = {
      counter: pw.def.counter,
      phase: pw.phase,
      t: pw.t,
      telegraph: pw.def.telegraph,
      duration: pw.def.duration,
      heat: pw.heat,
      shards: d.shards?.map((sh) => ({ ...px(sh), broken: sh.broken })),
      bombs: d.bombs?.map((b) => ({ ...px(b), r: radiusPx(b, b.radius), landed: b.landed, hit: b.hit })),
      vines: d.vines?.map((v) => ({ ...screenOf(line.points[Math.round(v.t * (line.points.length - 1))].clone()), cut: v.cut })),
      glyphs: d.glyphs?.map((g) => ({ ...px(g), done: g.done })),
      beat: d.beat ? { phase: d.phase ?? 0, window: d.window / d.beat, pumps: d.pumps || 0, needed: d.needed } : null,
    };
  }
  return frame;
}
