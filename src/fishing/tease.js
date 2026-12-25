// The monster that lets go: it takes the bait, drags the rod down and leaves. Costs nothing: no fight,
// no wear, no lost fish. First session (intro.js), or whenever a monster is far beyond the rod.
export function createTease(ctx) {
  const { events, cameraRig, player, water, splashes, fishSystem, hud, line, lure, tip, feel, intro } = ctx;
  let T = null;

  function start(fish, rod = null) {
    fishSystem.take(fish);
    fishSystem.setLure(null);
    fish.fade = 1;
    const p = player.position, dx = lure.pos.x - p.x, dz = lure.pos.z - p.z;
    T = { fish, rod, t: 0, dur: intro.tease.seconds, a: Math.atan2(dx, dz), d: Math.hypot(dx, dz) };
    ctx.setMode('fight');
    ctx.controls.drop();
    feel.hit(0.12, 0.3, 0.7);
    feel.shake(1.1, 1.0);
    feel.buzz('monster');
    splashes.splash(lure.pos.x, lure.pos.z, 3);
    water.addRipple(lure.pos.x, lure.pos.z, 2.4);
    player.pose('struggle');
    events.emit('monster:tease', { uid: fish.uid, fishId: fish.id, seconds: T.dur, object: fish.object });
  }

  function update(dt) {
    const f = T.fish, p = player.position;
    T.t += dt;
    const k = Math.min(1, T.t / T.dur);
    const d = T.d + 5 * k * k, a = T.a + Math.sin(T.t * 1.7) * 0.18;
    lure.pos.set(p.x + Math.sin(a) * d, 0, p.z + Math.cos(a) * d);
    lure.pos.y = water.surfaceY(lure.pos.x, lure.pos.z) - 0.3;
    const h = a + Math.sin(T.t * 1.1) * 0.7;
    f.heading += Math.atan2(Math.sin(h - f.heading), Math.cos(h - f.heading)) * (1 - Math.exp(-4 * dt));
    f.pos.x = lure.pos.x + Math.sin(f.heading) * f.length * 0.1;
    f.pos.z = lure.pos.z + Math.cos(f.heading) * f.length * 0.1;
    f.depthTarget = 0.8;
    f.speed = 3;
    f.swim.set('thrash');
    line.setTension(1);
    line.setLength(tip.distanceTo(lure.pos));
    if (Math.random() < dt * 5) { splashes.splash(lure.pos.x, lure.pos.z, 1 + k); water.addRipple(lure.pos.x, lure.pos.z, 1.2); feel.shake(0.25 + k * 0.4, 0.3); }
    cameraRig.frame(p.x, p.z, lure.pos.x, lure.pos.z, { bias: 0.65, margin: 6 });
    if (k < 1) return;
    const rod = T.rod;
    T = null;
    fishSystem.finish(f, 'escaped');
    events.emit('monster:tease-end', { fishId: f.id });
    if (rod) events.emit('rod:needed', rod); else hud.toast('Too big. For now.', 2);
    feel.buzz('hook');
    ctx.home();
  }

  return { start, update, get active() { return Boolean(T); }, get fish() { return T?.fish ?? null; } };
}
