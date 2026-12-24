// Web Audio plumbing for src/core/audio.js: loading, unlocking, one mute, one pause, playing a clip.
// The recorded files are packed in two sprites (src/assets/audio/make-audio.py). The small one loads first
// and is decoded without touching the main thread; everything else waits until the player is playing.
import coreUrl from '../assets/audio/core.mp3';
import moreUrl from '../assets/audio/more.mp3';
import seaUrl from '../assets/audio/sea.mp3';
import exploreUrl from '../assets/audio/explore.mp3';
import calmUrl from '../assets/audio/fight-low.mp3';
import hotUrl from '../assets/audio/fight-high.mp3';
import index from '../assets/audio/sprites.json';

const buffers = {};
const clips = {};
for (const pack of ['core', 'more']) for (const [name, [at, dur, loop]] of Object.entries(index[pack])) clips[name] = { pack, at, dur, loop: Boolean(loop) };

let ctx = null;
let master = null;
const bus = {};
const mutedBy = new Set();
const pausedBy = new Set();
const readyHooks = [];
let voices = 0;
let shift = 0;          // what this browser's mp3 decoder adds in front (some trim it, some do not)

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function load(key, url, rate) {
  for (let i = 0; i < 3; i++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(res.status);
      const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      const data = await res.arrayBuffer();
      buffers[key] = await new Promise((ok, no) => { const p = new Off(1, 1, rate).decodeAudioData(data, ok, no); p?.catch?.(no); });
      return true;
    } catch { await wait(1500 * (i + 1)); }
  }
  return false;                                    // no sound is better than a stopped game
}

// The first clip starts with a sharp click at a known place: where it really is tells the decoder's delay.
function calibrate() {
  const d = buffers.core.getChannelData(0), sr = buffers.core.sampleRate, want = index.core.tick[0], end = Math.floor((want + 0.1) * sr);
  let top = 0;
  for (let i = 0; i < end; i++) top = Math.max(top, Math.abs(d[i]));
  let at = 0;
  while (at < end && Math.abs(d[at]) < top * 0.15) at++;
  shift = Math.min(0.09, Math.max(0, at / sr - want));
}

const coreReady = load('core', coreUrl, 44100).then((ok) => { if (ok) calibrate(); return ok; });

let restStarted = false;
async function loadRest() {
  if (restStarted) return;
  restStarted = true;
  await coreReady;
  await wait(900);
  for (const [key, url, rate] of [['more', moreUrl, 44100], ['sea', seaUrl, 32000], ['explore', exploreUrl, 32000], ['calm', calmUrl, 32000], ['hot', hotUrl, 32000]]) {
    if (await load(key, url, rate)) for (const fn of readyHooks) fn(key);
    await wait(250);
  }
}

function open() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try { ctx = new AC({ latencyHint: 'interactive' }); } catch { return null; }
  const limit = ctx.createDynamicsCompressor();    // many sounds at once never clip and never jump out
  limit.threshold.value = -8; limit.knee.value = 8; limit.ratio.value = 12; limit.attack.value = 0.002; limit.release.value = 0.18;
  master = ctx.createGain();
  master.gain.value = mutedBy.size ? 0 : 0.8;
  master.connect(limit).connect(ctx.destination);
  for (const [name, vol] of [['sfx', 1], ['music', 1], ['sea', 1]]) { bus[name] = ctx.createGain(); bus[name].gain.value = vol; bus[name].connect(master); }
  return ctx;
}

function settle() {
  if (!ctx) return;
  if (pausedBy.size) { if (ctx.state === 'running') ctx.suspend().catch(() => {}); return; }
  if (ctx.state !== 'running') ctx.resume().then(() => { if (pausedBy.size) settle(); }).catch(() => {});
  loadRest();
}
// Any of these can be the touch the browser accepts; iPhone also stops the sound after a call, so they stay on.
for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) {
  window.addEventListener(type, () => { if (!ctx || ctx.state !== 'running') { if (open()) settle(); } }, { passive: true, capture: true });
}
const hidden = () => engine.pause(document.hidden, 'tab');
document.addEventListener('visibilitychange', hidden);

export const engine = {
  index, bus, clips,
  get ctx() { return ctx; },
  get now() { return ctx ? ctx.currentTime : 0; },
  get live() { return Boolean(ctx && ctx.state === 'running' && !mutedBy.size); },
  get info() { return { state: ctx?.state ?? 'none', muted: [...mutedBy], paused: [...pausedBy], loaded: Object.keys(buffers), voices, shift }; },
  buffer: (key) => buffers[key],
  onReady(fn) { readyHooks.push(fn); for (const k of Object.keys(buffers)) if (k !== 'core') fn(k); },
  mute(on, who) {
    if (on) mutedBy.add(who); else mutedBy.delete(who);
    if (master) { master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(mutedBy.size ? 0 : 0.8, ctx.currentTime, 0.03); }
  },
  pause(on, who) { if (on) pausedBy.add(who); else pausedBy.delete(who); settle(); },
  /** Lower the music and the sea for a moment, so a big sound has room. */
  duck(seconds = 1.2, to = 0.3) {
    if (!ctx) return;
    for (const b of [bus.music, bus.sea]) {
      const g = b.gain, t = ctx.currentTime;
      g.cancelScheduledValues(t); g.setTargetAtTime(to, t, 0.05); g.setTargetAtTime(1, t + seconds, 0.45);
    }
  },
  /** Play a clip. spread = random pitch, so nothing sounds copied. Returns { stop, src, gain } or null. */
  play(name, { vol = 1, rate = 1, delay = 0, spread = 0.05, fadeIn = 0, to = 'sfx' } = {}) {
    const c = clips[name], buf = c && buffers[c.pack];
    if (!buf || !engine.live || (voices >= 28 && !c.loop)) return null;
    const src = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime + Math.max(0, delay);
    src.buffer = buf;
    src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * spread);
    if (fadeIn) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + fadeIn); } else g.gain.setValueAtTime(vol, t);
    src.connect(g).connect(bus[to]);
    const at = c.at + shift;
    if (c.loop) { src.loop = true; src.loopStart = at; src.loopEnd = at + c.dur; src.start(t, at + Math.random() * c.dur * 0.8); } else src.start(t, at, c.dur);
    voices++;
    src.onended = () => { voices--; g.disconnect(); };
    return {
      src, gain: g.gain,
      stop(fade = 0.05) { const n = ctx.currentTime; g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0, n, fade / 3); try { src.stop(n + fade * 2); } catch { /* already over */ } },
    };
  },
  /** A long loop (sea, music): starts silent. */
  loop(key, to, when = 0) {
    const buf = buffers[key];
    if (!buf || !ctx) return null;
    const [at, dur] = index.loops[key], src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buf; src.loop = true; src.loopStart = at; src.loopEnd = at + dur;
    g.gain.value = 0;
    src.connect(g).connect(bus[to]);
    src.start(when || ctx.currentTime, at);
    return { src, gain: g.gain, fade(v, sec) { g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(v, ctx.currentTime, sec / 3); }, stop(sec = 1) { this.fade(0, sec); src.stop(ctx.currentTime + sec * 2); } };
  },
};
hidden();
