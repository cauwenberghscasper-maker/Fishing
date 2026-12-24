// When the profile is written. Sites want few writes, players want none lost: a haul or a purchase within a second,
// slow changes (crew income) every 20 s, everything at once when the page is hidden.
import { writeSave } from '../portal/index.js';

const SOON = 200, SLOW = 20000;   // ms; storage.js waits a second more and keeps writes 4 s apart
let state = null, timer = 0, due = Infinity;

export function saveProfile(now = false) {
  clearTimeout(timer);
  due = Infinity;
  if (!state?.profile) return;
  writeSave(JSON.stringify(state.profile), { now: now === true });
}

export function scheduleSave(delay = SOON) {
  const at = Date.now() + delay;
  if (at >= due) return;
  clearTimeout(timer);
  due = at;
  timer = setTimeout(saveProfile, delay, false);
}

export function stopAutosave() { clearTimeout(timer); due = Infinity; state = null; }

export function startAutosave(s, events) {
  state = s;
  if (!events) return;
  events.on('profile:changed', ({ keys } = {}) => scheduleSave(keys?.includes('settings') ? SOON : SLOW));
  for (const e of ['chain:haul', 'gear:changed', 'island:changed', 'catch:kept', 'catch:sold']) events.on(e, () => scheduleSave());
  events.on('fish:caught', ({ chain } = {}) => { if (!chain) scheduleSave(); });
  events.on('coins:changed', ({ delta } = {}) => { if (delta < 0) scheduleSave(); });
  const flush = () => {
    if (!state?.profile) return;
    state.profile.lastSeen = Date.now();
    saveProfile(true);
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  addEventListener('pagehide', flush);
}
