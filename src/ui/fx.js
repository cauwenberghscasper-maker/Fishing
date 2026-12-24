// Shared sparkle: coin rain, floating numbers, and the "calm effects" switch that turns all of it down.
// Limits for kids (docs/MAKEOVER.md): no full-screen flashes, nothing blinks more than 3 times a second.
import { h, ico } from './dom.js';
import { getCount, setCount } from '../economy/counters.js';

const reduced = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
let calm = false;
export const isCalm = () => calm;

/** state.settings.calm for everyone, `is-calm` on <html> for the styles. Saved as a counter: 1 = on, 2 = off. */
export function applyCalm(state, events) {
  const saved = getCount(state.profile, 'calm');
  calm = saved ? saved === 1 : !!reduced?.matches;
  state.settings = { ...(state.settings ?? {}), ...state.profile.settings, calm };
  document.documentElement.classList.toggle('is-calm', calm);
  events?.emit('settings:changed', { ...state.settings });
}
export function setCalm(state, events, on) {
  setCount(state.profile, 'calm', on ? 1 : 2);
  events.emit('profile:changed', { keys: ['stacks'] });
  applyCalm(state, events);
}

/** n coins tumble down inside `host`. */
export function coinRain(host, n) {
  if (calm) return;
  for (let i = 0; i < Math.min(60, n); i++) {
    const c = h('i.raincoin', { style: { left: `${Math.random() * 100}%`, '--d': `${0.9 + Math.random() * 0.9}s`, '--w': `${Math.random() * 0.5}s`, '--s': 0.6 + Math.random() * 0.8, '--r': `${Math.random() * 540 - 270}deg` } }, ico('coin'));
    host.append(c);
    setTimeout(() => c.remove(), 2400);
  }
}

/** "+1.2M" rises from a spot and fades. */
export function floatNumber(host, text, x, y) {
  const el = h('span.floatnum.t-num', { style: { left: `${x}px`, top: `${y}px` } }, text);
  host.append(el);
  setTimeout(() => el.remove(), 1200);
}
