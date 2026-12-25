// Repository development only. No global current arc, no writes, no hooks.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });
const stop = message => { console.error(message); process.exit(1); };
const args = process.argv.slice(2);
const check = args[0] === '--check';
if (check) args.shift();
if (check && !args.length && (!existsSync('.git') ||
    !git('status', '--porcelain', '--', 'src', 'scripts', 'package.json', 'package-lock.json'))) process.exit(0);
if (args.length !== 1 || !/^(?:arc-)?\d{1,6}$/.test(args[0]))
  stop('Select the work: npm run ready -- <number> before editing; npm run check -- <number> for product changes.');
const id = 'arc-' + args[0].replace(/^arc-/, '').padStart(6, '0');
const entry = fileURLToPath(new URL('../src/composition/arc-loop.ts', import.meta.url));
const arc = JSON.parse(execFileSync(process.execPath, [entry, 'arc', 'show', id, '--json'], {maxBuffer: 8 << 20}));
if (!['unknown', 'open'].includes(arc.position.verdict)) stop(`${id}: ${arc.position.verdict}. Select unfinished work.`);
const plans = arc.loops.flatMap(l => l.turns.map(t =>
  `.arc-loop/arcs/${id}/loops/${l.loopId}/turns/${t.turnId}/plan.json`));
if (!plans.length) stop(`${id}: no plan. Read memory list, then arc plan ${id} with the prediction, falsifier and relevant lessons.`);
for (const path of plans) {
  const stored = git('ls-tree', '--name-only', 'HEAD', '--', path).trim();
  if (!stored || git('show', `HEAD:${path}`) !== readFileSync(path, 'utf8'))
    stop(`${id}: commit the plan separately before implementation: ${path}`);
}
console.log(`${id}: ${arc.idealState}\n${plans.join('\n')}`);
