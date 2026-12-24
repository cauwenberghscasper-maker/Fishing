// Forces every path of the chain and checks what the contract in docs/MAKEOVER.md promises: events, sums, payment,
// no errors, never stuck. Needs the hook window.__debug.chain (fishing) and a test build (for ?fakeads=1).
//   flock /tmp/browser.lock timeout 120 node tools/chain-test.mjs --group=haul     (haul | break | odd | show)
//   node tools/chain-test.mjs --only="haul at 3" --dist=folder                     (no group = everything, a few minutes)
import { start, ready, until, log, finger, shot, arg } from './firstplay-kit.mjs';

const OUT = String(arg('out', '/tmp/sound-agent/chain'));
const g = await start();
const rows = [];
const near = (a, b) => Math.abs(a - b) <= Math.max(1, Math.abs(b) * 1e-6);
const short = (v) => JSON.stringify(v)?.slice(0, 160);

async function open(query = '', opt = {}) {
  const page = await g.page({ query: `?maxdt=0.1${query}`, ...opt });
  await ready(page, 60000);
  const missing = await page.evaluate(() => { const c = window.__debug?.chain; return !c ? 'window.__debug.chain is missing' : ['choose', 'state'].filter((k) => typeof c[k] !== 'function').join(', '); });
  if (missing) throw new Error(`hook: ${missing}`);
  await page.evaluate(() => window.__debug.chain.skipIntro?.());
  page.__f = await finger(page);
  await page.__f.tap(60, 30);                       // wakes the sound on the coin plate (a tap on the water would cast)
  return page;
}
const dbg = (page, name, ...a) => page.evaluate(([n, args]) => { const c = window.__debug.chain; if (typeof c[n] !== 'function') throw new Error(`hook: __debug.chain.${n} is missing`); return c[n](...args); }, [name, a]);
const state = (page) => page.evaluate(() => ({ ...window.__debug.chain.state(), world: window.__game.state.world.mode, coins: window.__game.state.profile.coins }));
const mark = (page) => page.evaluate(() => window.__rec.log.length);
const since = async (page, n) => (await log(page)).slice(n);
const need = async (page, what, fn, sec, param) => { if (!(await until(page, fn, sec, param))) throw new Error(`${what} did not happen in ${sec} s; now ${short(await state(page))}`); };
const has = (page, from, name, sec = 6) => need(page, name, ([i, n]) => window.__rec.log.slice(i).some((e) => e.name === n), sec, [from, name]);

