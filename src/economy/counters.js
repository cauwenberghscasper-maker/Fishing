// Small whole-number counters (best chain, daily goal, streak, chest timer) that must survive a reload.
// The save file has no field for them and its shape belongs to src/save, so they live in profile.stacks
// under a leading underscore: that map keeps every positive whole number through sanitizeProfile.
// Nothing else reads a key that starts with "_".
export function getCount(profile, key) {
  const n = profile?.stacks?.[`_${key}`];
  return Number.isFinite(n) ? n : 0;
}

export function setCount(profile, key, value) {
  profile.stacks ??= {};
  const n = Math.floor(value);
  if (n > 0) profile.stacks[`_${key}`] = n;
  else delete profile.stacks[`_${key}`];
  return Math.max(0, n);
}

export const addCount = (profile, key, by = 1) => setCount(profile, key, getCount(profile, key) + by);

/** Local calendar day as a whole number (days since 1970 where the player lives). */
export function dayNumber(time = Date.now()) {
  const d = new Date(time);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
}
