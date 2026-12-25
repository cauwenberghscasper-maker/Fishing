// The save. On a site: only Bridge storage (Playgama 3.2.1). Outside a site: this browser.
// Rule above all others: a save we could not read is never written over.
import { api, isMissing, whenLate, platformId, log } from './bridge.js';

const KEY = 'fishing-v2', TEST_KEY = 'fishing-test-v2'; // the names of the game before it was on sites: old saves still load
const DEBOUNCE = 1000, MIN_GAP = 10000;                  // ms: sites send a game back when it writes too often
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let key = KEY;
let unknown = false;          // true: there may be a save we have not seen
let old = null;               // the text we loaded, kept once next to the first save written over it
let last = null, pending = null, timer = 0, lastWrite = 0, writing = null;

const local = {
  get(k) { try { return window.localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { window.localStorage.setItem(k, v); return true; } catch { return false; } },
  del(k) { try { window.localStorage.removeItem(k); } catch { /* private mode */ } },
};
const text = (v) => (v == null ? null : typeof v === 'string' ? v : JSON.stringify(v)); // some sites hand back the parsed object
async function readBridge(keys) {
  const d = await api().storage.get(keys);
  return keys.map((k, i) => text(Array.isArray(d) ? d[i] : d?.[k]));
}
/** Not a game site but our own page, where players have saves from before Bridge. */
const ownPage = () => platformId() === 'mock' || /\.github\.io$/.test(location.hostname);
const seenAt = (t) => { try { return JSON.parse(t).lastSeen || 1; } catch { return 0; } };

/** -> string | null. Tries three times; then saveUnknown() is true and nothing is overwritten. */
export async function loadSave({ test = false } = {}) {
  key = test ? TEST_KEY : KEY;
  if (isMissing()) { unknown = true; log('loadFailed'); return null; }
  if (!api()) return (old = last = local.get(key));
  for (let i = 0; i < 3; i++) {
    try {
      let [found] = await readBridge([key]);
      // Our own page (GitHub Pages) has saves from before Bridge: the newest one counts.
      if (ownPage()) {
        const before = local.get(key);
        if (before && (!found || seenAt(before) > seenAt(found))) { found = before; log('migrated'); }
      }
      unknown = false;
      return (old = last = found);
    } catch (e) {
      if (i === 2) console.warn('[portal] the save could not be read', e);
      else await wait(400 * (i + 1));
    }
  }
  unknown = true;
  log('loadFailed');
  return null;
}

export const saveUnknown = () => unknown;

/** Debounced, only when something changed, one write at a time. { now: true } on hide and after a purchase. */
export function writeSave(t, { now = false } = {}) {
  if (typeof t !== 'string' || t === last) return Promise.resolve();
  pending = t;
  clearTimeout(timer);
  if (now) return flush();
  timer = setTimeout(flush, Math.max(DEBOUNCE, lastWrite + MIN_GAP - Date.now()));
  return Promise.resolve();
}

async function flush() {
  clearTimeout(timer);
  if (writing) { await writing; return pending === null ? undefined : flush(); }
  if (pending === null) return;
  const t = pending;
  pending = null;
  writing = put(t).catch((e) => { pending ??= t; console.warn('[portal] could not save', e); timer = setTimeout(flush, 15000); });
  await writing;
  writing = null;
}

async function put(t) {
  if (unknown) {
    // Bridge was silent at the start. Look again first: an older save that turns up stays as it is and is back next time.
    if (!api()) { await Promise.race([whenLate(), wait(5000)]); if (!api()) throw new Error('site storage is not there'); }
    const [found] = await readBridge([key]);
    if (found !== null) { lastWrite = Date.now(); log('saveKept'); return; }
    unknown = false;
  }
  lastWrite = Date.now();
  const keys = [key], values = [t];
  if (old && version(old) !== version(t)) { keys.push(`${key}-before`); values.push(old); } // the save format changed: keep the old one too
  if (api()) await api().storage.set(keys, values);
  else if (!keys.map((k, i) => local.set(k, values[i])).every(Boolean)) throw new Error('browser storage is off or full');
  old = null;
  last = t;
  log('save');
}
const version = (t) => { try { return JSON.parse(t).version ?? 0; } catch { return -1; } }; // damaged text: always kept

/** Settings > Erase. Await it before a reload. */
export async function clearSave() {
  clearTimeout(timer);
  pending = null;
  if (writing) await writing;
  last = old = null;
  if (!api() || ownPage()) local.del(key);
  try { await api()?.storage.delete([key]); } catch (e) { console.warn('[portal] could not erase', e); }
  log('erased');
}
