// Shared by every browser test: a headless Chrome with software WebGL and a stand-in for the Playgama Bridge script,
// so tests need no network. Run tests as: flock /tmp/browser.lock timeout 120 node tools/<test>.mjs
import { gzipSync } from 'node:zlib'; // game sites send text files compressed, so they are counted that way
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';

// Saves live in localStorage under "mock:", so they survive a reload and are told apart from saves the game writes itself.
// window.__mock (set with addInitScript) changes the site: { id, initMs, readFails, rewarded, breaks }.
export const MOCK_BRIDGE = `(function () {
  const o = window.__mock || {}, h = {}, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), ev = (window.__bridgeCalls = []);
  const on = (e, f) => (h[e] = h[e] || new Set()).add(f), off = (e, f) => h[e] && h[e].delete(f), fire = (e, v) => [...(h[e] || [])].forEach((f) => f(v));
  const play = (e, list) => list.forEach((s, i) => setTimeout(() => fire(e, s), 60 * (i + 1)));
  let up = false; const guard = (n) => { if (!up) console.error('Bridge used before initialize: ' + n); };
  window.bridge = { __fire: fire,
    EVENT_NAME: { PAUSE_STATE_CHANGED: 'p', AUDIO_STATE_CHANGED: 'a', INTERSTITIAL_STATE_CHANGED: 'i', REWARDED_STATE_CHANGED: 'r' },
    initialize: () => sleep(o.initMs || 20).then(() => { up = true; ev.push('initialize'); }),
    setGameLoadingProgress: (p) => { guard('progress'); ev.push('progress:' + p); },
    device: { type: matchMedia('(pointer: coarse)').matches ? 'mobile' : 'desktop' },
    platform: { id: o.id || 'playgama', language: 'en', isAudioEnabled: o.audio !== false, isExternalLinksAllowed: false, on, off, sendMessage: (m) => { guard(m); ev.push('msg:' + m); return Promise.resolve(); } },
    analytics: { send: (n, d) => { guard(n); ev.push('track:' + n); } },
    storage: { get: (k) => { guard('get'); ev.push('get'); return o.readFails ? Promise.reject(new Error('offline')) : Promise.resolve(k.map((x) => localStorage.getItem('mock:' + x))); },
      set: (k, v) => { guard('set'); ev.push('set'); k.forEach((x, i) => localStorage.setItem('mock:' + x, v[i])); return Promise.resolve(); },
      delete: (k) => { k.forEach((x) => localStorage.removeItem('mock:' + x)); return Promise.resolve(); } },
    advertisement: { isInterstitialSupported: true, isRewardedSupported: o.rewarded !== false, on, off,
      showInterstitial: (p) => { ev.push('break:' + p); play('i', o.breaks || ['opened', 'closed']); }, showRewarded: (p) => { ev.push('rewarded:' + p); play('r', ['opened', 'rewarded', 'closed']); } } };
})();`;

async function chromiumOf() {
  try { return (await import('playwright-core')).chromium; } catch { /* not installed here */ }
  const from = [process.env.PLAYWRIGHT_FROM, '/home/claude/fragile-flight/package.json'].find((p) => p && existsSync(p)); // a neighbour project that has it
  if (!from) throw new Error('No playwright-core: run npm install');
  return createRequire(from)('playwright-core').chromium;
}

export async function launch() {
  const executablePath = [process.env.CHROMIUM_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => p && existsSync(p));
  return (await chromiumOf()).launch({ executablePath, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
}

/**
 * A page on the built game. It collects page.__errors, page.__outside (hosts asked for besides Bridge) and page.__bytes().
 * mock: the site's behaviour (above); bridge: false = the script is blocked; init: extra code before the page's own.
 */
export async function openGame(browser, url, viewport = { width: 390, height: 844 }, { mock = {}, bridge = true, init, ...context } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: true, isMobile: viewport.width < 900, ...context }), page = await ctx.newPage(), origin = new URL(url).origin;
  let bytes = 0;
  const waiting = [];
  Object.assign(page, { __errors: [], __outside: new Set(), __missing: [], __bytes: async () => { await Promise.allSettled(waiting); return bytes; } });
  page.on('pageerror', (e) => page.__errors.push(String(e.message || e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) page.__errors.push(m.text()); });
  page.on('response', (r) => { if (r.url().startsWith(origin)) { if (r.status() === 404) page.__missing.push(new URL(r.url()).pathname); waiting.push(r.body().then((b) => { bytes += /\.(js|css|json|html|svg)$|\/$/.test(new URL(r.url()).pathname) ? gzipSync(b).length : b.length; }, () => {})); } });
  await page.addInitScript((m) => { window.__mock = m; }, mock);
  if (init) await page.addInitScript(init);
  await page.route('**/*', (route) => {
    const u = new URL(route.request().url());
    if (u.origin === origin || /^(data|blob):$/.test(u.protocol)) return route.continue();
    if (u.host === 'bridge.playgama.com') return bridge ? route.fulfill({ contentType: 'text/javascript', body: MOCK_BRIDGE }) : route.abort();
    page.__outside.add(u.host);
    return route.abort();
  });
  return page;
}
export const isReady = (page, timeout = 90000) => page.waitForFunction(() => window.__gameReady === true, null, { timeout });
