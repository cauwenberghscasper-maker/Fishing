import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { format, formatFull, formatMult, formatOdds } from '../format.js';
import { factorsOf, productOf, powerOf, riseTide, tideState, trophyCount } from '../power.js';
import { variantOdds, fishValue } from '../rules.js';
import { setCount, getCount } from '../counters.js';

const load = (f) => JSON.parse(readFileSync(new URL(`../../../public/data/${f}.json`, import.meta.url)));
const data = { fish: load('fish'), items: load('items'), economy: load('economy'), variants: load('variants'), predation: load('predation') };
const player = () => ({ coins: 0, stacks: {}, fishdex: {}, gear: { rod: 'splitcane', hook: 'bent_pin' }, owned: { rods: ['splitcane', 'greenheart'], hooks: ['bent_pin'], tools: ['gaff'], baits: ['breadcrust', 'sandworms'] }, island: { plots: ['sandbar', 'palm_spit'], buildings: { shop: { level: 2 } } } });

test('numbers read K, M, B, T, Qa and are never rounded up', () => {
  const cases = [[0, '0'], [950, '950'], [9850, '9,850'], [9999, '9,999'], [10000, '10K'], [12550, '12.5K'], [999999, '999K'], [1e6, '1M'], [1234567, '1.23M'], [999999999, '999M'], [1e9, '1B'], [2.5e12, '2.5T'], [1e15, '1Qa'], [3.21e18, '3.21Qi']];
  for (const [n, want] of cases) assert.equal(format(n), want, String(n));
  assert.equal(formatFull(10000000), '10,000,000');
  assert.equal(formatMult(2.5), '×2.5'); assert.equal(formatMult(1000), '×1,000');
  assert.equal(formatOdds(25000), '1 in 25,000');
});

test('the example of the brief: x100 chain, x100 storm, x25 colossal, x40 tide = x10,000,000', () => {
  assert.equal(productOf([{ mult: 100 }, { mult: 100 }, { mult: 25 }, { mult: 40 }]), 1e7);
});

test('every mutation on the line multiplies, and sizes, monster and power too', () => {
  const p = player();
  setCount(p, 'tide', 1); setCount(p, 'best', 3);           // tide 1 = x5, one trophy = x1.25
  const fish = [{ fishId: 'glasswing_sardine', variant: 'gilded', size: 'normal' }, { fishId: 'driftback', variant: 'storm', size: 'giant' }, { fishId: 'mossneck', variant: 'basic', size: 'big' }];
  const f = factorsOf(data, p, fish, 5);
  assert.deepEqual(f.map((x) => [x.kind, x.mult]), [['chain', 5], ['monster', 5], ['mutation', 10], ['mutation', 100], ['size', 5], ['size', 2], ['power', data.economy.tides.mults[1] * 1.25]]);
  assert.equal(productOf(f), 5 * 5 * 10 * 100 * 5 * 2 * 6.25);
});

test('odds sum to one, about 1 in 4 is something, luck helps the rare ones most', () => {
  const o = variantOdds(data);
  assert.ok(Math.abs(Object.values(o).reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.ok(1 - o.basic > 0.2 && 1 - o.basic < 0.3);
  const lucky = variantOdds(data, 'driftwood_cove', 4);
  assert.ok(lucky.storm / o.storm > lucky.speckled / o.speckled);
  assert.ok(lucky.basic < o.basic);
});

test('a New Tide takes coins and gear and keeps the rest', () => {
  const p = player();
  p.fishdex.driftback = { count: 1 }; setCount(p, 'luck', 3); setCount(p, 'best', 4);
  assert.equal(riseTide(data, p), null);
  p.coins = tideState(data, p).price;
  const before = powerOf(data, p), trophies = trophyCount(p);
  assert.equal(riseTide(data, p).level, 1);
  assert.equal(p.coins, data.economy.start.coins);
  assert.deepEqual(p.owned.rods, ['splitcane']); assert.deepEqual(p.owned.tools, []);
  assert.equal(getCount(p, 'luck'), 0);
  assert.equal(p.island.plots.length, 2); assert.ok(p.fishdex.driftback); assert.equal(trophyCount(p), trophies);
  assert.ok(powerOf(data, p) > before);
});

test('the plain value is a whole number and grows with the rod', () => {
  const p = player();
  const plain = fishValue(data, p, { fishId: 'driftback', weight: 1.5 });
  p.gear.rod = 'greenheart';
  assert.ok(Number.isInteger(plain));
  assert.ok(fishValue(data, p, { fishId: 'driftback', weight: 1.5 }) >= plain * 3.9);
});
