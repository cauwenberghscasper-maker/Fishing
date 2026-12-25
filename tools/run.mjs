#!/usr/bin/env node
// npm run check: build, rules, size, start in four windows.   npm run ship: that, every play and site test, both packages.
// One line per step; full output in artifacts/run/<step>.log. check runs every step and then says what failed; ship stops
// before the packages when a test failed. Browser steps take /tmp/browser.lock themselves: never start this with flock (it would wait for itself).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const ship = process.argv[2] === 'ship', { version } = JSON.parse(readFileSync('package.json', 'utf8'));
mkdirSync('artifacts/run', { recursive: true });
let failed = 0;
function step(name, cmd, args) {
  const t = Date.now(), r = spawnSync(cmd, args, { encoding: 'utf8', timeout: 15 * 60000, maxBuffer: 1 << 28 }), out = (r.stdout ?? '') + (r.stderr ?? ''), ok = r.status === 0;
  writeFileSync(`artifacts/run/${name}.log`, out);
  if (!ok) failed++;
  const lines = out.split('\n').filter((l) => /^(FAIL| {2}biggest)|rror:/.test(l)).slice(0, 8).map((l) => '\n  ' + l.slice(0, 260)).join('');
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${Math.round((Date.now() - t) / 1000)} s${ok ? '' : lines || '\n  ' + (out.trim().slice(-300) || String(r.error ?? 'stopped'))}`);
  return ok;
}
const node = (name, file, ...a) => step(name, 'node', [`tools/${file}`, ...a]);
const page = (name, file, ...a) => step(name, 'flock', ['/tmp/browser.lock', 'timeout', '600', 'node', `tools/${file}`, ...a]);

if (!step('build', 'npx', ['vite', 'build', '--logLevel', 'warn'])) process.exit(1);
node('rules', 'known-mistakes.mjs');
node('size', 'check-budget.mjs');
node('portal', 'portal-unit.mjs');
node('tricks', 'tricks-unit.mjs');
page('start', 'smoke.mjs');
if (ship) {
  step('test-build', 'npx', ['vite', 'build', '--mode', 'test', '--logLevel', 'warn']);
  page('site', 'portal-test.mjs');
  for (const f of ['firstplay-test.mjs', 'chain-test.mjs']) if (existsSync(`tools/${f}`)) page(f.replace('-test.mjs', ''), f); else console.log(`SKIP ${f} is not there yet`);
  if (!failed) { node('pack', 'pack.mjs'); page('wavedash', 'wavedash-test.mjs'); }
}
console.log(failed ? `NOT READY ${version}: ${failed} step(s) failed, logs in artifacts/run` : `${ship ? 'READY' : 'OK'} ${version}${ship ? ': release/*.zip. Nothing was uploaded.' : ''}`);
process.exit(failed ? 1 : 0);
