import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createInterface } from "node:readline";
import { once } from "node:events";
import { chmodSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHistory, diffVision } from "./index.ts";
import { openStore } from "../artifact-store/index.ts";
import { createInquiry } from "../inquiry/index.ts";
import { createArcOutcomes } from "../arc-outcome/index.ts";
import { bytes, digest, type ArcAssessment, type Plan } from "../records/index.ts";
import type { Vision } from "../vision/index.ts";

const repoRoot = fileURLToPath(new URL("../../../", import.meta.url));
const cliEntry = fileURLToPath(new URL("../../composition/arc-loop.ts", import.meta.url));
const hasRevision = (revision: string) =>
  spawnSync("git", ["-C", repoRoot, "cat-file", "-e", revision + "^{commit}"], { stdio: "ignore" }).status === 0;

function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "arc-history-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args: string[]) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8" });
  git("init", "-q");
  git("config", "user.email", "fixture@example.invalid");
  git("config", "user.name", "Fixture");
  const commit = (message: string) => {
    git("add", ".arc-loop");
    git("commit", "-q", "-m", message);
  };
  const store = openStore(root);
  const identity = { sourceSha256: "1".repeat(64) };
  const inquiry = createInquiry(store, () => identity, () => assert.fail("no lessons"),
    () => assert.fail("no vision"), () => ({ state: "VERIFIED" }));
  const outcomes = createArcOutcomes(store, inquiry);
  const arcId = "arc-000001", loopId = "loop-000001", turnId = "turn-000001";
  const proposal = {
    schemaVersion: 2 as const, arcId, loopId, turnId,
    goal: "The fixture outcome is visible.", observation: "A local check reports an outcome.",
    hypothesis: "Two runs can show different outcomes.", alternative: "Only one check exists.",
    intervention: "Run the fixture checks.", falsifier: "A recorded outcome disagrees with the files.",
    checks: [
      { id: "check-0001", criterion: "Fixture check A passes." },
      { id: "check-0002", criterion: "Fixture check B passes." },
    ],
  } satisfies Omit<Plan, "loopSha256">;
  inquiry.open(arcId, "Fixture reader sees the fixture outcome.", [
    { id: "ISC-1", criterion: "Fixture check A is evidenced." },
    { id: "ISC-2", criterion: "Fixture check B is evidenced." },
  ]);
  inquiry.openLoop({ arcId, loopId }, "Do both fixture checks hold?");
  const plan = inquiry.propose(proposal).plan;
  const run1 = { arcId, loopId, turnId, runId: "run-000001" };
  const run2 = { arcId, loopId, turnId, runId: "run-000002" };
  commit("Arc, loop and plan");
  const a1 = inquiry.start(run1, "fixture-target", "rev-1");
  commit("Publish run 1 assignment before observation");
  const r1 = inquiry.record({
    ...a1.observations,
    checks: [
      { id: "check-0001", outcome: "PASS", observed: "A observed", evidence: "fixture:a" },
      { id: "check-0002", outcome: "PASS", observed: "B observed", evidence: "fixture:b" },
    ],
  });
  const obs1 = store.read(["arcs", arcId, "loops", loopId, "turns", turnId, "runs", "run-000001"], "observations");
  commit("Publish run 1 observations and result");
  const a2 = inquiry.start(run2, "fixture-target", "rev-1");
  const r2 = inquiry.record({
    ...a2.observations,
    checks: [
      { id: "check-0001", outcome: "FAIL", observed: "A failed", evidence: "fixture:a-failed" },
      { id: "check-0002", outcome: "NOT_RUN", reason: "Fixture has no second observation." },
    ],
  });
  commit("Publish run 2 assignment, observations and result together");
  const assessment: ArcAssessment = {
    schemaVersion: 3, arcId, decisionId: "decision-000001", verdict: "reached",
    summary: "Fixture reached with a recorded negative run kept separate.",
    evidence: [
      { criterionId: "ISC-1", ...run1, checkId: "check-0001", resultSha256: digest(r1) },
      { criterionId: "ISC-2", ...run1, checkId: "check-0002", resultSha256: digest(r1) },
    ],
  };
  outcomes.assess(assessment);
  commit("Publish assessment citing the same result for two criteria");
  return { root, store, inquiry, outcomes, arcId, loopId, turnId, run1, run2, plan, a1, a2, r1, r2, obs1, assessment, commit };
}

