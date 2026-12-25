import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';

// Explicit inputs only. Never attach a tool to the caller's project.
test('installed sensor on a32efc0; manual and contract receipts survive revocation and uninstall', t => {
  const host = resolve(process.env.ARC_TGZ);
  const sensor = resolve(process.env.SENSOR_TGZ);
  const archiveRoot = resolve(process.env.ARCHIVE_ROOT);
  const file = 'src/modules/evidence-delivery/index.ts';
  const source = readFileSync(join(archiveRoot, file), 'utf8');
  const revision = createHash('sha256').update(source).digest('hex');
  assert.equal(revision, '77092d11f8d2468a3cd189e6fb940514901a75aa36c2964f898388485040dbee');
  const cwd = mkdtempSync(join(tmpdir(), 'arch-boundary-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  writeFileSync(join(cwd, 'package.json'), '{"name":"pilot-consumer","private":true,"type":"module"}');
  const exec = (command, ...args) => execFileSync(command, args, { cwd, encoding: 'utf8' });
  const npm = (...args) => exec('npm', ...args, '--ignore-scripts', '--no-audit', '--no-fund');
  const cli = (...args) => exec(join(cwd, 'node_modules/.bin/arc-loop'), ...args);
  const call = (...args) => JSON.parse(cli(...args, '--json'));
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
  const contract = active().find(r => r.id === id).measurement;
  assert.equal(contract.contract, 'ap-020-file-boundary');
  assert.equal(contract.criterion, 'AP-020 boundary sensor reports no finding for the assigned file.');

  const inspect = (role, text = source) => call('tools', 'call', id, '--payload',
    JSON.stringify({ file, source: text, role }));
  const reply = inspect('application');
  assert.equal(reply.tool.role, 'sensor');
  assert.equal(reply.result.sha256, revision);
  assert.equal(reply.result.status, 'review');
  assert.equal(reply.result.findings.length, 1);
  const [hit] = reply.result.findings;
  assert.deepEqual([hit.versionPolicy.line, hit.versionCheck.line, hit.decision.line], [14, 31, 56]);
  assert.deepEqual(hit.allowedVersions, ['0.1.0', '0.1.1']);
  const observed = JSON.stringify(reply);

  // The measurement contract measures a file it confirms with the assigned revision hash.
  writeFileSync(join(cwd, 'clean.ts'), 'export const value = 1;\n');
  const { arcId: measured } = call('arc', 'create', '--ideal', 'Boundary file is measured.',
    '--criteria', JSON.stringify([{ id: 'ISC-1', criterion: 'Receipt measured.' }]));
  call('arc', 'plan', measured, '--question', 'Does the boundary sensor confirm the file?', '--prediction', JSON.stringify({
    goal: contract.criterion, observation: 'A clean application module exists.', hypothesis: 'The contract confirms 1/1 coverage.',
    alternative: 'The sensor has no confirmed coverage.', intervention: 'arc check on the assigned file.',
    falsifier: 'Inconclusive or foreign finding.', checks: [contract.criterion],
  }));
  const measuredRun = call('arc', 'check', measured, '--target', 'clean.ts');
  assert.equal(measuredRun.result.status, 'SATISFIED');
  assert.equal(measuredRun.observations.checks[0].outcome, 'PASS');
  assert.equal(measuredRun.observations.checks[0].measurement.mapping, 'ap-020-file-boundary');
  assert.equal(measuredRun.state, 'VERIFIED');
  const measuredObserved = measuredRun.observations.checks[0].observed;

  // A direct sensor reply stays a manual observation; the host keeps it without the contract.
  const { arcId: manual } = call('arc', 'create', '--ideal', 'Review the measurement boundary.',
    '--criteria', JSON.stringify([{ id: 'ISC-1', criterion: 'Locate the provider decision.' }]));
  call('arc', 'plan', manual, '--question', 'Does the application own provider details?', '--prediction', JSON.stringify({
    goal: 'Locate the provider decision', observation: 'A project tool port is present.',
    hypothesis: 'The application still parses diagnostics.', alternative: 'Only wiring selects Effect.',
    intervention: 'Inspect the pinned module.', falsifier: 'No linked decision.',
    checks: ['Locate the provider decision.'],
  }));
  const { address } = call('arc', 'assign', manual, '--target', file, '--revision', revision);
  const manualRun = call('arc', 'observe', manual, '--address', address, '--facts', JSON.stringify([
    { outcome: 'PASS', evidence: `a32efc0 ${file} sha256:${revision}`, observed },
  ]));
  assert.equal(manualRun.result.status, 'SATISFIED');
  assert.equal(manualRun.state, 'VERIFIED');
  t.diagnostic(observed);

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
  const disabledMeasured = call('arc', 'show', measured).loops[0].turns[0].runs[0];
  assert.equal(disabledMeasured.state, 'CONTRACT_UNAVAILABLE');
  assert.equal(disabledMeasured.observations[0].observed, measuredObserved);
  const disabledManual = call('arc', 'show', manual).loops[0].turns[0].runs[0];
  assert.equal(disabledManual.state, 'VERIFIED');
  assert.equal(disabledManual.observations[0].observed, observed);

  npm('uninstall', pkg);
  assert.equal(present(), false);
  const afterMeasured = call('arc', 'show', measured).loops[0].turns[0].runs[0];
  assert.equal(afterMeasured.state, 'CONTRACT_UNAVAILABLE');
  assert.equal(afterMeasured.observations[0].observed, measuredObserved);
  const run = call('arc', 'show', manual).loops[0].turns[0].runs[0];
  assert.equal(run.state, 'VERIFIED');
  assert.equal(run.observations[0].observed, observed);
  t.diagnostic(JSON.stringify({ initial: initial.map(r => r.id), controls: controls.length,
    restoredBytes: Buffer.byteLength(observed), state: run.state, resultSha256: run.resultSha256,
    contractState: afterMeasured.state }));
});
