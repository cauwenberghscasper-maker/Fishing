#!/usr/bin/env node
// The three store covers, shot in the running game: the chain over the island, with the title on top.
//   npm run build:test && flock /tmp/browser.lock node tools/covers.mjs [square|portrait|landscape] [--title="Bait Chain"]
import { mkdirSync } from 'node:fs';
import { serve } from './serve.mjs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const only = process.argv[2]?.startsWith('--') ? null : process.argv[2], title = process.argv.find((a) => a.startsWith('--title='))?.slice(8) ?? '';
const FISH = (process.argv.find((a) => a.startsWith('--fish='))?.slice(7) ?? 'chartline_mackerel,reefbeak_parrotfish,signalflag_tuna,rigging_shark,anchorjaw_leviathan').split(',');
const LEVEL = Number(process.argv.find((a) => a.startsWith('--level='))?.slice(8) ?? 0);
mkdirSync('artifacts/covers', { recursive: true });
const s = await serve('dist-test'), b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const [name, w, h, size] of [['square', 800, 800, 150], ['portrait', 1080, 1920, 250], ['landscape', 1920, 1080, 230]]) {
  if (only && only !== name) continue;
  const p = await (await b.newContext({ viewport: { width: w / 2, height: h / 2 }, deviceScaleFactor: 2 })).newPage(); p.on('pageerror', (e) => console.log('ERR', String(e).slice(0, 200)));
  await p.goto(`${s.url}?quality=high&maxdt=0.25`); await p.waitForFunction(() => window.__game?.world && window.__fishingWorld, null, { timeout: 60000 }); await p.waitForTimeout(6000);
  await p.evaluate((f) => window.__fishingWorld.showChain(f[0], { level: f[1] }), [FISH, LEVEL]); await p.waitForTimeout(16000);
  await p.evaluate(([t, z]) => {
    for (const e of document.body.children) if (e.tagName !== 'CANVAS' && !e.querySelector('canvas')) e.style.display = 'none';
    document.querySelectorAll('#ui, #hud, #hud-fishing').forEach((e) => { e.style.display = 'none'; });
    const d = document.createElement('div'); d.textContent = t;
    d.style.cssText = `position:fixed;z-index:99;left:0;right:0;top:3%;text-align:center;font:400 ${z / 2}px/.84 'IM Fell English SC',serif;color:#ffe9b0;-webkit-text-stroke:${z / 26}px #17303a;paint-order:stroke fill;text-shadow:0 ${z / 50}px 0 #6b3d08,0 ${z / 26}px 0 #17303a,0 ${z / 9}px ${z / 6}px rgba(4,20,30,.55)`; document.body.append(d);
  }, [title, size]); await p.waitForTimeout(500);
  await p.screenshot({ path: `artifacts/covers/${name}.png` }); console.log(name); await p.close();
}
await b.close(); process.exit(0);
