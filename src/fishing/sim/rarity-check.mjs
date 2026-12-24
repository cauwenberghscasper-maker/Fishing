// The numbers are honest: the shown odds equal what is really rolled, and the shown maths is exact.
//   node src/fishing/sim/rarity-check.mjs
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { formatNumber, oddsOf, rollSize, showLevel, worth } from '../rarity.js';
import { rollVariantOdds } from '../variants.js';
import { chainConfig, multFor } from '../balance.js';

const root = new URL('../../../public/data/', import.meta.url);
const read = (f) => JSON.parse(readFileSync(new URL(f, root)));
let luck = 1;
const state = { data: { predation: read('predation.json'), fish: read('fish.json'), fishBehaviour: read('fish-behaviour.json'), variants: read('variants.json') }, world: { islandId: 'driftwood_cove' }, economy: { luck: () => luck } };
const N = 400000;

for (luck of [1, 3]) {
  const tests = { sizes: () => { const r = rollSize(state); return [r.size, r.chance]; }, mutations: () => { const r = rollVariantOdds(state, 'driftwood_cove', 'clear', 1, luck); return [r.id, r.chance]; } };
  for (const [name, roll] of Object.entries(tests)) {
    const seen = {}, said = {};
    for (let i = 0; i < N; i++) { const [id, p] = roll(); seen[id] = (seen[id] || 0) + 1; said[id] = p; }
    const out = Object.keys(seen).sort((a, b) => said[b] - said[a]).map((id) => {
      const sd = Math.sqrt(said[id] / N);
      assert.ok(Math.abs(seen[id] / N - said[id]) < 5 * sd + 1e-5, `${id}: said ${said[id]}, rolled ${seen[id] / N}`);
      return `${id} 1 in ${oddsOf([said[id]])}`;
    });
    console.log(`luck ${luck} ${name}: ${out.join(', ')}`);
  }
}

luck = 1;
const cfg = chainConfig(state);
const line = [{ fishId: 'glasswing_sardine', variant: 'basic', size: 'normal', value: 6 }, { fishId: 'signalflag_tuna', variant: 'gilded', size: 'giant', value: 50 }, { fishId: 'keelback_sawfish', variant: 'basic', size: 'big', value: 190 }, { fishId: 'rigging_shark', variant: 'storm', size: 'normal', value: 700 }, { fishId: 'mossneck', variant: 'basic', size: 'colossal', value: 9000 }];
for (let n = 1; n <= 5; n++) {
  const w = worth(state, line.slice(0, n), multFor(cfg, n));
  assert.equal(w.total, Math.round(w.factors.reduce((p, f) => p * f.mult, w.base)));
  console.log(`${n} fish: ${w.base} ${w.factors.map((f) => `x${f.mult} ${f.id}`).join(' ')} = ${formatNumber(state, w.total)}  show ${showLevel(state, line.slice(0, n), w.thrill)}`);
}
console.log('ok');
