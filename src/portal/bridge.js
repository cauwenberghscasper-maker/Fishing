// Playgama Bridge v2: the script is the first tag in <head> (vite.config.js puts it there at build time).
// Without it (dev, GitHub Pages with the script blocked, tests) everything here is a safe no-op.
const INIT_LIMIT = 6000;      // ms: a site that never answers must not keep the player out

const bridge = () => window.bridge;
let ready = false;            // Bridge answered: its API may be used
let late = null;              // promise that resolves when a slow Bridge still turns up
const queue = [];             // messages from before a late start
export const isReady = () => ready;
export const api = () => (ready ? bridge() : null);
/** A Bridge is on the page but has not answered (yet): the player's save may exist, unseen. */
export const isMissing = () => !ready && !!bridge();
export const whenLate = () => late;

/** For tests: every call in order (tools/portal-test.mjs reads it). */
export const log = (e) => { (window.__portalEvents ??= []).push(e); };

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Before anything loads or is drawn. Always resolves, at most INIT_LIMIT ms later. */
export async function initPortal() {
  watchTab();
  if (bridge()) {
    const start = Promise.resolve().then(() => bridge().initialize()).then(onReady).catch((e) => { log('initFailed'); console.warn('[portal] no site connection', e); });
    late = start;
    await Promise.race([start, wait(INIT_LIMIT)]);
  }
  log(`init:${platformId()}`);
}

function onReady() {
  ready = true;
  const b = bridge();
  try {
    const E = b.EVENT_NAME;
    host.audio = b.platform.isAudioEnabled !== false;
    b.platform.on(E.PAUSE_STATE_CHANGED, (p) => { host.paused = !!p; emitState(); });
    b.platform.on(E.AUDIO_STATE_CHANGED, (a) => { host.audio = !!a; emitState(); });
    if (b.advertisement?.interstitialState === 'opened') { // some sites open with an ad
      setAd(true);
      b.advertisement.on(E.INTERSTITIAL_STATE_CHANGED, (s) => { if (s === 'closed' || s === 'failed') setAd(false); });
    }
  } catch (e) { console.warn('[portal] state', e); }
  emitState();
  for (const fn of queue.splice(0)) attempt(fn);
}

function attempt(fn) { try { const r = fn(bridge()); r?.catch?.(() => {}); } catch (e) { console.warn('[portal]', e); } }
/** Run now, or as soon as a slow Bridge is there. */
function call(fn) { if (ready) attempt(fn); else if (bridge()) queue.push(fn); }

export function platformId() { return ready ? String(bridge().platform.id) : 'none'; }
/** 'mobile' | 'tablet' | 'desktop' | 'tv': pick the controls by this, not by width (Playgama 1.5.4). */
export function deviceType() {
  return (ready && bridge().device?.type) || (matchMedia('(pointer: coarse)').matches ? 'mobile' : 'desktop');
}

// ---------------------------------------------------------------- loading and play
/** 0..100 while the game loads. */
export function loadProgress(percent) { call((b) => b.setGameLoadingProgress?.(percent)); }

let sentReady = false;
export function gameReady() {
  if (sentReady) return;
  sentReady = true;
  loadProgress(100);
  message('game_ready');
}

// One endless session: the first start is the level start, every menu or ad after it is a pause.
let playing = false, started = false;
export function gameplayStart() {
  if (playing) return;
  playing = true;
  message(started ? 'level_resumed' : 'level_started');
  started = true;
}
export function gameplayStop() {
  if (!playing) return;
  playing = false;
  message('level_paused');
}
export const isPlaying = () => playing;
function message(m) { log(`msg:${m}`); call((b) => b.platform.sendMessage(m)); }

// ---------------------------------------------------------------- pause and sound
const host = { paused: false, audio: true };
let adOpen = false, hidden = false, last = '';
const listeners = new Set();

const platformState = () => ({ paused: host.paused || hidden || adOpen, audio: host.audio && !hidden && !adOpen });
function emitState() {
  const s = platformState(), key = `${s.paused}/${s.audio}`;
  if (key === last) return;
  last = key;
  log(`state:${s.paused ? 'paused' : 'running'}/${s.audio ? 'sound' : 'silent'}`);
  for (const cb of listeners) tell(cb, s);
}
function tell(cb, s) { try { cb({ ...s }); } catch (e) { console.error('[portal] state listener', e); } }

/** cb({ paused, audio }) now and on every change: the site, a hidden tab and ads are all in it. */
export function onPlatformState(cb) {
  listeners.add(cb);
  tell(cb, platformState());
  return () => listeners.delete(cb);
}
export function setAd(open) { adOpen = open; emitState(); }

function watchTab() {
  const look = () => { hidden = document.hidden; emitState(); };
  document.addEventListener('visibilitychange', look);
  look();
}

// ---------------------------------------------------------------- analytics
/** Game events only: Bridge records messages and ads by itself. Flat data, snake_case names. */
export function track(name, data) {
  if (typeof name !== 'string' || !name) return;
  const flat = Object.fromEntries(Object.entries(data ?? {}).filter(([, v]) => ['string', 'boolean'].includes(typeof v) || Number.isFinite(v)));
  log(`track:${name}`);
  call((b) => b.analytics?.send(name, flat));
}
