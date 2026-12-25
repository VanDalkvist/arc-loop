import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const contract = createRequire(import.meta.url)('./contract.cjs');
const rule = 'https://github.com/ai-meatbags/arch-rules/blob/7071d05cb9c099e42f3923111700401cc0dbfe65/rules/modularity/AP-020.md';
const scope = 'One supplied TypeScript module and declared role. Local syntax only; no runtime, cross-file or full AP-020 verdict.';
const revision = 'a'.repeat(64);
const context = { target: 'src/a.ts', revision };
const report = (status, findings = []) => ({
  rule, file: 'src/a.ts', role: 'application', sha256: revision, scope, status, findings,
});

test('AP-020 contract owns the application-role recipe and a different response shape', () => {
  assert.deepEqual(contract.input({ target: 'src/a.ts', revision, source: 'export const x = 1;' }),
    { file: 'src/a.ts', source: 'export const x = 1;', role: 'application' });
  assert.equal(contract.interpret(report('pattern-not-found'), context).outcome, 'PASS');
  assert.equal(contract.interpret(report('review', [{ function: 'f' }]), context).outcome, 'FAIL');
});

test('AP-020 contract rejects a different revision, role, scope, rule or finding shape', () => {
  const unconclusive = response => assert.equal(contract.interpret(response, context).outcome, 'INCONCLUSIVE');
  unconclusive({ ...report('pattern-not-found'), sha256: 'b'.repeat(64) });
  unconclusive({ ...report('pattern-not-found'), file: 'other.ts' });
  unconclusive({ ...report('pattern-not-found'), role: 'unknown' });
  unconclusive({ ...report('pattern-not-found'), scope: 'other' });
  unconclusive({ ...report('pattern-not-found'), rule: 'other' });
  unconclusive({ ...report('pattern-not-found'), findings: [{ function: 'f' }] });
  unconclusive(report('review', []));
  unconclusive(report('unparsed'));
  unconclusive(report('outside-application'));
  unconclusive(report('unknown-role'));
  unconclusive({ outcome: 'PASS', observed: 'provider self-assessment only' });
  unconclusive(null);
});