/** Cast and hook a fish. */
async function hook(page) {
  const from = await mark(page);
  await need(page, 'ready to cast', () => window.__game.state.world.mode === 'explore', 8);
  const ok = await page.evaluate(() => { const c = window.__debug.chain, w = window.__game.world; if (c.cast) return c.cast(); const p = w.player.position; return w.cast(p.x, p.z + 8, true); });
  if (ok === false) throw new Error('the cast was refused');
  for (let i = 0; i < 90; i++) {
    if ((await since(page, from)).some((e) => e.name === 'fight:start')) return from;
    if ((await since(page, from)).some((e) => e.name === 'bite')) await page.evaluate(() => window.__game.world.hook());
    await until(page, () => false, 0.12);
  }
  throw new Error(`no fish on the line after the cast; ${short(await state(page))}`);
}
/** Beat the fish, then answer: leave it out until there are `links` fish on the line. Stops at the open choice. */
async function chainTo(page, links) {
  for (let n = 1; n <= links; n++) {
    const from = await mark(page);
    await dbg(page, 'beat');
    if (n === 5 || (await since(page, from)).some((e) => e.name === 'chain:haul')) return;   // the longest chain hauls by itself
    await until(page, () => ['choice', 'haul', 'over', 'idle'].includes(window.__debug.chain.state().phase), 4);
    if ((await state(page)).phase !== 'choice') return;
    if (n < links) { await dbg(page, 'choose', true); await has(page, from, 'chain:strike', 8); await need(page, 'the next fight', () => window.__debug.chain.state().phase === 'fight', 4); }
  }
}
/** Close whatever shows the catch, with the finger. */
async function closeReveal(page, from) {
  await until(page, () => false, 0.6);
  for (let i = 0; i < 40; i++) {
    if ((await since(page, from)).some((e) => e.name === 'reveal:closed')) return;
    const at = await page.evaluate(() => { const b = document.querySelector('.haul__go'); if (b) { const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; } return document.querySelector('[role="dialog"]') ? [innerWidth / 2, innerHeight * 0.4] : null; });
    if (at) await page.__f.tap(...at);
    await until(page, () => false, 0.35);
  }
  throw new Error('the catch screen did not close (no reveal:closed)');
}
const lastOf = (list, name) => list.filter((e) => e.name === name).pop();
/** The sums: base = plain values, base x every factor = total, and exactly that is paid. */
function checkHaul(events, coinsBefore, coinsAfter, links) {
  const h = lastOf(events, 'chain:haul')?.data, bad = [];
  if (!h) return ['no chain:haul'];
  if (links && h.count !== links) bad.push(`count ${h.count}, wanted ${links}`);
  if (h.fish?.length !== h.count) bad.push(`${h.fish?.length} fish for count ${h.count}`);
  const plain = (h.fish || []).reduce((s, f) => s + (f.value || 0), 0);
  if (h.base === undefined) bad.push('no base'); else if (!near(plain, h.base)) bad.push(`base ${h.base} but the fish add up to ${plain}`);
  if (!Array.isArray(h.factors)) { bad.push('no factors'); if (!near(plain * h.mult, h.total)) bad.push(`${plain} x ${h.mult} is not ${h.total}`); } else {
    const product = h.factors.reduce((a, f) => a * f.mult, 1);
    if (!near(Math.round(plain * product), h.total)) bad.push(`${plain} x ${product} = ${Math.round(plain * product)} but total is ${h.total}`);
    const chain = h.factors.find((f) => f.kind === 'chain');
    if (h.count > 1 && !chain) bad.push('no chain factor');
    if (chain && h.mult && chain.mult !== h.mult) bad.push(`chain factor ${chain.mult}, mult ${h.mult}`);
  }
  if (!Number.isInteger(h.show) || h.show < 0 || h.show > 4) bad.push(`show is ${h.show}`);
  for (const f of h.fish || []) if (f.size === undefined || f.odds === undefined) { bad.push('a fish without size or odds'); break; }
  const caught = events.filter((e) => e.name === 'fish:caught');
  if (caught.length !== h.count) bad.push(`${caught.length} fish:caught for ${h.count} fish`);
  if (caught.some((e) => !e.data?.chain)) bad.push('fish:caught without chain');
  const names = events.map((e) => e.name), order = ['rarity:show', 'fish:caught', 'chain:haul'].map((n) => names.lastIndexOf(n));
  if (order[0] < 0) bad.push('no rarity:show'); else if (order[0] > order[2]) bad.push('rarity:show after chain:haul');
  if (order[1] > order[2]) bad.push('fish:caught after chain:haul');
  if (coinsAfter - coinsBefore !== h.total) bad.push(`paid ${coinsAfter - coinsBefore}, total ${h.total}`);
  return bad;
}
async function haulCase(page, links) {
  const from = await hook(page), before = (await state(page)).coins;
  await chainTo(page, links);
  if ((await state(page)).phase === 'choice') await dbg(page, 'choose', false);
  await has(page, from, 'chain:haul', 14);
  await closeReveal(page, from);
  await need(page, 'back to casting', () => window.__game.state.world.mode === 'explore' && !document.querySelector('[role="dialog"]'), 6);
  const list = await since(page, from), bad = checkHaul(list, before, (await state(page)).coins, links);
  if (bad.length) throw new Error(bad.join('; '));
  const h = lastOf(list, 'chain:haul').data;
  return `${h.base} x ${h.factors?.map((f) => `${f.mult} ${f.kind}`).join(' x ') || h.mult} = ${h.total}, paid`;
}

