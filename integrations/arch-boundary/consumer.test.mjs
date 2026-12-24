import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';

// Explicit inputs only. Never attach a tool to the caller's project.
test('installed sensor on a32efc0; receipt survives revocation and uninstall', t => {
  const host = resolve(process.env.ARC_TGZ);
  const sensor = resolve(process.env.SENSOR_TGZ);
  const file = 'src/modules/evidence-delivery/index.ts';
  const source = readFileSync(join(process.env.ARCHIVE_ROOT, file), 'utf8');
  const revision = createHash('sha256').update(source).digest('hex');
  assert.equal(revision, '77092d11f8d2468a3cd189e6fb940514901a75aa36c2964f898388485040dbee');
  const cwd = mkdtempSync(join(tmpdir(), 'arch-boundary-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  writeFileSync(join(cwd, 'package.json'), '{"name":"pilot-consumer","private":true}');
  const exec = (command, ...args) => execFileSync(command, args, { cwd, encoding: 'utf8' });
  const npm = (...args) => exec('npm', ...args, '--ignore-scripts', '--no-audit', '--no-fund');
  const cli = (...args) => exec(join(cwd, 'node_modules/.bin/arc-loop'), ...args);
  const call = (...args) => JSON.parse(cli(...args, '--json'));
  // Saving the first connection sorts the defaults. Compare full records by ID.
  const active = () => call('tools', 'list').filter(r => r.state === 'active' && !r.issue)
    .sort((a, b) => a.id.localeCompare(b.id));
  const id = 'effect-boundary', pkg = '@arc-loop/arch-boundary';
  const present = () => existsSync(join(cwd, 'node_modules', pkg));
  npm('install', host);
  assert.equal(present(), false);
  const initial = active();
  assert.ok(initial.length && !initial.some(r => r.id === id));
  npm('install', sensor);
  assert.ok(present());
  assert.deepEqual(active(), initial);
  call('tools', 'add', pkg, '--tool', id);
  assert.deepEqual(active().map(r => r.id).sort(), [...initial.map(r => r.id), id].sort());
  assert.match(cli('tools', 'call', '--help'), /effect-boundary/);

  const key = ['arc-000001', 'loop-000001', 'turn-000001', 'run-000001'];
  const [arcId, loopId, turnId] = key;
  const criterion = 'Locate the provider decision in the supplied use case.';
  call('open', arcId, 'Review the measurement boundary', '--criteria', JSON.stringify([{ id: 'ISC-1', criterion }]));
  call('loop', arcId, loopId, 'Does the application own provider details?');
  call('turn', '--payload', JSON.stringify({ schemaVersion: 2, arcId, loopId, turnId,
    goal: criterion, observation: 'A project tool port is present.', hypothesis: 'The application still parses diagnostics.',
    intervention: 'Inspect the pinned module.', alternative: 'Only wiring selects Effect.', falsifier: 'No linked decision.',
    checks: [{ id: 'check-0001', criterion }] }));
  const start = call('run', 'start', ...key, file, revision);
  const inspect = (role, text = source) => call('tools', 'call', id, '--payload', JSON.stringify({ file, source: text, role }));
  const reply = inspect('application');
  assert.equal(reply.tool.role, 'sensor');
  assert.equal(reply.result.sha256, revision);
  assert.equal(reply.result.status, 'review');
  assert.equal(reply.result.findings.length, 1);
  const [hit] = reply.result.findings;
  assert.deepEqual([hit.versionPolicy.line, hit.versionCheck.line, hit.decision.line], [14, 31, 56]);
  assert.deepEqual(hit.allowedVersions, ['0.1.0', '0.1.1']);
  const observed = JSON.stringify(reply);
  t.diagnostic(observed);
  call('run', 'observe', ...key, '--expect', start.observations.assignmentSha256, '--payload', JSON.stringify({
    measurements: [], manual: [{ outcome: 'PASS', evidence: `a32efc0 ${file} sha256:${revision}`, observed }],
  }));
  const asyncGuard = source.replace('supportedEffectVersion = (version:', 'supportedEffectVersion = async (version:');
  assert.notEqual(asyncGuard, source);
  const controls = [
    ['application', asyncGuard, 'pattern-not-found'],
    ['composition', "register('@arc-loop/effect-quality', adapter);", 'outside-application'],
    ['adapter', source, 'outside-application'], ['history', source, 'outside-application'],
    [undefined, source, 'unknown-role'], ['application', `// ${source.split('\n').join('\n// ')}`, 'pattern-not-found'],
    ['application', 'export function mappedObservation(a, input, port) { return port.interpret(a, input); }', 'pattern-not-found'],
  ];
  for (const [role, text, expected] of controls) assert.equal(inspect(role, text).result.status, expected);
  call('tools', 'disable', pkg, '--tool', id);
  assert.equal(call('tools', 'list').find(r => r.id === id)?.state, 'disabled');
  assert.deepEqual(active(), initial);
  assert.doesNotMatch(cli('tools', 'call', '--help'), /effect-boundary/);
  npm('uninstall', pkg);
  assert.equal(present(), false);
  const run = call('ledger', arcId).loops[0].turns[0].runs[0];
  assert.equal(run.state, 'VERIFIED');
  assert.equal(run.observations[0].observed, observed);
  t.diagnostic(JSON.stringify({ initial: initial.map(r => r.id), controls: controls.length,
    restoredBytes: Buffer.byteLength(observed), state: run.state, resultSha256: run.resultSha256 }));
});