test("ISA delta restores v4→v5 archives/additions/denominator and v30→v31 ISC-39 with its proof chain", { skip: !hasRevision("e39e47c") }, () => {
  const history = createHistory(repoRoot, { revision: "e39e47c" });
  const v45 = history.vision("vision-000004", "vision-000005");
  assert.deepEqual(v45.delta.added.map(item => item.id), ["ISC-39", "ISC-40", "ISC-41"]);
  assert.equal(v45.delta.archived.length, 10);
  assert.equal(v45.delta.archived.filter(item => item.wasConfirmed).length, 2);
  assert.deepEqual(v45.denominators.active, { from: 38, to: 31, delta: -7 });
  assert.deepEqual(v45.denominators.confirmed, { from: 8, to: 6, delta: -2 });
  assert.deepEqual(v45.delta.changed, []);
  assert.equal(v45.delta.unchanged.activeConditions, 28);
  assert.equal(v45.delta.open.count, 25);
  assert.equal(v45.integrity.status, "ok");

  const v3031 = history.vision("vision-000030", "vision-000031");
  assert.deepEqual(v3031.delta.confirmed.map(item => item.id), ["ISC-39"]);
  assert.equal(v3031.delta.added.length + v3031.delta.archived.length + v3031.delta.changed.length + v3031.delta.revoked.length, 0);
  assert.deepEqual(v3031.denominators.active, { from: 46, to: 46, delta: 0 });
  assert.deepEqual(v3031.denominators.confirmed, { from: 24, to: 25, delta: 1 });
  assert.equal(v3031.delta.open.count, 21);
  const proof = v3031.delta.confirmed[0]!.proof;
  assert.equal(proof.status, "verified");
  assert.equal(proof.assessment!.verdict, "reached");
  assert.equal(proof.review!.arcId, "arc-000043");
  assert.equal(proof.facts.length, 1);
  assert.equal(proof.facts[0]!.outcome, "PASS");
  assert.equal(proof.facts[0]!.verified, true);
  assert.match(proof.facts[0]!.source.result!, /arc-000043\/loops\/loop-000001\/turns\/turn-000003\/runs\/run-000001\/result\.json$/u);
  assert.equal(v3031.integrity.status, "ok");
});

test("diffVision never carries an old confirmation to a changed condition on the same ID", () => {
  const criterion = (probeCheck: string, verification?: string): Vision["criteria"][number] => ({
    id: "ISC-1", criterion: "The recipient sees the report.",
    probe: { type: "manual", check: probeCheck, threshold: "Seen", tool: "Receipt" },
    ...(verification ? { verification } : {}),
  });
  const vision = (criteria: Vision["criteria"][number][]): Vision => ({
    schemaVersion: 1, version: "vision-000001", name: "Fixture", phase: "marking",
    idealState: { l3: "Goal", l2: "Summary", l1: "Detail" }, jobs: "Owner", problem: "Problem",
    vision: "Outcome", outOfScope: "Other", language: "Words", principles: "Principle",
    constraints: "Boundary", criteria, fog: [], milestone: { name: "First", criteria: ["ISC-1"], context: "One" },
    testStrategyContext: "Context", decisions: [], verificationContext: "None", references: "Source",
  });
  const result = diffVision(
    vision([criterion("Old probe", "Earlier receipt")]),
    vision([criterion("New probe", "Earlier receipt")]),
  );
  assert.deepEqual(result.confirmed, []);
  assert.equal(result.unchanged.activeConditions, 0);
  assert.equal(result.changed.length, 1);
  assert.equal(result.changed[0]!.kind, "condition");
  assert.equal(result.changed[0]!.confirmationCarried, false);
  assert.equal(result.open.count, 0);
});

