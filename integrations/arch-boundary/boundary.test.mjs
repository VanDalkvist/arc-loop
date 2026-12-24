import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspect } from '@arc-loop/arch-boundary/sensor';

const before = `const accepts = v => v === '0.1.1' || v === '0.2.0';
function observe(reply) {
  if (reply.tool.package !== '@arc-loop/effect-quality' || !accepts(reply.tool.version)) return reject();
  const data = reply.response, counts = data.summary;
  return result(counts.errors === 0 ? 'PASS' : 'FAIL');
}`;
const after = `function observe(reply, port) { return port.interpret(reply); }`;
const run = (source, role = 'application') => inspect({ file: 'sample.ts', source, role });

test('provider knowledge moved behind the port, same application role', () => {
  const report = run(before);
  assert.equal(report.status, 'review');
  assert.equal(report.findings.length, 1);
  const [hit] = report.findings;
  assert.deepEqual(hit.allowedVersions, ['0.1.1', '0.2.0']);
  assert.deepEqual([hit.versionPolicy.line, hit.provider.line, hit.versionCheck.line, hit.decision.line], [1, 3, 3, 5]);
  assert.equal(run(after).status, 'pattern-not-found');
  assert.equal(run(before, 'adapter').status, 'outside-application');
});

test('negating an unawaited async predicate never rejects a version', async () => {
  const accepts = async v => v === '0.1.1' || v === '0.2.0';
  const rejectedVersion = accepts('9.9.9');
  assert.equal(!rejectedVersion, false);
  assert.equal(await rejectedVersion, false);
  const unawaited = before.replace('const accepts = v =>', 'const accepts = async v =>');
  assert.equal(run(unawaited).status, 'pattern-not-found');
  assert.equal(run(`const unrelated = async v => v;\n${before}`).status, 'review');
});

test('registration and historical code are outside this application probe', () => {
  assert.equal(run(`register('@arc-loop/effect-quality', accepts);`, 'composition').status, 'outside-application');
  assert.equal(run(before, 'history').status, 'outside-application');
  assert.equal(inspect({ file: 'app.ts', source: before }).status, 'unknown-role');
  assert.equal(run(before, 'unknown').status, 'unknown-role');
});

test('mentions, disconnected expressions and broken syntax do not establish coupling', () => {
  for (const source of [ `/* ${before} */\n${after}`, `const history = ${JSON.stringify(before)};`,
    before.replace('reply.response', 'other.response'), before.replace('reply.tool.version', 'other.tool.version'),
    before.replace('accepts(reply', 'otherPredicate(reply'), before.replace('counts.errors', 'other.errors'),
    before.replace('return result', '} function separate(counts) { return result') ]) {
    assert.equal(run(source).status, 'pattern-not-found');
  }
  assert.equal(run(before + ' function (').status, 'unparsed');
});
