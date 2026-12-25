// What a fight looks like: the painted fish on the water in each other's jaws, the line to the rod, the
// camera, the HUD and its hints. Reads the fight and the chain, changes nothing in them.
import * as THREE from 'three';
import { createLineup } from './lineup.js';

const round2 = (v) => Math.round(v * 100) / 100;

export function createFightView(ctx) {
  const { state, events, cameraRig, player, water, surface, hud, line, lure, tip, feel, sfx } = ctx;
  const lineup = createLineup({ parent: surface, cameraRig, renderOrder: 14 });
  const A = new THREE.Vector3(), B = new THREE.Vector3();
  let throttle = 0, tick = 0, red = false;

  /** The fish on the line: shadows in the water, the painted fish only while it is in the air. */
  function drawLine(chain, fight) {
    const fighting = chain.phase === 'fight', t = performance.now() * 0.02;
    lineup.begin();
    chain.line.forEach(({ fish: f }, i) => {
      f.painted = true;
      const half = f.length * 0.5, sx = Math.sin(f.heading) * half, sz = Math.cos(f.heading) * half;
      const y = water.surfaceY(f.pos.x, f.pos.z) + (f.airY > 0 ? f.airY : 0.02);
      lineup.place(i, A.set(f.pos.x + sx, y, f.pos.z + sz), B.set(f.pos.x - sx, y, f.pos.z - sz), {
        spin: fighting ? Math.sin(t + i * 1.3) * 0.12 * (0.4 + fight.state.tension) : 0,
        opacity: f.airY > 0.02 ? 1 : 0,
      });
    });
  }

  function frame(chain, s, fp) {
    const p = player.position, now = chain.phase, choosing = now === 'choice' || now === 'strike';
    // Close on the fish: only the last metres of line stay in the frame, not the whole island.
    const back = Math.min(1, 4.5 / Math.max(1, s.distance));
    const ax = fp.x + (p.x - fp.x) * back, az = fp.z + (p.z - fp.z) * back;
    const end = chain.line[chain.count - 1].fish, reach = end.length * 0.6;
    const d = Math.hypot(end.pos.x - ax, end.pos.z - az) || 1;
    cameraRig.frame(ax, az, end.pos.x + ((end.pos.x - ax) / d) * reach, end.pos.z + ((end.pos.z - az) / d) * reach,
      { bias: 0.5, margin: choosing && chain.hunter ? 3 + Math.min(5, chain.hunter.length * 0.7) : 3.2 });
  }

  function hints(chain, fight, inp, firstTime, cue) {
    const s = fight.state, H = hud.fight, c = chain.choice;
    H.setCue(cue === 'letgo' ? 'letgo' : cue === 'reel' && !inp.reeling && (firstTime || s.idle > 1.2) ? 'reel' : null, ctx.controls.thumb);
    // One moving hand at a time: hold to reel, then leave it out.
    if (c?.nudge) H.setHand(H.leaveCentre());
    else if (firstTime && chain.phase === 'fight' && chain.count === 1 && !inp.reeling && !ctx.modal) { const b = ctx.controls.thumb; H.setHand({ x: b.x, y: b.y, hold: true }); } else H.setHand(null);
  }

  return {
    lineup,
    update(dt, realDt, inp, { chain, fight, firstTime, cue }) {
      const s = fight.state, now = chain.phase, H = hud.fight;
      const fp = fight.fishPoint(), fish = chain.line[0].fish, mouth = fish.length * 0.5;
      const mx = fish.pos.x + Math.sin(fish.heading) * mouth, mz = fish.pos.z + Math.cos(fish.heading) * mouth;
      lure.pos.set(mx, water.surfaceY(mx, mz) + (fish.airY > 0 ? fish.airY : 0.02), mz);
      drawLine(chain, fight);
      line.setTension(s.tension);
      line.setLength(tip.distanceTo(lure.pos) * (1 + (1 - s.tension) * 0.08));
      player.pose(s.tension > 0.72 ? 'struggle' : 'reel');
      const danger = Math.min(1, s.overload / s.snapTime);
      H.showFight(now === 'fight');
      H.setFight({ tension: s.tension, stamina: s.stamina, danger });
      H.setChain(chain.line.map((l) => l.fish.id), chain.mult());
      const c = chain.choice;
      if (c) H.setChoice({ ...c, nextId: chain.next?.id, monster: chain.next?.tier === 'monster' });
      hints(chain, fight, inp, firstTime, cue);
      frame(chain, s, fp);
      if (now !== 'fight') return;
      const isRed = s.tension > 0.88;
      if (isRed !== red) { red = isRed; events.emit('fight:danger', { on: red }); if (red) feel.buzz('warn'); }
      if (red && inp.reeling) feel.shake(0.06 + danger * 0.2, 0.08);
      throttle -= realDt;
      if (throttle <= 0) {
        throttle = 0.1;
        const payload = { tension: round2(s.tension), stamina: round2(s.stamina) };
        if (fight.boss) payload.hp = round2(fight.boss.hp);
        events.emit('fight:update', payload);
      }
      if (inp.reeling) { tick -= realDt; if (tick <= 0) { sfx('reelTick', s.tension); tick = 0.07; } }
      ctx.refresh();
      void state;
    },
    clear() {
      lineup.clear();
      if (red) { red = false; events.emit('fight:danger', { on: false }); }
      const H = hud.fight;
      H.setChoice(null); H.setHand(null); H.showFight(false); H.setCue(null); H.setChain([], 1);
    },
  };
}
