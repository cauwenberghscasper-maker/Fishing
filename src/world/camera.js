// Low follow camera that looks north over the sea: the fisher reads as a person, the horizon gives
// depth, and the near water fills the lower half where the thumb casts.
// Framing is defined by how many metres must stay visible, so portrait and landscape both work.
import * as THREE from 'three';

// pitch: degrees below the horizon at the middle of the screen (portrait / landscape).
// width, height: metres visible at the focus. lead: how far below the fisher the camera looks (metres
// towards the camera), which lifts the fisher into the upper half.
const MODES = {
  explore: { pitch: 28.5, width: 7.5, height: 9.2, lead: 2.5, ease: 4.5 },
  aim: { pitch: 44, width: 10, height: 11.5, lead: 0.6, ease: 2.4 },
  wait: { pitch: 38, width: 8.6, height: 10.5, lead: 0.8, ease: 2.2 },
  fight: { pitch: 36, width: 8.8, height: 10.5, lead: 0.6, ease: 2.8 },
  catch: { pitch: 20, width: 5.2, height: 6.4, lead: 0.2, ease: 5.5 },
  build: { pitch: 58, width: 20, height: 22, lead: 0, ease: 2.5 },
};
const FOV_TALL = 58, FOV_WIDE = 46;
// The part of the screen that stays free of buttons (NDC): what must be seen is kept inside it.
const SAFE = { x: 0.78, top: 0.66, bottom: -0.56 };
const DEG = THREE.MathUtils.degToRad;

