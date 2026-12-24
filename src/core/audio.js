// Every sound of the game, by name. All recorded files (src/assets/audio, CREDITS.md), no synth.
//   audio.splash(1.6)   play it        audio.setEnabled(bool)   the switch in Settings
//   audio.setPaused(bool)            stop everything for a while (the site's own mute and pause are followed already)
// The chain, coins and building also sound by themselves from the event bus (audio-events.js). The same sound
// asked for twice within a blink plays once, so calling one that an event also plays is fine.
import { engine } from './audio-engine.js';
import { score } from './audio-score.js';
import { wire } from './audio-events.js';

const last = {};
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const pick = (...list) => list[(Math.random() * list.length) | 0];
/** False when this sound already played less than `gap` seconds ago. */
function once(name, gap) {
  if (!engine.live) return false;
  const now = engine.now;
  if (now - (last[name] ?? -9) < gap) return false;
  last[name] = now;
  return true;
}
const play = (name, opt) => engine.play(name, opt);
// A cheerful five note scale on the steel drum: step 0, 1, 2 ... climbs for ever upwards.
const SCALE = [0, 2, 4, 7, 9];
const pitch = (step) => 2 ** ((SCALE[((step % 5) + 5) % 5] + 12 * Math.floor(step / 5)) / 12);
const note = (step, opt = {}) => play('note', { rate: pitch(step), spread: 0, ...opt });

// ------------------------------------------------------------ sounds that go on while something is held
let reel = null;
let reelOff = 0;
function reelTick(tension = 0.3, speed = 0.5) {
  if (!engine.live) return;
  const rate = 0.72 + 0.5 * clamp(speed) + 0.42 * clamp(tension);
  if (!reel) { reel = play('reel', { vol: 0, rate, spread: 0 }); reel?.gain.setTargetAtTime(0.55, engine.now, 0.02); }
  reel?.src.playbackRate.setTargetAtTime(rate, engine.now, 0.05);
  clearTimeout(reelOff);
  reelOff = setTimeout(() => { reel?.stop(0.08); reel = null; }, 170);
}

// The line complains before it breaks: slow and low at 55%, fast, high and loud in the red.
function strain(tension) {
  const k = clamp((tension - 0.55) / 0.42);
  if (k <= 0 || !once('strain', lerp(0.78, 0.17, k))) return;
  play(k > 0.75 ? 'creak3' : pick('creak1', 'creak2', 'creak3'), { vol: lerp(0.35, 1, k), rate: lerp(0.8, 1.45, k), spread: 0.07 });
}

let heartTimer = 0;
function heartbeat(on = true, seconds = 3.2) {
  clearTimeout(heartTimer);
  if (!on) return;
  const start = engine.now;
  const beat = () => {
    const k = clamp((engine.now - start) / seconds);
    if (k >= 1 && seconds < 60) return;
    if (once('heart', 0.25)) play('heart', { vol: lerp(0.65, 1, k), rate: lerp(0.95, 1.12, k), spread: 0.01 });
    heartTimer = setTimeout(beat, lerp(780, 430, k));
  };
  beat();
}

let rumbling = null;
function rumble(seconds = 2, vol = 0.8) {
  if (!engine.live || rumbling) return;
  const v = play('rumble', { vol: 0, spread: 0.02 });
  if (!v) return;
  rumbling = v;
  v.gain.setTargetAtTime(vol, engine.now, 0.25);
  setTimeout(() => { v.stop(0.8); if (rumbling === v) rumbling = null; }, seconds * 1000);
}