test("run sample restores 96 Run/353 checks and 26/158 with five outcomes and linked sources", { skip: !hasRevision("e39e47c") }, () => {
  const history = createHistory(repoRoot, { revision: "e39e47c" });
  const all = history.runs();
  assert.equal(all.counts.runs, 96);
  assert.equal(all.counts.checks, 353);
  assert.deepEqual(all.counts.outcomes, { PASS: 217, FAIL: 68, INCONCLUSIVE: 26, NOT_RUN: 41, BLOCKED: 1 });
  assert.deepEqual(all.counts.runStatus, { SATISFIED: 52, FAILED: 35, INCOMPLETE: 9 });
  assert.equal(all.negativeRuns.length, 44);
  assert.equal(all.incompleteRuns.length, 9);
  assert.equal(all.integrity.status, "ok");
  assert.equal(all.assessments.length, 49);
  assert.equal(all.identity.independentDeliveries, 96);
  assert.equal(all.identity.assessmentCitations.links, 219);
  assert.equal(all.identity.assessmentCitations.distinctCitedRuns, 56);
  assert.deepEqual(all.verified, { runs: all.counts.runs, checks: all.counts.checks,
    outcomes: all.counts.outcomes, runStatus: all.counts.runStatus });
  const first = all.runs[0]!;
  assert.ok(first.plan && first.plan.path.endsWith("/plan.json") && first.plan.sha256?.length === 64);
  assert.ok(first.source.assignment!.endsWith("/assignment.json"));
  assert.ok(first.source.observations!.endsWith("/observations.json"));
  assert.ok(first.checks!.every(check => typeof check.outcome === "string" && typeof check.criterion === "string"));
  assert.ok(all.runs.some(row => row.status === "FAILED" && row.failedIds.length > 0));
  assert.ok(all.runs.some(row => row.status === "INCOMPLETE" && row.unresolvedIds.length > 0));
  const cited = all.runs.find(row => row.assessments.length > 0)!;
  assert.ok(cited.assessments[0]!.criterionIds.length >= 1);

  const sample = history.runs({ arcs: "arc-000037,arc-000038,arc-000039,arc-000040,arc-000041,arc-000042,arc-000043,arc-000046" });
  assert.equal(sample.counts.runs, 26);
  assert.equal(sample.counts.checks, 158);
  assert.deepEqual(sample.counts.outcomes, { PASS: 98, FAIL: 22, INCONCLUSIVE: 10, NOT_RUN: 27, BLOCKED: 1 });
  assert.deepEqual(sample.counts.runStatus, { SATISFIED: 14, FAILED: 9, INCOMPLETE: 3 });
  assert.equal(sample.integrity.status, "ok");
  const arc39 = sample.assessments.find(item => item.arcId === "arc-000039")!;
  assert.match(String(arc39.summary), /контрпример/u);
  assert.match(String(arc39.summary), /дефект/u);
});

test("comparison 41→43 shows Git publication order, separate unknown handoff and condition changes", { skip: !hasRevision("e39e47c") }, () => {
  const history = createHistory(repoRoot, { revision: "e39e47c" });
  const comparison = history.compare({ before: "arc-000041", after: "arc-000043" }).comparison;
  assert.equal(comparison.status, "compared");
  assert.equal(comparison.ordering.before.status, "available");
  assert.deepEqual(comparison.ordering.before.publishedBeforeObservation, { count: 2, total: 3 });
  assert.deepEqual(comparison.ordering.after.publishedBeforeObservation, { count: 3, total: 3 });
  assert.deepEqual(comparison.ordering.before.rows.map(row => row.relation), ["same", "before", "before"]);
  assert.deepEqual(comparison.ordering.after.rows.map(row => row.relation), ["before", "before", "before"]);
  assert.equal(comparison.handoff.before.status, "unknown");
  assert.equal(comparison.handoff.after.status, "unknown");
  assert.equal(comparison.equalConditions, false);
  assert.equal(comparison.class, "related_observational_cases_unequal_tasks");
  assert.equal(comparison.comparability.contract.equal, false);
  assert.ok(comparison.comparability.contract.criteria.onlyBefore > 0);
  assert.ok(comparison.comparability.contract.criteria.onlyAfter > 0);
  assert.equal(comparison.comparability.environment.equal, false);
  assert.ok(comparison.comparability.environment.changedFields.length > 0);
  assert.ok(comparison.comparability.sample.changedFields.includes("arcs"));
  assert.equal(comparison.withheld.causality, "not established");
  assert.equal(comparison.withheld.timeBenefit, "not measured; no timing data is used");
  assert.equal(comparison.withheld.confirmedQuality, "not established; recorded outcomes are not a quality rating");
  assert.ok(comparison.delta);
  assert.equal(comparison.delta.outcomes.PASS.before, 10);
  assert.equal(comparison.delta.outcomes.PASS.after, 10);
  assert.equal(comparison.delta.outcomes.FAIL.after, 4);
});

