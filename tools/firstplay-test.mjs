// Plays the game as a brand-new phone player, with one real finger and nothing else, and says when each first
// thing happened against the targets in docs/MAKEOVER.md. The player only uses what the screen shows.
//   flock /tmp/browser.lock timeout 120 node tools/firstplay-test.mjs [--dist=folder] [--out=folder] [--limit=95]
import { start, ready, until, log, finger, buttons, report, shot, gameTime, arg } from './firstplay-kit.mjs';

const OUT = String(arg('out', '/tmp/sound-agent/firstplay')), LIMIT = Number(arg('limit', 95)), REAL = Number(arg('real', 105)) * 1000;
const g = await start();
const began = Date.now();
const page = await g.page({ query: '?maxdt=0.25' });
const done = (rows, code) => { const bad = report('First play, new phone player (390x844), game seconds', rows); return g.close().then(() => process.exit(code ?? (bad ? 1 : 0))); };
try { await ready(page, 60000); } catch { await shot(page, `${OUT}/never-ready.png`); await done([[false, 'the game starts', page.__errors[0] || 'no game:ready within 60 s']]); }

const f = await finger(page);
const seen = { castFree: null, castCovered: new Set(), walls: new Set(), modalsBeforeCast: new Set(), modes: new Set() };
/** What is on the screen now, read from the page as a player would see it. */
const look = () => page.evaluate(() => {
  const vis = (el) => { if (!el || el.hidden) return false; const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 4 && r.height > 4 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.15; };
  const free = (el) => { const r = el.getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { ok: Boolean(t && (t === el || el.contains(t))), by: t ? `${t.tagName}.${t.className}`.slice(0, 70) : 'nothing' }; };
  const spot = (el) => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const main = document.querySelector('#hud-fishing [data-role="main"]'), leave = document.querySelector('[data-choice="leave"]'), haul = document.querySelector('[data-choice="haul"]');
  const dial = document.querySelector('#hud-fishing [role="meter"][aria-label*="ension"], .meter--tension');
  const walls = [];
  for (const el of document.querySelectorAll('#ui *')) {
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').trim();
    if (own.split(/\s+/).length > 14 && vis(el)) walls.push(own.slice(0, 90));
  }
  const world = window.__game.state.world, dlg = [...document.querySelectorAll('[role="dialog"]')].filter(vis).pop();
  const shop = document.querySelector('.dockbtn[data-key="shop"]'), hintBuy = [...document.querySelectorAll('.drawer:not(.is-leaving) .plate[data-hint]:not([aria-disabled="true"]), .plate[data-hint]:not([aria-disabled="true"])')].filter(vis)[0], tile = [...document.querySelectorAll('.tile[data-hint]')].filter(vis)[0];
  const hint = document.querySelector('.hint:not([hidden])'), go = [...document.querySelectorAll('.haul__go, .lost__leave, .haul__leave')].filter(vis)[0];
  return {
    mode: world.mode, t: window.__rec.t, log: window.__rec.log.length,
    main: (() => { const x = innerWidth * 0.5, y = innerHeight * 0.76, t = document.elementFromPoint(x, y); return { at: [x, y], label: 'the water', ok: t?.id === 'game', by: t ? `${t.tagName}.${t.className}`.slice(0, 70) : 'nothing' }; })(),   // no button: tap the water, hold anywhere
    choice: vis(leave) ? { leave: spot(leave), haul: spot(haul) } : null,
    tension: dial ? Number(dial.getAttribute('aria-valuenow')) / 100 : world.self?.tension ?? null,
    letGo: /let go/i.test(document.querySelector('.fh__cue:not([hidden])')?.textContent || ''),
    dialog: dlg ? { id: String(dlg.className).split(' ')[0], label: (dlg.getAttribute('aria-label') || dlg.innerText || '').slice(0, 60), words: (dlg.innerText || '').split(/\s+/).length } : null,
    go: go ? spot(go) : null, buy: hintBuy ? spot(hintBuy) : null, tile: tile ? spot(tile) : null,
    shop: vis(shop) && hint ? spot(shop) : null, close: [...document.querySelectorAll('[aria-label*="lose"], [aria-label*="ack to"], .place__close')].filter(vis).map(spot)[0] || null, walls,
  };
});

