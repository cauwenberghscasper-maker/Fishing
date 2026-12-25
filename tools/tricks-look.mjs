// Pictures of every mini-game in the running game:  flock /tmp/browser.lock timeout 280 node tools/tricks-look.mjs [--size=390x844] [--dist=dist-test] [--only=pop,cut]
import { start, ready, until, arg, shot } from './firstplay-kit.mjs';
const LIST = [['glasswing_sardine', 0], ['seaglass_puffer', 1], ['driftback', 0], ['compass_flounder', 0], ['shellback_blenny', 0], ['kelp_wraith', 0], ['knotted_needlefish', 0], ['sailcloth_ray', 0], ['signalflag_tuna', 0], ['inkwell_cuttlefin', 0], ['lampfin_gurnard', 0], ['rigging_shark', 0], ['bellows_grouper', 0], ['hullback_sunfish', 0], ['ring', 0]];
const [width, height] = String(arg('size', '390x844')).split('x').map(Number), OUT = String(arg('out', 'artifacts/tricks'));
const g = await start(), page = await g.page({ width, height, query: '?maxdt=0.1' });
await ready(page);
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
await page.evaluate(() => { window.__game.state.profile.stats.caught = 50; window.__debug.chain.skipIntro(); window.__debug.chain.cast(); });
for (let i = 0; i < 200 && !(await page.evaluate(() => { const w = window.__game.world; if (w.mode === 'wait') w.hook(); return window.__game.state.world.mode === 'fight'; })); i++) await page.waitForTimeout(120);
for (const [fish, i] of LIST) {
  if (fish === 'ring') { await page.evaluate(() => { const w = window.__game.world; w.trick('driftback', 0); }); await page.evaluate(() => window.__debug.chain.finishTrick?.('perfect')); await until(page, () => false, 1.2); await page.mouse.move(width * 0.4, height * 0.7); await page.mouse.down(); await until(page, () => false, 1.1); } else { await page.evaluate(([f, n]) => window.__game.world.trick(f, n), [fish, i]); await until(page, () => false, fish === 'glasswing_sardine' || fish === 'seaglass_puffer' ? 1.35 : 1); }
  await shot(page, `${OUT}/${width}-${fish}.png`);
}
await page.mouse.up();
console.log(errors.length ? `FAIL ${errors[0]}` : `PASS ${LIST.length} pictures in ${OUT}`);
process.exit(errors.length ? 1 : 0);