test("comparison with an empty or missing sample is explicitly insufficient and makes no delta", { skip: !hasRevision("e39e47c") }, () => {
  const history = createHistory(repoRoot, { revision: "e39e47c" });
  const missing = history.compare({ before: "arc-000041", after: "arc-000099" });
  assert.equal(missing.comparison.status, "insufficient");
  assert.equal(missing.comparison.delta, null);
  assert.ok(missing.comparison.missing.some(item => item.includes("after sample has no runs")));
  assert.deepEqual(missing.comparison.issues.map(issue => issue.code), ["MISSING_ARC"]);
  assert.equal(missing.comparison.withheld.causality, "not established");
});

test("case 43 preserves reached, shows one confirm and three open with current probes and missing facts", { skip: !hasRevision("e39e47c") }, () => {
  const history = createHistory(repoRoot, { revision: "e39e47c" });
  const value = history.case("arc-000043");
  assert.equal(value.integrity.status, "ok");
  assert.equal(value.latestAssessment!.verdict, "reached");
  assert.equal(value.linkedCriteria.status, "recorded");
  const counts = (value.linkedCriteria as { counts: Record<string, unknown> }).counts;
  assert.deepEqual(counts.confirmed, ["ISC-39"]);
  assert.deepEqual([...(counts.open as string[])].sort(), ["ISC-40", "ISC-48", "ISC-49"]);
  const items = (value.linkedCriteria as { items: Record<string, unknown>[] }).items;
  const isc48 = items.find(item => item.visionCriterionId === "ISC-48") as {
    status: string; probe: { check: string; threshold: string }; currentRevision: { criterion: { probe: { check: string } } };
    facts: unknown[]; conclusion: { outcome: string; missing: string; continuation: string };
  };
  assert.equal(isc48.status, "open");
  assert.deepEqual(isc48.probe, isc48.currentRevision.criterion.probe);
  assert.ok(isc48.facts.length > 0);
  assert.equal(isc48.conclusion.outcome, "open");
  assert.match(isc48.conclusion.missing, /Two comparable environments/u);
  assert.match(isc48.conclusion.continuation, /observe/u);
  const layers = value.capabilityLayers;
  assert.equal(layers.availability.status, "recorded");
  const harness = layers.availability.tools.find(item => item.package === "@arc-loop/harness-improvement");
  assert.ok(harness);
  assert.equal(harness!.availableInSnapshot, true);
  assert.equal(harness!.defaultTool, false);
  assert.equal(harness!.projectState, "not_connected");
  assert.equal((layers.invocationOrContract as { status: string }).status, "not_recorded_in_native_records");
  assert.equal(layers.observedApplication!.status, "unknown");
  assert.equal(layers.recipientResult!.status, "recorded");
  assert.equal(layers.recipientResult!.verdict, "reached");
  assert.equal(layers.transfer!.status, "unknown");
  assert.ok(value.assessments.length === 1 && value.assessments[0]!.verdict === "reached");
});