const cases = [];
const add = (group, name, fn, query = '', opt) => cases.push({ group, name, fn, query, opt });
for (const n of [1, 2, 3, 4, 5]) add('haul', `haul at ${n}`, (page) => haulCase(page, n));
add('haul', 'no answer hauls in by itself', async (page) => {
  const from = await hook(page); await chainTo(page, 1);
  const c = lastOf(await since(page, from), 'chain:choice')?.data;
  if (!c) throw new Error('no chain:choice');
  if (!(c.nextValue > 0)) throw new Error(`chain:choice has no nextValue: ${short(c)}`);
  const t = Date.now(); await has(page, from, 'chain:haul', c.seconds + 10);
  const end = lastOf(await since(page, from), 'chain:choice-end');
  if (end?.data?.left !== false) throw new Error(`chain:choice-end says ${short(end?.data)}`);
  await closeReveal(page, from); return `after ${((Date.now() - t) / 1000).toFixed(1)} s, asked for ${c.seconds} s`;
});
add('break', 'the line snaps, no ad on offer', async (page) => {
  const from = await hook(page); await chainTo(page, 2); if ((await state(page)).phase === 'choice') { await dbg(page, 'choose', true); await need(page, 'the fight', () => window.__debug.chain.state().phase === 'fight', 8); }
  const before = (await state(page)).coins; await dbg(page, 'snap', false); await has(page, from, 'chain:lost');
  const l = lastOf(await since(page, from), 'chain:lost').data; if (l.canSave) throw new Error('canSave is true');
  await need(page, 'back to casting', () => window.__game.state.world.mode === 'explore', 10);
  if ((await since(page, from)).some((e) => e.name === 'chain:haul')) throw new Error('a lost chain was hauled in');
  const got = (await state(page)).coins - before; if (got !== (l.consolation ?? got) || got <= 0) throw new Error(`the consolation of ${l.consolation} was not paid (${got} coins came in); ${l.count} fish worth ${l.value} lost`);
  await haulCase(page, 1); return `${l.count} fish, ${l.value} lost, ${got} as consolation, next cast fine`;
});
const lostNow = async (page) => {
  const from = await hook(page); await chainTo(page, 1); await dbg(page, 'choose', true); await need(page, 'the fight', () => window.__debug.chain.state().phase === 'fight', 8);
  await dbg(page, 'snap', true); await has(page, from, 'chain:lost'); return from;
};
const press = async (page, re) => {
  for (let i = 0; i < 25; i++) {
    const at = await page.evaluate((src) => { const b = [...document.querySelectorAll('button')].find((x) => new RegExp(src, 'i').test(`${x.innerText} ${x.getAttribute('aria-label') || ''}`) && x.getBoundingClientRect().width > 8); if (!b) return null; const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, re);
    if (at) { await page.__f.tap(...at); return; }
    await until(page, () => false, 0.2);
  }
  await shot(page, `${OUT}/no-button.png`); throw new Error(`no button like /${re}/`);
};
add('break', 'the line snaps, saved with an ad', async (page) => {
  const from = await lostNow(page); await until(page, () => false, 0.5); await shot(page, `${OUT}/lost.png`); await press(page, 'save the chain|save');
  await has(page, from, 'chain:save', 14); await need(page, 'the fight goes on', () => window.__debug.chain.state().phase === 'fight', 5);
  const s = await state(page); if (s.count !== 2) throw new Error(`${s.count} fish after the rescue`); if (Math.abs((s.tension ?? 0.5) - 0.5) > 0.3) throw new Error(`tension ${s.tension}`);
  await dbg(page, 'snap', undefined); const again = (await log(page)).filter((e) => e.name === 'chain:lost').pop(); if (again.data.canSave) throw new Error('a second rescue is on offer in the same chain');
  return `2 fish kept, tension ${s.tension?.toFixed(2)}, no second rescue`;
}, '&fakeads=1');
add('break', 'the line snaps, no thanks', async (page) => {
  const from = await lostNow(page); await until(page, () => false, 0.5); await press(page, 'let it go|no thanks|give up|leave');
  await has(page, from, 'chain:giveup', 5); await need(page, 'back to casting', () => window.__game.state.world.mode === 'explore' && !document.querySelector('[role="dialog"]'), 8); return 'one tap, back at the water';
}, '&fakeads=1');
const hide = (page, on) => page.evaluate((h) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') }); document.dispatchEvent(new Event('visibilitychange')); }, on);
add('odd', 'tab hidden during the choice and the fight', async (page) => {
  const from = await hook(page); await hide(page, true); await page.waitForTimeout(700); const quiet = await page.evaluate(() => window.__debug.audio?.info); await hide(page, false);
  if (quiet && quiet.state === 'running') throw new Error('sound went on in a hidden tab');
  await need(page, 'the fight goes on', () => window.__debug.chain.state().phase === 'fight', 5); await chainTo(page, 1);
  await hide(page, true); await page.waitForTimeout(700); await hide(page, false); await until(page, () => false, 0.3);
  const s = await state(page); if (s.phase === 'choice') await dbg(page, 'choose', false); await has(page, from, 'chain:haul', 12); await closeReveal(page, from);
  await until(page, () => false, 0.4); const back = await page.evaluate(() => window.__debug.audio?.info); if (back && back.state !== 'running') throw new Error(`sound is ${back.state} after coming back`); return `sound ${quiet?.state} while hidden, ${back?.state} after`;
});
add('odd', 'the phone turns during the choice', async (page) => {
  const from = await hook(page); await chainTo(page, 1); await page.setViewportSize({ width: 844, height: 390 }); await until(page, () => false, 0.5); await shot(page, `${OUT}/turned.png`);
  const out = await page.evaluate(() => [...document.querySelectorAll('[data-choice]')].filter((b) => { const r = b.getBoundingClientRect(); return r.width < 40 || r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1; }).length);
  if (out) throw new Error('a choice button is off the screen after turning'); if ((await state(page)).phase === 'choice') { await dbg(page, 'choose', true); await has(page, from, 'chain:strike', 8); }
  await page.setViewportSize({ width: 390, height: 844 }); await until(page, () => false, 0.5); await dbg(page, 'beat'); await until(page, () => window.__debug.chain.state().phase === 'choice', 3); await dbg(page, 'choose', false); await has(page, from, 'chain:haul', 12); await closeReveal(page, from); return 'choice and strike fine in both';
});
// The bug of 24 Dec: after a minute the sea was full, no hunter could come, and the choice silently disappeared.
add('odd', 'every cast offers the choice, 14 in a full sea', async (page) => {
  await until(page, () => false, 50); let most = 0;
  for (let i = 1; i <= 14; i++) {
    const from = await hook(page); await dbg(page, 'beat');
    if (!(await until(page, () => window.__debug.chain.state().phase === 'choice', 5))) throw new Error(`no choice at cast ${i}, ${await page.evaluate(() => window.__debug.chain.fishSystem.list.length)} fish in the sea`);
    most = Math.max(most, await page.evaluate(() => window.__debug.chain.fishSystem.list.length));
    await dbg(page, 'choose', false); await has(page, from, 'chain:haul', 12); await closeReveal(page, from);
  }
  return `14 choices, at most ${most} fish in the sea`;
});
add('odd', 'five casts in a row', async (page) => { const list = []; for (let i = 0; i < 5; i++) list.push((await haulCase(page, 1)).split(' = ')[1]); return list.join(' '); });

// Watches the picture itself: average brightness after every drawn frame, on the game's clock.
const WATCH = () => {
  const c = document.createElement('canvas'); c.width = 12; c.height = 24; const x = c.getContext('2d', { willReadFrequently: true }), game = document.getElementById('game'), out = window.__light = [];
  const r = window.__game.state.render.renderer, draw = r.render.bind(r);
  r.render = (...a) => { draw(...a); if (r.getRenderTarget?.()) return; x.drawImage(game, 0, 0, 12, 24); const d = x.getImageData(0, 0, 12, 24).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += 0.2126 * (d[i] / 255) ** 2.2 + 0.7152 * (d[i + 1] / 255) ** 2.2 + 0.0722 * (d[i + 2] / 255) ** 2.2; const now = performance.now() / 1000, v = s / (d.length / 4), l = out[out.length - 1]; if (l && now - l[0] < 0.004) l[1] = v; else out.push([now, v]); };
};
/** Most flashes in any second: a flash is up and down again by a tenth or more (the general rule for photosensitivity). */
function flashes(light) {
  const turns = []; let low = light[0]?.[1] ?? 0, high = low, dir = 0;
  for (const [t, v] of light) {
    if (dir >= 0 && v > high) high = v; if (dir <= 0 && v < low) low = v;
    if (dir >= 0 && high - v >= 0.1 && v < 0.8) { if (dir > 0) turns.push(t); dir = -1; low = v; } else if (dir <= 0 && v - low >= 0.1) { if (dir < 0) turns.push(t); dir = 1; high = v; } else if (!dir && v - low >= 0.1) { dir = 1; high = v; }
  }
  return Math.max(0, ...turns.map((t) => turns.filter((u) => u >= t && u < t + 1).length));
}
const bigHaul = async (page) => { const from = await hook(page); await chainTo(page, 5); await has(page, from, 'chain:haul', 16); return from; };
add('show', 'flashes and full white in the biggest show', async (page) => {
  await page.evaluate(WATCH); const from = await mark(page); const css = [];
  const task = bigHaul(page); let busy = true; task.finally(() => { busy = false; }).catch(() => {});
  while (busy) { css.push(...await page.evaluate(() => document.getAnimations().map((a) => { const el = a.effect?.target, r = el?.getBoundingClientRect?.(), k = a.effect?.getKeyframes?.() || [], d = a.effect?.getTiming?.() || {}; if (!r || r.width * r.height < innerWidth * innerHeight * 0.25) return null; const o = k.map((f) => +f.opacity).filter((v) => v >= 0); if (o.length < 2 || Math.max(...o) - Math.min(...o) < 0.3) return null; const bg = getComputedStyle(el).backgroundColor; return { cls: String(el.className).slice(0, 40), ms: d.duration, times: d.iterations, bg }; }).filter(Boolean))); await page.waitForTimeout(80); }
  await task; await until(page, () => false, 2.5); await shot(page, `${OUT}/show.png`);
  const light = await page.evaluate(() => window.__light), most = flashes(light), fast = css.filter((a) => a.ms < 333 && a.times > 3), white = css.filter((a) => /rgb\(255, 255, 255\)/.test(a.bg)), rate = light.length / Math.max(1, light[light.length - 1][0] - light[0][0]);
  if (most > 3) throw new Error(`${most} flashes in one second`); if (fast.length) throw new Error(`fast blinking layer: ${short(fast[0])}`); if (white.length) throw new Error(`full white layer: ${short(white[0])}`);
  await closeReveal(page, from); return `at most ${most} a second (${rate.toFixed(0)} looks a second, brightness ${Math.min(...light.map((l) => l[1])).toFixed(2)} to ${Math.max(...light.map((l) => l[1])).toFixed(2)})`;
});
add('show', 'one tap skips the show', async (page) => {
  const from = await hook(page); await chainTo(page, 4); if ((await state(page)).phase === 'choice') await dbg(page, 'choose', false); const said = [];
  if (await until(page, (i) => window.__rec.log.slice(i).some((e) => e.name === 'rarity:show'), 8, from)) { const t = await page.evaluate(() => window.__rec.t); await until(page, () => false, 0.25); await page.__f.tap(195, 300); await has(page, from, 'chain:haul', 8); const dt = (await page.evaluate(() => window.__rec.t)) - t; said.push(`world show gone after ${dt.toFixed(1)} s`); if (dt > 2.2) throw new Error(`a tap did not shorten the rarity show (${dt.toFixed(1)} s)`); } else throw new Error('no rarity:show');
  await need(page, 'the catch screen', () => document.querySelector('.haul'), 5); await until(page, () => false, 0.2); if (await page.evaluate(() => !document.querySelector('.haul.is-ready'))) { await page.__f.tap(195, 250); if (!(await until(page, () => document.querySelector('.haul.is-ready'), 0.6))) throw new Error('a tap did not finish the sum'); }
  said.push('sum skipped'); await closeReveal(page, from); return said.join(', ');
});
add('show', 'calm effects', async (page) => {
  const on = await page.evaluate(() => ({ state: window.__game.state.settings?.calm, cls: document.documentElement.classList.contains('is-calm') }));
  if (!on.state && !on.cls) throw new Error('prefers-reduced-motion does not turn calm effects on'); await page.evaluate(WATCH); const from = await bigHaul(page); await until(page, () => false, 2.5);
  const most = flashes(await page.evaluate(() => window.__light)), rain = await page.evaluate(() => document.querySelectorAll('.haul__rain > *').length); await shot(page, `${OUT}/calm.png`); if (most > 1) throw new Error(`${most} flashes in a second in calm mode`); await closeReveal(page, from); return `on with reduced motion, ${most} flashes, ${rain} falling coins`;
}, '', { init: `(() => { const m = window.matchMedia.bind(window); window.matchMedia = (q) => (/prefers-reduced-motion/.test(q) ? { matches: /reduce\\b/.test(q), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : m(q)); })()` });

const group = arg('group'), only = arg('only');
for (const c of cases.filter((x) => (!group || x.group === group) && (!only || x.name.includes(only)))) {
  let page, ok = true, detail = '';
  try { page = await open(c.query, c.opt); detail = await c.fn(page); } catch (e) { ok = false; detail = String(e.message || e).split('\n')[0].slice(0, 300); if (page) await shot(page, `${OUT}/fail-${c.name.replace(/\W+/g, '-')}.png`); }
  if (page?.__errors.length) { ok = false; detail += ` | page error: ${page.__errors[0].replace(/\s+/g, ' ').slice(0, 200)}`; }
  rows.push([ok, c.name, detail]);
  console.log(`${ok ? 'PASS' : 'FAIL'} ${c.name}: ${detail}`);
  await page?.context().close();
}
const bad = rows.filter((r) => !r[0]).length;
console.log(`\nThe chain: ${rows.length - bad} of ${rows.length} pass. Pictures: ${OUT}`);
await g.close();
process.exit(bad ? 1 : 0);