// ------------------------------------------------------------ the big moments
// Two calls in the same instant (an event and a direct one) become one bite, the bigger of the two.
let bitePending = null;
function chomp(count = 2, monster = false) {
  const ask = { count: Number(count) || 2, monster: Boolean(monster) };
  if (bitePending) { bitePending.count = Math.max(bitePending.count, ask.count); bitePending.monster ||= ask.monster; return; }
  if (!once('chomp', 0.35)) return;
  bitePending = ask;
  queueMicrotask(() => {
    const n = clamp(bitePending.count, 2, 5), big = bitePending.monster;
    bitePending = null;
    engine.duck(big ? 2.4 : 0.9 + n * 0.15, 0.25);
    const clip = big || n >= 4 ? 'chomp3' : n === 3 ? 'chomp2' : 'chomp1';
    if (!play(clip, { vol: 0.75 + n * 0.05, rate: 1.12 - n * 0.05 })) play('chomp1', { rate: 1.05 - n * 0.06 });
    if (n >= 3) play('splashL', { vol: 0.35 + n * 0.08, delay: 0.09, rate: 1.1 - n * 0.04 });
    if (big) { play('roar', { vol: 0.85, delay: 0.38, fadeIn: 0.05, rate: 0.94 }); rumble(3, 0.9); }
  });
}

/** One factor of the big sum lands. step 0, 1, 2 ... : each one bigger and a note higher. */
function slam(step = 1) {
  if (!once('slam', 0.09)) return;
  const n = clamp(Number(step) || 0, 0, 6);
  engine.duck(0.5 + n * 0.12, 0.45);
  play('slam', { vol: 0.62 + n * 0.06, rate: 1.16 - n * 0.06, spread: 0.02 });
  note(n + 2, { vol: 0.5 + n * 0.05, delay: 0.02 });
  if (n >= 2) note(n + 4, { vol: 0.4, delay: 0.05 });
  if (n >= 3) play('sparkle', { vol: 0.8, delay: 0.05, rate: 0.9 + n * 0.05 });
  if (n >= 4) play('splashM', { vol: 0.5, delay: 0.03, rate: 0.85 });
}

/** The number rolls: call it every tick with how far it is (0 to 1); the pitch climbs with it. */
function count(k = 0) {
  if (once('count', 0.05)) play('tick', { vol: 0.5, rate: lerp(0.85, 1.9, clamp(k)), spread: 0.02 });
}

let clinks = [];
let clinkedAt = -9;
function coin() {
  clinkedAt = engine.now;
  for (const t of clinks) clearTimeout(t);         // the screen counts its own coins, so the automatic ones stop
  clinks = [];
  clink();
}
const clink = (rate = 1, vol = 0.8) => { if (once('coin', 0.045)) play(pick('coin1', 'coin2'), { vol, rate, spread: 0.08 }); };
/** Coins came in and no screen counts them: a few clinks, more for more. */
function coinsUp(n = 5, wait = 0.4) {
  if (!engine.live || engine.now - clinkedAt < 1.5 || clinks.length) return;
  for (let i = 0; i < n; i++) clinks.push(setTimeout(() => { if (i === n - 1) clinks = []; clink(0.92 + 0.05 * i, 0.55); }, (wait + i * 0.075) * 1000));
}
function coinRain(seconds = 1.6) {
  if (!once('rain', 0.4)) return;
  play('coins', { vol: 0.8 });
  const n = Math.round(clamp(seconds, 0.4, 4) * 11);
  for (let i = 0; i < n; i++) play(pick('coin1', 'coin2'), { vol: 0.2 + Math.random() * 0.25, rate: 0.85 + Math.random() * 0.5, delay: (i / n) * seconds + Math.random() * 0.05 });
}

