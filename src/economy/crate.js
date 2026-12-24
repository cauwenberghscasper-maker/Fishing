// The mystery crate: in-game coins in, a surprise out. Never real money, never an ad, and the odds on the screen
// are exactly this table. Over many crates a player gets a little less coins back than they put in (about 0.92 of
// the price), plus the charms and the mutated fish.
export const CRATE = [
  { key: 'small', pct: 47, coins: 0.35 },
  { key: 'good', pct: 24, coins: 1.5 },
  { key: 'charm', pct: 15 },
  { key: 'gem', pct: 10, coins: 1 },
  { key: 'big', pct: 3.5, coins: 5 },
  { key: 'jackpot', pct: 0.5, coins: 25 },
];
export const cratePrice = (scale) => { const n = Math.max(200, scale * 6), step = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1); return Math.round(n / step) * step; };
export function drawCrate(rnd = Math.random) {
  let r = rnd() * 100;
  for (const c of CRATE) if ((r -= c.pct) < 0) return c;
  return CRATE[0];
}
