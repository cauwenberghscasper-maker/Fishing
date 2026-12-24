#!/usr/bin/env node
// Packages from dist/ (npm run build first): release/<slug>-<version>-playgama.zip and -wavedash.zip (folder: release/wavedash).
// Wavedash has no Bridge: its script tag becomes portal.js, a stand-in with the same calls, no ads and saves in the browser.
// Usage: node tools/pack.mjs   Nothing is uploaded.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const G = JSON.parse(readFileSync('game.launch.json', 'utf8')), { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const BRIDGE = /<script[^>]*bridge\.playgama\.com[^>]*><\/script>/;
const fail = (m) => { console.log(`FAIL ${m}`); process.exit(1); };
if (!existsSync('dist/index.html')) fail('no dist: run npm run build');
const title = readFileSync('src/portal/index.js', 'utf8').match(/GAME_TITLE = '([^']+)'/)[1];
if (G.title !== title) fail(`game.launch.json says "${G.title}", the game says "${title}" (Playgama 3.5.1)`);
mkdirSync('release', { recursive: true });

function zip(dir, site) {
  const file = resolve(`release/${G.slug}-${version}-${site}.zip`);
  rmSync(file, { force: true });
  execFileSync('zip', ['-qrX', file, '.', '-x', '*.DS_Store'], { cwd: dir });
  const inside = execFileSync('unzip', ['-Z1', file], { encoding: 'utf8' }).split('\n');
  if (!inside.includes('index.html')) fail(`${site}: index.html is not at the top`);
  if (site === 'playgama' && !inside.includes('playgama-bridge-config.json')) fail('playgama: no Bridge config at the top');
  console.log(`PASS ${site}: ${file} (${(statSync(file).size / 1048576).toFixed(1)} MB)`);
}
zip('dist', 'playgama');

const dir = 'release/wavedash';
rmSync(dir, { recursive: true, force: true });
cpSync('dist', dir, { recursive: true });
const page = join(dir, 'index.html'), html = readFileSync(page, 'utf8');
if (!BRIDGE.test(html)) fail('no Bridge script in dist/index.html');
writeFileSync(page, html.replace(BRIDGE, '<script src="./portal.js"></script>'));
writeFileSync(join(dir, 'portal.js'), `window.__PORTAL = ${JSON.stringify({ id: 'wavedash', game: G.slug })};\n${readFileSync('tools/shims/base.js', 'utf8')}${readFileSync('tools/shims/wavedash.js', 'utf8')}`);
rmSync(join(dir, 'playgama-bridge-config.json'), { force: true });
zip(dir, 'wavedash');
