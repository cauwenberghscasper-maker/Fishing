#!/usr/bin/env node
// Size and content of a build against budget.json: total size, file count, plain file names, no outside addresses, no test code.
// (What loads before play is measured in a real page: tools/smoke.mjs.) Usage: node tools/check-budget.mjs [dist]
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, extname } from 'node:path';

const dist = process.argv[2] ?? 'dist', budget = JSON.parse(readFileSync('budget.json', 'utf8')), MB = 1048576;
const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
const files = walk(dist).map((p) => ({ path: relative(dist, p), size: statSync(p).size }));
let failed = false;
const check = (ok, label) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${label}`); if (!ok) failed = true; };

const total = files.reduce((a, f) => a + f.size, 0) / MB;
check(total <= budget.totalMB, `whole build ${total.toFixed(1)} MB (limit ${budget.totalMB})`);
if (total > budget.totalMB) {
  const dirs = {};
  for (const f of files) { const d = f.path.split('/').slice(0, 2).join('/'); dirs[d] = (dirs[d] ?? 0) + f.size; }
  console.log('  biggest: ' + Object.entries(dirs).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([d, s]) => `${d} ${(s / MB).toFixed(1)}`).join(', '));
}
check(files.length <= budget.maxFiles, `${files.length} files (limit ${budget.maxFiles})`);
const odd = files.filter((f) => !/^[\w./-]+$/.test(f.path)).map((f) => f.path);
check(!odd.length, `plain file names${odd.length ? ': ' + odd.slice(0, 3) : ''}`);

const text = files.filter((f) => ['.js', '.html', '.css', '.json'].includes(extname(f.path))).map((f) => [f.path, readFileSync(join(dist, f.path), 'utf8')]);
const hosts = new Map();
for (const [path, s] of text) for (const m of s.matchAll(/(?:https?|wss?):\/\/([a-z0-9.-]+\.[a-z]{2,})/gi)) if (!budget.allowedHosts.includes(m[1].toLowerCase())) hosts.set(m[1], path);
check(!hosts.size, `outside addresses: ${hosts.size ? [...hosts].map(([h, f]) => `${h} (${f})`).join(', ') : 'none'}`);
const bad = text.filter(([, s]) => /supabase|TEST AD \(/i.test(s)).map(([p]) => p);
check(!bad.length, `no Supabase and no test ads inside${bad.length ? ': ' + bad : ''}`);
process.exit(failed ? 1 : 0);
