// Big numbers for small people: 950, 1.25K, 12.5M, 340B, 1.2T, Qa, Qi... Always cut, never rounded up:
// a number on screen is never more than what is really there.
const SUFFIX = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
const full = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

/** 1234567 -> "1.23M". Whole numbers below 10,000 stay as they are ("9,850"). */
export function format(n) {
  if (!Number.isFinite(n)) return n > 0 ? '∞' : '0';
  const v = Math.floor(Math.abs(n) + 1e-9), sign = n < 0 ? '-' : '';
  if (v < 10000) return sign + full.format(v);
  let e = Math.min(SUFFIX.length - 1, Math.floor(Math.log10(v) / 3));
  if (v >= Math.pow(1000, e + 1) && e < SUFFIX.length - 1) e += 1;   // log10 rounding just under a step
  if (v < Math.pow(1000, e)) e -= 1;
  const m = v / Math.pow(1000, e);
  const digits = m >= 100 ? 0 : m >= 10 ? 1 : 2, step = Math.pow(10, digits);
  return `${sign}${Number((Math.floor(m * step + 1e-9) / step).toFixed(digits)).toLocaleString('en-US')}${SUFFIX[e]}`;
}

/** Every digit, as long as a double holds them exactly: "10,000,000". */
export const formatFull = (n) => (Math.abs(n) < 1e15 ? full.format(Math.floor(n)) : format(n));

/** A multiplier: "×5", "×2.5", "×1,000", "×1.2M". */
export const formatMult = (m) => `×${m < 100 && m % 1 ? Number(m.toFixed(2)) : format(m)}`;

/** "1 in 25,000" */
export const formatOdds = (n) => `1 in ${n < 1e6 ? full.format(Math.round(n)) : format(n)}`;
