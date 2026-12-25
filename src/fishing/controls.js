// One thumb. Press on the water: the ring is there, slide it, let go to throw. The stick at the
// bottom right walks (howto.js), so does dragging on land. Hold anywhere in a
// fight: reel, lean sideways to steer. The choice has its own two buttons (fightHud.js).
// PC: the mouse does the same. Space casts and reels, A/D or the arrows steer, E leaves it out,
// Space or Enter hauls in.
export function createControls(ctx, { cast, session }) {
  const { state, input, player, island, hud, hudRoot, aim } = ctx;
  const btn = hud.main;
  const gameEl = document.getElementById('game');
  let pointer = null;     // { id, x0, y0, canvas } the pointer that owns the main action
  let swipe = null;
  let walkOn = null;      // a thumb on the stick while the line comes in: walks as soon as it is in
  let keySteer = 0, thumbSteer = 0, keyReel = false, thumbReel = false;
  let touchId = 0, origin = null, point = null;                      // where this touch began, and where it is now
  const thumb = { x: 0, y: 0, held: false, set: false };              // the ring is drawn here (hudFrame.js)
  const out = { downs: [], reeling: false, steer: 0, bowTap: false, pressEdge: false, tap: false, taps: [], swipes: [], gestures: [] };

  const placing = () => state.world.mode === 'build';
  function press(x, y) {
    if (ctx.mode === 'explore') { if (!placing()) cast.beginAim(x, y); }
    else if (ctx.mode === 'wait') cast.press();
    else if (ctx.mode === 'fight') { edge(); hud.setMainPressed(true); }
  }
  function edge() { out.pressEdge = true; out.tap = true; if (session.bowWindow) out.bowTap = true; }
  function move(x, y) {
    if (ctx.mode === 'aim') { aim.pointer(x, y); if (aim.direct) aim.point(player.groundPointFromScreen?.(x, y - Math.min(44, aim.moved * 0.8))); }   // the ring comes out from under the finger
    else if (ctx.mode === 'fight' && pointer) thumbSteer = Math.max(-1, Math.min(1, (x - pointer.x0) / 70));
  }
  function release(cancelled) {
    thumbReel = false; thumbSteer = 0;
    hud.setMainPressed(false);
    if (ctx.mode === 'aim') { if (cancelled) cast.cancelAim(); else cast.endAim(); } else if (ctx.mode === 'wait') cast.release(cancelled);
  }

  // --- the main button
  btn.addEventListener('pointerdown', (e) => {
    if (ctx.modal || pointer) return;
    e.preventDefault();
    pointer = { id: e.pointerId, x0: e.clientX, y0: e.clientY };
    try { btn.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
    if (ctx.mode === 'fight') thumbReel = true;
    press(e.clientX, e.clientY);
  });
  btn.addEventListener('pointermove', (e) => { if (pointer && e.pointerId === pointer.id) move(e.clientX, e.clientY); });
  const up = (e) => {
    if (!pointer || e.pointerId !== pointer.id) return;
    pointer = null;
    release(e.type === 'pointercancel');
  };
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());

  // --- the game itself
  const rel = (e) => { const r = hudRoot.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  gameEl?.addEventListener('pointerdown', (e) => {
    if (ctx.modal || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (ctx.mode === 'explore' && !pointer && !placing()) {
      // The stick walks, the water throws, and dragging on land walks too.
      const s = ctx.howto.grabAt(e.clientX, e.clientY);
      if (s) { input.grab(e.pointerId, s.x, s.y, e.clientX, e.clientY); return; }
      if (input.joystick.active) return;   // walking with the other thumb: a stray touch does not throw
      const g = player.groundPointFromScreen?.(e.clientX, e.clientY), wet = !g || (island.waterDepthAt(g.x, g.z) >= 0.12 && !island.deckAt(g.x, g.z));
      if (wet) {
        input.steal?.(e.pointerId);
        pointer = { id: e.pointerId, x0: e.clientX, y0: e.clientY, canvas: true };
        if (wet && g) cast.beginAim(e.clientX, e.clientY, g); else press(e.clientX, e.clientY);
      }
      return;
    }
    if (ctx.mode === 'catch') { ctx.skipShow(); return; }
    if (ctx.mode === 'wait') {
      // The stick: line in and walk on. Anywhere else: a tap hooks or twitches, holding takes the line back.
      const s = ctx.howto.grabAt(e.clientX, e.clientY);
      if (s) { walkOn = { id: e.pointerId, s, x: e.clientX, y: e.clientY }; cast.retrieve(); return; }
      if (!pointer) { pointer = { id: e.pointerId, x0: e.clientX, y0: e.clientY, canvas: true }; cast.press(); }
      return;
    }
    if (ctx.mode !== 'fight') return;
    const p = rel(e);
    swipe = { id: e.pointerId, x: p.x, y: p.y, x0: p.x, y0: p.y };
    origin = { ...p, id: ++touchId }; point = p; out.downs.push(p);
    Object.assign(thumb, p, { set: true });
    if (!pointer) { pointer = { id: e.pointerId, x0: e.clientX, y0: e.clientY, canvas: true }; thumbReel = true; press(e.clientX, e.clientY); } else edge();
  });
  window.addEventListener('pointermove', (e) => {
    if (walkOn?.id === e.pointerId) { walkOn.x = e.clientX; walkOn.y = e.clientY; }
    if (pointer?.canvas && e.pointerId === pointer.id) { input.steal?.(e.pointerId); move(e.clientX, e.clientY); }
    if (!swipe || e.pointerId !== swipe.id || ctx.mode !== 'fight') return;
    const p = rel(e);
    point = p;
    if (Math.hypot(p.x - swipe.x, p.y - swipe.y) > 8) { out.swipes.push({ x0: swipe.x, y0: swipe.y, x1: p.x, y1: p.y }); swipe.x = p.x; swipe.y = p.y; }
  });
  const end = (e) => {
    if (walkOn?.id === e.pointerId) walkOn = null;
    if (swipe && e.pointerId === swipe.id) {
      const p = rel(e), dx = p.x - swipe.x0, dy = p.y - swipe.y0, d = Math.hypot(dx, dy);
      if (ctx.mode === 'fight') { if (d < 14) out.taps.push(p); else if (d >= 40) out.gestures.push({ dx, dy }); }
      swipe = origin = point = null;
    }
    if (pointer?.canvas && e.pointerId === pointer.id) { input.steal?.(e.pointerId); up(e); }
  };
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);

  // Tap on the water: cast there. (On land the player walks: world/player.js.)
  input.onTap?.(({ x, y }) => {
    if (ctx.mode !== 'explore' || ctx.modal || state.world.mode !== 'explore') return;
    const p = player.groundPointFromScreen?.(x, y);
    if (p && island.waterDepthAt(p.x, p.z) >= 0.4 && !island.deckAt(p.x, p.z)) cast.castTo(p.x, p.z);
  });

  // --- keyboard
  input.onKey((code, down) => {
    if (ctx.modal && down) return;
    const left = code === 'KeyA' || code === 'ArrowLeft', right = code === 'KeyD' || code === 'ArrowRight';
    if (left || right) { const d = left ? -1 : 1; keySteer = down ? d : keySteer === d ? 0 : keySteer; }
    if (code === 'KeyE' && down) { session.choose(true); return; }
    if (code === 'Enter' && down) { session.choose(false); return; }
    if (code !== 'Space') return;
    keyReel = down;
    if (!down) { if (!pointer) release(false); return; }
    if (session.choose(false)) return;
    if (ctx.mode === 'catch') { ctx.skipShow(); return; }
    if (placing()) return;
    if (ctx.mode === 'explore') { const s = cast.goodSpot(); if (s) cast.castTo(s.x, s.z); } else press(0, 0);
  });

  return {
    /** What the player does this frame (one-shot flags are cleared). */
    read() {
      if (walkOn && ctx.mode === 'explore') { input.grab(walkOn.id, walkOn.s.x, walkOn.s.y, walkOn.x, walkOn.y); walkOn = null; }
      const now = { ...out, reeling: thumbReel || keyReel || debug.reel, steer: keySteer || thumbSteer || debug.steer, origin, point, downs: out.downs.splice(0), taps: out.taps.splice(0), swipes: out.swipes.splice(0), gestures: out.gestures.splice(0) };
      out.bowTap = out.pressEdge = out.tap = false;
      return now;
    },
    /** A menu opened: let go of everything. */
    drop() { pointer = null; swipe = origin = point = null; thumbReel = keyReel = false; thumbSteer = keySteer = 0; hud.setMainPressed(false); },
    /** A new fight starts with the thumb where it is: a held press keeps reeling. */
    adopt() { if (pointer) { thumbReel = true; } },
    /** A mini-game begins: what the finger did before does not count. */
    fresh() { out.downs.length = out.swipes.length = 0; if (point) { origin = { ...point, id: ++touchId }; if (pointer) pointer.x0 = point.x; } },
    /** Where the thumb is, or was: the middle of the lower half before the first touch. */
    get thumb() {
      thumb.held = thumbReel || keyReel || debug.reel;
      const W = hudRoot.clientWidth, H = hudRoot.clientHeight, m = 74;
      if (!thumb.set) return { x: W / 2, y: H * 0.72, held: thumb.held };
      return { x: Math.max(m, Math.min(W - m, thumb.x)), y: Math.max(130, Math.min(H - m, thumb.y)), held: thumb.held };
    },
    get steer() { return keySteer || thumbSteer || debug.steer; },
    debug: { set(on, steer = 0) { debug.reel = Boolean(on); debug.steer = steer; } },
  };
}
const debug = { reel: false, steer: 0 };
