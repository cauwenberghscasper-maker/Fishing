#!/usr/bin/env node
// Real reasons a game was sent back before (numbers: Playgama game requirements), as a check on every build.
// Usage: node tools/known-mistakes.mjs [dist]. Found a new one? Add a line here.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const dist = process.argv[2] ?? 'dist';
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
const src = walk('src').filter((f) => /\.(js|css)$/.test(f)).map((f) => [f, readFileSync(f, 'utf8')]);
const code = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const grep = (re, skip) => src.filter(([f, s]) => !skip?.test(f) && re.test(code(s))).map(([f]) => f);
let failed = false;
const check = (id, bad, label) => { const list = Array.isArray(bad) ? bad : bad ? [''] : []; if (list.length) failed = true; console.log(`${list.length ? 'FAIL' : 'PASS'} ${id} ${label}${list.filter(Boolean).length ? ': ' + list.join(', ') : ''}`); };

const html = existsSync(join(dist, 'index.html')) ? readFileSync(join(dist, 'index.html'), 'utf8') : '';
const first = html.match(/<script[^>]*>/i)?.[0] ?? '';
const title = readFileSync('src/portal/index.js', 'utf8').match(/GAME_TITLE = '([^']+)'/)[1];
let config = null;
try { config = JSON.parse(readFileSync(join(dist, 'playgama-bridge-config.json'), 'utf8')); } catch { /* checked below */ }

check('1.1.2', !/bridge\.playgama\.com\/v2\/stable\/playgama-bridge\.js/.test(first) || /async|defer|module/.test(first), 'the Bridge script is the first one and blocking');
check('1.1.2', !config, 'playgama-bridge-config.json is in the build and valid');
check('1.1.2', ['save_chain', 'double_haul', 'idle_double', 'tide_chest'].filter((p) => !config?.advertisement?.rewarded?.placements?.some((x) => x.id === p)), 'every ad placement is in the config');
check('1.4.5', !/user-select:\s*none/.test(html), 'a long press selects no text');
check('1.5.2', grep(/['"]Escape['"]|keyCode\s*===?\s*27/), 'the Esc key is not used');
check('3.2.1', grep(/\b(localStorage|sessionStorage|indexedDB|document\.cookie)\b/, /src\/portal\/storage\.js/), 'saves only through the portal');
check('3.3.2', grep(/createOscillator|OscillatorNode/), 'no sound made in code');
check('3.4.2', grep(/navigator\.languages?\b/), 'language never from the browser');
check('3.5.1', !html.includes(`<title>${title}</title>`), `page title is "${title}"`);
check('3.5.1', !src.some(([f, s]) => /src\/ui\//.test(f) && /GAME_TITLE/.test(s)), 'the title in the game comes from GAME_TITLE');
check('4.3.2', src.filter(([, s]) => /\p{Extended_Pictographic}/u.test(code(s).replace(/[©®™]/g, ''))).map(([f]) => f), 'no emoji as icons');
const drift = grep(/\.(rotation|position|scale)\.[xyz]\s*[+\-*]=\s*[^;]*\b(sin|cos)\b/);
if (drift.length) console.log(`NOTE KM8 motion added with += sin(): fine when the position is set again every frame, else it drifts: ${drift.join(', ')}`);
check('PORTAL', grep(/window\.bridge|playgama-bridge/, /src\/portal\//), 'Bridge only inside src/portal');
const words = [...src.filter(([f]) => f.endsWith('.js')).map(([f, s]) => [f, [...code(s).matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`([^`]*)`/g)].map((m) => m[1] ?? m[2] ?? m[3]).join('\n')]), ['public/data', walk('public/data').map((f) => readFileSync(f, 'utf8')).join('\n')], ['game.launch.json', existsSync('game.launch.json') ? readFileSync('game.launch.json', 'utf8') : '']];
check('STYLE', words.filter(([, s]) => s.includes('—')).map(([f]) => f), 'no em dashes in game text');
process.exit(failed ? 1 : 0);
