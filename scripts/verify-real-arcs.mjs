#!/usr/bin/env node
// Offline verification over the real recorded .arc-loop project records and the
// real CLI. No synthetic fixtures, mutations, traps, fake Unknown values or
// answer keys are created or used.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bytes, digest, parse, validate } from '../src/modules/records/index.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const loopRoot = join(root, '.arc-loop');
const entries = join(root, 'src/composition/arc-loop.ts');
const checks = [];
const check = (name, fn) => { fn(); checks.push(name); console.log('ok - ' + name); };

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path, out);
    else out.push(path);
  }
  return out;
}
function readJsonRecord(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}
function cli(args) {
  const result = spawnSync(process.execPath, [entries, ...args, '--json'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 << 20,
  });
  assert.equal(result.status, 0, args.join(' ') + ': ' + (result.stderr || result.stdout).slice(0, 400));
  return JSON.parse(result.stdout);
}

const records = new Map();
const kinds = {};
const files = walk(loopRoot).sort();

check('all real .arc-loop records parse, validate against the live Effect record schemas and are canonical bytes', () => {
  for (const path of files) {
    const rel = relative(loopRoot, path).split(sep).join('/');
    let kind;
    let match;
    if ((match = /^vision\/versions\/(vision-[0-9]{6})\/vision\.json$/u.exec(rel))) kind = 'vision';
    else if ((match = /^vision\/reviews\/(review-[0-9]{6})\/criterionReview\.json$/u.exec(rel))) kind = 'criterionReview';
    else if ((match = /^arcs\/(arc-[0-9]{6})\/arc\.json$/u.exec(rel))) kind = 'arc';
    else if ((match = /^arcs\/(arc-[0-9]{6})\/visionContinuation\.json$/u.exec(rel))) kind = 'visionContinuation';
    else if ((match = /^arcs\/(arc-[0-9]{6})\/arcCriteria\.json$/u.exec(rel))) kind = 'arcCriteria';
    else if ((match = /^arcs\/(arc-[0-9]{6})\/assessments\/(decision-[0-9]{6})\/arcAssessment\.json$/u.exec(rel))) kind = 'arcAssessment';
    else if ((match = /^arcs\/(arc-[0-9]{6})\/loops\/(loop-[0-9]{6})\/loop\.json$/u.exec(rel))) kind = 'loop';
    else if ((match = /^arcs\/(arc-[0-9]{6})\/loops\/(loop-[0-9]{6})\/turns\/(turn-[0-9]{6})\/plan\.json$/u.exec(rel))) kind = 'plan';
    else if ((match = /^arcs\/(arc-[0-9]{6})\/loops\/(loop-[0-9]{6})\/turns\/(turn-[0-9]{6})\/runs\/(run-[0-9]{6})\/(assignment|observations|result)\.json$/u.exec(rel))) kind = match[5];
    else if ((match = /^arcs\/(arc-[0-9]{6})\/loops\/(loop-[0-9]{6})\/turns\/(turn-[0-9]{6})\/runs\/(run-[0-9]{6})\/decisions\/(decision-[0-9]{6})\/decision\.json$/u.exec(rel))) kind = 'decision';
    else if ((match = /^memory\/(lesson-[0-9]{6})\/lesson\.json$/u.exec(rel))) kind = 'lesson';
    else assert.fail('unknown real record path: ' + rel);
    const raw = readFileSync(path);
    const value = validate(kind, parse(raw));
    assert.equal(raw.toString('utf8'), bytes(value), 'non-canonical record: ' + rel);
    kinds[kind] = (kinds[kind] ?? 0) + 1;
    records.set(rel, value);
  }
  assert.equal(records.size, files.length);
  assert.ok(records.size >= 840, 'expected the complete real project history, got ' + records.size);
  assert.ok((kinds.arc ?? 0) >= 47);
  assert.ok((kinds.vision ?? 0) >= 48);
  assert.ok((kinds.result ?? 0) >= 142);
  assert.ok((kinds.criterionReview ?? 0) >= 69);
  for (const arc of ['arc-000020', 'arc-000056', 'arc-000057', 'arc-000060']) assert.ok(records.has('arcs/' + arc + '/arc.json'), arc + ' must be a real recorded arc');
});