let casts = 0, lastTap = -9, leaves = 0, hauls = 0, wasChoice = false, bought = false, skipTap = false, freeAt = null;
const shots = new Set();
const snap = async (name) => { if (!shots.has(name)) { shots.add(name); await shot(page, `${OUT}/${name}.png`); } };
while (Date.now() - began < REAL) {
  const s = await look();
  const events = await log(page);
  const has = (n, test = () => true) => events.some((e) => e.name === n && test(e.data || {}));
  seen.modes.add(s.mode);
  for (const w of s.walls) seen.walls.add(w);
  if (s.mode === 'explore' && !s.dialog) {
    if (s.main?.ok) { seen.castFree ??= s.t; } else if (s.main && seen.castFree !== null) seen.castCovered.add(s.main.by); // before that it is the loading screen leaving
  }
  if (!casts && s.dialog) seen.modalsBeforeCast.add(`${s.dialog.id}: ${s.dialog.label}`);
  bought ||= has('gear:changed') && has('coins:changed', (d) => d.delta < 0);
  const all = bought && has('chain:haul') && (has('monster:tease') || has('monster:seen'));
  if (all || s.t > LIMIT) break;

  // --- the player's thumb
  if (s.choice) {
    if (!wasChoice) { wasChoice = true; await f.up(); await snap('choice'); await page.waitForTimeout(250); if (leaves === 0 || leaves < hauls) { leaves++; await f.tap(...s.choice.leave); } else { await f.tap(...s.choice.haul); hauls++; } }
  } else if (s.dialog || s.go) {
    await f.up(); await snap(`dialog-${s.dialog?.id || 'card'}`);
    if (s.go) await f.tap(...s.go);
    else if (s.buy && !bought) await f.tap(...s.buy);
    else if (s.tile && !bought) await f.tap(...s.tile);
    else if (s.dialog.id.startsWith('haul') && !skipTap) { skipTap = true; await f.tap(195, 330); }
    else if (s.close) await f.tap(...s.close);
    else if (s.t - lastTap > 2) { lastTap = s.t; await f.tap(195, 330); }
    await page.waitForTimeout(350);
  } else if (s.mode === 'fight') {
    const calm = s.tension !== null && s.tension < (f.held ? 0.74 : 0.5) && !s.letGo;
    if (calm && !f.held && s.main) await f.down(...s.main.at); else if (!calm && f.held) await f.up();
    if (s.tension > 0.2) await snap('fight');
  } else if (s.mode === 'explore') {
    if (f.held) await f.up();
    freeAt ??= s.t;   // a person needs half a second to see what is on the screen
    if (s.shop && !bought) { await snap('shop-hint'); await f.tap(...s.shop); await page.waitForTimeout(500); } else if (s.main?.ok && s.t - lastTap > 1.2 && s.t - freeAt > 0.5) { lastTap = s.t; await snap('ready'); casts++; await f.tap(...s.main.at, 90); }
  } else if (s.mode === 'wait') {
    const bite = events.filter((e) => e.name === 'bite').length, hook = events.filter((e) => e.name === 'hook:result').length;
    if (bite > hook && s.main) await f.tap(...s.main.at); // the float went under
  }
  if (!s.choice) wasChoice = false;
  if (s.mode !== 'explore' || s.dialog) freeAt = null;
  await page.waitForTimeout(90);
}
await f.up();
await snap('end');
const events = await log(page), end = await gameTime(page), info = await page.evaluate(() => ({ ms: window.__rec.loadMs, fps: window.__rec.frames / (performance.now() / 1000) }));
const first = (...tests) => { for (const e of events) for (const [n, t = () => true] of tests) if (e.name === n && t(e.data || {}, e)) return e.t; return null; };
const cast = first(['cast:land']), bite = first(['bite']);
const row = (what, at, max) => [at !== null && at <= max, what, at === null ? `never (target ${max} s, watched ${end.toFixed(0)} s)` : `${at.toFixed(1)} s (target ${max} s)`];
const buyAt = events.find((e, i) => e.name === 'coins:changed' && e.data?.delta < 0 && events.some((x) => /^(gear:changed|build:start)$/.test(x.name) && Math.abs(x.t - e.t) < 1))?.t ?? null;
if (buyAt === null || buyAt > 60) console.log('  timeline ' + events.filter((e) => /^(chain:(choice|strike|haul|lost)|hook:result|monster:|coins:changed|gear:changed|ui:)/.test(e.name)).map((e) => `${e.t.toFixed(0)}:${e.name.replace('chain:', '')}${e.data?.delta ? ' ' + e.data.delta : ''}${e.data?.count ? ' x' + e.data.count : ''}`).join(', '));
const rows = [
  [null, 'loading done', `${(info.ms / 1000).toFixed(1)} s real time on this slow computer, ${info.fps.toFixed(0)} frames a second (clock starts here)`],
  row('first cast possible', seen.castFree, 5),
  row('the first cast lands', cast, 6),
  [bite !== null && bite - cast <= 2.5, 'first bite after the splash', bite === null ? 'never' : `${(bite - cast).toFixed(1)} s (target 1.5 s, 1 s of slack for this computer)`],
  row('first fish beaten', first(['chain:choice'], ['fish:caught']), 15),
  row('first choice', first(['chain:choice']), 30),
  row('first double on the line', first(['chain:strike', (d) => d.count >= 2]), 30),
  row('first haul', first(['chain:haul']), 45),
  row('first upgrade bought', buyAt, 60),
  row('monster seen', first(['monster:tease'], ['monster:seen'], ['chain:strike', (d) => d.monster]), 90),
  [!seen.castCovered.size, 'nothing covers the water', [...seen.castCovered].join(' | ')],
  [!seen.walls.size, 'no wall of text (over 14 words)', [...seen.walls].slice(0, 3).join(' | ')],
  [!seen.modalsBeforeCast.size, 'no menu before the first cast', [...seen.modalsBeforeCast].join(' | ')],
];

// Come back later: the money is still there.
await page.evaluate(() => { window.__game.events.emit('ui:modal', { open: false }); });
await page.waitForTimeout(2500);
const before = await page.evaluate(() => window.__game.state.profile.coins);
await page.reload();
try {
  await ready(page, 60000);
  const after = await page.evaluate(() => ({ coins: window.__game.state.profile.coins, dex: Object.keys(window.__game.state.profile.fishdex || {}).length }));
  rows.push([after.coins >= before && before > 0, 'coins are kept after a reload', `${before} before, ${after.coins} after, ${after.dex} kinds in the logbook`]);
  await until(page, () => false, 1);
  await shot(page, `${OUT}/after-reload.png`);
  const again = await buttons(page);
  rows.push([null, 'buttons after the reload', again.map((b) => b.text || b.cls).slice(0, 9).join(', ')]);
} catch { rows.push([false, 'the game starts again after a reload', page.__errors.slice(-1)[0] || '']); }
rows.push([!page.__errors.length, 'no page errors', page.__errors.slice(0, 3).join(' | ')]);
rows.push([null, 'pictures', OUT]);
await done(rows);
