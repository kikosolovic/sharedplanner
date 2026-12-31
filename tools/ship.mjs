// Tests, gives sw.js a new version, commits and pushes. GitHub Pages then serves it within a few minutes.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const run = (cmd, ...args) => execFileSync(cmd, args, { stdio: 'inherit' }), git = (...a) => run('git', ...a), out = (...a) => execFileSync('git', a, { encoding: 'utf8' });

run(process.execPath, '--test', 'tests/rules.test.mjs');
const sw = readFileSync('sw.js', 'utf8'), files = JSON.parse(sw.match(/const FILES = (\[[^\]]*\])/)[1].replace(/'/g, '"')).filter(f => f !== './'), hash = createHash('sha256');
for (const f of files) hash.update(f).update(readFileSync(f)); hash.update(sw.replace(/VERSION = '.*'/, ''));
writeFileSync('sw.js', sw.replace(/VERSION = '.*'/, `VERSION = '${hash.digest('hex').slice(0, 12)}'`));
git('add', '-A');
const bad = out('diff', '--cached', '--name-only').split('\n').filter(f => /backup-.*\.json$|serviceAccount|\.env|^reference\//i.test(f)); if (bad.length) { console.error('This must not be published: ' + bad.join(', ')); process.exit(1); }
if (out('status', '--porcelain').trim()) git('commit', '-m', process.argv.slice(2).join(' ') || 'Update the planner', '-m', 'Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>');
git('push', '-u', 'origin', 'HEAD:main');