check('real record links, digests, verdict counts and vision-review facts agree with stored records', () => {
  const count = (outcome) => outcome;
  for (const [rel, record] of records) {
    let match;
    if ((match = /^arcs\/(arc-[0-9]{6})\/loops\/(loop-[0-9]{6})\/loop\.json$/u.exec(rel))) {
      const arc = records.get('arcs/' + match[1] + '/arc.json');
      assert.equal(record.arcId, match[1]);
      assert.equal(record.loopId, match[2]);
      assert.equal(record.arcSha256, digest(arc));
    } else if ((match = /^arcs\/(arc-[0-9]{6})\/loops\/(loop-[0-9]{6})\/turns\/(turn-[0-9]{6})\/plan\.json$/u.exec(rel))) {
      const loop = records.get('arcs/' + match[1] + '/loops/' + match[2] + '/loop.json');
      assert.equal(record.turnId, match[3]);
      assert.equal(record.loopSha256, digest(loop));
    } else if ((match = /^arcs\/(arc-[0-9]{6})\/loops\/(loop-[0-9]{6})\/turns\/(turn-[0-9]{6})\/runs\/(run-[0-9]{6})\/assignment\.json$/u.exec(rel))) {
      const plan = records.get('arcs/' + match[1] + '/loops/' + match[2] + '/turns/' + match[3] + '/plan.json');
      assert.equal(record.runId, match[4]);
      assert.equal(record.planSha256, digest(plan));
    } else if ((match = /^arcs\/(arc-[0-9]{6})\/loops\/(loop-[0-9]{6})\/turns\/(turn-[0-9]{6})\/runs\/(run-[0-9]{6})\/observations\.json$/u.exec(rel))) {
      const base = 'arcs/' + match[1] + '/loops/' + match[2] + '/turns/' + match[3] + '/runs/' + match[4] + '/';
      const assignment = records.get(base + 'assignment.json');
      assert.equal(record.assignmentSha256, digest(assignment));
      assert.deepEqual(record.checks.map(item => item.id).sort(), assignment.checks.map(item => item.id).sort());
    } else if ((match = /^arcs\/(arc-[0-9]{6})\/loops\/(loop-[0-9]{6})\/turns\/(turn-[0-9]{6})\/runs\/(run-[0-9]{6})\/result\.json$/u.exec(rel))) {
      const base = 'arcs/' + match[1] + '/loops/' + match[2] + '/turns/' + match[3] + '/runs/' + match[4] + '/';
      const assignment = records.get(base + 'assignment.json');
      const observations = records.get(base + 'observations.json');
      assert.equal(record.assignmentSha256, digest(assignment));
      assert.equal(record.observationsSha256, digest(observations));
      const tally = { PASS: 0, FAIL: 0, INCONCLUSIVE: 0, BLOCKED: 0, NOT_RUN: 0 };
      for (const item of observations.checks) tally[item.outcome]++;
      assert.deepEqual(record.counts, tally);
      assert.deepEqual([...record.failedIds].sort(), observations.checks.filter(item => item.outcome === 'FAIL').map(item => item.id).sort());
      assert.deepEqual([...record.unresolvedIds].sort(), observations.checks.filter(item => !['PASS', 'FAIL'].includes(item.outcome)).map(item => item.id).sort());
    } else if ((match = /^arcs\/(arc-[0-9]{6})\/loops\/(loop-[0-9]{6})\/turns\/(turn-[0-9]{6})\/runs\/(run-[0-9]{6})\/decisions\/(decision-[0-9]{6})\/decision\.json$/u.exec(rel))) {
      const base = 'arcs/' + match[1] + '/loops/' + match[2] + '/turns/' + match[3] + '/runs/' + match[4] + '/';
      const result = records.get(base + 'result.json');
      assert.equal(record.decisionId, match[5]);
      assert.equal(record.resultSha256, digest(result));
    } else if ((match = /^arcs\/(arc-[0-9]{6})\/arc\.json$/u.exec(rel))) {
      if (record.schemaVersion === 4 && record.vision) {
        const version = records.get('vision/versions/' + record.vision.version + '/vision.json');
        assert.ok(version, 'arc ISA snapshot exists');
        assert.equal(record.vision.sha256, digest(version));
        const localIds = new Set(record.criteria.map(item => item.id));
        for (const link of record.vision.contributions) {
          assert.ok(localIds.has(link.arcCriterionId), 'arc contribution local criterion exists');
          const criterion = version.criteria.find(item => item.id === link.visionCriterionId);
          assert.ok(criterion && !criterion.archive, 'arc contribution ISA criterion is active');
        }
      }
    } else if ((match = /^arcs\/(arc-[0-9]{6})\/visionContinuation\.json$/u.exec(rel))) {
      const arc = records.get('arcs/' + match[1] + '/arc.json');
      assert.equal(record.arcId, match[1]);
      assert.equal(record.arcSha256, digest(arc));
      const version = records.get('vision/versions/' + record.vision.version + '/vision.json');
      assert.ok(version, 'continuation ISA snapshot exists');
      assert.equal(record.vision.sha256, digest(version));
      const localIds = new Set(arc.criteria.map(item => item.id));
      for (const link of record.vision.contributions) {
        assert.ok(localIds.has(link.arcCriterionId), 'continuation local criterion exists');
        const criterion = version.criteria.find(item => item.id === link.visionCriterionId);
        assert.ok(criterion && !criterion.archive, 'continuation ISA criterion is active');
      }
    } else if (/^arcs\/[^/]+\/assessments\/[^/]+\/arcAssessment\.json$/u.test(rel)) {
      for (const evidence of record.evidence) {
        const result = records.get('arcs/' + evidence.arcId + '/loops/' + evidence.loopId + '/turns/' + evidence.turnId + '/runs/' + evidence.runId + '/result.json');
        assert.ok(result, 'assessment evidence result exists');
        assert.equal(evidence.resultSha256, digest(result));
      }
    } else if (/^vision\/reviews\/[^/]+\/criterionReview\.json$/u.test(rel)) {
      const version = records.get('vision/versions/' + record.visionBase.version + '/vision.json');
      assert.ok(version, 'review base vision exists');
      assert.equal(record.visionBase.sha256, digest(version));
      const criterion = version.criteria.find(item => item.id === record.visionCriterionId);
      assert.ok(criterion, 'review criterion exists');
      assert.equal(record.conditionSha256, digest({ id: criterion.id, criterion: criterion.criterion, probe: criterion.probe }));
      for (const fact of record.facts) {
        const base = 'arcs/' + record.arcId + '/loops/' + fact.loopId + '/turns/' + fact.turnId + '/runs/' + fact.runId + '/';
        const result = records.get(base + 'result.json');
        const observations = records.get(base + 'observations.json');
        assert.equal(fact.resultSha256, digest(result));
        const actual = observations.checks.find(item => item.id === fact.checkId);
        assert.ok(actual);
        assert.equal(bytes(actual), bytes(fact.observation));
      }
    }
  }
  // Vision chain integrity through the owning module (all versions 1..N).
  const versions = [...records.keys()].filter(key => /^vision\/versions\//u.test(key)).sort();
  for (const key of versions) {
    const current = records.get(key);
    if (!current.previous) assert.equal(current.version, 'vision-000001');
    else {
      const previous = records.get('vision/versions/' + current.previous.version + '/vision.json');
      assert.equal(current.previous.sha256, digest(previous));
    }
  }
});

check('real CLI vision show reads current, pinned and ISC lineage from the actual records', () => {
  const visionVersions = [...records.keys()].filter(key => /^vision\/versions\//u.test(key)).sort();
  const latest = records.get(visionVersions.at(-1));
  const current = cli(['vision', 'show']);
  assert.equal(current.vision.version, latest.version);
  assert.equal(current.sha256, digest(latest));
  const active = latest.criteria.filter(item => !item.archive);
  assert.equal(current.progress.total, active.length);
  assert.equal(current.progress.reached, active.filter(item => item.verification !== undefined).length);
  const pinned = cli(['vision', 'show', 'vision-000047']);
  assert.equal(pinned.vision.version, 'vision-000047');
  assert.equal(pinned.sha256, digest(records.get('vision/versions/vision-000047/vision.json')));
  const lineage = cli(['vision', 'show', '--isc', 'ISC-62']);
  assert.equal(lineage.isc, 'ISC-62');
  assert.equal(lineage.status, 'active');
  assert.ok(lineage.first && lineage.current);
  assert.equal(lineage.current.sha256, digest(records.get('vision/versions/' + lineage.current.version + '/vision.json')));
});

check('real CLI history case projects recorded arcs 20, 56 and 57 with integrity ok', () => {
  const case20 = cli(['history', 'case', 'arc-000020']);
  assert.equal(case20.source.kind, 'workspace');
  assert.equal(case20.source.readOnly, true);
  assert.equal(case20.arc.arcId, 'arc-000020');
  assert.equal(case20.integrity.status, 'ok');
  assert.deepEqual(case20.integrity.issues, []);
  assert.equal(case20.assessments.length, 3);
  assert.equal(case20.latestAssessment.decisionId, 'decision-000003');
  assert.equal(case20.latestAssessment.verdict, 'reached');
  assert.equal(case20.linkedCriteria.status, 'recorded');
  assert.deepEqual(case20.linkedCriteria.counts.pending, ['ISC-21', 'ISC-22']);
  for (const arc of ['arc-000056', 'arc-000057']) {
    const projected = cli(['history', 'case', arc]);
    assert.equal(projected.source.readOnly, true);
    assert.equal(projected.arc.arcId, arc);
    assert.equal(projected.integrity.status, 'ok');
    assert.deepEqual(projected.integrity.issues, []);
  }
  assert.equal(cli(['history', 'case', 'arc-000056']).linkedCriteria.status, 'recorded');
  assert.equal(cli(['history', 'case', 'arc-000057']).linkedCriteria.status, 'not_recorded');
});

check('real CLI arc verify reads an actual stored receipt and rejects an ambiguous selection', () => {
  const address = 'arc-000020/loop-000001/turn-000001/run-000001';
  const receipt = cli(['arc', 'verify', 'arc-000020', '--address', address]);
  assert.equal(receipt.state, 'HISTORICAL');
  assert.equal(receipt.result.status, 'FAILED');
  assert.equal(receipt.assignment.runId, 'run-000001');
  const base = 'arcs/arc-000020/loops/loop-000001/turns/turn-000001/runs/run-000001/';
  assert.equal(bytes(receipt.assignment), bytes(records.get(base + 'assignment.json')));
  assert.equal(bytes(receipt.observations), bytes(records.get(base + 'observations.json')));
  assert.equal(bytes(receipt.result), bytes(records.get(base + 'result.json')));
  const ambiguous = spawnSync(process.execPath, [entries, 'arc', 'verify', 'arc-000020', '--json'], { cwd: root, encoding: 'utf8', maxBuffer: 16 << 20 });
  assert.notEqual(ambiguous.status, 0);
  assert.equal(JSON.parse(ambiguous.stdout).code, 'AMBIGUOUS_ASSIGNMENT');
});

check('real CLI refuses creation and new work without a current ISA binding and preserves history', () => {
  const current = cli(['vision', 'show']);
  const active = current.vision.criteria.find(item => !item.archive);
  const archived = current.vision.criteria.find(item => item.archive);
  const oldVersion = [...records.keys()]
    .filter(key => /^vision\/versions\/vision-[0-9]{6}\/vision\.json$/u.test(key))
    .map(key => records.get(key).version)
    .find(version => version !== current.vision.version);
  assert.ok(active && archived && oldVersion, 'real ISA has active, archived and historical criteria');
  const criteria = JSON.stringify([{ id: 'ISC-1', criterion: 'Boundary probe criterion' }]);
  const before = walk(loopRoot).sort();
  const refusal = (args, code) => {
    const result = spawnSync(process.execPath, [entries, ...args, '--json'], {
      cwd: root, encoding: 'utf8', maxBuffer: 16 << 20,
    });
    assert.notEqual(result.status, 0, args.join(' ') + ' must be refused');
    const body = JSON.parse(result.stdout);
    assert.equal(body.code, code, args.join(' ') + ': ' + body.message);
    assert.ok(body.message.includes(code));
    assert.ok(typeof body.hint === 'string' && body.hint.length > 0, code + ' must include a calm hint');
    assert.ok(Array.isArray(body.cta?.commands) && body.cta.commands.length > 0, code + ' must include a structured CTA');
  };
  const missingVision = spawnSync(process.execPath, [entries, 'arc', 'create', '--ideal', 'Boundary probe', '--criteria', criteria, '--json'], { cwd: root, encoding: 'utf8', maxBuffer: 16 << 20 });
  assert.notEqual(missingVision.status, 0);
  const missingVisionBody = JSON.parse(missingVision.stdout);
  assert.equal(missingVisionBody.code, 'MISSING_VISION_BINDING');
  assert.match(missingVisionBody.message, /vision-000048|current ISA/);
  assert.match(missingVisionBody.hint, /Do not record a new vision/);
  assert.ok(missingVisionBody.cta.commands.some(item => item.command.includes('vision show')));
  assert.ok(missingVisionBody.cta.commands.some(item => item.command.includes('prepare')));
  refusal(['arc', 'create', '--ideal', 'Boundary probe', '--criteria', criteria, '--vision',
    JSON.stringify({ version: current.vision.version, contributions: [] })], 'MISSING_VISION_CONTRIBUTION');
  refusal(['arc', 'create', '--ideal', 'Boundary probe', '--criteria', criteria, '--vision',
    JSON.stringify({ version: oldVersion, contributions: [{ arcCriterionId: 'ISC-1', visionCriterionId: active.id }] })], 'STALE_VISION');
  refusal(['arc', 'create', '--ideal', 'Boundary probe', '--criteria', criteria, '--vision',
    JSON.stringify({ version: current.vision.version, contributions: [{ arcCriterionId: 'ISC-1', visionCriterionId: archived.id }] })], 'VISION_ISC_ARCHIVED_AT_PIN');
  refusal(['arc', 'create', '--ideal', 'Boundary probe', '--criteria', criteria, '--vision',
    JSON.stringify({ version: current.vision.version, contributions: [{ arcCriterionId: 'ISC-999999', visionCriterionId: active.id }] })], 'UNKNOWN_LOCAL_ISC');
  refusal(['arc', 'create', '--ideal', 'Boundary probe', '--criteria', criteria, '--vision',
    JSON.stringify({ version: current.vision.version, contributions: [{ arcCriterionId: 'ISC-1', visionCriterionId: 'ISC-999999' }] })], 'UNKNOWN_VISION_ISC');
  const unbound = [...records.entries()].find(([rel, record]) =>
    /^arcs\/[^/]+\/arc\.json$/u.test(rel) && record.schemaVersion === 4 && !record.vision &&
    records.has(rel.replace(/arc\.json$/u, 'loops/loop-000001/loop.json')))[1];
  assert.ok(unbound, 'a real historical unlinked schema-4 arc exists');
  const prediction = JSON.stringify({ goal: 'g', observation: 'o', hypothesis: 'h',
    alternative: 'a', intervention: 'i', falsifier: 'f', checks: ['c'] });
  refusal(['arc', 'plan', unbound.arcId, '--question', 'Boundary probe question?', '--prediction', prediction], 'UNBOUND_ARC');
  refusal(['arc', 'continue', unbound.arcId, '--vision',
    JSON.stringify({ version: current.vision.version, contributions: [{ arcCriterionId: 'ISC-1', visionCriterionId: active.id }] }),
    '--reason', 'Boundary probe'], 'ARC_ALREADY_REACHED');
  refusal(['arc', 'continue', 'arc-000056', '--vision',
    JSON.stringify({ version: current.vision.version, contributions: [{ arcCriterionId: 'ISC-1', visionCriterionId: active.id }] }),
    '--reason', 'Boundary probe'], 'ARC_ALREADY_BOUND');
  refusal(['arc', 'continue', 'arc-000001', '--vision',
    JSON.stringify({ version: current.vision.version, contributions: [{ arcCriterionId: 'ISC-1', visionCriterionId: active.id }] }),
    '--reason', 'Boundary probe'], 'LEGACY_ARC_CANNOT_CONTINUE');
  assert.deepEqual(walk(loopRoot).sort(), before, 'refusals must not write history');
  assert.equal(cli(['arc', 'show', 'arc-000059']).arcId, 'arc-000059');
  assert.equal(cli(['arc', 'show', 'arc-000060']).visionOrigin, 'at-open');
});

check('real project defaults expose all bundled tools and outcome-review at assessment', () => {
  const pkg = readJsonRecord(join(root, 'package.json'));
  assert.deepEqual([...pkg.arcLoop.defaultTools].sort(), [...pkg.bundleDependencies].sort());
  for (const name of pkg.bundleDependencies) assert.equal(pkg.dependencies[name], readJsonRecord(join(root, 'src', 'tools', name.replace('@arc-loop/', ''), 'package.json')).version);
  const moment = cli(['prepare', '--moment', 'assessment']);
  const review = moment.momentTools.items.find(item => item.id === 'outcome-review');
  assert.ok(review, 'outcome-review must be discoverable at assessment');
  assert.equal(review.state, 'active');
  assert.equal(review.callable, true);
  assert.ok(review.input?.cli?.includes('outcome-review'));
  const catalog = cli(['prepare', '--all-tools']);
  const packages = new Set(catalog.tools.items.filter(item => item.state === 'active').map(item => item.package));
  for (const name of pkg.bundleDependencies) assert.ok(packages.has(name), name + ' must be active in the real project');
  const called = cli(['tools', 'call', 'outcome-review', '--payload', JSON.stringify({ arc: 'arc-000060' })]);
  assert.equal(called.tool.id, 'outcome-review');
  assert.equal(called.result.scope, 'review-input-only');
  assert.equal(called.result.arc, 'arc-000060');
  assert.ok(called.result.criteria.length >= 3);
  assert.ok(called.result.attempts.length >= 1);
  assert.equal(called.result.verdict, undefined);
});

check('active path has no synthetic test files, fixtures or synthetic gate', () => {
  const activeTests = walk(join(root, 'src')).filter(path => /\.test\.(?:ts|mjs)$/u.test(path));
  assert.deepEqual(activeTests, []);
  assert.equal(existsSync(join(root, 'src/modules/cli/fixtures')), false);
  assert.equal(existsSync(join(root, 'src/modules/project-tools/fixtures')), false);
  const pkg = readJsonRecord(join(root, 'package.json'));
  assert.equal(pkg.scripts.test, 'node scripts/verify-real-arcs.mjs');
  assert.equal(/node --test|audit-controls|oracle-key|mutation-controls/u.test(pkg.scripts.test), false);
  const activeDocs = ['README.md', 'AGENTS.md', 'src/skills/arc-loop/SKILL.md', 'docs/installation.md'];
  for (const name of activeDocs) {
    const text = readFileSync(join(root, name), 'utf8');
    assert.equal(/node --test\s+src\/modules|src\/modules\/[^\s`]+\.test\.(?:ts|mjs)|fixtures\/rule-reference|fixtures\/delivery/u.test(text), false, name);
  }
});

console.log(`real-arcs verification passed: ${checks.length} checks`);
