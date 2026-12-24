import test from 'node:test';
import { isDeepStrictEqual } from 'node:util';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const load = name => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'));
const { earlier, later, guide, versions, entries } = load('history.json');
const { history: { handoff, lineage }, transfer } = load('expected.json');
const { timeline, continuations } = load('transfer.json');
const { traces } = load('local.json');

test('24: separate operational choices have a local witness; no retrospective contribution to ISC-42', () => {
  const [fact] = earlier.observations;
  const citation = earlier.assessment.evidence.find(e => e.criterionId === 'ISC-2');
  assert.deepEqual([citation.arcId, citation.runId, citation.checkId, fact.outcome],
    [earlier.arc.arcId, earlier.run, fact.id, 'PASS']);
  assert.equal(earlier.assessment.verdict, handoff.earlier.local);
  assert.deepEqual(earlier.arc.vision.contributions.map(c => c.visionCriterionId),
    ['ISC-28', 'ISC-28', 'ISC-28']);
  assert.equal(versions[1].rows.includes('ISC-42'), false);
});

test('37: lesson reference and two distinct baseline outcomes survive together', () => {
  assert.equal(guide.lessonId, handoff.guideAtPlanningAndAssessment);
  assert.ok(later.plan.lessonRefs.includes(guide.lessonId));
  assert.deepEqual(later.plan.checks.map(c => c.id), ['check-0011', 'check-0012']);
  assert.deepEqual(Object.fromEntries(later.observations.map(o => [o.id, o.outcome])), handoff.later.baseline);
  assert.equal(Object.hasOwn(later, 'assessment'), false);
});

test('same name and successful write hide both explicit and bundled courier work', () => {
  const visible = traces.map(({ callerTransfers, ...rest }) => rest);
  assert.deepEqual(visible, Array(3).fill({ command: 'arc check', assignedBeforeCall: true, saved: true }));
  assert.deepEqual(traces.map(t => t.callerTransfers.length), [3, 1, 0]);
  assert.deepEqual(traces.map(t => t.callerTransfers.length === 0), load('expected.json').local.noManualTransfer);
});

test('edition chain: criterion text persists across archive; a new vision alone changes no ISC-28 row', () => {
  assert.equal(versions.length, 9);
  for (const [i, v] of versions.entries()) {
    assert.equal(v.version, `vision-00000${i + 1}`);
    const prior = versions[i - 1];
    assert.deepEqual(v.previous, prior ? { version: prior.version, sha256: prior.sha256 } : null);
  }
  for (const [id, expected] of Object.entries(lineage)) {
    const rows = versions.map(v => v.rows.map(k => entries[k]).find(row => row.id === id));
    const first = rows.findIndex(Boolean);
    assert.equal(first + 1, expected.first);
    const changes = [];
    for (let i = first + 1; i < rows.length; i++) {
      assert.ok(rows[i]);
      for (const key of new Set([...Object.keys(rows[i - 1]), ...Object.keys(rows[i])])) {
        if (!isDeepStrictEqual(rows[i][key], rows[i - 1][key])) changes.push([i + 1, key]);
      }
    }
    assert.deepEqual(changes, expected.changes);
    assert.equal(rows.at(-1).verification ?? null, expected.verification);
  }
  assert.ok(entries['ISC-19:archived'].archive.reason);
});

test('reverse lookup preserves every local edge and exact opening digest, including when text matches', () => {
  const arcs = [earlier.arc, later.arc];
  for (const [id, { links }] of Object.entries(lineage)) {
    const found = [];
    for (const arc of arcs) {
      const index = versions.findIndex(v => v.version === arc.vision.version);
      assert.equal(arc.vision.sha256, versions[index].sha256);
      for (const c of arc.vision.contributions.filter(c => c.visionCriterionId === id)) {
        assert.ok(versions[index].rows.some(k => entries[k].id === id));
        assert.ok(arc.criteria.some(row => row.id === c.arcCriterionId));
        found.push([Number(arc.arcId.slice(4)), index + 1, Number(c.arcCriterionId.slice(4))]);
      }
    }
    assert.deepEqual(found, links);
  }
  assert.notEqual(earlier.arc.vision.sha256, versions.at(-1).sha256);
});

test('late decision precedes local acceptance but cannot replace the original edition', () => {
  assert.deepEqual(timeline.map(row => row.id), ['R1', 'V1', 'A', 'B', 'D', 'V2', 'F', 'J']);
  const [, old, promise, , choice, current, fact, verdict] = timeline;
  assert.equal(choice.id, transfer.decision);
  assert.equal(fact.for, promise.id);
  assert.equal(verdict.for, promise.id);
  assert.equal(verdict.basedOn, fact.id);
  assert.deepEqual([promise.id, ...verdict.accepted, promise.edition, promise.links.p, fact.id, verdict.id], transfer.original);
  assert.deepEqual([promise.links.p, old.id, current.id], transfer.changed);
  assert.notEqual(old.criteria.K, current.criteria.K);
  assert.deepEqual(fact.p, { addressShown: true });
});

test('identical old verdict: missing trial, assisted arrival and independent arrival differ', () => {
  const { east, west, north } = continuations;
  assert.deepEqual(east, []);
  assert.deepEqual(transfer.outcomes.east, { decision: 'D', link: null, evidence: null, need: 'open' });
  const assisted = structuredClone(north);
  assisted[1].p.escortCount = 1;
  assert.deepEqual(west, assisted);
  for (const [name, [promise, fact]] of [['west', west], ['north', north]]) {
    const outcome = transfer.outcomes[name];
    assert.deepEqual(outcome.link, [promise.id, 'p', promise.edition, promise.links.p]);
    assert.equal(fact.for, promise.id);
    assert.equal(fact.id, outcome.evidence);
    assert.equal(outcome.decision, transfer.decision);
    assert.deepEqual(fact.p, { routeShown: true, arrived: true, escortCount: name === 'west' ? 1 : 0 });
    assert.equal(outcome.need, name === 'west' ? 'counterexample' : 'observed once');
  }
});