test("case keeps earlier assessments and materializes only recorded layers for 40/43/46", { skip: !hasRevision("e39e47c") }, () => {
  const history = createHistory(repoRoot, { revision: "e39e47c" });
  for (const arcId of ["arc-000040", "arc-000043", "arc-000046"]) {
    const value = history.case(arcId);
    assert.equal(value.integrity.status, "ok", arcId);
    assert.equal(value.linkedCriteria.status, "recorded", arcId);
    assert.equal(value.capabilityLayers.availability.status, "recorded", arcId);
    assert.equal(value.capabilityLayers.observedApplication!.status, "unknown", arcId);
    assert.equal(value.capabilityLayers.transfer!.status, "unknown", arcId);
    assert.ok("status" in value.capabilityLayers.invocationOrContract!);
  }
  const arc46 = history.case("arc-000046");
  assert.deepEqual(arc46.assessments.map(item => `${item.decisionId}:${item.verdict}`), ["decision-000001:open", "decision-000002:reached"]);
  assert.equal(arc46.latestAssessment!.verdict, "reached");
});

test("fixture: snapshot reading, dedupe, ordering and explicit integrity failures; reads change nothing", (t) => {
  const f = fixture(t);
  const entries = () => readdirSync(join(f.root, ".arc-loop"), { recursive: true }).map(String).sort().flatMap(name => {
    const file = join(f.root, ".arc-loop", name), stat = statSync(file);
    return stat.isFile() ? [[name, file, stat] as const] : [];
  });
  const snapshot = () => Object.fromEntries(entries().map(([name, file, stat]) =>
    [name, [readFileSync(file).toString("base64"), stat.ino, stat.mtimeMs]]));
  const contents = () => Object.fromEntries(entries().map(([name, file]) => [name, readFileSync(file).toString("base64")]));
  const before = snapshot(), beforeContents = contents();
  const head = execFileSync("git", ["-C", f.root, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  const history = createHistory(f.root, { revision: head });
  const sample = history.runs();
  assert.equal(sample.counts.runs, 2);
  assert.equal(sample.counts.checks, 4);
  assert.deepEqual(sample.counts.outcomes, { PASS: 2, FAIL: 1, NOT_RUN: 1, INCONCLUSIVE: 0, BLOCKED: 0 });
  assert.deepEqual(sample.counts.runStatus, { SATISFIED: 1, FAILED: 1, INCOMPLETE: 0 });
  assert.equal(sample.integrity.status, "ok");
  // Same local check IDs in two Runs stay two Run-addressed checks, never one merged case.
  assert.equal(sample.identity.localCheckIds.distinct, 2);
  assert.equal(sample.identity.checksByAddress, 4);
  assert.equal(sample.identity.independentDeliveries, 2);
  // Two assessment evidence links citing one result count once for the Run and result.
  assert.equal(sample.identity.assessmentCitations.links, 2);
  assert.equal(sample.identity.assessmentCitations.distinctCitedRuns, 1);
  assert.equal(sample.identity.assessmentCitations.distinctCitedResults, 1);
  const run1 = sample.runs.find(row => row.address.endsWith("/run-000001"))!;
  assert.equal(run1.assessments.length, 1);
  assert.equal(run1.assessments[0]!.citations, 2);
  assert.deepEqual(run1.assessments[0]!.criterionIds, ["ISC-1", "ISC-2"]);
  assert.equal(run1.source.assignment!.startsWith("/"), false);
  assert.ok(!JSON.stringify(sample).includes(f.root), "output must not leak absolute workspace paths");

  const comparison = history.compare({ before: f.arcId, after: f.arcId }).comparison;
  assert.equal(comparison.status, "compared");
  assert.deepEqual(comparison.ordering.before.publishedBeforeObservation, { count: 1, total: 2 });
  assert.deepEqual(comparison.ordering.before.rows.map(row => row.relation), ["before", "same"]);
  assert.equal(comparison.ordering.before.counts.unknown, 0);
  const workspaceComparison = createHistory(f.root).compare({ before: f.arcId, after: f.arcId }).comparison;
  assert.equal(workspaceComparison.ordering.before.status, "available");
  assert.deepEqual(workspaceComparison.ordering.before.publishedBeforeObservation, { count: 1, total: 2 });
  assert.deepEqual(snapshot(), before, "reads, projection and comparison must not change source records");

  // Missing primary observations with a recorded result is explicit, not a pending return.
  const observationsFile = join(f.root, ".arc-loop", "arcs", f.arcId, "loops", f.loopId, "turns", f.turnId, "runs", "run-000001", "observations.json");
  const savedObs = readFileSync(observationsFile);
  unlinkSync(observationsFile);
  const missing = createHistory(f.root).runs();
  assert.equal(missing.integrity.status, "issues");
  assert.match(String(missing.warning), /counts are raw and include inconsistent Runs/u);
  assert.equal(missing.countsScope, "raw_readable_records_including_inconsistent_runs");
  assert.equal(missing.verifiedScope, "runs_without_integrity_issues");
  assert.ok(missing.integrity.issues.some(issue => issue.code === "MISSING_OBSERVATIONS" && issue.run === `arc-000001/loop-000001/turn-000001/run-000001`));
  assert.equal(missing.runs.find(row => row.address.endsWith("/run-000001"))!.state, "INCONSISTENT");
  writeFileSync(observationsFile, savedObs);
  chmodSync(observationsFile, 0o400);

  // A changed primary observation outcome is detected against the stored result and assessment.
  const original = JSON.parse(savedObs.toString("utf8"));
  const tampered = { ...original, checks: original.checks.map((check: { id: string }) =>
    check.id === "check-0001" ? { id: "check-0001", outcome: "FAIL", observed: "Tampered", evidence: "fixture:tampered" } : check) };
  chmodSync(observationsFile, 0o600);
  writeFileSync(observationsFile, bytes(tampered));
  const corrupted = createHistory(f.root).runs();
  assert.equal(corrupted.integrity.status, "issues");
  assert.ok(corrupted.integrity.issues.some(issue => issue.code === "RESULT_COUNTS_MISMATCH"));
  assert.ok(corrupted.integrity.issues.some(issue => issue.code === "RESULT_STATUS_MISMATCH"));
  assert.ok(corrupted.integrity.issues.some(issue => issue.code === "OBSERVATIONS_DIGEST_MISMATCH"));
  assert.notDeepEqual(corrupted.verified, corrupted.counts);
  writeFileSync(observationsFile, savedObs);
  chmodSync(observationsFile, 0o400);
  assert.deepEqual(contents(), beforeContents, "restoring the saved record restores the original file contents");

  // Changing the stored result itself breaks the assessment citation digest explicitly.
  const resultFile = join(f.root, ".arc-loop", "arcs", f.arcId, "loops", f.loopId, "turns", f.turnId, "runs", "run-000001", "result.json");
  const savedResult = readFileSync(resultFile);
  const changedResult = { ...JSON.parse(savedResult.toString("utf8")), status: "FAILED" };
  chmodSync(resultFile, 0o600);
  writeFileSync(resultFile, bytes(changedResult));
  const changed = createHistory(f.root).runs();
  assert.ok(changed.integrity.issues.some(issue => issue.code === "ASSESSMENT_EVIDENCE_MISMATCH"));
  assert.ok(changed.integrity.issues.some(issue => issue.code === "RESULT_STATUS_MISMATCH"));
  writeFileSync(resultFile, savedResult);
  chmodSync(resultFile, 0o400);
  assert.deepEqual(contents(), beforeContents, "restoring the saved result restores the original file contents");

  // A missing assignment is still discovered from its run files and flagged explicitly.
  const run2 = join(f.root, ".arc-loop", "arcs", f.arcId, "loops", f.loopId, "turns", f.turnId, "runs", "run-000002");
  const assignment2 = readFileSync(join(run2, "assignment.json"));
  unlinkSync(join(run2, "assignment.json"));
  const noAssignment = createHistory(f.root).runs();
  assert.equal(noAssignment.counts.runs, 2);
  assert.ok(noAssignment.integrity.issues.some(issue => issue.code === "MISSING_ASSIGNMENT" && issue.run === "arc-000001/loop-000001/turn-000001/run-000002"));
  assert.equal(noAssignment.runs.find(row => row.address.endsWith("/run-000002"))!.state, "INCONSISTENT");
  writeFileSync(join(run2, "assignment.json"), assignment2);
  assert.deepEqual(contents(), beforeContents, "restoring the missing assignment restores the original file contents");

  // Unknown revision and malformed selections are explicit stable failures.
  assert.throws(() => createHistory(f.root, { revision: "no-such-revision" }), /UNKNOWN_REVISION/u);
  assert.throws(() => history.runs({ arcs: "arc-1" }), /INVALID_ARC_ID/u);
  assert.throws(() => history.runs({ arcs: " , " }), /EMPTY_ARC_SELECTION/u);
  assert.throws(() => history.case("not-an-arc"), /INVALID_ID/u);
});

test("fixture: a case without an ISA binding keeps layers and unknowns explicit", (t) => {
  const f = fixture(t);
  const value = createHistory(f.root).case(f.arcId);
  assert.equal(value.integrity.status, "ok");
  assert.equal(value.latestAssessment!.verdict, "reached");
  assert.equal(value.linkedCriteria.status, "not_recorded");
  assert.equal(value.capabilityLayers.availability.status, "unknown");
  assert.equal(value.capabilityLayers.observedApplication!.status, "unknown");
  assert.equal(value.capabilityLayers.transfer!.status, "unknown");
  assert.equal((value.ordering as { status: string }).status, "available");
  assert.equal(value.capabilityLayers.recipientResult!.verdict, "reached");
});

test("CLI and MCP history commands expose the same read-only projection on the same snapshot", { timeout: 60000 }, async (t) => {
  const f = fixture(t);
  const before = Object.fromEntries(readdirSync(join(f.root, ".arc-loop"), { recursive: true }).map(String).sort().flatMap(name => {
    const file = join(f.root, ".arc-loop", name), stat = statSync(file);
    return stat.isFile() ? [[name, [readFileSync(file).toString("base64"), stat.ino, stat.mtimeMs]]] : [];
  }));
  const shell = (args: string[]) => {
    const result = spawnSync(process.execPath, [cliEntry, ...args, "--json"], { cwd: f.root, encoding: "utf8" });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    return JSON.parse(result.stdout);
  };
  const moduleHistory = createHistory(f.root);
  const runs = shell(["history", "runs"]);
  assert.deepEqual(runs, moduleHistory.runs());
  assert.equal(runs.counts.runs, 2);
  const compare = shell(["history", "compare", "--before", f.arcId, "--after", f.arcId]);
  assert.deepEqual(compare, moduleHistory.compare({ before: f.arcId, after: f.arcId }));
  assert.deepEqual(compare.comparison.ordering.before.publishedBeforeObservation, { count: 1, total: 2 });
  const arcCase = shell(["history", "case", f.arcId]);
  assert.deepEqual(arcCase, moduleHistory.case(f.arcId));
  assert.equal(arcCase.linkedCriteria.status, "not_recorded");

  const child = spawn(process.execPath, [cliEntry, "--mcp"], { cwd: f.root, stdio: ["pipe", "pipe", "pipe"] });
  let stderr = ""; child.stderr.setEncoding("utf8"); child.stderr.on("data", chunk => { stderr += chunk; });
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  const exited = once(child, "exit");
  t.after(() => { child.stdin.destroy(); if (child.exitCode === null) child.kill(); });
  let id = 0;
  async function rpc(method: string, params: unknown) {
    const requestId = ++id;
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: requestId, method, params }) + "\n");
    for (;;) {
      const line = await lines.next();
      assert.equal(line.done, false, "MCP closed before reply: " + stderr);
      const reply = JSON.parse(line.value!);
      if (reply.id === requestId) return reply;
    }
  }
  const init = await rpc("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "history-fixture", version: "1" } });
  assert.ok(init.result, JSON.stringify(init));
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
  const discovery = await rpc("tools/list", {});
  const names = discovery.result.tools.map((tool: { name: string }) => tool.name);
  for (const name of ["history_vision", "history_runs", "history_compare", "history_case"]) assert.ok(names.includes(name), name);
  const call = await rpc("tools/call", { name: "history_runs", arguments: { arcs: f.arcId } });
  assert.equal(call.result.isError ?? false, false, JSON.stringify(call));
  const data = call.result.structuredContent ?? JSON.parse(call.result.content[0].text);
  assert.deepEqual(data, moduleHistory.runs({ arcs: f.arcId }));
  const caseCall = await rpc("tools/call", { name: "history_case", arguments: { arc: f.arcId } });
  assert.equal(caseCall.result.isError ?? false, false, JSON.stringify(caseCall));
  assert.deepEqual(caseCall.result.structuredContent ?? JSON.parse(caseCall.result.content[0].text), moduleHistory.case(f.arcId));
  child.stdin.end();
  await exited;
  const after = Object.fromEntries(readdirSync(join(f.root, ".arc-loop"), { recursive: true }).map(String).sort().flatMap(name => {
    const file = join(f.root, ".arc-loop", name), stat = statSync(file);
    return stat.isFile() ? [[name, [readFileSync(file).toString("base64"), stat.ino, stat.mtimeMs]]] : [];
  }));
  assert.deepEqual(after, before, "CLI and MCP reads must not modify any record byte, inode or mtime");
  assert.ok(!JSON.stringify({ runs, compare, arcCase, data }).includes(f.root), "no absolute workspace path in output");
});

