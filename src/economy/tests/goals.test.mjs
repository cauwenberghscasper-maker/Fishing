import { test } from 'node:test';
import assert from 'node:assert/strict';
import { goalState, goalHaul, claimGoal, streakState, claimStreak, chestState, openChest, CHEST_SECONDS } from '../goals.js';
import { getCount, setCount } from '../counters.js';
import { readFileSync } from 'node:fs';
import { createHauls } from '../haul.js';

const DAY = 864e5;
const noon = Date.UTC(2026, 11, 24, 12);
const player = () => ({ stacks: {}, stats: { earned: 500, caught: 0, sold: 0 }, owned: { tools: [] }, island: { buildings: {} } });
const haul = (count, total = 10) => ({ count, total, fish: Array.from({ length: count }, () => ({ fishId: 'a' })) });

test('a chain goal needs one chain that long, pays once', () => {
  const p = player();
  goalState(p, noon);
  setCount(p, 'gkind', 1); setCount(p, 'gtarget', 3);
  assert.equal(goalHaul(p, haul(2), {}, noon), false);
  assert.equal(claimGoal(p, noon), null);
  assert.equal(goalHaul(p, haul(3), {}, noon), true);
  assert.ok(claimGoal(p, noon).coins > 0);
  assert.equal(claimGoal(p, noon), null);
  assert.equal(goalHaul(p, haul(5), {}, noon), false);
});

test('a new day brings a new, unclaimed goal', () => {
  const p = player();
  goalState(p, noon); setCount(p, 'gprog', 99); claimGoal(p, noon);
  const next = goalState(p, noon + DAY);
  assert.equal(next.claimed, false);
  assert.equal(next.progress, 0);
});

test('the streak runs seven days, then starts over; a missed day restarts it', () => {
  const p = player();
  const chests = [];
  for (let d = 0; d < 7; d++) { const r = claimStreak(p, noon + d * DAY); assert.equal(r.day, d + 1); chests.push(r.chest); assert.equal(claimStreak(p, noon + d * DAY), null); }
  assert.deepEqual(chests, [null, null, 'wood', null, 'silver', null, 'gold']);
  assert.equal(streakState(p, noon + 7 * DAY).day, 1);
  claimStreak(p, noon + 7 * DAY); claimStreak(p, noon + 8 * DAY);
  assert.equal(streakState(p, noon + 11 * DAY).day, 1);
});

test('the first chest of a day is free, the next waits five minutes', () => {
  const p = player();
  assert.equal(chestState(p, noon).free, true);
  assert.ok(openChest(p, noon));
  assert.equal(openChest(p, noon + 1000), null);
  assert.equal(chestState(p, noon + CHEST_SECONDS * 1000 + 1000).ready, true);
  assert.equal(chestState(p, noon + CHEST_SECONDS * 1000 + 1000).free, false);
  assert.equal(chestState(p, noon + DAY).free, true);
});

test('counters survive the save clean-up (positive whole numbers in stacks)', () => {
  const p = player(); setCount(p, 'best', 4); setCount(p, 'gprog', 0);
  const kept = Object.fromEntries(Object.entries(p.stacks).filter(([, n]) => Number.isFinite(n) && n > 0).map(([k, n]) => [k, Math.floor(n)]));
  assert.equal(getCount({ stacks: kept }, 'best'), 4);
});

test('a chain is recorded fish by fish and paid once with the multiplier', () => {
  const load = (f) => JSON.parse(readFileSync(new URL(`../../../public/data/${f}.json`, import.meta.url)));
  const on = {}; const out = [];
  const events = { on: (n, f) => { (on[n] ??= []).push(f); }, emit: (n, x) => { out.push([n, x]); (on[n] ?? []).forEach((f) => f(x)); } };
  const p = { ...player(), catchSeq: 0, fishdex: {}, market: { saturation: {} } };
  const state = { data: { fish: load('fish'), economy: load('economy'), items: load('items'), variants: load('variants') }, profile: p, world: {}, test: false };
  let coins = 0;
  createHauls({ state, events, addCoins: (n) => { coins += n; }, record: () => ({ isNew: true }), changed: () => {} });
  events.emit('fish:caught', { fishId: 'glasswing_sardine', weight: 0.2, chain: { index: 0, count: 2, mult: 2 } });
  events.emit('fish:caught', { fishId: 'signalflag_tuna', weight: 6, chain: { index: 1, count: 2, mult: 2 } });
  assert.equal(coins, 0);
  events.emit('chain:haul', { count: 2, mult: 2, total: 90, fish: [{ fishId: 'glasswing_sardine', value: 8 }, { fishId: 'signalflag_tuna', value: 37 }] });
  assert.equal(coins, 90);
  const landed = out.filter(([n]) => n === 'haul:landed');
  assert.equal(landed.length, 1);
  assert.equal(landed[0][1].fish[0].isNew, true);
  assert.equal(landed[0][1].chainRecord, true);
  assert.equal(landed[0][1].total, landed[0][1].base * landed[0][1].factors.reduce((a, f) => a * f.mult, 1));
  events.emit('fish:caught', { fishId: 'driftback', weight: 1, source: 'chest' });
  assert.equal(out.filter(([n]) => n === 'haul:landed').length, 2);
});
