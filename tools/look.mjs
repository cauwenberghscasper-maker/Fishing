// Pictures of every screen and key moment on four screen sizes, plus one contact sheet per size.
//   flock /tmp/browser.lock timeout 120 node tools/look.mjs --size=390x844 [--dist=folder] [--out=artifacts/look]
//   (no --size = all four: 390x844, 320x568, 844x390, 1366x768; a few minutes)
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { start, ready, until, finger, arg, ROOT, shot } from './firstplay-kit.mjs';

const OUT = String(arg('out', join(ROOT, 'artifacts/look'))), only = arg('only');
const sizes = String(arg('size', '390x844,320x568,844x390,1366x768')).split(',').map((s) => s.split('x').map(Number));
const g = await start();
const problems = [];

const ev = (page, fn, a) => page.evaluate(fn, a);
const wait = (page, sec) => until(page, () => false, sec);
const chain = (page, n, ...a) => ev(page, ([k, args]) => { const c = window.__debug?.chain; if (typeof c?.[k] !== 'function') throw new Error(`hook __debug.chain.${k} is missing`); return c[k](...args); }, [n, a]);
const phase = (page, want, sec = 8) => until(page, (w) => window.__debug.chain.state().phase === w, sec, want);
const mode = (page, want, sec = 8) => until(page, (w) => window.__game.state.world.mode === w, sec, want);
const said = (page, name, from, sec = 10) => until(page, ([n, i]) => window.__rec.log.slice(i).some((e) => e.name === n), sec, [name, from]);
const mark = (page) => ev(page, () => window.__rec.log.length);
const shut = async (page) => { for (let i = 0; i < 8; i++) { const open = await ev(page, () => { const u = window.__ui; if (!u?.current) return false; if (u.current.dismiss) u.current.dismiss(); else u.close(); return true; }); await wait(page, 0.3); if (!open) return; } };
/** A fish on the line, whatever is up now. */
async function fight(page) {
  if ((await ev(page, () => window.__game.state.world.mode)) === 'fight' && await phase(page, 'fight', 0.1)) return;
  if (!(await mode(page, 'wait', 0.1))) {
    await shut(page);
    if (!(await mode(page, 'explore', 12))) throw new Error('not back at the water');
    await chain(page, 'cast');
  }
  for (let i = 0; i < 80 && !(await ev(page, () => window.__game.state.world.mode === 'fight')); i++) { await ev(page, () => { if (window.__game.world.mode === 'wait') window.__game.world.hook(); }); await wait(page, 0.12); }
  if (!(await mode(page, 'fight', 1))) throw new Error('no fight started');
}
async function links(page, n) { await fight(page); while ((await ev(page, () => window.__debug.chain.state().count)) < n) { await chain(page, 'beat'); if (!(await phase(page, 'choice', 5))) throw new Error('no choice'); await chain(page, 'choose', true); if (!(await phase(page, 'fight', 8))) throw new Error('no strike'); } }
const open = (name) => async (page) => { await shut(page); const ok = await ev(page, (n) => { const u = window.__ui; if (typeof u?.[n] !== 'function') return false; u[n](); return true; }, name); if (!ok) throw new Error(`window.__ui.${name} is missing`); await wait(page, 0.9); };
const click = (sel) => async (page) => { const ok = await ev(page, (s) => { const b = document.querySelector(s); b?.click(); return Boolean(b); }, sel); if (!ok) throw new Error(`nothing matches ${sel}`); await wait(page, 0.6); };