test("CLI history accepts an exact Git revision without touching the worktree", { skip: !hasRevision("e39e47c"), timeout: 60000 }, () => {
  const shell = (args: string[]) => {
    const result = spawnSync(process.execPath, [cliEntry, ...args, "--json"], { cwd: repoRoot, encoding: "utf8" });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    return JSON.parse(result.stdout);
  };
  const vision = shell(["history", "vision", "vision-000030", "vision-000031", "--revision", "e39e47c"]);
  assert.deepEqual(vision.delta.confirmed.map((item: { id: string }) => item.id), ["ISC-39"]);
  assert.equal(vision.delta.confirmed[0].proof.status, "verified");
  assert.deepEqual(vision.source, { kind: "git", revision: "e39e47cc114756ab3b618062271d262373e365bf", requested: "e39e47c", readOnly: true });
  const runs = shell(["history", "runs", "--arcs", "arc-000037,arc-000038,arc-000039,arc-000040,arc-000041,arc-000042,arc-000043,arc-000046", "--revision", "e39e47c"]);
  assert.equal(runs.counts.runs, 26);
  assert.equal(runs.counts.checks, 158);
  const comparison = shell(["history", "compare", "--before", "arc-000041", "--after", "arc-000043", "--revision", "e39e47c"]);
  assert.deepEqual(comparison.comparison.ordering.before.publishedBeforeObservation, { count: 2, total: 3 });
  assert.deepEqual(comparison.comparison.ordering.after.publishedBeforeObservation, { count: 3, total: 3 });
  assert.equal(comparison.comparison.handoff.before.status, "unknown");
  const value = shell(["history", "case", "arc-000043", "--revision", "e39e47c"]);
  assert.deepEqual(value.linkedCriteria.counts.confirmed, ["ISC-39"]);
  assert.deepEqual([...value.linkedCriteria.counts.open].sort(), ["ISC-40", "ISC-48", "ISC-49"]);
  const missing = spawnSync(process.execPath, [cliEntry, "history", "runs", "--revision", "no-such-revision", "--json"], { cwd: repoRoot, encoding: "utf8" });
  assert.equal(missing.status, 2);
  assert.match(missing.stdout, /UNKNOWN_REVISION/u);
});

