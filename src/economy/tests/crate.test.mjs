import test from 'node:test';
import assert from 'node:assert/strict';
import { CRATE, cratePrice, drawCrate } from '../crate.js';
test('the odds add up to 100 and the draw follows them', () => {
  assert.equal(CRATE.reduce((a, c) => a + c.pct, 0), 100);
  const n = 400000, seen = {}; let back = 0;
  for (let i = 0; i < n; i++) { const c = drawCrate(); seen[c.key] = (seen[c.key] || 0) + 1; back += c.coins || 0; }
  for (const c of CRATE) assert.ok(Math.abs(seen[c.key] / n * 100 - c.pct) < 0.4, c.key);
  assert.ok(back / n > 0.75 && back / n < 0.98, `pays back ${back / n}`);
});
test('a round price', () => { assert.equal(cratePrice(1), 200); assert.equal(cratePrice(1234), 7400); });
