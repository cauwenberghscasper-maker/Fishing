// Short buzzes in the hand. Does nothing where a phone cannot do it, and nothing at all when the player turns it off.
// Android: vibrate patterns. iPhone has no vibrate, but its switch control ticks when toggled through its label.
import { events } from './events.js';
import { state } from './state.js';

const PATTERNS = {
  tick: [8], light: [12], good: [25], medium: [20], heavy: [30, 25, 45], success: [14, 55, 14, 55, 32],
  bite: [40, 30, 90], hook: [40], warn: [18, 30, 18], choice: [20, 40, 20], strike: [90, 30, 140],
  monster: [120, 40, 160, 40, 220], snap: [160], save: [30, 30, 60], haul: [30, 40, 60, 40, 100],
  rare: [20, 40, 40], epic: [25, 40, 60], legendary: [30, 40, 60, 40, 110], secret: [40, 60, 60, 60, 80, 60, 160],
};
const IOS = { bite: [0, 90], strike: [0, 80, 160], monster: [0, 90, 180, 270], haul: [0, 95, 190], snap: [0, 70], heavy: [0, 75], success: [0, 95, 190], epic: [0, 90], legendary: [0, 90, 180], secret: [0, 120, 240, 360] };
const nav = typeof navigator === 'undefined' ? {} : navigator;
const ios = /iP(hone|ad|od)/.test(nav.userAgent || '') || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
const vibrate = typeof nav.vibrate === 'function' && !ios ? nav.vibrate.bind(nav) : null;

let on = true;
let last = 0;
let label = null;

function iosTick() {
  if (!label) {
    label = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.setAttribute('switch', '');
    label.append(box);
    label.setAttribute('aria-hidden', 'true');
    label.style.cssText = 'position:fixed;left:-100px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
    document.body.append(label);
  }
  label.click();
}

function buzz(pattern, offsets = [0]) {
  if (!on || document.hidden) return;
  const now = performance.now();
  if (now - last < 45) return;
  last = now;
  try {
    if (vibrate) vibrate(pattern);
    else if (ios) for (const d of offsets) setTimeout(iosTick, d);
  } catch { /* a buzz never breaks the game */ }
}

export const haptics = {
  get supported() { return Boolean(vibrate || ios); },
  get enabled() { return on; },
  setEnabled(v) { on = Boolean(v); if (!on) { try { vibrate?.(0); } catch { /* fine */ } } },
  play(name) { buzz(PATTERNS[name] || PATTERNS.light, IOS[name]); },
  buzz,
};
// Older code calls navigator.vibrate itself: send it through the same switch.
if (vibrate) { try { nav.vibrate = (p) => { if (on) vibrate(p); return on; }; } catch { /* read only here */ } }

const follow = () => haptics.setEnabled((state.profile?.settings?.haptics ?? state.profile?.settings?.vibration) !== false);
events.on('settings:changed', follow);
events.on('game:ready', follow);
events.on('rarity:show', (e) => haptics.play(['light', 'rare', 'epic', 'legendary', 'secret'][e?.level ?? 0]));
