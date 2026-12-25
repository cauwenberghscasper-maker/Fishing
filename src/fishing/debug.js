// Debug hooks. world/game.js calls the debug* methods (window.__game.world.cast, forceBite, hook, reel,
// finishFight ...); the tests of the chain use window.__debug.chain.
import { MOVES } from './moves.js';

export function installDebug(api, ctx) {
  const { events, island, player, fishSystem, line, tip, lure, hud, aim, intro, cast, session, controls } = ctx;

  const extra = {
    /** Cast straight to a point (skips aiming, still emits the aim and cast events). */
    debugCast(x, z, perfect = false) {
      if (ctx.mode !== 'explore' || island.waterDepthAt(x, z) < 0.3) return false;
      events.emit('aim:start', {});
      events.emit('aim:end', { cancelled: false });
      cast.startFlight(cast.asCast(x, z, perfect));
      return true;
    },
    debugHook() { return cast.hook(true); },
    debugChest(tier = 'gold') { const p = player.position; cast.startHaul({ id: -Math.random(), chest: tier, x: p.x + 6, z: p.z + 6 }); ctx.setMode('wait'); line.show(tip, lure.pos, 0.3); return true; },
    /** The old "send a hunter": beats the fish and leaves it out. */
    debugPredator() { session.beat(); return session.choose(true); },
    debugSurge() { return false; },
    debugTrick(fishId, i) { return session.playTrick(fishId, i); },
    debugSnag(kind) { return session.minigames?.force(kind) ?? false; },
    get fight() { return session.fight; },
    get minigameView() { return session.minigames?.view ?? null; },
    get surgeView() { return null; },
    get tauntView() { return null; },
    get fightVariant() { return session.hookedFish?.variant ?? null; },
    debugMastery(v = 1) { session.mastery?.fill(v); return session.mastery?.value ?? null; },
    get onLine() { return session.chain?.line.map((l) => l.fish.id) ?? []; },
    debugReel(on, steer = 0) { controls.debug.set(on, steer); },
    /** 'caught' hauls in now; anything else snaps. */
    debugFinishFight(status = 'caught') { return session.force(status); },
    debugAimFrame(x, y) { const c = hud.buttonCentre(); if (ctx.mode === 'explore') cast.beginAim(c.x, c.y); aim.pointer(x, y); },
    debugReleaseAim() { if (ctx.mode === 'aim') cast.endAim(); },
    debugStartMove(id) { const f = session.fight; if (f && MOVES[id]) { f.state.queued = id; f.state.nextMove = 0; f.state.move = null; } },
  };
  Object.defineProperties(api, Object.getOwnPropertyDescriptors(extra));

  const root = (window.__debug ||= {});
  root.aim = aim;
  root.chain = {
    /** true = leave it out, false = haul in. */
    choose: (leave) => session.choose(Boolean(leave)),
    /** The fish on the line is beaten now: opens the choice. */
    beat: () => session.beat(),
    finishTrick: (r) => session.minigames?.finish(r) ?? false,
    /** The line snaps now. canSave: true/false overrides whether an ad is on offer. */
    snap: (canSave) => { if (canSave !== undefined) session.debug.canSave = canSave; return session.snap(); },
    /** Pretend a rewarded ad is (not) available: true, false, or null for the real answer. */
    forceSave: (v) => { session.debug.canSave = v; },
    state: () => ({ mode: ctx.mode, ...(session.chain?.view ?? { phase: session.teasing ? 'tease' : 'idle', count: 0 }), intro: intro.view, tension: session.tension, stamina: session.fight?.state.stamina ?? null, tell: session.fight?.state.tell ?? null, move: session.fight?.state.moveId ?? null, cue: session.cue }),
    skipIntro: () => intro.skip(),
    /** Reel like a careful player: call every frame or so. */
    autoReel() { const s = session.fight?.state; controls.debug.set(Boolean(s) && session.cue === 'reel' && s.tension < s.zone[1]); return s?.tension ?? null; },
    /** Cast where the game would by itself. */
    cast() { const s = cast.goodSpot(); return s ? cast.castTo(s.x, s.z) : false; },
    fishSystem,
    get fight() { return session.fight; },
  };
  return api;
}