// [name, what to do before the picture]
const SCENES = [
  ['start', (page) => wait(page, 1)],
  ['aim', async (page) => { await ev(page, () => { const m = document.querySelector('#hud-fishing [data-role="main"]').getBoundingClientRect(); window.__game.world.aimFrame?.(m.x + m.width / 2 - 60, m.y - 120); }); await wait(page, 0.6); }, (page) => ev(page, () => window.__game.world.releaseAim?.())],
  ['waiting', async (page) => { await mode(page, 'explore', 15); await chain(page, 'cast'); await until(page, () => window.__rec.log.some((e) => e.name === 'cast:land'), 6); await wait(page, 0.3); }],
  ['fight', async (page) => { await fight(page); await ev(page, () => window.__game.world.reel?.(true)); await wait(page, 1); await ev(page, () => window.__game.world.reel?.(false)); }],
  ['choice', async (page) => { await fight(page); await chain(page, 'beat'); if (!(await phase(page, 'choice', 6))) throw new Error('no choice'); await wait(page, 0.4); }],
  ['strike', async (page) => { const i = await mark(page); await chain(page, 'choose', true); if (!(await said(page, 'chain:strike', i, 6))) throw new Error('no strike'); await wait(page, 0.1); }],
  ['three-on-the-line', async (page) => { await links(page, 3); await wait(page, 0.8); }],
  ['rarity-show', async (page) => { await links(page, 4); const i = await mark(page); await chain(page, 'beat'); if (await phase(page, 'choice', 5)) await chain(page, 'choose', false); if (!(await said(page, 'rarity:show', i, 8))) throw new Error('no rarity:show'); await wait(page, 0.35); }],
  ['haul-coming-in', async (page) => { if (!(await until(page, () => document.querySelector('.haul'), 12))) throw new Error('no catch screen'); await wait(page, 0.9); }],
  ['haul-total', async (page) => { if (!(await until(page, () => document.querySelector('.haul.is-ready'), 9))) throw new Error('the sum did not finish'); await wait(page, 0.5); }, shut],
  ['line-snapped', async (page) => { await links(page, 2); await chain(page, 'snap', true); await wait(page, 0.9); }, async (page) => { await shut(page); await mode(page, 'explore', 12); }],
  ['small-catch', async (page) => { await fight(page); const i = await mark(page); await chain(page, 'beat'); if (await phase(page, 'choice', 5)) await chain(page, 'choose', false); await said(page, 'chain:haul', i, 9); await wait(page, 0.5); }, shut],
  ['rich-hud', async (page) => { await shut(page); await mode(page, 'explore', 12); await ev(page, () => { const e = window.__ui.ctx?.economy; (e?.grantTreasure ?? (() => {})).call(e, { coins: 25e6 }); }); await wait(page, 1.4); }],
  ['shop', open('openShop')], ['shop-item', async (page) => click((await ev(page, () => Boolean(document.querySelector('.tile[data-hint]')))) ? '.tile[data-hint]' : '.tile')(page)], ['shop-build', async (page) => { await shut(page); await ev(page, () => window.__ui.openShop({ tab: 'build' })); await wait(page, 0.9); }],
  ['logbook', open('openLogbook')], ['chart', open('openTravel')], ['tide-board', open('openTide')], ['new-tide', open('openNewTide')], ['settings', open('openSettings')],
  ['chest', async (page) => { await shut(page); await ev(page, () => window.__game.events.emit('treasure:open', { tier: 'gold' })); await wait(page, 1.2); }, shut],
];

for (const [width, height] of sizes) {
  const name = `${width}x${height}`, dir = join(OUT, name), page = await g.page({ width, height, query: '?maxdt=0.15&fakeads=1' });
  try { await ready(page, 60000); } catch { problems.push(`${name}: the game did not start: ${page.__errors[0] || ''}`); await shot(page, join(dir, '00-broken.png')); continue; }
  await (await finger(page)).tap(4, height / 2);
  await ev(page, () => window.__debug?.chain?.skipIntro?.());
  let i = 0;
  for (const [scene, before, after] of SCENES) {
    i++;
    if (only && !String(only).split(',').includes(scene)) continue;
    try { await before(page); } catch (e) { problems.push(`${name} ${scene}: ${String(e.message).split('\n')[0]}`); }
    await shot(page, join(dir, `${String(i).padStart(2, '0')}-${scene}.png`));
    const off = await ev(page, () => [...document.querySelectorAll('button')].filter((b) => { const r = b.getBoundingClientRect(), s = getComputedStyle(b); if (r.width < 4 || s.visibility === 'hidden' || b.closest('[hidden]') || b.closest('.sheet, .place__body, [class*="scroll"], [class*="shelf"], [class*="tiles"]')) return false; const x = Math.min(r.right, innerWidth) - Math.max(r.left, 0), y = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0), part = (Math.max(0, x) * Math.max(0, y)) / (r.width * r.height); return part > 0.05 && part < 0.93; }).map((b) => (b.innerText || b.getAttribute('aria-label') || b.className).replace(/\s+/g, ' ').slice(0, 30)));
    if (off.length) problems.push(`${name} ${scene}: button cut off by the edge: ${off.slice(0, 3).join(', ')}`);
    try { await after?.(page); } catch (e) { problems.push(`${name} after ${scene}: ${String(e.message).split('\n')[0]}`); }
  }
  for (const e of new Set(page.__errors)) problems.push(`${name} page error: ${e.replace(/\s+/g, ' ').slice(0, 220)}`);
  await page.context().close();
  // the contact sheet: all pictures of this size in one
  const files = (await readdir(dir).catch(() => [])).filter((f) => /^\d\d-.*\.png$/.test(f)).sort();
  const cells = await Promise.all(files.map(async (f) => `<figure><img src="data:image/png;base64,${(await readFile(join(dir, f))).toString('base64')}"><figcaption>${f.slice(0, -4)}</figcaption></figure>`));
  const wide = width > height, w = wide ? 420 : 210, ctx = await g.browser.newContext({ viewport: { width: wide ? 1720 : 1540, height: 800 } }), sheet = await ctx.newPage();
  await sheet.setContent(`<style>body{margin:8px;background:#222;color:#eee;font:13px sans-serif;display:flex;flex-wrap:wrap;gap:8px}figure{margin:0}img{width:${w}px;display:block}figcaption{padding:3px 0}</style>${cells.join('')}`);
  await sheet.screenshot({ path: join(OUT, `sheet-${name}.png`), fullPage: true });
  await ctx.close();
  console.log(`${name}: ${files.length} pictures, sheet ${join(OUT, `sheet-${name}.png`)}`);
}
await g.close();
await writeFile(join(OUT, 'problems.txt'), problems.join('\n'));
console.log(problems.length ? `\n${problems.length} problems:\n- ${problems.join('\n- ')}` : '\nNo problems found by the script. Look at the sheets.');
process.exit(problems.length ? 1 : 0);
