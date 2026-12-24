// UI sounds. All sound comes from src/core/audio.js (recorded files, one mute switch); this file only says
// which of its sounds each UI moment uses, first match wins, so a renamed sound is one line here.
import { audio } from '../core/audio.js';

const PICK = {
  tick: ['count', 'tick'],
  coin: ['coin', 'tick'],
  pop: ['pop', 'uiOpen', 'tick'],
  thud: ['slam', 'stamp', 'hammer'],
  slam: ['slam', 'stamp', 'hammer'],
  splash: ['splash', 'plop'],
  chomp: ['chomp', 'bite'],
  creak: ['chestCreak', 'uiOpen', 'creak'],
  swell: ['chestOpen', 'reveal', 'perfect'],
  fanfare: ['fanfare', 'reveal', 'catchChime'],
};

function play(name, arg) {
  const fn = PICK[name].find((k) => typeof audio?.[k] === 'function');
  try { if (fn) audio[fn](arg); } catch { /* a sound never breaks the game */ }
}

export const sfx = Object.fromEntries(Object.keys(PICK).map((name) => [name, (arg) => (name === 'coin' && arg > 0 ? setTimeout(() => play('coin'), arg * 1000) : play(name, arg))]));

/** The Sound switch in Settings. */
export function applySound(on) {
  if (typeof audio.setEnabled === 'function') audio.setEnabled(on);
  else audio.setMuted?.(!on);
}
