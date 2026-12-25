#!/usr/bin/env node
// Fast tests of src/portal in Node with a pretend page and Bridge: every way a site can misbehave. Usage: node tools/portal-unit.mjs
// Each scenario runs in its own worker, because the portal keeps its state in the module.
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const save = (coins, lastSeen = 100, version = 5) => JSON.stringify({ version, coins, lastSeen });

/** A page with (or without) a Bridge. o: { bridge, id, store, initMs, initFails, readFails, ads: [states], host, query } */
function page(o) {
  const store = new Map(Object.entries(o.store ?? {})), local = new Map(Object.entries(o.local ?? {})), handlers = {}, sent = [], tracked = [], writes = [];
  const doc = { hidden: false, listeners: [], addEventListener: (e, f) => doc.listeners.push(f) };
  const on = (e, f) => (handlers[e] ??= new Set()).add(f), off = (e, f) => handlers[e]?.delete(f), fire = (e, v) => [...(handlers[e] ?? [])].forEach((f) => f(v));
  const play = (e, states) => states.forEach((s, i) => setTimeout(() => fire(e, s), 10 * (i + 1)));
  let up = false, reads = 0;
  const guard = () => { if (!up) throw new Error('used before initialize'); };
  const bridge = {
    EVENT_NAME: { PAUSE_STATE_CHANGED: 'p', AUDIO_STATE_CHANGED: 'a', INTERSTITIAL_STATE_CHANGED: 'i', REWARDED_STATE_CHANGED: 'r' },
    initialize: async () => { await sleep(o.initMs ?? 0); if (o.initFails) throw new Error('no'); up = true; },
    setGameLoadingProgress: guard,
    platform: { id: o.id ?? 'playgama', isAudioEnabled: o.audio ?? true, on, off, sendMessage: (m) => { guard(); sent.push(m); return Promise.resolve(); } },
    analytics: { send: (n, d) => tracked.push([n, d]) },
    storage: {
      get: async (k) => { guard(); reads++; if (o.readFails === true || reads <= (o.readFails ?? 0)) throw new Error('offline'); return k.map((x) => store.get(x) ?? null); },
      set: async (k, v) => { guard(); writes.push(k); k.forEach((x, i) => store.set(x, v[i])); }, delete: async (k) => k.forEach((x) => store.delete(x)),
    },
    advertisement: { isRewardedSupported: o.rewarded ?? true, isInterstitialSupported: true, on, off, shown: [],
      showRewarded(p) { this.shown.push(p); play('r', o.ads ?? ['loading', 'opened', 'rewarded', 'closed']); }, showInterstitial(p) { this.shown.push(p); play('i', o.breaks ?? ['loading', 'opened', 'closed']); } },
  };
  Object.assign(globalThis, { document: doc, window: globalThis, location: { hostname: o.host ?? 'games.playgama.com', search: o.query ?? '' }, matchMedia: () => ({ matches: true }), __TEST_BUILD__: o.testBuild ?? false,
    localStorage: { getItem: (k) => { if (o.noLocal) throw new Error('blocked'); return local.get(k) ?? null; }, setItem: (k, v) => { if (o.noLocal) throw new Error('blocked'); local.set(k, v); }, removeItem: (k) => local.delete(k) } });
  if (o.bridge !== false) globalThis.bridge = bridge;
  return { store, local, sent, tracked, writes, ads: bridge.advertisement, fire, o, tab: (h) => { doc.hidden = h; doc.listeners.forEach((f) => f()); } };
}