export function createCameraRig({ fov = FOV_TALL } = {}) {
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.4, 1600);
  const target = new THREE.Vector3();
  const focus = new THREE.Vector3();     // where the camera wants to look (set by game systems)
  const shakeOffset = new THREE.Vector3();
  const desired = new THREE.Vector3();
  let pitch = MODES.explore.pitch;
  let width = MODES.explore.width;
  let height = MODES.explore.height;
  let mode = 'explore';
  let shake = 0;
  const timedShakes = []; // { amp, dur, t }
  let aspect = 1;
  let snapNext = true;
  let zoom = 1;          // extra framing scale from frame() (long casts)
  let zoomGoal = 1;
  let framed = false;    // frame() placed the focus itself: no extra lead
  let lift = 0;          // extra pitch when something tall stands in front of the fisher
  let liftGoal = 0;
  // Directed shot (the catch, the monster): { position, look, fov, ease, until } wins over the modes.
  let shot = null;
  let shotMix = 0;
  const shotPos = new THREE.Vector3(), shotLook = new THREE.Vector3();
  let shotFov = fov;
  let calm = () => false;   // calm mode: hardly any shaking

  const baseFov = () => THREE.MathUtils.lerp(FOV_TALL, FOV_WIDE, THREE.MathUtils.smoothstep(aspect, 0.6, 1.4));

  function distanceFor(w, h) {
    const vt = Math.tan(DEG(baseFov() / 2));
    const ht = vt * aspect;
    return Math.max(w / (2 * ht), h / (2 * vt));
  }

  // Where a point lands on the screen for a camera at `pitchDeg` and `dist` that looks at (fx, fz).
  const eye = { x: 0, y: 0 };
  function screenPoint(px, py, pz, fx, fz, pitchDeg, dist) {
    const c = Math.cos(DEG(pitchDeg)), s = Math.sin(DEG(pitchDeg));
    const dx = px - fx, dy = py, dz = pz - fz;
    const depth = dist - (dy * s + dz * c);       // along the view axis
    const up = dy * c - dz * s;
    const vt = Math.tan(DEG(baseFov() / 2));
    eye.x = depth > 0.1 ? dx / (depth * vt * aspect) : 9;
    eye.y = depth > 0.1 ? up / (depth * vt) : -9;
    return eye;
  }
  const inside = (p) => Math.abs(p.x) < SAFE.x && p.y < SAFE.top && p.y > SAFE.bottom;

  return {
    camera,
    target,
    get mode() { return mode; },
    setMode(next) { if (MODES[next]) mode = next; },
    setAspect(a) { aspect = a; camera.aspect = a; camera.fov = baseFov(); camera.updateProjectionMatrix(); },
    // Point of interest on the ground: player, or player↔lure, or player↔fish.
    setFocus(x, y, z) { focus.set(x, y, z); zoomGoal = 1; framed = false; },
    /**
     * Keep both the player (a) and the lure or fish (b) in view: zoom out as far as needed, up to
     * `maxSpan` metres; past that, follow b and let the player slip off screen behind it. The far
     * point is what matters (the fish, the minigame rings), so it always stays inside the frame.
     */
    frame(ax, az, bx, bz, { bias = 0.55, maxSpan = 34 } = {}) {
      const m = MODES[mode];
      const base = distanceFor(m.width, m.height);
      const cap = Math.max(1, maxSpan / Math.max(m.width, m.height));
      const dx = bx - ax, dz = bz - az;
      framed = true;
      const tryAt = (k, z) => {
        const fx = ax + dx * k, fz = az + dz * k + m.lead * z;
        const d = base * z;
        return inside(screenPoint(ax, 1.9, az, fx, fz, m.pitch, d)) && inside(screenPoint(ax, 0, az, fx, fz, m.pitch, d))
          && inside(screenPoint(bx, 0.6, bz, fx, fz, m.pitch, d));
      };
      for (let z = 1; z <= cap + 1e-3; z *= 1.07) {
        for (const k of [bias, 0.5, 0.35, 0.7, 0.2, 0.85]) {
          if (!tryAt(k, z)) continue;
          zoomGoal = z;
          focus.set(ax + dx * k, 0, az + dz * k + m.lead * z);
          return;
        }
      }
      // Too far to show both: b sits a little off centre, towards the fisher.
      zoomGoal = cap;
      const len = Math.hypot(dx, dz) || 1;
      focus.set(bx - (dx / len) * 3, 0, bz - (dz / len) * 3 + m.lead);
    },
    /** Something tall stands between the camera and the fisher: look from higher up (degrees). */
    setLift(deg) { liftGoal = deg; },
    get basePitch() { return MODES[mode].pitch; },
    get distance() { return distanceFor(width, height); },
    snap() { snapNext = true; },
    shake(amount) { shake = Math.min(1.2, shake + amount); },
    // Additive shake that decays over `seconds` (state.render.shake for effects).
    shakeFor(amp, seconds = 0.4) { timedShakes.push({ amp: Math.max(0, Number(amp) || 0), dur: Math.max(0.05, Number(seconds) || 0.4), t: 0 }); },
    /**
     * A directed shot: the camera glides to `position`, looking at `look`, whatever the game modes ask.
     * Pass null to give the camera back. `cut` jumps there at once.
     */
    direct(next, { cut = false } = {}) {
      shot = next;
      if (next && (cut || shotMix <= 0.001)) {
        // Start the glide from where the camera is now.
        shotPos.copy(cut ? next.position : camera.position);
        shotLook.copy(cut ? next.look : target);
        shotFov = cut ? next.fov ?? baseFov() : camera.fov;
        shotMix = 1;
      }
    },
    setCalm(fn) { calm = fn; },
    get directed() { return Boolean(shot); },
    update(realDt) {
      const m = MODES[mode];
      const k = snapNext ? 1 : 1 - Math.exp(-m.ease * realDt);
      desired.set(focus.x, focus.y, focus.z + (framed ? 0 : m.lead));
      target.lerp(desired, k);
      const ka = snapNext ? 1 : 1 - Math.exp(-2.2 * realDt);
      lift += (liftGoal - lift) * (snapNext ? 1 : 1 - Math.exp(-3 * realDt));
      pitch += (m.pitch - pitch) * ka;
      zoom += (zoomGoal - zoom) * (snapNext ? 1 : 1 - Math.exp(-1.8 * realDt));
      width += (m.width * zoom - width) * ka;
      height += (m.height * zoom - height) * ka;
      snapNext = false;

      const dist = distanceFor(width, height);
      const pr = DEG(Math.min(75, pitch + lift));
      shake = Math.max(0, shake - realDt * 2.5);
      let timed = 0;
      for (let i = timedShakes.length - 1; i >= 0; i--) {
        const ts = timedShakes[i];
        ts.t += realDt;
        if (ts.t >= ts.dur) { timedShakes.splice(i, 1); continue; }
        timed += ts.amp * (1 - ts.t / ts.dur);
      }
      const s = (shake * shake * 0.2 + Math.min(1.5, timed) * 0.26) * (calm() ? 0.15 : 1);
      shakeOffset.set((Math.random() - 0.5) * s, (Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
      camera.position.set(target.x, target.y + Math.sin(pr) * dist, target.z + Math.cos(pr) * dist);
      let look = target;
      let wantFov = baseFov();
      if (shot || shotMix > 0.001) {
        const kd = 1 - Math.exp(-(shot?.ease ?? 4) * realDt);
        if (shot) {
          shotPos.lerp(shot.position, kd);
          shotLook.lerp(shot.look, kd);
          shotFov += ((shot.fov ?? wantFov) - shotFov) * kd;
          shotMix = 1;
        } else {
          shotMix = Math.max(0, shotMix - realDt * 1.6);
        }
        const e = shotMix * shotMix * (3 - 2 * shotMix);
        camera.position.lerp(shotPos, e);
        look = desired.copy(target).lerp(shotLook, e);
        wantFov += (shotFov - wantFov) * e;
      }
      camera.position.add(shakeOffset);
      if (camera.position.y < 0.7) camera.position.y = 0.7;
      if (Math.abs(camera.fov - wantFov) > 0.01) { camera.fov = wantFov; camera.updateProjectionMatrix(); }
      camera.lookAt(look.x + shakeOffset.x * 0.5, look.y, look.z + shakeOffset.z * 0.5);
      camera.updateMatrixWorld();
    },
  };
}
