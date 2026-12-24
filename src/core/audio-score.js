// The sea bed and the music. Exploring: a light tune that rests now and then. Fighting: two takes of the same
// piece run in step, and the wilder one comes forward with every fish on the line.
import { engine } from './audio-engine.js';

const TUNE = { play: 112, rest: 28 };
const loops = {};
let fighting = false;
let level = 1;
let quiet = false;       // a menu is open
let clock = 0;
let lastSign = 0;        // last time the fishing code said the fight is alive

const wanted = () => (fighting ? 0 : clock % (TUNE.play + TUNE.rest) < TUNE.play ? (quiet ? 0.34 : 0.55) : 0);

function mix(sec = 1.2) {
  if (!engine.live) return;
  loops.sea ||= engine.loop('sea', 'sea');
  loops.sea?.fade(quiet ? 0.45 : 0.9, sec);
  loops.explore ||= engine.loop('explore', 'music');
  loops.explore?.fade(wanted(), fighting ? 0.7 : 2.5);
  if (!fighting) {
    if (loops.calm) { loops.calm.stop(1.6); loops.hot?.stop(1.6); loops.calm = loops.hot = null; }
    return;
  }
  if (!loops.calm && engine.buffer('calm') && engine.buffer('hot')) {
    const at = engine.now + 0.06;                  // the same start, so the two takes stay in step
    loops.calm = engine.loop('calm', 'music', at);
    loops.hot = engine.loop('hot', 'music', at);
  }
  const k = Math.min(1, [0, 0.12, 0.45, 0.75, 1, 1][Math.min(5, level)]), loud = 0.42 + 0.06 * Math.min(5, level);
  loops.calm?.fade(Math.cos((k * Math.PI) / 2) * loud, 0.8);
  loops.hot?.fade(Math.sin((k * Math.PI) / 2) * loud, 0.8);
  const speed = 1 + 0.012 * (Math.min(5, level) - 1);
  for (const l of [loops.calm, loops.hot]) l?.src.playbackRate.setTargetAtTime(speed, engine.now, 0.4);
}

engine.onReady(() => mix(3));
setInterval(() => {
  if (!engine.live) return;
  clock += 1;
  if (fighting && clock - lastSign > 25) fighting = false;   // an end that nobody announced
  mix(2.5);
}, 1000);

export const score = {
  fight(count = 1) { fighting = true; level = Math.max(1, count); lastSign = clock; mix(); },
  alive() { lastSign = clock; },
  calm() { if (!fighting) return; fighting = false; clock = 0; mix(1.6); },
  menu(open) { quiet = Boolean(open); mix(0.8); },
  get state() { return { fighting, level, quiet, playing: Object.keys(loops).filter((k) => loops[k]) }; },
};