// Rarity show: first the climb (you do not know yet what it is), then the bang.
// The seconds match the picture (vfx/showLevels.js): the bang lands when the fish leaves the water.
const CLIMB = [0.1, 0.35, 0.7, 1.2, 2.6];
let show = null;
function rarityUp(level = 0, seconds) {
  const n = clamp(Math.round(level), 0, 4), sec = seconds ?? CLIMB[n];
  stopShow();
  if (!engine.live) return;
  engine.duck(sec + 0.6 + n * 0.4, 0.22);
  const parts = [], steps = Math.round([0, 3, 5, 8, 12][n] * (sec < CLIMB[n] * 0.7 ? 0.7 : 1));
  if (n) parts.push(play('gust', { vol: 0.3 + n * 0.09, rate: clamp(1.5 / Math.max(sec, 0.5), 0.6, 2), spread: 0.01 }));
  for (let i = 0; i < steps; i++) parts.push(note(i, { vol: 0.28 + 0.3 * (i / steps), delay: sec * (1 - (1 - i / steps) ** 1.7) }));   // faster and faster
  if (n >= 3) { rumble(sec, 0.7); heartbeat(true, sec); }
  show = { level: n, parts, timer: setTimeout(() => rarityBang(n), sec * 1000) };
}
/** A tap skipped the climb: go straight to the bang. */
function raritySkip() { if (show) rarityBang(); }
function stopShow() {
  if (!show) return;
  clearTimeout(show.timer);
  for (const p of show.parts) p?.stop(0.06);
  heartbeat(false);
  show = null;
}
function rarityBang(level = show?.level ?? 0) {
  const n = clamp(Math.round(level), 0, 4);
  stopShow();
  if (!once('bang', 0.3)) return;
  engine.duck(0.8 + n * 0.5, 0.25);
  if (n === 0) { play('plop1', { vol: 0.8, rate: 1.1 }); note(5, { vol: 0.5, delay: 0.03 }); return; }
  play('slam', { vol: 0.55 + n * 0.09, rate: 1.1 - n * 0.09, spread: 0.01 });
  play(n >= 3 ? 'splashL' : 'splashM', { vol: 0.6 + n * 0.05, delay: 0.02 });
  if (n === 1) play('catch', { delay: 0.08, spread: 0 });
  if (n === 2) { play('fanfare1', { delay: 0.1, spread: 0 }); play('sparkle', { delay: 0.12 }); }
  if (n >= 3) { play('fanfare2', { delay: 0.12, spread: 0 }); for (let i = 0; i < n; i++) play('sparkle', { delay: 0.15 + i * 0.3, rate: 1 + i * 0.12, vol: 0.9 }); }
  if (n === 4) { play('roar', { vol: 0.6, delay: 0.1, fadeIn: 0.08, rate: 0.9 }); [0, 2, 4, 5].forEach((s, i) => note(s + 5, { delay: 1.55 + i * 0.11, vol: 0.6 })); coinRain(2.2); }
}

// A small signature for each kind of mutation: [clip, rate, volume] played together, from sounds already loaded.
const MUTATION = {
  gilded: [['coins', 1.1, 0.7], ['sparkle', 1, 0.9]], prismatic: [['sparkle', 0.8, 1], ['sparkle', 1.3, 0.8]], ancient: [['slam', 0.7, 0.6], ['creak2', 0.6, 0.6]],
  tide: [['splashM', 0.9, 0.8]], rust: [['hammer2', 1.3, 0.6], ['creak1', 0.8, 0.7]], bloom: [['open', 1.3, 0.7], ['sparkle', 1.5, 0.6]],
  frost: [['sparkle', 1.7, 1], ['creak3', 1.6, 0.4]], ember: [['gust', 1.8, 0.6], ['stamp', 0.9, 0.6]], storm: [['stamp', 0.6, 0.9], ['splashL', 0.7, 0.5]],
  rune: [['perfect', 0.6, 1], ['sparkle', 0.6, 0.9]], abyss: [['growl', 0.8, 0.8], ['heart', 0.8, 0.8]],
};
function mutation(id) {
  if (!id || id === 'basic' || !once('mutation', 0.12)) return;
  for (const [clip, rate, vol] of MUTATION[id] || [['sparkle', 1.1, 0.7]]) play(clip, { rate, vol, spread: 0.02 });
}

function newTide() {
  if (!once('tide', 2)) return;
  engine.duck(4.5, 0.2);
  play('swell', { rate: 0.7, vol: 0.9 });
  rumble(2.2, 0.6);
  for (let i = 0; i < 12; i++) note(i - 2, { vol: 0.3 + i * 0.03, delay: 0.3 + 1.7 * (1 - (1 - i / 12) ** 1.6) });
  play('splashL', { delay: 2.05, rate: 0.85, vol: 0.9 });
  play('fanfare2', { delay: 2.15, spread: 0 });
  for (let i = 0; i < 4; i++) play('sparkle', { delay: 2.2 + i * 0.32, rate: 0.9 + i * 0.15 });
}

