// THE CHAIN PICTURE and the rarity show. The haul bursts out of the sea in one line, each fish in the jaws
// of the next bigger one, arches over the island and hangs there: the cover of the game. How much
// theatre comes before it is the rarity level (`rarity:show`, 0 to 4, see showLevels.js).
// It starts the moment the fishing goes into its catch, at `rarity:show`, at `chain:haul`, or from
// window.__fishingWorld.showChain(ids); it directs the camera and ends when the reveal has closed.
import * as THREE from 'three';
import { fishArt } from './chainArt.js';
import { createFishSprite, arcPoint } from './fishSprite.js';
import { layoutChain } from './chainLayout.js';
import { createLevelShow, LEVELS } from './showLevels.js';
import { ribbon, decal, rnd } from './fx.js';
import { frameIndex } from './assets.js';

const BURST = 0.95;     // seconds from the first splash to the full line
const WHITE = new THREE.Color(1, 1, 1);
const clamp = THREE.MathUtils.clamp;

export function createChainShow(ctx) {
  const { surface, camera, surfaceFx, impactFx, R, events, state, looks, calm } = ctx;
  let show = null;
  let links = [];         // fish on the line, smallest first, from the fight events
  let nextLevel = null;   // `rarity:show` that came before the picture
  let wasCatch = false;
  const seen = new Set(); // levels already shown in full: shorter from then on
  const p = {}, v = new THREE.Vector3(), head = new THREE.Vector3(), tip = new THREE.Vector3(), tmp = new THREE.Color();

  // The hunter's painting is fetched while its shadow still circles, so the biggest fish is never late.
  events.on('chain:hunter', ({ fishId } = {}) => { if (fishId) fishArt(fishId); });
  events.on('hook:result', ({ fishId } = {}) => { if (fishId) fishArt(fishId); });

  async function start(fish, { hold = Infinity, staged = false, level = null } = {}) {
    stop(true);
    const S0 = nextLevel;
    nextLevel = null;
    const mine = (show = { fish, t: 0, ready: false, hold, staged, sprites: [], fade: 1, leaving: 0, shown: false });
    const arts = await Promise.all(fish.map((f) => fishArt(f.fishId)));
    if (show !== mine) return false;
    if (arts.some((a) => !a)) { show = null; return false; }
    const lay = layoutChain({ fish, arts, aspect: camera.aspect, R, lengthOf: (id) => state.data?.fishBehaviour?.[id]?.length || 0.8 });
    Object.assign(mine, lay, { ready: true, arts, slide: -lay.total * 1.15 });
    mine.group = new THREE.Group();
    mine.group.name = 'chain-picture';
    surface.add(mine.group);
    fish.forEach((f, i) => {
      const s = createFishSprite(arts[i], { order: 60 + i, look: looks(f.variant) });
      s.uniforms.uBase.value.set(lay.base.x, 0, lay.base.z);
      s.uniforms.uClip.value = lay.clip;
      s.group.visible = false;
      mine.group.add(s.group);
      mine.sprites.push(s);
    });
    // The fishing line from the first mouth down to the rod, and foam where the sea was broken.
    mine.line = ribbon('tx_beam', { width: 0.05, color: '#fffdf2', add: 0, segments: 16, order: 80 });
    mine.line.visible = false;
    mine.foam = foamRing();
    mine.group.add(mine.line, mine.foam);
    mine.stage = createLevelShow(ctx, mine);
    setLevel(S0?.level ?? level ?? 0, S0);
    const player = R.player.position;
    R.actor?.faceTowards(player.x - 0.9, player.z + 2);
    if (staged) R.actor?.pose('struggle');
    return true;
  }

  function setLevel(level, info = null) {
    const S = show;
    level = clamp(Math.round(level) || 0, 0, LEVELS.length - 1);
    S.level = level;
    S.pre = LEVELS[level].pre * (seen.has(level) || calm() ? 0.5 : 1);
    S.dark = level >= 4 ? (seen.has(level) ? 0.45 : 0.95) : 0;   // silhouette first
    const top = info?.variant ?? S.fish[S.fish.length - 1]?.variant;
    S.stage.setLevel(level, looks(top), looks(S.fish.map((f) => f.variant).find((x) => looks(x)?.kind === 'element') ?? top));
    R.cameraRig.direct(S.shot, { cut: S.staged && !S.fresh });
  }

  function foamRing() {
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), uv = g.attributes.uv, f = frameIndex('foam_ring', 'impacts');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (f % 4 + uv.getX(i)) / 4, (3 - Math.floor(f / 4) + uv.getY(i)) / 4);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: ctx.impactTexture, transparent: true, depthWrite: false, opacity: 0 }));
    m.renderOrder = 46;
    return m;
  }

  function fan(size, x, front = 1) {
    impactFx.emit({ x: show.base.x + x, y: show.clip + size * 0.36, z: show.base.z + 0.25 * front, vx: x * 0.5, vy: rnd(0.2, 0.9), life: rnd(0.7, 1.1), frame: frameIndex(Math.random() < 0.5 ? 'spray_fan' : 'splash_seq_3', 'impacts'), size, grow: 0.45, add: 0, color: WHITE, alpha: calm() ? 0.2 : 1.1, rot: -x * 0.22 + rnd(-0.12, 0.12), fadeIn: 0.05 });
  }

  function burst() {
    const S = show, big = Math.min(S.high * 0.17, 0.5 + S.L[S.L.length - 1] * 0.5), quiet = calm();   // never a white screen
    R.slowmo?.(S.level >= 2 ? 0.2 : 0.3, 1 + S.level * 0.25);
    R.shake?.(0.3 + 0.07 * S.fish.length + 0.12 * S.level, 0.5);
    R.splash(S.base.x, S.base.z, quiet ? 0.8 : 1.6 + big * 0.5);
    for (const [s, d] of [[2, 0], [1.4, 0.2], [1, 0.45]]) R.addRipple(S.base.x, S.base.z, s, d);
    impactFx.emit({ x: S.base.x, y: S.clip + big * 0.7, z: S.base.z + 0.3, life: 0.9, frame: frameIndex('splash_crown', 'impacts'), size: big * (quiet ? 1.2 : 1.9), grow: 0.35, add: 0, color: WHITE, alpha: quiet ? 0.22 : 1.1, rot: 0, fadeIn: 0.03 });
    for (let i = 0; i < (quiet ? 3 : 6); i++) fan(big * rnd(0.9, 1.6), rnd(-1, 1) * big * 0.8, i % 2 ? 1 : -1);
    for (let i = 0; i < surfaceFx.n(quiet ? 14 : 70); i++) {
      const a = rnd(0.2, 2.9), w = rnd(2, 6.5) * Math.sqrt(big);
      surfaceFx.emit({ x: S.base.x, y: 0.2, z: S.base.z + rnd(-0.3, 0.5), vx: Math.cos(a) * w * 0.45, vy: Math.sin(a) * w, vz: rnd(-0.6, 1.4), gravity: 8, life: rnd(0.8, 1.6), frame: 16, size: rnd(0.05, 0.17), stretch: 0.045, add: 0.15, color: WHITE, alpha: 1.2 });
    }
  }

  // What fishing itself shows of the catch gives way while this picture is up.
  function hideOthers(on) {
    const cards = surface.getObjectByName('chain-haul');
    if (cards) cards.visible = !on;
    const line = surface.getObjectByName('fishing-line');
    if (line) { if (on) line.layers.disable(0); else line.layers.enable(0); }
    for (const o of ctx.fishObjects()) if (o.userData.inAir || !on) o.visible = !on;
  }

  function update(dt, realDt, time) {
    const nowCatch = state.world.mode === 'catch';
    if (nowCatch && !wasCatch && links.length && !show) start(links);
    if (!nowCatch && wasCatch && show && !show.staged) leave();
    wasCatch = nowCatch;
    const S = show;
    if (!S?.ready) return;
    S.t += realDt;
    S.fresh = true;
    const since = S.t - S.pre;              // 0 = the first fish breaks the surface
    if (since > 0 && !S.burst) { S.burst = true; burst(); }
    const bang = since - (S.dark ? BURST * 0.8 + S.dark : BURST * 0.45);   // 0 = everything is revealed
    if (bang > 0 && !S.banged) { S.banged = true; S.stage.bang(); }
    const n = S.sprites.length;
    // Shoot out along the arc, overshoot a little, then hang and sway.
    const b = clamp(since / BURST, 0, 1), e = 1 - Math.pow(1 - b, 3);
    S.slide = -S.total * 1.15 * (1 - e) + Math.sin(b * Math.PI) * 0.35 - (S.leaving ? S.leaving * S.leaving * S.total * 1.4 : 0);
    const L = ctx.lighting, day = 0.95 + 0.34 * L.light;
    S.sprites.forEach((s, i) => {
      const u = s.uniforms, small = i === 0;
      s.group.visible = since > -0.05;
      // Each bite snaps the jaws shut on the tail in front and squashes the biter for a moment.
      const biteAt = since - 0.25 - i * 0.12, snap = clamp(biteAt / 0.22, 0, 1);
      const squash = biteAt > 0 ? Math.exp(-biteAt * 4.5) * Math.sin(biteAt * 17) * 0.2 : 0;
      const pop = S.banged ? Math.exp(-bang * 5) * Math.sin(bang * 16) * 0.13 : 0;
      u.uTime.value = S.t;
      u.uArc.value.set(S.a0, S.k, S.slide, S.t);
      u.uBody.value.set(S.start0[i], S.L[i], S.L[i] * S.arts[i].aspect * (1 + squash + pop), (0.05 + 0.1 * (1 - b)) * (0.6 + S.L[i] * 0.22));
      s.setJaws(small ? 0.25 + 0.12 * Math.sin(S.t * 5) : THREE.MathUtils.lerp(1.3, 0.72 + 0.05 * Math.sin(S.t * 4 + i), snap), small ? 0 : 0.03);
      u.uShine.value = ((S.t * 0.55 + i * 0.23) % 1.9) - 0.4;
      u.uGain.value.copy(L.sunColor).lerp(WHITE, 0.72).multiplyScalar(day * 1.32);
      u.uRim.value.copy(L.glow).multiplyScalar(1.15);
      if (S.dark) { u.uDark.value = S.banged ? Math.max(0, 1 - bang * 5) : 1; u.uRim.value.lerp(S.stage.color, 0.7); }
      u.uLight.value.set(Math.sign(L.sunDir.x) * 0.7, 0.75);
      u.uFade.value = S.fade;
    });
    // Drips off the whole line; the sea keeps boiling where it left the water.
    if (!S.leaving && S.burst) {
      for (let i = 0; i < 3; i++) {
        if (Math.random() > realDt * 22) continue;
        arcPoint(S.a0, S.k, rnd(0, S.total) + S.slide, p);
        if (p.y < 0.4) continue;
        surfaceFx.emit({ x: S.base.x + p.x + rnd(-0.2, 0.2), y: p.y + rnd(-0.4, 0.1), z: S.base.z + 0.05, vy: rnd(-0.4, 0.2), gravity: 6, life: rnd(0.6, 1), frame: 16, size: rnd(0.05, 0.11), stretch: 0.05, add: 0.3, color: WHITE, alpha: 1.1 });
      }
      S.churn = (S.churn ?? 0) - realDt;
      if (S.churn <= 0) { S.churn = 0.16; fan(Math.min(S.high * 0.16, 0.45 + S.L[n - 1] * 0.24) * rnd(0.8, 1.2), rnd(-0.9, 0.9) * (0.4 + S.L[n - 1] * 0.16), Math.random() < 0.6 ? 1 : -1); }
    }
    S.foam.position.set(S.base.x, S.clip + 0.05, S.base.z);
    S.foam.scale.setScalar((1.2 + S.L[n - 1] * 0.75) * (0.7 + 0.5 * e));
    S.foam.material.opacity = clamp(since / 0.4, 0, 1) * S.fade * 0.9;
    // The line: from the nose of the first fish to the rod.
    arcPoint(S.a0, S.k, S.start0[0] + S.L[0] * 0.97 + S.slide, p);
    head.set(S.base.x + p.x, p.y, S.base.z);
    tip.copy(R.rodTip);
    S.line.visible = since > 0 && p.y > 0.3 && S.fade > 0.5;
    if (S.line.visible) S.line.userData.set([head, v.lerpVectors(head, tip, 0.5).setY(Math.min(head.y, tip.y) + Math.abs(head.y - tip.y) * 0.44), tip], camera);
    S.stage.update(realDt, time, { since, bang });
    hideOthers(true);

    if (bang > 0.75 && !S.shown) { S.shown = true; seen.add(S.level); events.emit('chain:shown', { count: n, level: S.level }); }
    if (S.t > S.hold + S.pre) leave();
    if (S.leaving) {
      S.leaving += realDt * 2.2;
      S.fade = Math.max(0, 1.4 - S.leaving * 1.4);
      if (S.fade <= 0) stop();
    }
  }

  function leave() {
    if (!show || show.leaving) return;
    if (!show.ready) { stop(); return; }
    show.leaving = 0.01;
    R.cameraRig.direct(null);
  }

  function stop(quiet = false) {
    if (!show) return;
    const S = show;
    show = null;
    if (S.staged) R.actor?.pose(null);
    if (!S.ready) return;
    for (const s of S.sprites) s.dispose();
    for (const m of [S.line, S.foam]) { m.geometry.dispose(); m.material.dispose(); }
    S.stage.dispose();
    S.group.removeFromParent();
    hideOthers(false);
    if (!quiet) R.cameraRig.direct(null);
  }

  /** A tap jumps straight to the finished picture. */
  function skip() {
    const S = show;
    if (!S?.ready || S.staged || S.shown || S.t < 0.25) return false;
    S.t = Math.max(S.t, S.pre + BURST + (S.dark ? S.dark : 0) + 0.6);
    return true;
  }
  window.addEventListener('pointerdown', skip, { capture: true, passive: true });

  for (const name of ['bite', 'chain:hunter']) events.on(name, ({ fishId } = {}) => { if (fishId) fishArt(fishId); });
  events.on('fight:start', ({ fishId, variant } = {}) => { links = fishId ? [{ fishId, variant }] : []; nextLevel = null; if (fishId) fishArt(fishId); });
  events.on('chain:strike', ({ fishId, variant } = {}) => { if (fishId) { links.push({ fishId, variant }); fishArt(fishId); } });
  events.on('rarity:show', (info = {}) => {
    const last = links[links.length - 1];
    if (last) { if (info.size) last.size = info.size; if (info.variant) last.variant = info.variant; }
    if (!show) { nextLevel = info; if (links.length) start(links); return; }
    if (!show.ready) { nextLevel = info; return; }
    if (show.t < 0.6) show.t = 0;       // still early: play it from the top
    setLevel(info.level ?? 0, info);
  });
  events.on('chain:haul', (haul = {}) => {
    const fish = haul.fish;
    if (!fish?.length) return;
    if (!show) { start(fish, { hold: 4.2, level: haul.show }); return; }
    if (show.ready) fish.forEach((f, i) => show.sprites[i]?.setLook(looks(f.variant)));
  });
  events.on('reveal:closed', leave);

  return {
    start, leave, stop, update, skip,
    get active() { return Boolean(show); },
    get time() { return show?.t ?? 0; },
    /** How long the show takes until everything is revealed, for whoever waits for it. */
    seconds(level = 0) { const l = LEVELS[clamp(level, 0, 4)], k = seen.has(level) || calm() ? 0.5 : 1; return l.pre * k + BURST + (level >= 4 ? (seen.has(level) ? 0.45 : 0.95) : 0) + 0.6; },
    /** Tests and covers: stage the picture and keep it. showChain(null) ends it. */
    showChain(ids, opts = {}) {
      if (!ids?.length) { leave(); return Promise.resolve(false); }
      return start(ids.map((f) => (typeof f === 'string' ? { fishId: f } : f)), { staged: true, hold: opts.hold ?? Infinity, level: opts.level ?? 1 });
    },
  };
}
