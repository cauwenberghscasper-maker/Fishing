import { defineConfig } from 'vite';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const read = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
const version = JSON.parse(read('./package.json')).version;
const title = read('./src/portal/index.js').match(/GAME_TITLE = '([^']+)'/)[1];

// Build stamp in Settings, so anyone can tell at a glance whether their phone has the newest version.
let sha = 'dev';
try { sha = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() || 'dev'; } catch { /* no git: fine */ }
const stamp = `${version} · ${new Date().toISOString().slice(0, 10)} · ${sha}`;

// Playgama required step 2: the Bridge script is the first script in <head>, blocking, and nothing of the game shows
// before it answered (src/main.js adds .portal-ready; the animation is the way out if even that file fails to load).
const BRIDGE = 'https://bridge.playgama.com/v2/stable/playgama-bridge.js';
const portalPage = {
  name: 'portal-page',
  transformIndexHtml: {
    order: 'pre',
    handler: (html, ctx) => {
      const page = html.replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`);
      if (ctx.server) return page; // dev server: no site, so no outside script
      return page.replace(/<head>/, `<head>
    <script src="${BRIDGE}"></script>
    <style>html:not(.portal-ready) body { visibility: hidden; animation: portal-show 0s 9s forwards; } @keyframes portal-show { to { visibility: visible; } }</style>`);
    },
  },
};

// Relative base: the same build runs from a zip, any site folder and https://<user>.github.io/Fishing/
export default defineConfig(({ command, mode }) => ({
  base: './',
  plugins: [portalPage],
  define: {
    __BUILD__: JSON.stringify(stamp),
    __TEST_BUILD__: JSON.stringify(command === 'serve' || mode === 'test'), // test ads: never in a site build
    __NET__: JSON.stringify(process.env.NET === '1'),
  },
  build: {
    outDir: mode === 'test' ? 'dist-test' : 'dist',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1500,
  },
  server: { port: 5173 },
}));
