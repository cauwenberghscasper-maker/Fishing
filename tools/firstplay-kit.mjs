// Shared by the play tests (firstplay-test, chain-test, look): build, serve, a phone page, real touches, game time.
// Uses tools/browser.mjs and tools/serve.mjs when they are there (they stand in for the Playgama Bridge script).
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { readFile, mkdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const sister = (f) => (existsSync(join(ROOT, 'tools', f)) ? import(pathToFileURL(join(ROOT, 'tools', f)).href) : null);
export const arg = (name, fallback) => { const hit = process.argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`)); return hit ? (hit.split('=')[1] ?? true) : fallback; };

/** The folder to test: --dist=..., else a fresh test build (test builds understand ?fakeads=1). */
export function build() {
  if (arg('dist')) return String(arg('dist'));
  const out = process.env.TEST_DIST || '/tmp/sound-agent/dist';
  if (!arg('nobuild')) execFileSync('npx', ['vite', 'build', '--mode', 'test', '--outDir', out, '--emptyOutDir', '--logLevel', 'error'], { cwd: ROOT, stdio: 'inherit' });
  return out;
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.wasm': 'application/wasm' };
async function serveHere(root) {
  const s = createServer(async (req, res) => {
    const f = join(root, normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^(\.\.[/\\])+/, '').replace(/\/$/, '/index.html'));
    try { const b = await readFile(f); res.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }).end(b); } catch { res.writeHead(404).end(); }
  });
  await new Promise((r) => s.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${s.address().port}/`, close: () => s.close() };
}

export async function start(dist = build()) {
  const lib = await sister('browser.mjs'), files = await sister('serve.mjs');
  const server = await (files?.serve ?? serveHere)(dist);
  let chromium;
  try { ({ chromium } = await import('playwright-core')); } catch { ({ chromium } = createRequire(process.env.PLAYWRIGHT_FROM || '/home/claude/fragile-flight/package.json')('playwright-core')); }
  const executablePath = [process.env.CHROMIUM_PATH, '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => p && existsSync(p));
  const browser = await chromium.launch({ executablePath, args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  return {
    server, browser,
    /** A new player. The returned page has __errors. */
    async page({ width = 390, height = 844, query = '', init, context } = {}) {
      const ctx = context || await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, hasTouch: true, isMobile: width < 900 });
      const page = await ctx.newPage(), origin = new URL(server.url).origin;
      page.__errors = [];
      page.on('pageerror', (e) => page.__errors.push(String(e.stack || e).slice(0, 300)));
      page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) page.__errors.push(m.text().slice(0, 300)); });
      await page.addInitScript(RECORDER);
      if (init) await page.addInitScript(init);
      await page.route('**/*', (route) => {
        const u = new URL(route.request().url());
        if (u.origin === origin || /^(data|blob):$/.test(u.protocol)) return route.continue();
        if (u.host === 'bridge.playgama.com' && lib?.MOCK_BRIDGE) return route.fulfill({ contentType: 'text/javascript', body: lib.MOCK_BRIDGE });
        return route.abort();
      });
      page.__t0 = Date.now();
      await page.goto(server.url + query);
      return page;
    },
    async close() { await browser.close(); server.close(); },
  };
}

// Runs in the page before the game: writes down every event with the game's own clock. Software WebGL is many
// times slower than a phone, so a stopwatch would lie. The clock adds up frames, each at most as long as the game allows (?maxdt).
function recorderSource() {
  const rec = window.__rec = { t: 0, log: [], frames: 0, ready: false };
  let last = performance.now();
  const most = Number(new URLSearchParams(location.search).get('maxdt')) || 0.05;
  const step = (now) => { const dt = Math.min(most, (now - last) / 1000); last = now; rec.frames++; if (rec.ready) rec.t += dt; hook(); requestAnimationFrame(step); };
  requestAnimationFrame(step);
  let bus = null;
  function hook() {
    const game = window.__game;
    if (!game || bus) return;
    bus = game.events; rec.ready = true; rec.loadMs = Math.round(performance.now());
    const emit = bus.emit;
    bus.emit = (name, p) => {
      if (!/^(fight:update|fish:spawn|fish:despawn|sea:|idle:|profile:)/.test(name)) {
        let data = null;
        try { data = JSON.parse(JSON.stringify(p ?? null, (k, v) => (k === 'object' ? undefined : v))); } catch { /* not plain data */ }
        rec.log.push({ t: +rec.t.toFixed(2), name, data, coins: game.state.profile?.coins ?? null });
      }
      return emit(name, p);
    };
  }
}
export const RECORDER = `(${recorderSource})()`;

export const log = (page, name) => page.evaluate((n) => (n ? window.__rec.log.filter((e) => e.name === n) : window.__rec.log), name);
export const ready = (page, timeout = 90000) => page.waitForFunction(() => window.__rec?.ready && (window.__gameReady ?? true), null, { timeout });
export const gameTime = (page) => page.evaluate(() => window.__rec.t);
/** Wait until fn(page state) is true, measured in game seconds. False when time is up. */
export async function until(page, fn, seconds, param, every = 120) {
  const t0 = await gameTime(page), real = Date.now();
  while (true) {
    if (await page.evaluate(fn, param)) return true;
    if ((await gameTime(page)) - t0 > seconds || Date.now() - real > seconds * 12000) return false;
    await page.waitForTimeout(every);
  }
}
export async function shot(page, file) { await mkdir(dirname(file), { recursive: true }); await page.screenshot({ path: file }).catch(() => {}); }

/** One finger on the glass, through the browser's own touch input (no clicks made up in the page). */
export async function finger(page) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  let held = false;
  return {
    get held() { return held; },
    async down(x, y) { held = true; await send('touchStart', [{ x, y }]); },
    async move(x, y) { await send('touchMove', [{ x, y }]); },
    async up() { if (held) { held = false; await send('touchEnd', []); } },
    async tap(x, y, ms = 60) { await this.down(x, y); await page.waitForTimeout(ms); await this.up(); },
  };
}

/** The buttons a player can really press now: visible, on the screen and not covered. */
export const buttons = (page) => page.evaluate(() => [...document.querySelectorAll('button, .btn, [role="button"]')].map((el) => {
  const r = el.getBoundingClientRect(), s = getComputedStyle(el), x = r.x + r.width / 2, y = r.y + r.height / 2;
  if (r.width < 8 || r.height < 8 || s.visibility === 'hidden' || +s.opacity < 0.2 || el.disabled || x < 0 || y < 0 || x > innerWidth || y > innerHeight) return null;
  const top = document.elementFromPoint(x, y);
  return { text: (el.innerText || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim(), cls: String(el.className), id: el.id, act: el.dataset.act || '', x, y, w: r.width, h: r.height, free: Boolean(top && (el === top || el.contains(top))), over: top && !el.contains(top) ? `${top.tagName}.${top.className}`.slice(0, 80) : '' };
}).filter(Boolean));

export function report(title, rows) {
  const w = Math.max(...rows.map((r) => r[1].length));
  console.log(`\n${title}`);
  for (const [ok, what, detail = ''] of rows) console.log(`  ${ok === null ? 'note' : ok ? 'PASS' : 'FAIL'}  ${what.padEnd(w)}  ${detail}`);
  return rows.filter((r) => r[0] === false).length;
}
