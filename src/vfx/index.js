// Effects, drawn into the world's scene (state.render): mutation looks on fish, the strike, the rarity
// show with the chain picture, the fisher's aura, warnings for a fish's superpower.
// Safety: every flash goes through flash() here. It is coloured, never white, soft in the middle of the
// screen, and at most two a second; calm mode (settings or the system's reduced motion) turns it off.
import * as THREE from 'three';
import { loadVfxData, vfxTexture, variantLooks, lookFor } from './assets.js';
import { createParticles } from './particles.js';
import { screen, lightPool, decal } from './fx.js';
import { createLook } from './looks.js';
import { createCatchFx } from './catch.js';
import { createChainShow } from './chain.js';
import { createStrike } from './strike.js';
import { createTideAura } from './tideAura.js';

const MAX_FLASH = 0.38, FLASH_GAP = 0.5;

export async function startVfx({ state, events }) {
  const R = state.render;
  if (!R) return;
  await loadVfxData();
  const { surface, under, scene, camera } = R;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const calm = () => Boolean(state.settings?.calm ?? state.profile?.settings?.calm ?? reduced?.matches);
  R.cameraRig.setCalm?.(calm);

  const impactTexture = vfxTexture('impacts');
  const surfaceFx = createParticles({ texture: vfxTexture('sprites'), max: 700, renderOrder: 950, name: 'vfx-surface' });
  const impactFx = createParticles({ texture: impactTexture, max: 120, renderOrder: 48, name: 'vfx-impacts' });
  const screenFx = screen();
  surface.add(surfaceFx.mesh, impactFx.mesh, screenFx);
  const lights = lightPool(scene, 0);   // no real lights: one costs every pixel of every material; glow is painted

  // ---- flashes and darkness
  let flash = 0, flashAt = -9, clock = 0, dark = 0, darkAt = null;
  const u = screenFx.material.uniforms;
  function doFlash(color, amount) {
    if (calm() || clock - flashAt < FLASH_GAP) return;
    flashAt = clock;
    const c = u.uFlashColor.value.set(color), hsl = {};
    c.getHSL(hsl);
    c.setHSL(hsl.h, Math.max(0.55, hsl.s), Math.min(0.6, hsl.l));   // colour, not white
    flash = Math.min(MAX_FLASH, amount);
  }
  screenFx.flash = doFlash;

  const looksByFish = new Map();   // fish object -> look
  const fishObjects = new Set();
  const ctx = {
    state, events, R, scene, surface, under, camera, surfaceFx, underFx: surfaceFx, impactFx, impactTexture, screenFx, lights, calm,
    lighting: R.lighting,
    looks: (variant) => (variant ? lookFor(variant) : null),
    data: variantLooks,
    flash: doFlash,
    darkness(amount, at) { dark = amount; darkAt = at; },
    priorityOf: () => 1,
    lookOf: (o) => looksByFish.get(o) || null,
    fishObjects: () => fishObjects,
    shadowAt: R.ghostShadow,
    cue: (cue, variant, p) => { if (cue) events.emit('vfx:cue', { cue, variant, x: p?.x, z: p?.z }); },
  };
  ctx.catchFx = createCatchFx(ctx);
  const chain = createChainShow(ctx);
  const strike = createStrike(ctx);
  const aura = createTideAura(ctx);

  // ---- mutation looks
  function spawn({ object, variant } = {}) {
    if (!object) return;
    fishObjects.add(object);
    const look = lookFor(variant);
    if (!look || look.kind === 'basic' || !object.parent) return;
    looksByFish.set(object, createLook({ object, variant, look, ctx }));
  }
  events.on('fish:spawn', spawn);
  events.on('fish:despawn', ({ object, uid } = {}) => {
    const o = object || [...fishObjects].find((f) => f.userData.uid === uid);
    fishObjects.delete(o);
    looksByFish.get(o)?.dispose();
    looksByFish.delete(o);
  });
  // Fish that were there before the effects loaded.
  under.traverse((o) => { if (o.userData?.fishId && o.userData.uid !== undefined) spawn({ object: o, variant: o.userData.variant }); });

  // ---- a superpower is coming: a painted ring that fills up where it will land
  const warnings = [];
  events.on('power:telegraph', ({ variant, target, duration = 1.2 } = {}) => {
    const look = lookFor(variant);
    if (!target || !look) return;
    const d = decal('dc_ring', { size: 2.4, color: look.power?.ring || look.color || '#ff5a3a', alpha: 1.3, soft: 0, fill: 0, order: 12 });
    d.position.set(target.x, Math.max(0, R.heightAt(target.x, target.z)) + 0.06, target.z);
    surface.add(d);
    warnings.push({ d, t: 0, duration });
  });
  events.on('power:start', ({ variant, target } = {}) => {
    const look = lookFor(variant);
    if (!target || look?.kind !== 'element') return;
    ctx.catchFx.elementBurst(variant, look, new THREE.Vector3(target.x, 0.6, target.z), 1);
    ctx.catchFx.splash(target.x, target.z, 0.9);
  });

  let last = performance.now();
  R.onFrame((dt, time) => {
    const now = performance.now(), realDt = Math.min(0.1, (now - last) / 1000) * (R.testClock ?? 1);
    last = now;
    clock += realDt;
    chain.update(dt, realDt, time);
    strike.update(dt, realDt, time);
    aura.update(dt, realDt, time);
    for (const [o, look] of looksByFish) { if (!o.parent) { look.dispose(); looksByFish.delete(o); fishObjects.delete(o); } else look.update(dt, time); }
    ctx.catchFx.update(dt);
    for (let i = warnings.length - 1; i >= 0; i--) {
      const w = warnings[i];
      w.t += dt;
      w.d.userData.u.uFill.value = Math.min(0.999, w.t / w.duration);
      w.d.userData.u.uTime.value = time;
      if (w.t >= w.duration) { w.d.removeFromParent(); w.d.geometry.dispose(); w.d.material.dispose(); warnings.splice(i, 1); }
    }
    surfaceFx.setBudget(R.particleBudget?.() ?? 1);
    surfaceFx.update(dt);
    impactFx.update(dt);
    lights.update();
    flash = Math.max(0, flash - realDt * 1.6);
    u.uFlash.value = flash;
    u.uDark.value = dark;
    if (dark > 0.01) {
      u.uDarkColor.value.set('#03061c');
      if (darkAt) { const p = new THREE.Vector3(darkAt.x, 1, darkAt.z).project(camera); u.uHole.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, 0.42, 0.25); }
    } else u.uHole.value.z = 0;
    u.uAspect.value = camera.aspect;
    screenFx.visible = flash > 0.003 || dark > 0.01;
  });

  // The other systems and the tests reach the show here.
  R.chainShow = chain;
  R.calm = calm;
  if (window.__fishingWorld) {
    Object.assign(window.__fishingWorld, {
      showChain: (ids, opts) => chain.showChain(ids, opts),
      chainShow: chain,
      setTide: (level, celebrate = true) => aura.set(level, celebrate),
    });
  }
  const tide = state.profile?.tide?.level ?? state.profile?.tide ?? state.economy?.tide?.()?.level ?? 0;
  if (typeof tide === 'number' && tide > 0) aura.set(tide);
}
