// The first session, only for a new player (nothing in the logbook yet): the first cast bites at once
// and cannot fail, the first "leave it out" is nudged and cannot fail, and soon after a monster takes
// the bait, drags the rod down and lets go. That last one costs nothing: it is a promise.
import { chainConfig } from './balance.js';

export function createIntro({ state }) {
  const cfg = chainConfig(state).intro;
  let active = !Object.keys(state.profile?.fishdex || {}).length && !(state.profile?.stats?.caught > 0);
  let casts = 0, chains = 0, t = 0, teased = false, started = false;

  return {
    get active() { return active; },
    get casts() { return casts; },
    get teased() { return teased; },
    /** Show the moving hand: nothing has been cast yet. */
    get wantsCast() { return active && casts === 0; },
    get wantsReel() { return active && chains === 0; },
    /** Real seconds since the first cast. */
    update(realDt) { if (started) t += realDt; },
    cast() { casts += 1; started = true; },
    /** What this cast is: { first } the certain bite, { tease } the monster, or nothing special. */
    lure(deep) {
      if (!active) return {};
      if (casts === 1) return { first: true };
      if (!teased && deep && t >= cfg.tease.after) { teased = true; return { tease: true, fishId: cfg.tease.fish }; }
      return {};
    },
    /** The chain this fight belongs to. */
    chain() {
      const first = active && chains === 0;
      chains += 1;
      if (teased) active = false;
      return first ? { nudge: true, second: true, safeSecond: true, safeFirst: true } : null;
    },
    /** The monster showed itself far out: that is the promise too. */
    passed() { teased = true; active = active && chains === 0; },
    tease: cfg.tease,
    skip() { active = false; },
    get view() { return { active, casts, chains, teased, t: Math.round(t) }; },
  };
}
