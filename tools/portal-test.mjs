#!/usr/bin/env node
// The built game against a pretend site: save over a reload, old saves, unreadable saves, hidden tab, ads, retry screen.
// Usage: node tools/portal-test.mjs [dist] [dist-test]   (the second one is a test build with test ads, optional)
import { existsSync, mkdirSync } from 'node:fs';
import { serve } from './serve.mjs';
import { launch, openGame, isReady } from './browser.mjs';

const [dist = 'dist', distTest = 'dist-test'] = process.argv.slice(2), out = process.env.OUT ?? 'artifacts/portal';
mkdirSync(out, { recursive: true });
const browser = await launch(), server = await serve(dist);
let failed = false;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${what}`); if (!ok) failed = true; };
const coins = (p) => p.evaluate(() => window.__game.state.profile.coins);
const hide = (p, on) => p.evaluate((h) => { Object.defineProperty(document, 'hidden', { value: h, configurable: true }); Object.defineProperty(document, 'visibilityState', { value: h ? 'hidden' : 'visible', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, on);
const events = (p) => p.evaluate(() => window.__portalEvents ?? []);
const OLD = { version: 3, coins: 4321, lastSeen: 1, stats: { caught: 9 } };
async function game(opts, fn, url = server.url) {
  const page = await openGame(browser, url, { width: 390, height: 700 }, opts);
  try { await fn(page); } catch (e) { check(false, `${String(e.message).split('\n')[0]} ${page.__errors.slice(0, 2)}`); }
  await page.context().close();
}

await game({}, async (p) => {
  await p.goto(server.url); await isReady(p);
  const calls = await p.evaluate(() => window.__bridgeCalls);
  check(calls[0] === 'initialize' && calls.indexOf('get') < calls.indexOf('msg:game_ready') && calls.includes('progress:100'), `order: ${calls.filter((c) => !c.startsWith('track')).slice(0, 9).join(' > ')}`);
  await p.evaluate(() => { window.__game.state.profile.coins = 777; window.__game.events.emit('chain:haul', { count: 1, mult: 1, total: 0, fish: [] }); });
  await p.waitForTimeout(11500);
  check(JSON.parse(await p.evaluate(() => localStorage.getItem('mock:fishing-v2'))).coins >= 777, 'a haul is saved through Bridge within 12 s');
  const own = await p.evaluate(() => Object.keys(localStorage).filter((k) => !k.startsWith('mock:')));
  check(!own.length, `nothing written around Bridge${own.length ? ': ' + own : ''}`);
  await p.evaluate(() => { window.__game.state.profile.coins = 888; });
  await hide(p, true);
  check((await events(p)).at(-1) !== undefined && (await events(p)).includes('state:paused/silent'), 'a hidden tab pauses and silences the game');
  await hide(p, false);
  await p.reload(); await isReady(p);
  check(await coins(p) >= 888, 'progress is back after a reload');
  check(!p.__errors.length, `no errors${p.__errors.length ? ': ' + p.__errors.slice(0, 2) : ''}`);
});
await game({}, async (p) => {
  await p.goto(server.url); await isReady(p);
  await p.evaluate(() => { const E = window.__game.events; E.emit('ui:modal', { open: false }); window.dispatchEvent(new Event('pointerdown')); });
  await p.waitForTimeout(100);
  await p.evaluate(async () => { const E = window.__game.events; for (let i = 0; i < 5; i++) { E.emit('chain:haul', { count: 2, mult: 2, total: 1, fish: [] }); E.emit('reveal:closed'); await new Promise((r) => setTimeout(r, 900)); } E.emit('ui:modal', { open: true }); });
  const c = await p.evaluate(() => window.__bridgeCalls), ev = await events(p), breaks = c.filter((x) => x.startsWith('break:')).length;
  check(breaks === 1 && c.includes('track:chain_haul'), `five hauls: one break ad, after the fifth (${breaks})`);
  check(c.filter((x) => x.startsWith('msg:')).join() === 'msg:game_ready,msg:level_started,msg:level_paused,msg:level_resumed,msg:level_paused' && ev.includes('state:paused/silent') && ev.at(-1) !== 'state:paused/silent', 'play stops and is silent for the ad and the menu, then goes on');
});
await game({ mock: { id: 'mock' }, init: `if (!localStorage.getItem('fishing-v2')) localStorage.setItem('fishing-v2', '${JSON.stringify(OLD)}')` }, async (p) => {
  await p.goto(server.url); await isReady(p);
  check(await coins(p) >= 4321 && await p.evaluate(() => window.__game.state.profile.version) >= 5, 'an old save (version 3, before Bridge) loads and is brought up to date');
});
await game({ mock: { readFails: true }, init: `localStorage.setItem('mock:fishing-v2', '${JSON.stringify({ ...OLD, version: 5 })}')` }, async (p) => {
  await p.goto(server.url); await isReady(p);
  await p.evaluate(() => { window.__game.events.emit('gear:changed', window.__game.state.gear); }); await p.waitForTimeout(3000);
  check(JSON.parse(await p.evaluate(() => localStorage.getItem('mock:fishing-v2'))).coins === 4321, 'a save that cannot be read is not written over');
});
await game({ bridge: false }, async (p) => {
  await p.goto(server.url); await isReady(p);
  await p.evaluate(() => { window.__game.state.profile.coins = 55555; }); await hide(p, true); await hide(p, false); await p.reload(); await isReady(p);
  check(await coins(p) >= 55555, 'Bridge script blocked: the game starts and saves in this browser');
});
await game({}, async (p) => {
  await p.route('**/data/economy.json', (r) => r.abort());
  await p.goto(server.url); await p.waitForSelector('#boot-error button', { timeout: 60000 });
  await p.screenshot({ path: `${out}/retry.png` });
  await p.unroute('**/data/economy.json'); await p.click('#boot-error button'); await isReady(p);
  check(true, 'a loading error shows "Try again", and that works');
});
const noFakes = async (url, want, label) => game({ bridge: false }, async (p) => {
  await p.goto(`${url}?fakeads=1`); await isReady(p);
  const r = await p.evaluate(async () => ((window.__portalAds ? { can: window.__portalAds.canReward('double_haul'), got: await window.__portalAds.rewarded('double_haul') } : null)));
  check(want ? r?.can && r?.got : r === null || !r.can, label);
}, url);
await noFakes(server.url, false, 'site build: no test ads');
if (existsSync(distTest)) { const t = await serve(distTest); await noFakes(t.url, true, 'test build: ?fakeads=1 gives the reward after a test ad'); t.close(); }
await browser.close(); server.close();
process.exit(failed ? 1 : 0);
