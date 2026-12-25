// How well you fight: reel with the tension in the sweet band, steer against the fish, bow at its leaps
// and counter its powers. The better, the faster the fish tires. Skill makes the fight shorter; money
// comes from the chain alone (rarity.js). Chains of three and up build a lucky streak (state.world.luck)
// that brings rarer first fish; a snap ends it. Tuning in public/data/mastery.json.

const DEFAULTS = {
  band: [0.4, 0.86],
  gain: { zone: 0.11, steer: 0.07, bow: 0.14, counter: 0.18, strike: 0.1 },
  loss: { redline: 0.3, slack: 0.05 },
  damageBonus: 1.6,
  fatigue: { after: 30, drainPerSecond: 0.025 },
  grades: [
    { id: 'good', at: 0.4, name: 'Good', valueMult: 1.2 },
    { id: 'great', at: 0.7, name: 'Great', valueMult: 1.5, streak: 1 },
    { id: 'perfect', at: 1.0, name: 'Perfect', valueMult: 2.5, streak: 2, upgrade: { chance: 0.45, to: 'next', steps: [1, 2] } },
  ],
  streak: { max: 3, rareWeight: 0.7, perfectCastWeight: 0.4 },
};

export function masteryConfig(state) {
  const d = state.data?.mastery || {};
  return {
    ...DEFAULTS, ...d,
    gain: { ...DEFAULTS.gain, ...d.gain },
    loss: { ...DEFAULTS.loss, ...d.loss },
    fatigue: { ...DEFAULTS.fatigue, ...d.fatigue },
    streak: { ...DEFAULTS.streak, ...d.streak },
    grades: d.grades || DEFAULTS.grades,
  };
}

export function createMastery({ state, fight, hooks }) {
  const cfg = masteryConfig(state);
  let value = 0;
  let grade = null;   // best grade reached (locked in)
  let t = 0;

  function bump(k) { value = Math.min(1, value + k); }

  function update(dt, input) {
    const s = fight.state;
    t += dt;
    if (s.status === 'fighting') {
      const reeling = input.reeling;
      const inBand = (s.zone ? s.inZone : s.tension >= cfg.band[0] && s.tension <= cfg.band[1]);
      if (reeling && inBand) value += cfg.gain.zone * dt + cfg.gain.steer * Math.max(0, s.good) * dt;
      if (s.tension > 0.92) value -= cfg.loss.redline * dt;
      else if (s.tension < 0.1 && !reeling) value -= cfg.loss.slack * dt;
      value = Math.max(0, Math.min(1, value));
      // Long fights get a nudge: past `after` seconds the fish tires on its own.
      if (t > cfg.fatigue.after) s.stamina = Math.max(0, s.stamina - cfg.fatigue.drainPerSecond * dt);
    }
    // Lock in the best grade reached.
    for (const g of cfg.grades) {
      if (value >= g.at - 1e-6 && (!grade || g.at > grade.at)) {
        grade = g;
        hooks.grade(g);
      }
    }
    s.damageMult = 1 + value * cfg.damageBonus;
  }

  return {
    update,
    bow() { bump(cfg.gain.bow); },
    countered() { bump(cfg.gain.counter); },
    strike() { bump(cfg.gain.strike); },
    get value() { return value; },
    get grade() { return grade; },
    /** Debug: fill the gauge. */
    fill(v = 1) { value = Math.max(0, Math.min(1, v)); },
  };
}

/** The lucky streak after a fight: Great/Perfect raise it, a lost fish ends it. Returns the new level. */
export function updateStreak(state, outcome, grade) {
  const cfg = masteryConfig(state);
  const w = state.world;
  const before = w.luck || 0;
  if (outcome !== 'caught') w.luck = 0;
  else if (grade?.streak) w.luck = Math.min(cfg.streak.max, before + grade.streak);
  return { before, after: w.luck || 0 };
}