const S = {
  'start: ready once, level messages in order': async (is) => {
    const g = page({}), p = await load(); await p.initPortal();
    p.gameplayStart(); p.gameplayStart(); p.gameplayStop(); p.gameplayStart(); p.gameReady(); p.gameReady();
    is(g.sent.join(), 'level_started,level_paused,level_resumed,game_ready');
  },
  'slow site: play starts after 6 s, messages arrive later, old save stays': async (is) => {
    const g = page({ initMs: 7000, store: { 'fishing-v2': save(900) } }), p = await load(), t = Date.now(); await p.initPortal();
    is(Date.now() - t < 6500, true, 'not kept waiting'); is(await p.loadSave(), null); is(p.saveUnknown(), true); p.gameReady(); is(g.sent.length, 0);
    await p.writeSave(save(1), { now: true }); await sleep(1500);
    is(g.store.get('fishing-v2'), save(900), 'old save untouched'); is(g.sent.join(), 'game_ready');
  },
  'broken site: the game still starts and nothing throws': async (is) => {
    page({ initFails: true }); const p = await load(); await p.initPortal(); p.gameReady(); p.track('x'); is(p.canReward('tide_chest'), false); is(await p.rewarded('tide_chest'), false); await p.breakAd('after_haul'); is(await p.loadSave(), null); is(p.saveUnknown(), true);
  },
  'unreadable save: never written over': async (is) => {
    const g = page({ readFails: 4, store: { 'fishing-v2': save(900) } }), p = await load(); await p.initPortal();
    is(await p.loadSave(), null); is(p.saveUnknown(), true);
    await p.writeSave(save(1), { now: true }); is(g.writes.length, 0, 'no write while unreadable');
    await p.writeSave(save(2), { now: true }); is(g.store.get('fishing-v2'), save(900)); is(g.writes.length, 0, 'found again: left alone');
  },
  'unreadable at first, but a new player: saves after all': async (is) => {
    const g = page({ readFails: 3 }), p = await load(); await p.initPortal(); await p.loadSave(); is(p.saveUnknown(), true);
    await p.writeSave(save(5), { now: true }); is(g.store.get('fishing-v2'), save(5)); is(p.saveUnknown(), false);
  },
  'one bad read is tried again': async (is) => { page({ readFails: 1, store: { 'fishing-v2': save(7) } }); const p = await load(); await p.initPortal(); is(await p.loadSave(), save(7)); is(p.saveUnknown(), false); },
  'site: localStorage is never touched': async (is) => {
    const g = page({ local: { 'fishing-v2': save(1) } }), p = await load(); await p.initPortal(); is(await p.loadSave(), null); await p.writeSave(save(2), { now: true }); is(g.local.get('fishing-v2'), save(1)); is(g.local.size, 1); is(g.store.get('fishing-v2'), save(2));
  },
  'own page: the old localStorage save moves to Bridge': async (is) => {
    const g = page({ id: 'mock', local: { 'fishing-v2': save(400, 200, 3) }, store: { 'fishing-v2': save(1, 50) } }), p = await load(); await p.initPortal(); is(await p.loadSave(), save(400, 200, 3));
    await p.writeSave(save(400, 300), { now: true }); is(g.store.get('fishing-v2'), save(400, 300)); is(g.store.get('fishing-v2-before'), save(400, 200, 3), 'old format kept');
  },
  'no site: localStorage, and quiet without it': async (is) => {
    const g = page({ bridge: false, local: { 'fishing-v2': save(3) } }), p = await load(); await p.initPortal(); is(await p.loadSave(), save(3)); await p.writeSave(save(4), { now: true }); is(g.local.get('fishing-v2'), save(4));
    g.o.noLocal = true; await p.writeSave(save(5), { now: true }); is(await p.loadSave(), null); is(p.canReward('double_haul'), false); await p.clearSave();
  },
  'saves: many changes become few writes, the last one wins': async (is) => {
    const g = page({}), p = await load(); await p.initPortal(); await p.loadSave(); const t = Date.now(); let i = 0;
    while (Date.now() - t < 6000) { p.writeSave(save(++i)); await sleep(300); if (g.writes.length === 0 && i === 3) await sleep(1200); }
    await sleep(10500); is(g.writes.length <= 3, true, `writes: ${g.writes.length}`); is(g.store.get('fishing-v2'), save(i)); p.writeSave(save(i)); await sleep(1100); is(g.writes.length <= 3, true, 'same text again: no write');
  },
  'rewarded: only for a watched ad': async (is) => {
    const g = page({}), p = await load(); await p.initPortal(); const seen = []; p.onPlatformState((s) => seen.push(`${s.paused}${s.audio}`)); p.gameplayStart();
    is(await p.rewarded('double_haul'), true); is(seen.join(), 'falsetrue,truefalse,falsetrue', 'paused and silent during the ad'); is(g.sent.join(), 'level_started,level_paused,level_resumed');
    g.o.ads = ['loading', 'opened', 'closed']; is(await p.rewarded('double_haul'), false, 'closed early'); g.o.ads = ['failed']; is(await p.rewarded('double_haul'), false, 'failed');
    is(await p.rewarded('tide_chest'), false); g.o.ads = undefined; is(await p.rewarded('tide_chest'), true); is(p.canReward('tide_chest'), false, 'five minutes'); is(p.canReward('nonsense'), false);
  },
  'rewarded: a site that never answers gives up': async (is) => { page({ ads: [] }); const p = await load(); await p.initPortal(); const t = Date.now(); is(await p.rewarded('double_haul'), false); is(Date.now() - t < 9000, true); },
  'rewarded: an ad that comes after we gave up pays its own button once, nothing else': async (is) => {
    const g = page({ ads: [] }), p = await load(); await p.initPortal(); is(await p.rewarded('double_haul'), false); is(p.canReward('idle_double'), false, 'no second ad while the first may still come');
    for (const s of ['opened', 'rewarded', 'closed']) g.fire('r', s);
    g.o.ads = ['failed']; is(await p.rewarded('idle_double'), false, 'not for another button'); is(await p.rewarded('double_haul'), true, 'the reward it earned'); is(await p.rewarded('double_haul'), false, 'once');
  },
  'rescue: not after every failure': async (is) => {
    page({}); const p = await load(); await p.initPortal(); const { chainLost } = await import('../src/portal/ads.js');
    is(p.canReward('save_chain'), true); chainLost(true); is(p.canReward('save_chain'), false, 'the next failure'); is(await p.rewarded('save_chain'), true, 'the offer just made still works'); chainLost(false); is(p.canReward('save_chain'), true);
  },
  'break ads: none in the first 4 hauls, none right after a rewarded ad': async (is) => {
    const g = page({}), p = await load(); await p.initPortal(); const haul = async () => { const a = p.breakAd('after_haul'), b = p.breakAd('after_haul'); is(a, b, 'asked twice: one ad'); await a; await sleep(520); };
    for (let i = 0; i < 4; i++) await haul(); is(g.ads.shown.length, 0);
    await haul(); is(g.ads.shown.join(), 'after_haul'); await p.rewarded('double_haul'); await haul(); is(g.ads.shown.length, 2); g.o.breaks = []; await haul(); is(g.ads.shown.length, 3, 'skipped silently, still resolves');
  },
  'pause and sound: site, tab and start state': async (is) => {
    const g = page({ audio: false }), p = await load(); await p.initPortal(); let s; p.onPlatformState((x) => { s = `${x.paused}/${x.audio}`; });
    is(s, 'false/false', 'starts muted'); g.fire('a', true); is(s, 'false/true'); g.fire('p', true); is(s, 'true/true'); g.tab(true); is(s, 'true/false'); g.fire('p', false); is(s, 'true/false'); g.tab(false); is(s, 'false/true');
  },
  'test ads: only in a test build on localhost': async (is) => { page({ query: '?fakeads=1', host: 'localhost', bridge: false }); const p = await load(); await p.initPortal(); is(p.canReward('double_haul'), false); },
  'test ads: not on a site, even in a test build': async (is) => { page({ query: '?fakeads=1', testBuild: true, bridge: false }); const p = await load(); await p.initPortal(); is(p.canReward('double_haul'), false); },
  'analytics: flat data only': async (is) => { const g = page({}), p = await load(); await p.initPortal(); p.track('chain_haul', { count: 3, bad: {}, nan: NaN, ok: true, fish: 'tuna' }); is(JSON.stringify(g.tracked), '[["chain_haul",{"count":3,"ok":true,"fish":"tuna"}]]'); },
};
const load = () => import('../src/portal/index.js');

if (isMainThread) {
  const results = await Promise.all(Object.keys(S).map((name) => new Promise((res) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: name, stdout: true, stderr: true });
    w.on('message', (bad) => { res([name, bad]); w.terminate(); }); w.on('error', (e) => res([name, [e.message]]));
  })));
  for (const [name, bad] of results) console.log(`${bad.length ? 'FAIL' : 'PASS'} ${name}${bad.length ? ': ' + bad.join('; ') : ''}`);
  process.exit(results.some(([, bad]) => bad.length) ? 1 : 0);
} else {
  const bad = [], is = (a, b, what = '') => { if (a !== b) bad.push(`${what} got ${a}, wanted ${b}`.trim()); };
  try { await S[workerData](is); } catch (e) { bad.push(e.stack.split('\n').slice(0, 2).join(' ')); }
  parentPort.postMessage(bad);
}
