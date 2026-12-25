// The first load, explained without a menu: a hand slides over the water ("Slide, let go to throw"), and later
// one drags the walking stick ("Drag to walk"). Each goes for good once the player has done it. Also draws
// the walking stick, bottom right: the water is for throwing, so walking has its own place.
import { h, ico } from '../ui/dom.js';
import './howto.css';

const touch = () => matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;

export function createHowto({ state, events, root }) {
  const knob = h('i.walk__knob', { 'aria-hidden': 'true' }), stick = h('div.walk', { 'aria-hidden': 'true' }, knob);
  const word = h('span.howto__word'), hand = h('div.howto', { hidden: true }, h('span.howto__path'), h('span.howto__hand', ico('hand')), word);
  root.append(stick, hand);
  const done = () => (state.profile.howto ||= {});
  let shown = '', walked = 0;
  events.on('cast:retrieve', () => { done().pull = true; });
  events.on('cast:land', () => { if (shown !== 'walk') done().throw = true; });

  return {
    /** Middle of the stick on the page, or null while it is hidden. */
    grabAt(x, y) {
      if (stick.classList.contains('is-off')) return null;
      const r = stick.getBoundingClientRect(), c = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      return Math.hypot(x - c.x, y - c.y) <= r.width / 2 + 14 ? c : null;
    },
    get wantsThrow() { return !done().throw; },
    /** free: the player can walk and throw now. water: screen point of a good throw. */
    update(dt, { free, waiting, holdK, busyHint, stickOn, joystick, moving, caught, water }) {
      stick.classList.toggle('is-off', !stickOn || !touch());
      stick.classList.toggle('is-held', joystick.active);
      const R = joystick.active && joystick.fixed ? 34 : 0;
      knob.style.transform = `translate(${(joystick.vx * R).toFixed(1)}px, ${(joystick.vy * R).toFixed(1)}px)`;
      if (moving) { walked += dt; if (walked > 0.7) done().walk = true; }
      const next = waiting ? (holdK > 0.15 ? 'pulling' : !done().pull && caught > 1 ? 'pull' : '') : !free || busyHint ? '' : !done().throw ? 'throw' : !done().walk && caught > 0 ? 'walk' : '';
      const at = next === 'throw' ? water : null;
      if (next !== shown) {
        shown = next;
        hand.classList.toggle('is-walk', next === 'walk'); hand.classList.toggle('is-pull', next.startsWith('pull'));
        word.textContent = next === 'pulling' ? 'Reeling in' : next === 'pull' ? 'Hold to reel in' : next === 'throw' ? (touch() ? 'Slide, let go to throw' : 'Click or drag to throw') : next === 'walk' ? (touch() ? 'Drag to walk' : 'W A S D to walk') : '';
      }
      hand.hidden = !next || (next === 'throw' && !at);
      if (hand.hidden) return;
      const W = root.clientWidth, H = root.clientHeight;
      if (waiting) hand.style.transform = `translate(${Math.round(W / 2)}px, ${Math.round(H * 0.74)}px)`;
      else if (next === 'throw') { const x = Math.max(110, Math.min(W - 170, at.x)), y = Math.max(H * 0.4, Math.min(H - 215, at.y)); hand.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`; } else {
        const o = root.getBoundingClientRect(), r = stick.getBoundingClientRect();
        hand.style.transform = touch() ? `translate(${Math.round(r.left - o.left + r.width / 2)}px, ${Math.round(r.top - o.top + r.height / 2)}px)` : `translate(${Math.round(W / 2)}px, ${Math.round(H * 0.8)}px)`;
      }
    },
  };
}
