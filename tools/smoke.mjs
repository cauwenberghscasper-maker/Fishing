#!/usr/bin/env node
// Starts the built game as a phone (tall and wide), a square window and a PC. Exit 1 on: no start, page errors, missing files, outside requests,
// Bridge used in the wrong order, an empty picture, or more than budget.json allows before play. Pictures: artifacts/smoke/*.png (look at them).
// Usage: node tools/smoke.mjs [dist] [name...]
import { mkdirSync, readFileSync } from 'node:fs';
import { serve } from './serve.mjs';
import { launch, openGame, isReady } from './browser.mjs';

const [dist = 'dist', ...only] = process.argv.slice(2), limit = JSON.parse(readFileSync('budget.json', 'utf8')).beforePlayMB;
const VIEWS = { portrait: [390, 844], landscape: [844, 390], square: [600, 600], pc: [1280, 720] };
const out = process.env.OUT ?? 'artifacts/smoke';
mkdirSync(out, { recursive: true });
const server = await serve(dist), browser = await launch();
let failed = false;
for (const [name, [width, height]] of Object.entries(VIEWS).filter(([n]) => !only.length || only.includes(n))) {
  const why = [], pc = name === 'pc', t0 = Date.now();
  const page = await openGame(browser, server.url, { width, height }, pc ? { hasTouch: false, isMobile: false } : {});
  try {
    await page.goto(server.url);
    await isReady(page);
  } catch { why.push('did not start within 90 s'); }
  const mb = (await page.__bytes()) / 1048576, seconds = (Date.now() - t0) / 1000;
  await page.waitForTimeout(1500);
  const calls = await page.evaluate(() => window.__bridgeCalls ?? []), png = await page.screenshot({ path: `${out}/${name}.png` });
  const colours = await page.evaluate(async (b64) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas').getContext('2d'); c.drawImage(img, 0, 0, 64, 64);
    const d = c.getImageData(0, 0, 64, 64).data, seen = new Set();
    for (let i = 0; i < d.length; i += 4) seen.add(`${d[i] >> 4},${d[i + 1] >> 4},${d[i + 2] >> 4}`);
    return seen.size;
  }, png.toString('base64'));
  const scroll = await page.evaluate(() => document.documentElement.scrollHeight > innerHeight + 1 || document.documentElement.scrollWidth > innerWidth + 1);
  if (calls[0] !== 'initialize') why.push('Bridge was not first');
  if (calls.filter((c) => c === 'msg:game_ready').length !== 1) why.push('game_ready was not sent exactly once');
  if (calls.includes('msg:level_started')) why.push('level_started before the player touched anything');
  if (mb > limit) why.push(`${mb.toFixed(2)} MB before play (limit ${limit})`);
  if (page.__errors.length) why.push(`${page.__errors.length} errors: ${page.__errors.slice(0, 3).join(' | ').slice(0, 300)}`);
  if (page.__missing.length) why.push(`missing files: ${page.__missing.slice(0, 5)}`);
  if (page.__outside.size) why.push(`outside requests: ${[...page.__outside]}`);
  if (colours < 12) why.push(`the picture looks empty (${colours} colours)`);
  if (scroll) why.push('the page scrolls');
  if (why.length) failed = true;
  console.log(`${why.length ? 'FAIL' : 'PASS'} ${name}: ${mb.toFixed(2)} MB before play, ${seconds.toFixed(0)} s here${why.length ? '; ' + why.join('; ') : ''}`);
  await page.context().close();
}
await browser.close(); server.close();
process.exit(failed ? 1 : 0);
