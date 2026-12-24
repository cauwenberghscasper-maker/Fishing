#!/usr/bin/env node
// The Wavedash package the way Wavedash runs it: in a frame from another address, hidden until Wavedash.init().
// Checks: it shows itself and starts, asks nothing outside, keeps the save over a reload, shows no ad buttons. Usage: node tools/wavedash-test.mjs
import { createServer } from 'node:http';
import { serve } from './serve.mjs';
import { launch, openGame, isReady } from './browser.mjs';

const game = await serve('release/wavedash'), browser = await launch(), url = game.url.replace('127.0.0.1', 'localhost');
const host = createServer((q, r) => r.setHeader('content-type', 'text/html').end(`<iframe id=f src="${url}" style="display:none;width:390px;height:600px;border:0"></iframe><script>onmessage=(e)=>{if(e.data==='wd-init')f.style.display='block'}</script>`));
await new Promise((r) => host.listen(0, '127.0.0.1', r));
const page = await openGame(browser, url, { width: 400, height: 620 }, { init: `window.Wavedash = { init() { parent.postMessage('wd-init', '*'); return true; }, updateLoadProgressZeroToOne() {} };` });
const here = `http://127.0.0.1:${host.address().port}`, why = [];
await page.route(`${here}/**`, (r) => r.continue());
const inside = async () => { for (let i = 0; i < 100; i++) { const f = page.frames().find((x) => x.url().startsWith(url)); if (f) { await f.waitForFunction(() => window.__gameReady === true, null, { timeout: 90000, polling: 300 }); return f; } await page.waitForTimeout(200); } throw new Error('no frame'); };
try {
  await page.goto(here, { waitUntil: 'commit' });
  let f = await inside();
  if (await page.evaluate(() => document.getElementById('f').style.display) !== 'block') why.push('stays hidden: Wavedash.init was not called');
  if (await f.evaluate(() => window.bridge.advertisement.isRewardedSupported)) why.push('ad buttons would show');
  await f.evaluate(async () => { window.__game.state.profile.coins = 4242; window.__game.events.emit('chain:haul', {}); });
  await page.waitForTimeout(5500); await page.reload(); f = await inside();
  if (await f.evaluate(() => window.__game.state.profile.coins) < 4242) why.push('the save is lost after a reload');
} catch (e) { why.push(String(e.message).split('\n')[0]); }
page.__outside.delete(new URL(here).host);
if (page.__outside.size) why.push(`outside requests: ${[...page.__outside]}`);
if (page.__errors.length) why.push(page.__errors.slice(0, 2).join(' | '));
console.log(`${why.length ? 'FAIL' : 'PASS'} wavedash package${why.length ? ': ' + why.join('; ') : ' starts in its frame, saves, asks nothing outside'}`);
await browser.close(); host.close(); game.close();
process.exit(why.length ? 1 : 0);