const simple = (name, clip, gap, opt) => (...a) => { if (once(name, gap)) play(typeof clip === 'function' ? clip() : clip, typeof opt === 'function' ? opt(...a) : opt); };

export const audio = {
  // switches: `who` keeps the player's own choice and the site's apart; sound needs a yes from both
  setEnabled(on, who = 'player') { engine.mute(!on, who); },
  setMuted(m) { engine.mute(Boolean(m), 'player'); },
  setPaused(on, who = 'game') { engine.pause(Boolean(on), who); },
  get info() { return { ...engine.info, ...score.state }; },
  // the rod and the water
  cast: simple('cast', () => pick('cast1', 'cast2'), 0.3),
  plop: simple('plop', () => pick('plop1', 'plop2'), 0.15),
  splash(strength = 1) {
    if (!once('splash', 0.08)) return;
    const s = Number(strength) || 1;
    play(s < 0.8 ? 'splashS' : s < 1.6 ? 'splashM' : 'splashL', { vol: clamp(0.5 + s * 0.22, 0.5, 1), rate: clamp(1.15 - s * 0.1, 0.8, 1.1) });
  },
  nibble: simple('nibble', () => pick('nibble1', 'nibble2'), 0.08),
  bite: simple('bite', 'bite', 0.4, { spread: 0.02 }),
  hook: simple('hook', 'hook', 0.25),
  reelTick, strain,
  creak: simple('creak', () => pick('creak1', 'creak2', 'creak3'), 0.05, (step = 2) => ({ vol: 0.35 + 0.1 * step, rate: 0.8 + 0.12 * step })),
  snap() { if (once('snap', 0.5)) { play('snap', { spread: 0.02 }); engine.duck(1.4, 0.2); } },
  lost: simple('lost', 'lost', 0.4, { vol: 0.7, spread: 0 }),
  // the hunters and the haul
  lurk() { if (once('lurk', 0.5)) { play('growl', { vol: 0.8, rate: 0.9 }); rumble(1.6, 0.6); } },
  growl: simple('growl', 'growl', 0.4),
  roar() { if (once('roar', 1)) { engine.duck(2.4, 0.25); play('roar', { vol: 0.9, fadeIn: 0.05 }); } },
  rumble, chomp, heartbeat,
  slam, count, coin, coinsUp, coinRain, rarityUp, rarityBang, mutation, newTide,
  raritySkip,
  catchChime: simple('catch', 'catch', 0.3, { spread: 0 }),
  perfect: simple('perfect', 'perfect', 0.12, { spread: 0.01 }),
  fanfare(big = false) { if (once('fanfare', 0.4)) { engine.duck(1.4, 0.35); play(big ? 'fanfare2' : 'fanfare1', { spread: 0 }); } },
  reveal: simple('reveal', 'swell', 0.4),
  // the island and the screens
  tick: simple('tick', 'tick', 0.03, { vol: 0.6 }),
  button: simple('button', 'button', 0.06, { vol: 0.8 }),
  uiOpen: simple('open', 'open', 0.12),
  pop: simple('pop', 'plop1', 0.05, { vol: 0.55, rate: 1.5 }),
  hint: simple('hint', 'hint', 0.5, { spread: 0 }),
  buy: simple('buy', 'buy', 0.35, { spread: 0.01 }),
  hammer: simple('hammer', () => pick('hammer1', 'hammer2'), 0.06, { vol: 0.65 }),
  built: simple('built', 'built', 0.5, { spread: 0 }),
  stamp: simple('stamp', 'stamp', 0.1),
  chestCreak: simple('chest', 'chest', 0.3),
  chestOpen: simple('chestOpen', 'swell', 0.3, { rate: 1.1 }),
};

wire(audio, score);
(window.__debug ||= {}).audio = audio;
