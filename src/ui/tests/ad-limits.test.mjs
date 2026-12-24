import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAdLimits } from '../ad-limits.js';

const setup = () => { const c = { t: 0 }; return { c, ads: createAdLimits({ now: () => c.t }) }; };

test('never in the first three minutes, however many hauls', () => {
  const { c, ads } = setup();
  for (let i = 0; i < 20; i++) ads.haul();
  c.t = 179; assert.equal(ads.allowed(), false);
  c.t = 180; assert.equal(ads.allowed(), true);
});
test('never in the first four hauls, however long it takes', () => {
  const { c, ads } = setup();
  c.t = 900; ads.haul(); ads.haul(); ads.haul();
  assert.equal(ads.allowed(), false);
  ads.haul(); assert.equal(ads.allowed(), true);
});
test('at least two minutes apart, and a rewarded ad counts', () => {
  const { c, ads } = setup();
  for (let i = 0; i < 4; i++) ads.haul();
  c.t = 200; ads.shown();
  c.t = 319; assert.equal(ads.allowed(), false);
  c.t = 320; assert.equal(ads.allowed(), true);
});
