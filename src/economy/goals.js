// Reasons to come back, each one glance: today's tide goal, the seven-day streak and the tide chest.
// Pure rules on the profile (counters.js); the UI and the economy API call them. No DOM.
import { getCount, setCount, addCount, dayNumber } from './counters.js';

export const STREAK_DAYS = 7;
export const CHEST_SECONDS = 300;

/** A usual haul of this player (geometric mean, so one jackpot does not spoil it): the size of every gift. */
export function purseScale(profile) {
  return Math.max(30, Math.round(Math.pow(10, getCount(profile, 'usual') / 1000)));
}
export function noteHaul(profile, total) {
  const now = Math.log10(Math.max(1, total)) * 1000, was = getCount(profile, 'usual');
  setCount(profile, 'usual', was ? was * 0.88 + now * 0.12 : now);
}

/** Two clean digits: 1,234 -> 1,200. */
const niceCoins = (n) => { const m = Math.max(5, Math.pow(10, Math.floor(Math.log10(Math.max(1, n))) - 1)); return Math.max(5, Math.round(n / m) * m); };

// ---------------------------------------------------------------- today's goal
// kind 1 chain of N · 2 land N fish · 3 one haul worth N · 4 land N rare fish
export function goalFor(profile, day) {
  const best = getCount(profile, 'best');
  const scale = purseScale(profile);
  const roll = [1, 2, 1, 3, 1, 4][((day * 7) % 6 + 6) % 6];
  if (roll === 1 || best < 2) return { kind: 1, target: Math.min(5, Math.max(3, best || 3)) };
  if (roll === 2) return { kind: 2, target: 12 };
  if (roll === 3) return { kind: 3, target: niceCoins(scale * 5) };
  return { kind: 4, target: 3 };
}

export function goalText({ kind, target }) {
  if (kind === 1) return `Chain of ${target}`;
  if (kind === 2) return `Land ${target} fish`;
  if (kind === 3) return 'One haul worth';
  return `Land ${target} rare fish`;
}

/** The goal as it stands; draws a new one when the day changed (it then stays the same all day). */
export function goalState(profile, now = Date.now()) {
  const day = dayNumber(now);
  if (getCount(profile, 'gday') !== day) {
    const g = goalFor(profile, day);
    setCount(profile, 'gday', day);
    setCount(profile, 'gkind', g.kind);
    setCount(profile, 'gtarget', g.target);
    setCount(profile, 'gprog', 0);
    setCount(profile, 'gdone', 0);
    setCount(profile, 'gpay', niceCoins(purseScale(profile) * 3));
  }
  const kind = getCount(profile, 'gkind');
  const target = getCount(profile, 'gtarget');
  const progress = Math.min(target, getCount(profile, 'gprog'));
  const claimed = getCount(profile, 'gdone') === 1;
  return { kind, target, progress, claimed, ready: !claimed && progress >= target, reward: getCount(profile, 'gpay'), text: goalText({ kind, target }) };
}

const RARE = new Set(['rare', 'epic', 'big', 'legendary', 'monster', 'boss']);

/** Count a haul towards today's goal. Returns true when it completes the goal just now. */
export function goalHaul(profile, haul, fishData = {}, now = Date.now()) {
  const g = goalState(profile, now);
  if (g.claimed || g.ready) return false;
  let next = getCount(profile, 'gprog');
  if (g.kind === 1) next = Math.max(next, haul.count);
  else if (g.kind === 2) next += haul.fish.length;
  else if (g.kind === 3) next = Math.max(next, haul.total);
  else next += haul.fish.filter((f) => RARE.has(fishData[f.fishId]?.tier)).length;
  setCount(profile, 'gprog', Math.min(next, g.target));
  return next >= g.target;
}

export function claimGoal(profile, now = Date.now()) {
  const g = goalState(profile, now);
  if (!g.ready) return null;
  setCount(profile, 'gdone', 1);
  return { coins: g.reward };
}

// ---------------------------------------------------------------- the seven-day streak
const CHEST_ON = { 3: 'wood', 5: 'silver', 7: 'gold' };

/** { day: 1..7 (today's shell), claimed, days: [{ day, coins, chest, state }] } */
export function streakState(profile, now = Date.now()) {
  const today = dayNumber(now);
  const last = getCount(profile, 'sday');
  const run = getCount(profile, 'srun');
  const claimed = last === today;
  // A missed day starts the week again; a clock set back never breaks it.
  const day = claimed ? Math.max(1, run) : last && last < today - 1 ? 1 : (run % STREAK_DAYS) + 1;
  const scale = purseScale(profile);
  const days = Array.from({ length: STREAK_DAYS }, (_, i) => {
    const d = i + 1;
    return { day: d, chest: CHEST_ON[d] ?? null, coins: niceCoins(scale * (1 + d)), state: d < day || (d === day && claimed) ? 'done' : d === day ? 'today' : 'next' };
  });
  return { day, claimed, days };
}

export function claimStreak(profile, now = Date.now()) {
  const s = streakState(profile, now);
  if (s.claimed) return null;
  setCount(profile, 'sday', dayNumber(now));
  setCount(profile, 'srun', s.day);
  const reward = s.days[s.day - 1];
  return { day: s.day, coins: reward.coins, chest: reward.chest };
}

// ---------------------------------------------------------------- the tide chest
/** The first chest of the day is free; after that one every five minutes, for a rewarded ad. */
export function chestState(profile, now = Date.now()) {
  const last = getCount(profile, 'chest');
  const secs = Math.floor(now / 1000);
  const wait = last > secs ? 0 : Math.max(0, last + CHEST_SECONDS - secs);
  const free = !last || dayNumber(last * 1000) !== dayNumber(now);
  return { free, wait: free ? 0 : wait, ready: free || wait === 0, tier: (getCount(profile, 'chests') + 1) % 4 === 0 ? 'silver' : 'wood' };
}

export function openChest(profile, now = Date.now()) {
  const c = chestState(profile, now);
  if (!c.ready) return null;
  setCount(profile, 'chest', Math.floor(now / 1000));
  addCount(profile, 'chests');
  return { tier: c.tier };
}
