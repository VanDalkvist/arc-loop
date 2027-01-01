import { openStore, type Store } from "../artifact-store/index.ts";
import { fail } from "../failure/index.ts";
import { assess, ordered } from "../run/index.ts";
import { createInquiry } from "../inquiry/index.ts";
import { createArcOutcomes } from "../arc-outcome/index.ts";
import { createVision, type Vision } from "../vision/index.ts";
import { createReviews } from "../review/index.ts";
import {
  bytes, checkId, digest, type Arc, type ArcAssessment, type Assignment, type CriterionReview,
  type Observations, type Plan, type Result,
} from "../records/index.ts";
import { gitSource, workspaceSource, type PublicationRelation, type SnapshotSource } from "./source.ts";
import { createSnapshotStore } from "./snapshot-store.ts";

export type HistoryOptions = { readonly revision?: string };
type Issue = { readonly code: string; readonly path?: string; readonly run?: string; readonly message?: string };
type SnapshotSummary = {
  readonly version: string; readonly sha256: string; readonly active: number; readonly confirmed: number;
  readonly milestone: { readonly name: string; readonly confirmed: number; readonly total: number };
};
type AssessmentLink = {
  decisionId: string; verdict: string; resultSha256Matches: boolean;
  criterionIds: string[]; checkIds: string[]; citations: number; source: string;
};
type RunRow = {
  readonly address: string;
  readonly arcId: string; readonly loopId: string; readonly turnId: string; readonly runId: string;
  readonly target: string | null; readonly revision: string | null; readonly sample: string | null;
  readonly instrument: Record<string, unknown> | null;
  readonly plan: { readonly path: string; readonly sha256: string | null } | null;
  readonly assignmentSha256: string | null;
  readonly observationsSha256: string | null;
  readonly resultSha256: string | null;
  readonly state: "RETURN_RECORDED" | "AWAITING_RETURN" | "AWAITING_RESULT" | "INCONSISTENT";
  readonly status: Result["status"] | null;
  readonly counts: Record<string, number> | null;
  readonly failedIds: readonly string[];
  readonly unresolvedIds: readonly string[];
  readonly checks: readonly Record<string, unknown>[] | null;
  readonly assessments: AssessmentLink[];
  readonly source: Record<string, string | null>;
  readonly integrity: { readonly status: "ok" | "issues"; readonly issues: readonly Issue[] };
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const short = (value: string, limit = 240) => value.length <= limit ? value : value.slice(0, limit - 1) + "…";
const errorCode = (error: unknown) => {
  const code = (error as { readonly code?: unknown } | null | undefined)?.code;
  return typeof code === "string" && code ? code : "READ_FAILED";
};
const errorMessage = (error: unknown) => short(error instanceof Error ? error.message : String(error));
const issueOf = (error: unknown, path?: string, run?: string): Issue => ({
  code: errorCode(error), ...(path ? { path } : {}), ...(run ? { run } : {}), message: errorMessage(error),
});
const pathOf = (parts: readonly string[], file: string) =>
  [".arc-loop", ...parts, file.endsWith(".json") ? file : file + ".json"].join("/");
const dirPathOf = (parts: readonly string[]) => [".arc-loop", ...parts].join("/");
const runDir = (key: { arcId: string; loopId: string; turnId: string; runId: string }) =>
  ["arcs", key.arcId, "loops", key.loopId, "turns", key.turnId, "runs", key.runId] as const;
const turnDir = (key: { arcId: string; loopId: string; turnId: string }) =>
  ["arcs", key.arcId, "loops", key.loopId, "turns", key.turnId] as const;
const runAddress = (key: { arcId: string; loopId: string; turnId: string; runId: string }) =>
  [key.arcId, key.loopId, key.turnId, key.runId].join("/");
const conditionOf = (criterion: Vision["criteria"][number]) =>
  ({ id: criterion.id, criterion: criterion.criterion, probe: criterion.probe });
const conditionDigest = (criterion: Vision["criteria"][number]) => digest(conditionOf(criterion));
const uniqueSorted = (values: readonly string[]) => [...new Set(values)].sort();
const listLimited = (values: readonly string[], limit = 12) => ({
  count: values.length, values: values.slice(0, limit), truncated: values.length > limit,
});

function parseArcSelection(value: string | undefined): readonly string[] | undefined {
  if (value === undefined) return undefined;
  const items = value.split(",").map(item => item.trim()).filter(Boolean);
  if (!items.length) return fail("EMPTY_ARC_SELECTION", "EMPTY_ARC_SELECTION: provide at least one arc id.");
  for (const item of items)
    if (!/^arc-[0-9]{6}$/u.test(item)) fail("INVALID_ARC_ID", "INVALID_ARC_ID:" + item);
  return [...new Set(items)].sort();
}

function snapshotSummary(value: ReturnType<ReturnType<typeof createVision>["show"]>): SnapshotSummary {
  const v = value.vision;
  return {
    version: v.version, sha256: value.sha256,
    active: value.progress.total, confirmed: value.progress.reached,
    milestone: { name: v.milestone.name, confirmed: value.milestoneProgress.reached, total: value.milestoneProgress.total },
  };
}

export function diffVision(from: Vision, to: Vision) {
  const beforeActive = new Map(from.criteria.filter(c => !c.archive).map(c => [c.id, c]));
  const afterActive = new Map(to.criteria.filter(c => !c.archive).map(c => [c.id, c]));
  const afterAll = new Map(to.criteria.map(c => [c.id, c]));
  const added = [...afterActive.values()].filter(c => !beforeActive.has(c.id)).map(c => ({
    id: c.id, criterion: c.criterion, probe: c.probe,
    confirmation: c.verification === undefined ? null : { text: c.verification, source: c.verificationSource ?? null },
  }));
  const archived: Record<string, unknown>[] = [];
  const changed: Record<string, unknown>[] = [];
  const confirmed: { id: string; criterion: Vision["criteria"][number] }[] = [];
  const revoked: Record<string, unknown>[] = [];
  let unchangedCondition = 0;
  let unchangedConfirmation = 0;
  for (const [id, before] of beforeActive) {
    const after = afterActive.get(id);
    const archivedTarget = afterAll.get(id)?.archive;
    if (!after) {
      archived.push({ id, criterion: before.criterion, archive: archivedTarget ?? null,
        wasConfirmed: before.verification !== undefined,
        verificationBefore: before.verification === undefined ? null : {
          text: before.verification, source: before.verificationSource ?? null } });
      continue;
    }
    const sameCondition = bytes(conditionOf(before)) === bytes(conditionOf(after));
    if (!sameCondition) {
      changed.push({
        id, kind: "condition", confirmationCarried: false,
        before: { criterion: before.criterion, probe: before.probe, verification: before.verification ?? null },
        after: { criterion: after.criterion, probe: after.probe, verification: after.verification ?? null },
        note: "The condition changed; any earlier confirmation does not count for the new condition.",
      });
      continue;
    }
    unchangedCondition++;
    if (before.verification === undefined && after.verification !== undefined) {
      confirmed.push({ id, criterion: after });
    } else if (before.verification !== undefined && after.verification === undefined) {
      revoked.push({ id, criterion: after.criterion, verificationBefore: before.verification,
        sourceBefore: before.verificationSource ?? null });
    } else if (before.verification === undefined && after.verification === undefined) {
      unchangedConfirmation++;
    } else if (bytes({
      verification: before.verification, source: before.verificationSource ?? null,
    }) === bytes({ verification: after.verification, source: after.verificationSource ?? null })) {
      unchangedConfirmation++;
    } else {
      changed.push({
        id, kind: "confirmation", confirmationCarried: false,
        before: { verification: before.verification, source: before.verificationSource ?? null },
        after: { verification: after.verification, source: after.verificationSource ?? null },
        note: "The confirmation text or source changed on the same condition; compare both reviews separately.",
      });
    }
  }
  const openIds = [...afterActive.values()].filter(c => c.verification === undefined).map(c => c.id);
  return {
    added,
    archived: archived.sort((a, b) => String(a.id).localeCompare(String(b.id))),
    changed: changed.sort((a, b) => String(a.id).localeCompare(String(b.id))),
    confirmed,
    revoked: revoked.sort((a, b) => String(a.id).localeCompare(String(b.id))),
    unchanged: { activeConditions: unchangedCondition, activeConfirmationsUnchanged: unchangedConfirmation },
    open: { count: openIds.length, ids: openIds.sort() },
  };
}

export function createHistory(projectDir: string, options: HistoryOptions = {}) {
  const requested = options?.revision;
  if (requested !== undefined && (typeof requested !== "string" || !requested.trim()))
    fail("INVALID_REVISION", "INVALID_REVISION");
  const source: SnapshotSource = requested === undefined ? workspaceSource(projectDir) : gitSource(projectDir, requested.trim());
  const store: Store = requested === undefined ? openStore(projectDir) : createSnapshotStore(source);
  const vision = createVision(store);
  const identityStub = { sourceSha256: "0".repeat(64) };
  const inquiry = createInquiry(
    store, () => identityStub,
    () => fail("HISTORY_LESSON_READ_UNAVAILABLE", "History projection does not resolve lessons."),
    { current: () => vision.show(), version: version => vision.show(version) },
    () => ({ state: "VERIFIED" as const }),
  );
  const outcomes = createArcOutcomes(store, inquiry);
  const reviews = createReviews(store, inquiry, vision, outcomes);

  const sourceInfo = () => source.ref.kind === "git"
    ? { kind: "git" as const, revision: source.ref.revision, requested: source.ref.requested, readOnly: true as const }
    : { kind: "workspace" as const, readOnly: true as const };
  const sourcePath = (parts: readonly string[], file: string) => pathOf(parts, file);

  function readOptional<T>(fn: () => T): { present: boolean; value?: T; error?: unknown; path?: string } {
    try { return { present: true, value: fn() }; }
    catch (error) {
      if (errorCode(error) === "ENOENT") return { present: false };
      return { present: true, error };
    }
  }

  // ---- ISA delta and grounding chain -------------------------------------
  function proofFor(criterion: Vision["criteria"][number]) {
    const origin = criterion.verificationSource;
    if (!origin)
      return { status: "source_not_recorded" as const,
        meaning: "This historical confirmation carries no criterionReview source link; the verification text is not an independent chain.",
        issues: [] as Issue[] };
    const issues: Issue[] = [];
    const reviewPath = sourcePath(["vision", "reviews", origin.reviewId], "criterionReview");
    let review: CriterionReview | undefined;
    try { review = store.read(["vision", "reviews", origin.reviewId], "criterionReview"); }
    catch (error) { issues.push(issueOf(error, reviewPath)); }
    if (review) {
      if (review.reviewId !== origin.reviewId || review.arcId !== origin.arcId ||
          review.decisionId !== origin.decisionId || review.visionCriterionId !== criterion.id ||
          review.outcome !== "confirm")
        issues.push({ code: "REVIEW_SOURCE_MISMATCH", path: reviewPath, message: "The review record does not identify the confirmation source." });
      if (review.conditionSha256 !== conditionDigest(criterion))
        issues.push({ code: "REVIEW_CONDITION_MISMATCH", path: reviewPath, message: "The reviewed condition differs from the confirmed criterion." });
      if (review.factsSha256 !== digest(review.facts))
        issues.push({ code: "REVIEW_FACTS_MISMATCH", path: reviewPath, message: "The review facts do not match their recorded digest." });
    }
    const assessmentPath = sourcePath(["arcs", origin.arcId, "assessments", origin.decisionId], "arcAssessment");
    let assessment: ArcAssessment | undefined;
    try { assessment = store.read(["arcs", origin.arcId, "assessments", origin.decisionId], "arcAssessment"); }
    catch (error) { issues.push(issueOf(error, assessmentPath)); }
    if (assessment) {
      if (assessment.arcId !== origin.arcId || assessment.decisionId !== origin.decisionId)
        issues.push({ code: "ASSESSMENT_SOURCE_MISMATCH", path: assessmentPath, message: "The assessment path and record disagree." });
      if (assessment.verdict !== "reached")
        issues.push({ code: "ASSESSMENT_NOT_REACHED", path: assessmentPath, message: "The confirmation source assessment is not reached." });
    }
    const cited = new Set((assessment?.evidence ?? []).map(ref =>
      [ref.criterionId, ref.loopId, ref.turnId, ref.runId, ref.checkId, ref.resultSha256].join("/")));
    const facts = (review?.facts ?? []).map(fact => {
      const key = { arcId: origin.arcId, loopId: fact.loopId, turnId: fact.turnId, runId: fact.runId };
      const address = runAddress(key);
      const parts = runDir(key);
      const assignmentPath = sourcePath(parts, "assignment");
      const observationsPath = sourcePath(parts, "observations");
      const resultPath = sourcePath(parts, "result");
      const factIssues: Issue[] = [];
      if (!cited.has([fact.criterionId, fact.loopId, fact.turnId, fact.runId, fact.checkId, fact.resultSha256].join("/")))
        factIssues.push({ code: "ASSESSMENT_CITATION_MISSING", path: assessmentPath, run: address,
          message: `Assessment ${origin.decisionId} does not cite ${fact.checkId} for ${fact.criterionId}.` });
      let assignment: Assignment | undefined, observations: Observations | undefined, result: Result | undefined;
      try { assignment = store.read(parts, "assignment"); } catch (error) { factIssues.push(issueOf(error, assignmentPath, address)); }
      try { observations = store.read(parts, "observations"); } catch (error) { factIssues.push(issueOf(error, observationsPath, address)); }
      try { result = store.read(parts, "result"); } catch (error) { factIssues.push(issueOf(error, resultPath, address)); }
      if (result && digest(result) !== fact.resultSha256)
        factIssues.push({ code: "RESULT_DIGEST_MISMATCH", path: resultPath, run: address,
          message: "The stored result no longer matches the digest cited by the review." });
      if (assignment && observations && digest(assignment) !== observations.assignmentSha256)
        factIssues.push({ code: "ASSIGNMENT_DIGEST_MISMATCH", path: observationsPath, run: address,
          message: "assignment.json digest differs from observations.assignmentSha256; the assignment record may have changed." });
      if (assignment && result && digest(assignment) !== result.assignmentSha256)
        factIssues.push({ code: "ASSIGNMENT_DIGEST_MISMATCH", path: resultPath, run: address,
          message: "assignment.json digest differs from result.assignmentSha256; the assignment record may have changed." });
      if (observations && result && digest(observations) !== result.observationsSha256)
        factIssues.push({ code: "OBSERVATIONS_DIGEST_MISMATCH", path: resultPath, run: address });
      const actual = observations?.checks.find(check => check.id === fact.checkId);
      if (observations && (!actual || bytes(actual) !== bytes(fact.observation)))
        factIssues.push({ code: "OBSERVATION_MISMATCH", path: observationsPath, run: address,
          message: "The observation no longer matches the reviewed fact." });
      issues.push(...factIssues);
      return {
        criterionId: fact.criterionId, address, loopId: fact.loopId, turnId: fact.turnId, runId: fact.runId,
        checkId: fact.checkId, outcome: fact.observation.outcome,
        ...("observed" in fact.observation ? { observed: fact.observation.observed, evidence: fact.observation.evidence }
          : { reason: fact.observation.reason }),
        resultSha256: fact.resultSha256, verified: factIssues.length === 0,
        source: { assignment: assignmentPath, observations: observationsPath, result: resultPath },
      };
    });
    return {
      status: issues.length ? "issues" as const : "verified" as const,
      review: review ? {
        reviewId: review.reviewId, sequence: review.sequence, arcId: review.arcId, decisionId: review.decisionId,
        visionCriterionId: review.visionCriterionId, outcome: review.outcome, reason: review.reason,
        verification: review.outcome === "confirm" ? review.verification : null, conditionSha256: review.conditionSha256,
        factsSha256: review.factsSha256, source: reviewPath,
      } : null,
      assessment: assessment ? {
        decisionId: assessment.decisionId, verdict: assessment.verdict, summary: assessment.summary,
        evidenceLinks: assessment.evidence.length, source: assessmentPath,
      } : null,
      facts,
      issues,
    };
  }

  function visionDelta(fromVersion: string, toVersion: string) {
    const from = vision.show(fromVersion), to = vision.show(toVersion);
    const delta = diffVision(from.vision, to.vision);
    const issues: Issue[] = [];
    const confirmed = delta.confirmed.map(({ id, criterion }) => {
      const proof = proofFor(criterion);
      issues.push(...proof.issues);
      return {
        id, criterion: criterion.criterion, verification: criterion.verification!,
        verificationSource: criterion.verificationSource ?? null,
        proof: { ...proof, issues: proof.issues },
      };
    });
    for (const item of delta.changed) {
      const after = item.after as Record<string, unknown>;
      if (item.kind === "confirmation" && after.source)
        issues.push({ code: "CHANGED_CONDITION_CONFIRMATION", message: `${item.id} changed confirmation on the same condition; inspect separately.` });
    }
    const a = snapshotSummary(from), b = snapshotSummary(to);
    return {
      source: sourceInfo(),
      from: a, to: b,
      denominators: {
        active: { from: a.active, to: b.active, delta: b.active - a.active },
        confirmed: { from: a.confirmed, to: b.confirmed, delta: b.confirmed - a.confirmed },
        milestone: { from: a.milestone, to: b.milestone,
          delta: { confirmed: b.milestone.confirmed - a.milestone.confirmed,
            total: b.milestone.total - a.milestone.total } },
      },
      delta: { ...delta, confirmed },
      rules: {
        confirmationCarriedToChangedCondition: false,
        localArcReachedIsGlobalConfirmation: false,
        meaning: "A local arc assessment (reached) and a project ISA confirmation are separate records. Archived, added or condition-changed criteria never inherit an earlier confirmation; an open criterion has no confirmation in the selected snapshot.",
      },
      integrity: { status: issues.length ? "issues" as const : "ok" as const, issues },
      sources: {
        from: pathOf(["vision", "versions", from.vision.version], "vision"),
        to: pathOf(["vision", "versions", to.vision.version], "vision"),
      },
    };
  }

  // ---- Run sample projection ---------------------------------------------
  const runFilePattern = /^\.arc-loop\/arcs\/(arc-[0-9]{6})\/loops\/(loop-[0-9]{6})\/turns\/(turn-[0-9]{6})\/runs\/(run-[0-9]{6})\/(?:assignment|observations|result)\.json$/u;
  const assessmentPattern = /^\.arc-loop\/arcs\/(arc-[0-9]{6})\/assessments\/(decision-[0-9]{6})\/arcAssessment\.json$/u;

  function runSample(arcSelection?: readonly string[]) {
    const selected = arcSelection === undefined ? undefined : new Set(arcSelection);
    const discoveredKeys = new Map<string, { arcId: string; loopId: string; turnId: string; runId: string }>();
    const arcFiles = source.list(".arc-loop/arcs");
    for (const path of arcFiles) {
      const match = runFilePattern.exec(path);
      if (!match) continue;
      const key = { arcId: match[1]!, loopId: match[2]!, turnId: match[3]!, runId: match[4]! };
      discoveredKeys.set(runAddress(key), key);
    }
    const discovered = [...discoveredKeys.values()].filter(item => !selected || selected.has(item.arcId))
      .sort((a, b) => runAddress(a).localeCompare(runAddress(b)));
    const issues: Issue[] = [];
    const foundArcs = new Set(arcFiles
      .map(path => /^\.arc-loop\/arcs\/(arc-[0-9]{6})\//u.exec(path)?.[1])
      .filter((value): value is string => value !== undefined));
    const missingArcs = arcSelection?.filter(id => !foundArcs.has(id)) ?? [];
    for (const id of missingArcs)
      issues.push({ code: "MISSING_ARC", path: ".arc-loop/arcs/" + id, message: "Selected arc is absent in this snapshot." });
    for (const id of uniqueSorted(discovered.map(item => item.arcId))) {
      const path = ".arc-loop/arcs/" + id + "/arc.json";
      try { if (!store.optional(["arcs", id], "arc"))
        issues.push({ code: "MISSING_ARC_RECORD", path, message: "The arc directory exists but its arc.json is missing." }); }
      catch (error) { issues.push(issueOf(error, path)); }
    }

    const rows: RunRow[] = [];
    for (const item of discovered) {
      const key = { arcId: item.arcId, loopId: item.loopId, turnId: item.turnId, runId: item.runId };
      const address = runAddress(key), parts = runDir(key), tparts = turnDir(key);
      const runIssues: Issue[] = [];
      const planPath = sourcePath(tparts, "plan"), assignmentPath = sourcePath(parts, "assignment");
      const observationsPath = sourcePath(parts, "observations"), resultPath = sourcePath(parts, "result");
      let plan: Plan | undefined, assignment: Assignment | undefined, observations: Observations | undefined, result: Result | undefined;
      const planRead = readOptional(() => store.read(tparts, "plan"));
      if (planRead.error) runIssues.push(issueOf(planRead.error, planPath, address));
      else if (!planRead.present) runIssues.push({ code: "MISSING_PLAN", path: planPath, run: address, message: "Plan record is missing." });
      else plan = planRead.value;
      const assignmentRead = readOptional(() => store.read(parts, "assignment"));
      if (assignmentRead.error) runIssues.push(issueOf(assignmentRead.error, assignmentPath, address));
      else if (!assignmentRead.present) runIssues.push({ code: "MISSING_ASSIGNMENT", path: assignmentPath, run: address, message: "Assignment record is missing." });
      else assignment = assignmentRead.value;
      const obsCheck = readOptional(() => store.read(parts, "observations"));
      const hasObservations = obsCheck.present;
      if (obsCheck.error) runIssues.push(issueOf(obsCheck.error, observationsPath, address));
      else if (obsCheck.present) observations = obsCheck.value;
      const resCheck = readOptional(() => store.read(parts, "result"));
      const hasResult = resCheck.present;
      if (resCheck.error) runIssues.push(issueOf(resCheck.error, resultPath, address));
      else if (resCheck.present) result = resCheck.value;

      if (plan && assignment) {
        if (assignment.planSha256 !== digest(plan))
          runIssues.push({ code: "PLAN_DIGEST_MISMATCH", path: assignmentPath, run: address,
            message: "assignment.planSha256 does not match the plan record." });
        if (bytes(assignment.checks) !== bytes(plan.checks))
          runIssues.push({ code: "ASSIGNMENT_CHECKS_MISMATCH", path: assignmentPath, run: address,
            message: "assignment checks differ from the plan checks." });
      }
      if (assignment) {
        if (assignment.arcId !== key.arcId || assignment.loopId !== key.loopId ||
            assignment.turnId !== key.turnId || assignment.runId !== key.runId)
          runIssues.push({ code: "ASSIGNMENT_KEY_MISMATCH", path: assignmentPath, run: address });
      }
      let outcomeCounts: Record<string, number> | null = null;
      let expectedFailed: string[] = [], expectedUnresolved: string[] = [];
      if (observations) {
        if (assignment && observations.assignmentSha256 !== digest(assignment))
          runIssues.push({ code: "ASSIGNMENT_DIGEST_MISMATCH", path: observationsPath, run: address,
            message: "assignment.json digest differs from observations.assignmentSha256; the assignment record may have changed." });
        if (observations.arcId !== key.arcId || observations.loopId !== key.loopId ||
            observations.turnId !== key.turnId || observations.runId !== key.runId)
          runIssues.push({ code: "OBSERVATIONS_KEY_MISMATCH", path: observationsPath, run: address });
        const ids = ordered(observations.checks.map(check => ({ id: check.id }))).map(item => item.id);
        if (new Set(ids).size !== ids.length)
          runIssues.push({ code: "DUPLICATE_CHECKS", path: observationsPath, run: address });
        if (assignment) {
          const expected = new Set(assignment.checks.map(check => check.id));
          const missing = [...expected].filter(id => !ids.includes(id));
          const unexpected = ids.filter(id => !expected.has(id));
          if (missing.length)
            runIssues.push({ code: "MISSING_CHECKS", path: observationsPath, run: address,
              message: "Missing assigned checks: " + missing.join(",") });
          if (unexpected.length)
            runIssues.push({ code: "UNEXPECTED_CHECKS", path: observationsPath, run: address,
              message: "Unexpected checks: " + unexpected.join(",") });
        }
        outcomeCounts = { PASS: 0, FAIL: 0, INCONCLUSIVE: 0, NOT_RUN: 0, BLOCKED: 0 };
        for (const check of ordered(observations.checks)) {
          outcomeCounts[check.outcome]++;
          if (check.outcome === "FAIL") expectedFailed.push(check.id);
          else if (check.outcome !== "PASS") expectedUnresolved.push(check.id);
        }
      }
      if (result) {
        if (!observations)
          runIssues.push({ code: "MISSING_OBSERVATIONS", path: resultPath, run: address,
            message: "A result exists without its observations record." });
        if (assignment && result.assignmentSha256 !== digest(assignment))
          runIssues.push({ code: "ASSIGNMENT_DIGEST_MISMATCH", path: resultPath, run: address,
            message: "assignment.json digest differs from result.assignmentSha256; the assignment record may have changed." });
        if (observations && result.observationsSha256 !== digest(observations))
          runIssues.push({ code: "OBSERVATIONS_DIGEST_MISMATCH", path: resultPath, run: address });
        if (result.arcId !== key.arcId || result.loopId !== key.loopId ||
            result.turnId !== key.turnId || result.runId !== key.runId)
          runIssues.push({ code: "RESULT_KEY_MISMATCH", path: resultPath, run: address });
        if (outcomeCounts) {
          if (bytes(result.counts) !== bytes(outcomeCounts))
            runIssues.push({ code: "RESULT_COUNTS_MISMATCH", path: resultPath, run: address,
              message: "result.counts differ from the observations outcomes." });
          if (bytes(result.failedIds) !== bytes(expectedFailed))
            runIssues.push({ code: "RESULT_FAILED_IDS_MISMATCH", path: resultPath, run: address });
          if (bytes(result.unresolvedIds) !== bytes(expectedUnresolved))
            runIssues.push({ code: "RESULT_UNRESOLVED_IDS_MISMATCH", path: resultPath, run: address });
          const expectedStatus = assess({ failedIds: expectedFailed, unresolvedIds: expectedUnresolved });
          if (result.status !== expectedStatus)
            runIssues.push({ code: "RESULT_STATUS_MISMATCH", path: resultPath, run: address,
              message: `result.status is ${result.status}, observations imply ${expectedStatus}.` });
        }
      }
      const state: RunRow["state"] = result && !observations ? "INCONSISTENT"
        : result ? (runIssues.length ? "INCONSISTENT" : "RETURN_RECORDED")
        : observations ? "AWAITING_RESULT"
        : runIssues.length ? "INCONSISTENT" : "AWAITING_RETURN";
      const planByCheck = new Map((plan?.checks ?? assignment?.checks ?? []).map(check => [check.id, check]));
      const checks = observations ? ordered(observations.checks).map(check => ({
        id: check.id, address: address + "/" + check.id,
        criterion: planByCheck.get(check.id)?.criterion ?? null,
        outcome: check.outcome,
        ...("measurement" in check && check.measurement ? {
          measurement: { tool: check.measurement.tool, mapping: check.measurement.mapping,
            contractSha256: check.measurement.contractSha256 ?? null },
        } : {}),
        source: observationsPath,
      })) : null;
      rows.push({
        address, ...key,
        target: assignment?.target ?? null, revision: assignment?.revision ?? null,
        sample: assignment?.sample ?? null,
        instrument: assignment?.instrument ? { ...assignment.instrument } : null,
        plan: plan ? { path: planPath, sha256: digest(plan) } : { path: planPath, sha256: null },
        assignmentSha256: assignment ? digest(assignment) : null,
        observationsSha256: observations ? digest(observations) : null,
        resultSha256: result ? digest(result) : null,
        state,
        status: result?.status ?? null,
        counts: outcomeCounts,
        failedIds: result?.failedIds ?? [],
        unresolvedIds: result?.unresolvedIds ?? [],
        checks,
        assessments: [],
        source: {
          plan: planPath, assignment: assignmentPath,
          observations: hasObservations ? observationsPath : null,
          result: hasResult ? resultPath : null,
        },
        integrity: { status: runIssues.length ? "issues" : "ok", issues: runIssues },
      });
      issues.push(...runIssues);
    }

    // Assessments cite runs by address + result digest; repeated citations of
    // one result for several criteria remain one cited run, not extra cases.
    const assessments: Record<string, unknown>[] = [];
    const byAddress = new Map(rows.map(row => [row.address, row]));
    const assessmentFiles = source.list(".arc-loop/arcs").flatMap(path => {
      const match = assessmentPattern.exec(path);
      return match ? [{ arcId: match[1]!, decisionId: match[2]! }] : [];
    }).filter(item => !selected || selected.has(item.arcId))
      .sort((a, b) => (a.arcId + "/" + a.decisionId).localeCompare(b.arcId + "/" + b.decisionId));
    let citationLinks = 0;
    const citedRuns = new Set<string>(), citedResults = new Set<string>();
    for (const item of assessmentFiles) {
      const path = sourcePath(["arcs", item.arcId, "assessments", item.decisionId], "arcAssessment");
      let record: ArcAssessment;
      try { record = store.read(["arcs", item.arcId, "assessments", item.decisionId], "arcAssessment"); }
      catch (error) { issues.push(issueOf(error, path)); continue; }
      if (record.arcId !== item.arcId || record.decisionId !== item.decisionId)
        issues.push({ code: "ASSESSMENT_KEY_MISMATCH", path, message: "Assessment path and record disagree." });
      for (const ref of record.evidence) {
        citationLinks++;
        const address = [ref.arcId, ref.loopId, ref.turnId, ref.runId].join("/");
        const row = byAddress.get(address);
        if (!row) {
          issues.push({ code: "ASSESSMENT_EVIDENCE_MISSING_RUN", path, run: address,
            message: `Assessment ${item.decisionId} cites a run outside the selected snapshot sample.` });
          continue;
        }
        citedRuns.add(address);
        citedResults.add(ref.resultSha256);
        const matches = row.resultSha256 !== null && row.resultSha256 === ref.resultSha256;
        if (!matches)
          issues.push({ code: "ASSESSMENT_EVIDENCE_MISMATCH", path, run: address,
            message: `Assessment ${item.decisionId} cites a different result digest for ${ref.checkId}.` });
        if (row.checks && !row.checks.some(check => check.id === ref.checkId))
          issues.push({ code: "ASSESSMENT_EVIDENCE_CHECK_MISSING", path, run: address,
            message: `Assessment ${item.decisionId} cites ${ref.checkId}, which is absent from the observations.` });
        const existing = row.assessments.find(entry => entry.decisionId === item.decisionId);
        if (existing) {
          existing.citations++;
          if (!existing.criterionIds.includes(ref.criterionId)) existing.criterionIds.push(ref.criterionId);
          if (!existing.checkIds.includes(ref.checkId)) existing.checkIds.push(ref.checkId);
          existing.resultSha256Matches &&= matches;
        } else {
          row.assessments.push({
            decisionId: item.decisionId, verdict: record.verdict,
            resultSha256Matches: matches, criterionIds: [ref.criterionId], checkIds: [ref.checkId],
            citations: 1, source: path,
          });
        }
      }
      assessments.push({
        arcId: item.arcId, decisionId: item.decisionId, verdict: record.verdict,
        summary: record.summary, evidenceLinks: record.evidence.length, source: path,
      });
    }
    for (const row of rows) for (const entry of row.assessments) {
      entry.criterionIds.sort(); entry.checkIds.sort();
    }

    const outcomeKeys = ["PASS", "FAIL", "INCONCLUSIVE", "NOT_RUN", "BLOCKED"] as const;
    const emptyOutcomes = () => Object.fromEntries(outcomeKeys.map(key => [key, 0])) as Record<string, number>;
    const counts = {
      runs: rows.length, checks: 0, outcomes: emptyOutcomes(),
      runStatus: { SATISFIED: 0, FAILED: 0, INCOMPLETE: 0 },
      awaitingReturn: 0, awaitingResult: 0, inconsistent: 0,
    };
    const verified = {
      runs: 0, checks: 0, outcomes: emptyOutcomes(),
      runStatus: { SATISFIED: 0, FAILED: 0, INCOMPLETE: 0 } as Record<string, number>,
    };
    for (const row of rows) {
      for (const key of outcomeKeys) counts.outcomes[key]! += row.counts?.[key] ?? 0;
      counts.checks += row.checks?.length ?? 0;
      if (row.status) counts.runStatus[row.status]++;
      if (row.state === "AWAITING_RETURN") counts.awaitingReturn++;
      if (row.state === "AWAITING_RESULT") counts.awaitingResult++;
      if (row.integrity.status === "issues") counts.inconsistent++;
      if (row.integrity.status === "ok") {
        verified.runs++;
        for (const key of outcomeKeys) verified.outcomes[key]! += row.counts?.[key] ?? 0;
        verified.checks += row.checks?.length ?? 0;
        if (row.status) verified.runStatus[row.status]!++;
      }
    }
    const deliveries = new Map<string, string[]>();
    for (const row of rows) if (row.observationsSha256) {
      const list = deliveries.get(row.observationsSha256) ?? [];
      list.push(row.address); deliveries.set(row.observationsSha256, list);
    }
    const repeatedDeliveries = [...deliveries.entries()].filter(([, addresses]) => addresses.length > 1)
      .map(([sha256, addresses]) => ({ sha256, addresses }));
    const localIds = new Map<string, number>();
    for (const row of rows) for (const check of row.checks ?? []) {
      const id = String(check.id);
      localIds.set(id, (localIds.get(id) ?? 0) + 1);
    }
    const negativeRuns = rows.filter(row => row.status === "FAILED" || row.status === "INCOMPLETE").map(row => ({
      address: row.address, status: row.status, failedIds: row.failedIds, unresolvedIds: row.unresolvedIds,
    }));
    const bySeverity = issues.slice().sort((a, b) => (a.code + (a.path ?? "") + (a.run ?? ""))
      .localeCompare(b.code + (b.path ?? "") + (b.run ?? "")));
    return {
      source: sourceInfo(),
      selection: {
        kind: arcSelection === undefined ? "all_arcs" : "explicit_arcs",
        arcs: arcSelection === undefined ? null : arcSelection,
        missingArcs,
      },
      counts,
      verified,
      countsScope: "raw_readable_records_including_inconsistent_runs",
      verifiedScope: "runs_without_integrity_issues",
      ...(bySeverity.length ? { warning: "Integrity issues found; counts are raw and include inconsistent Runs. Use verified for structurally valid Runs." } : {}),
      negativeRuns,
      incompleteRuns: rows.filter(row => row.status === "INCOMPLETE").map(row => row.address),
      identity: {
        runsByAddress: rows.length,
        checksByAddress: counts.checks,
        independentDeliveries: deliveries.size,
        repeatedDeliveries,
        localCheckIds: { distinct: localIds.size, occurrences: counts.checks },
        assessmentCitations: { links: citationLinks, distinctCitedRuns: citedRuns.size, distinctCitedResults: citedResults.size },
        meaning: "A Run address is the unit of assignment; checkId is local to its Run, so equal IDs in different Runs are distinct addresses and are never merged as one case. Repeated citations of one result are counted once per Run/result. Repeated delivery content is counted once in independentDeliveries and listed explicitly.",
      },
      integrity: { status: bySeverity.length ? "issues" as const : "ok" as const, issues: bySeverity },
      assessments,
      runs: rows,
      nonClaims: [
        "Recorded PASS/FAIL outcomes describe what the executor recorded for assigned checks; structural digest checks do not independently verify the truth of observations.",
        "The sample is a chosen slice, not a homogeneous population or a model/agent rating; check IDs are local to each Run.",
        "No measurement is invoked and no primary record is rewritten by this projection.",
      ],
    };
  }

  // ---- Comparison of two chosen samples ----------------------------------
  function sideSummary(sample: ReturnType<typeof runSample>) {
    return {
      selection: sample.selection,
      counts: sample.counts,
      verified: sample.verified,
      integrity: sample.integrity,
      negativeRuns: sample.negativeRuns,
      incompleteRuns: sample.incompleteRuns,
      assessments: sample.assessments,
      runs: sample.runs.map(row => ({
        address: row.address, state: row.state, status: row.status, counts: row.counts,
        target: row.target, revision: row.revision, plan: row.plan,
        assessments: row.assessments.map(entry => ({ decisionId: entry.decisionId, verdict: entry.verdict,
          criterionIds: entry.criterionIds, citations: entry.citations, resultSha256Matches: entry.resultSha256Matches })),
        source: row.source, integrity: row.integrity,
      })),
    };
  }
  function publicationRows(input: readonly { address: string; assignment: string | null; observations: string | null }[]) {
    const paths = input.flatMap(row => [
      ...(row.assignment ? [row.assignment] : []),
      ...(row.observations ? [row.observations] : []),
    ]);
    if (!input.length)
      return { status: "unavailable" as const, reason: "No runs in the selected sample." };
    const publication = source.publication(paths);
    if (publication.status === "unavailable")
      return { status: "unavailable" as const, reason: publication.reason };
    const rows = input.map(row => {
      const relation: PublicationRelation = row.assignment && row.observations
        ? publication.relation(row.assignment, row.observations)
        : { relation: "unknown", assignmentCommit: null, observationCommit: null, reason: "missing_run_file" };
      return {
        address: row.address, relation: relation.relation,
        assignmentCommit: relation.assignmentCommit, observationCommit: relation.observationCommit,
        ...(relation.reason ? { reason: relation.reason } : {}),
      };
    });
    const tally = { before: 0, same: 0, after: 0, unknown: 0 };
    for (const row of rows) tally[row.relation]++;
    return {
      status: "available" as const, gitRevision: publication.revision,
      publishedBeforeObservation: { count: tally.before, total: rows.length },
      counts: tally, rows,
      meaning: "Publication order of the assignment and observation files in Git history (strict ancestor versus same commit). This is not the time of actual delivery to a person/agent and does not establish that the recipient received the full address.",
    };
  }
  function publicationOrdering(sample: ReturnType<typeof runSample>) {
    return publicationRows(sample.runs.map(row => ({
      address: row.address, assignment: row.source.assignment, observations: row.source.observations,
    })));
  }
  function plansForSample(sample: ReturnType<typeof runSample>) {
    const criteria = new Set<string>(), contracts = new Map<string, string>();
    for (const row of sample.runs) {
      const match = /^(arc-[0-9]{6})\/(loop-[0-9]{6})\/(turn-[0-9]{6})\/run-[0-9]{6}$/u.exec(row.address);
      if (!match) continue;
      try {
        const plan = store.read(turnDir({ arcId: match[1]!, loopId: match[2]!, turnId: match[3]! }), "plan");
        for (const check of plan.checks) {
          criteria.add(check.criterion);
          if (check.measurementContract)
            contracts.set(JSON.stringify(check.measurementContract), [
              check.measurementContract.tool.package, check.measurementContract.tool.id,
              check.measurementContract.contract, check.measurementContract.fingerprint,
            ].join(":"));
        }
      } catch { /* already reported by the sample integrity issues */ }
    }
    return { criteria, contracts };
  }
  function environmentOf(sample: ReturnType<typeof runSample>) {
    const targets = uniqueSorted(sample.runs.map(row => row.target ?? "unknown"));
    const revisions = uniqueSorted(sample.runs.map(row => row.revision ?? "unknown"));
    const instruments = uniqueSorted(sample.runs.map(row => JSON.stringify(row.instrument ?? null)));
    return { targets, revisions, instruments };
  }
  function compareSamples(beforeValue: string, afterValue: string) {
    const beforeArcs = parseArcSelection(beforeValue)!, afterArcs = parseArcSelection(afterValue)!;
    const before = runSample(beforeArcs), after = runSample(afterArcs);
    const ordering = { before: publicationOrdering(before), after: publicationOrdering(after) };
    const handoff = {
      before: { status: "unknown" as const,
        reason: "Native records contain assignment publication and run outcomes, not delivery of the full address to a recipient; actual handoff facts require a separate source (for example an audit trace)." },
      after: { status: "unknown" as const,
        reason: "Native records contain assignment publication and run outcomes, not delivery of the full address to a recipient; actual handoff facts require a separate source (for example an audit trace)." },
    };
    const bp = plansForSample(before), ap = plansForSample(after);
    const be = environmentOf(before), ae = environmentOf(after);
    const onlyBeforeCriteria = [...bp.criteria].filter(item => !ap.criteria.has(item)).sort();
    const onlyAfterCriteria = [...ap.criteria].filter(item => !bp.criteria.has(item)).sort();
    const beforeContracts = uniqueSorted([...bp.contracts.values()]);
    const afterContracts = uniqueSorted([...ap.contracts.values()]);
    const contractChangedParts: string[] = [];
    if (onlyBeforeCriteria.length || onlyAfterCriteria.length) contractChangedParts.push("criteria");
    if (bytes(beforeContracts) !== bytes(afterContracts)) contractChangedParts.push("measurementContracts");
    const contract = {
      equal: contractChangedParts.length === 0,
      changedParts: contractChangedParts,
      criteria: {
        before: bp.criteria.size, after: ap.criteria.size,
        onlyBefore: onlyBeforeCriteria.length, onlyAfter: onlyAfterCriteria.length,
        examples: { onlyBefore: onlyBeforeCriteria.slice(0, 2).map(item => short(item, 180)),
          onlyAfter: onlyAfterCriteria.slice(0, 2).map(item => short(item, 180)) },
      },
      measurementContracts: {
        equal: bytes(beforeContracts) === bytes(afterContracts),
        before: beforeContracts, after: afterContracts,
      },
    };
    const envFields = (["targets", "revisions", "instruments"] as const)
      .filter(field => bytes(be[field]) !== bytes(ae[field]));
    const environment = {
      equal: envFields.length === 0, changedFields: envFields,
      before: { targets: listLimited(be.targets), revisions: listLimited(be.revisions),
        instruments: listLimited(be.instruments.map(item => short(item, 160))) },
      after: { targets: listLimited(ae.targets), revisions: listLimited(ae.revisions),
        instruments: listLimited(ae.instruments.map(item => short(item, 160))) },
      meaning: "Instrument, target and revision describe the declared measurement environment, not the truth or quality of the result.",
    };
    const beforeArcSet = before.selection.arcs ?? uniqueSorted(before.runs.map(row => row.arcId));
    const afterArcSet = after.selection.arcs ?? uniqueSorted(after.runs.map(row => row.arcId));
    const sameArcs = bytes(beforeArcSet) === bytes(afterArcSet);
    const sampleFields: string[] = [];
    if (!sameArcs) sampleFields.push("arcs");
    if (before.counts.runs !== after.counts.runs) sampleFields.push("runs");
    if (before.counts.checks !== after.counts.checks) sampleFields.push("checks");
    const sample = {
      equal: sampleFields.length === 0, changedFields: sampleFields,
      before: { arcs: listLimited(beforeArcSet), runs: before.counts.runs, checks: before.counts.checks },
      after: { arcs: listLimited(afterArcSet), runs: after.counts.runs, checks: after.counts.checks },
    };
    const equalConditions = contract.equal && environment.equal && sample.equal;
    const issues = [
      ...before.integrity.issues.map(issue => ({ side: "before" as const, ...issue })),
      ...after.integrity.issues.map(issue => ({ side: "after" as const, ...issue })),
    ];
    const missing: string[] = [];
    if (!before.counts.runs) missing.push("before sample has no runs");
    if (!after.counts.runs) missing.push("after sample has no runs");
    if (!before.counts.checks) missing.push("before sample has no assigned check outcomes");
    if (!after.counts.checks) missing.push("after sample has no assigned check outcomes");
    const status = missing.length ? "insufficient" as const : issues.length ? "issues" as const : "compared" as const;
    const outcomeKeys = ["PASS", "FAIL", "INCONCLUSIVE", "NOT_RUN", "BLOCKED"] as const;
    const delta = status === "compared" ? {
      runs: after.counts.runs - before.counts.runs,
      checks: after.counts.checks - before.counts.checks,
      outcomes: Object.fromEntries(outcomeKeys.map(key => [key, {
        before: before.counts.outcomes[key]!, after: after.counts.outcomes[key]!,
        delta: after.counts.outcomes[key]! - before.counts.outcomes[key]!,
      }])),
      runStatus: Object.fromEntries((["SATISFIED", "FAILED", "INCOMPLETE"] as const).map(key => [key, {
        before: before.counts.runStatus[key], after: after.counts.runStatus[key],
        delta: after.counts.runStatus[key] - before.counts.runStatus[key],
      }])),
      publishedBeforeObservation: {
        before: "publishedBeforeObservation" in ordering.before ? ordering.before.publishedBeforeObservation : null,
        after: "publishedBeforeObservation" in ordering.after ? ordering.after.publishedBeforeObservation : null,
      },
      note: "Counts describe the declared samples only. Equal record fields or counts do not establish causality, speed benefit or confirmed quality.",
    } : null;
    return {
      source: sourceInfo(),
      comparison: {
        status, missing, issues,
        class: equalConditions ? "equal_declared_conditions" : sameArcs ? "related_cases_changed_conditions" : "related_observational_cases_unequal_tasks",
        equalConditions,
        before: sideSummary(before), after: sideSummary(after),
        delta,
        comparability: { contract, environment, sample,
          limits: [
            equalConditions ? "The declared contract, environment and sample fields match; this still does not prove causality or quality."
              : "The samples differ in declared contract, environment, sample or task; differences in outcomes cannot be attributed to one cause.",
            "Contract compares recorded plan check criteria and selected measurement contracts; environment compares instrument, target and revision; sample compares arcs, run count and check count.",
          ] },
        ordering, handoff,
        withheld: {
          causality: "not established", timeBenefit: "not measured; no timing data is used",
          confirmedQuality: "not established; recorded outcomes are not a quality rating",
        },
        reading: status === "compared"
          ? "Publication order and sample counts are factual projections of selected records. Handoff delivery stays unknown in native records; consult a separate source only when one is explicitly provided."
          : "The comparison is not complete: " + (missing.length ? missing.join("; ") : `${issues.length} primary integrity issue(s) remain unresolved.`),
      },
    };
  }

  // ---- Capability case ---------------------------------------------------
  function jsonFile(path: string, issues: Issue[]) {
    const text = source.text(path);
    if (text === undefined) return undefined;
    try { return JSON.parse(text); }
    catch (error) { issues.push({ code: "INVALID_SNAPSHOT_JSON", path, message: errorMessage(error) }); return undefined; }
  }
  function availabilityReport(issues: Issue[]) {
    const pkg = jsonFile("package.json", issues);
    const packageInfo = isObject(pkg) ? {
      name: typeof pkg.name === "string" ? pkg.name : null,
      version: typeof pkg.version === "string" ? pkg.version : null,
      bundleDependencies: Array.isArray(pkg.bundleDependencies)
        ? pkg.bundleDependencies.filter((item): item is string => typeof item === "string") : [],
    } : null;
    const arcLoop = isObject(pkg) && isObject(pkg.arcLoop) ? pkg.arcLoop : undefined;
    const defaults = arcLoop && Array.isArray(arcLoop.defaultTools)
      ? arcLoop.defaultTools.filter((item): item is string => typeof item === "string") : [];
    const config = jsonFile("arc-loop.tools.json", issues);
    const connections: { id?: string; package?: string; state?: string }[] = [];
    let configState: "absent_defaults_apply" | "present" | "invalid" = "absent_defaults_apply";
    if (source.text("arc-loop.tools.json") !== undefined) {
      if (isObject(config) && Array.isArray(config.connections)) {
        configState = "present";
        for (const row of config.connections) if (isObject(row))
          connections.push({
            ...(typeof row.id === "string" ? { id: row.id } : {}),
            ...(typeof row.package === "string" ? { package: row.package } : {}),
            ...(typeof row.state === "string" ? { state: row.state } : {}),
          });
      } else configState = "invalid";
    }
    const dirs = uniqueSorted(source.list("src/tools")
      .map(path => /^src\/tools\/([^/]+)\/(?:package\.json|tools\.json)$/u.exec(path)?.[1])
      .filter((value): value is string => value !== undefined));
    const tools: Record<string, unknown>[] = [];
    for (const dir of dirs) {
      const pkgPath = "src/tools/" + dir + "/package.json";
      const manifestPath = "src/tools/" + dir + "/tools.json";
      const toolPackage = jsonFile(pkgPath, issues), manifest = jsonFile(manifestPath, issues);
      if (!isObject(toolPackage) || typeof toolPackage.name !== "string") continue;
      const name = toolPackage.name;
      const defaultConnected = defaults.includes(name);
      const projectRows = connections.filter(row => row.package === name);
      const state = projectRows.length ? projectRows.map(row => row.state ?? "unknown").sort().join(",")
        : configState === "present" ? "not_connected" : defaultConnected ? "active_by_default" : "not_connected";
      const entries = isObject(manifest) && Array.isArray(manifest.tools) ? manifest.tools : [];
      tools.push({
        package: name, version: typeof toolPackage.version === "string" ? toolPackage.version : null,
        availableInSnapshot: true, bundled: packageInfo?.bundleDependencies.includes(name) ?? null,
        defaultTool: defaultConnected, projectState: state,
        tools: entries.filter(isObject).map(tool => ({
          id: tool.id ?? null, role: tool.role ?? null, execution: tool.execution ?? null,
          moments: Array.isArray(tool.moments) ? tool.moments : [],
          purpose: typeof tool.purpose === "string" ? short(tool.purpose, 240) : null,
        })),
        source: { package: pkgPath, manifest: manifestPath },
      });
    }
    return {
      status: packageInfo ? "recorded" as const : "unknown" as const,
      scope: "snapshot_distribution" as const,
      snapshot: packageInfo ? { name: packageInfo.name, version: packageInfo.version,
        defaultTools: defaults, bundleDependencies: packageInfo.bundleDependencies } : null,
      projectConnections: { state: configState, entries: connections,
        note: configState === "absent_defaults_apply" ? "arc-loop.tools.json is absent in this snapshot; shipped defaults listed in package.json apply without a project write." : null },
      tools,
      meaning: "Availability in the selected snapshot's distribution and project configuration only, not a historical claim about a specific arc change. It does not establish invocation, application, recipient result or transfer, and the number of tools is not a capability score.",
    };
  }

  function capabilityLayers(arcId: string, issues: Issue[], providedLedger?: ReturnType<typeof outcomes.ledger>) {
    let ledger: ReturnType<typeof outcomes.ledger>;
    try { ledger = providedLedger ?? outcomes.ledger(arcId); }
    catch (error) {
      issues.push(issueOf(error));
      return { error: { code: errorCode(error), message: errorMessage(error) },
        availability: availabilityReport(issues), invocationOrContract: null, observedApplication: null,
        recipientResult: null, transfer: null };
    }
    const selectedContracts: Record<string, unknown>[] = [];
    const localAssignments: Record<string, unknown>[] = [];
    const dispatches: Record<string, unknown>[] = [];
    const responses: Record<string, unknown>[] = [];
    const typedMeasurements: Record<string, unknown>[] = [];
    for (const loop of ledger.loops) for (const turn of loop.turns) {
      const turnKey = { arcId, loopId: loop.loopId, turnId: turn.turnId };
      for (const check of turn.checks) if (check.measurementContract)
        selectedContracts.push({ address: [arcId, loop.loopId, turn.turnId].join("/"),
          checkId: check.id, selection: check.measurementContract });
      for (const run of turn.runs) {
        const key = { ...turnKey, runId: run.runId };
        const parts = runDir(key);
        const dir = dirPathOf(parts);
        const files = new Set(source.list(dir).map(path => path.slice(dir.length + 1)));
        if (files.has("dispatch.json")) dispatches.push({ address: run.address, source: sourcePath(parts, "dispatch") });
        if (files.has("response.json")) responses.push({ address: run.address, source: sourcePath(parts, "response") });
        if ("localCheck" in run && run.localCheck)
          localAssignments.push({ address: run.address, localCheck: run.localCheck,
            delivery: "delivery" in run ? run.delivery : null });
        if (Array.isArray(run.observations)) for (const observation of run.observations) {
          if (isObject(observation) && "measurement" in observation && isObject(observation.measurement))
            typedMeasurements.push({ address: run.address, checkId: observation.id,
              tool: observation.measurement.tool ?? null, mapping: observation.measurement.mapping ?? null,
              contractSha256: observation.measurement.contractSha256 ?? null,
              source: sourcePath(parts, "observations") });
        }
      }
    }
    const invocationRecorded = selectedContracts.length + localAssignments.length +
      dispatches.length + responses.length + typedMeasurements.length > 0;
    let lessonsSourced: Record<string, unknown>[] = [];
    for (const path of source.list(".arc-loop/memory")) {
      const match = /^\.arc-loop\/memory\/(lesson-[0-9]{6})\/lesson\.json$/u.exec(path);
      if (!match) continue;
      try {
        const lesson = store.read(["memory", match[1]!], "lesson");
        if (lesson.source.kind === "run" && lesson.source.arcId === arcId)
          lessonsSourced.push({ lessonId: lesson.lessonId, statement: short(lesson.statement, 200),
            source: { arcId: lesson.source.arcId, loopId: lesson.source.loopId, turnId: lesson.source.turnId,
              runId: lesson.source.runId, resultSha256: lesson.source.resultSha256 },
            record: path });
      } catch (error) { issues.push(issueOf(error, path)); }
    }
    const basis = ledger.assessmentBasis.map(fact => ({
      criterionId: fact.reference.criterionId,
      address: [fact.reference.arcId, fact.reference.loopId, fact.reference.turnId, fact.reference.runId].join("/"),
      checkId: fact.reference.checkId, outcome: fact.observation.outcome,
      ...("observed" in fact.observation ? { observed: fact.observation.observed, evidence: fact.observation.evidence }
        : { reason: fact.observation.reason }),
      resultSha256: fact.reference.resultSha256, receipt: fact.state,
      source: [".arc-loop", "arcs", fact.reference.arcId, "loops", fact.reference.loopId, "turns", fact.reference.turnId,
        "runs", fact.reference.runId, "observations.json"].join("/"),
    }));
    return {
      availability: availabilityReport(issues),
      invocationOrContract: {
        status: invocationRecorded ? "recorded" as const : "not_recorded_in_native_records" as const,
        selectedContracts, localMeasurements: localAssignments, dispatches, responses, typedMeasurements,
        meaning: invocationRecorded
          ? "These are selected measurement contracts or delivery records; they establish a chosen contract or call, not the recipient's observed application or outcome."
          : "No selected typed measurement contract, local measurement assignment, dispatch, response or typed measurement observation is recorded for this arc. The absence is an explicit fact about native records, not proof that no tool was ever called outside them.",
      },
      observedApplication: {
        status: "unknown" as const,
        meaning: "Native observations report the executor's outcome and evidence locators; free text is not parsed into an application claim. Observing that a capability was actually applied requires a separate source (for example an independent trace).",
      },
      recipientResult: {
        status: ledger.position.verdict === "unknown" ? "unknown" as const : "recorded" as const,
        kind: "recorded_local_assessment" as const,
        independentlyVerified: false,
        verdict: ledger.position.verdict,
        ...(ledger.position.decisionId ? { decisionId: ledger.position.decisionId } : {}),
        summary: ledger.position.summary,
        basis,
        meaning: "Recorded local arc assessment and its cited observations. This is not independent verification of truth, not a global ISA confirmation, and not a quality rating derived from tool counts or green test totals.",
      },
      transfer: {
        status: "unknown" as const,
        lessonsSourcedFromArc: lessonsSourced,
        reason: "A lesson sourced from this arc, a plan reference or a connected tool does not prove transfer to another comparable case. Confirming transfer requires a later independent case from a separate source.",
      },
    };
  }

  function arcCase(arcId: string) {
    checkId("arc", arcId);
    let arc: Arc;
    let binding: ReturnType<typeof inquiry.visionBinding>;
    try { arc = inquiry.arc({ arcId }); binding = inquiry.visionBinding({ arcId }); }
    catch (error) {
      if (errorCode(error) === "ENOENT") return fail("UNKNOWN_ARC", "UNKNOWN_ARC:" + arcId);
      throw error;
    }
    const issues: Issue[] = [];
    const assessmentFiles = source.list(".arc-loop/arcs/" + arcId + "/assessments")
      .map(path => /\/assessments\/(decision-[0-9]{6})\/arcAssessment\.json$/u.exec(path)?.[1])
      .filter((value): value is string => value !== undefined).sort();
    const assessments: Record<string, unknown>[] = [];
    for (const decisionId of assessmentFiles) {
      const path = sourcePath(["arcs", arcId, "assessments", decisionId], "arcAssessment");
      try {
        const record = store.read(["arcs", arcId, "assessments", decisionId], "arcAssessment");
        assessments.push({ decisionId, verdict: record.verdict, summary: record.summary,
          evidenceLinks: record.evidence.length, source: path });
      } catch (error) { issues.push(issueOf(error, path)); }
    }
    let linkedCriteria: Record<string, unknown>;
    try {
      const state = reviews.reassessment(arcId);
      if (!state) linkedCriteria = { status: "not_recorded", reason: "The arc is not bound to a recorded ISA snapshot." };
      else {
        const items = state.items.map(item => ({
          visionCriterionId: item.visionCriterionId, status: item.status, confirmed: item.confirmed,
          hasConclusion: item.hasConclusion, unresolved: item.unresolved,
          links: item.links.map(link => ({ arcCriterionId: link.arcCriterionId, criterion: link.criterion,
            factReason: link.factReason })),
          currentRevision: item.currentRevision, originalRevision: item.originalRevision,
          probe: item.probe, threshold: item.threshold,
          originalConfirmation: item.originalConfirmation, confirmation: item.confirmation,
          facts: item.facts.map(fact => ({
            criterionId: fact.criterionId, loopId: fact.loopId, turnId: fact.turnId,
            runId: fact.runId, checkId: fact.checkId, resultSha256: fact.resultSha256,
            observation: fact.observation,
            source: [".arc-loop", "arcs", arcId, "loops", fact.loopId, "turns", fact.turnId,
              "runs", fact.runId, "observations.json"].join("/"),
          })),
          unseen: item.unseen, conclusion: item.conclusion,
          conclusionAbsentReason: item.conclusionAbsentReason,
          ...(item.previousReview ? { previousReview: item.previousReview } : {}),
        }));
        const idsWhere = (status: string) => items.filter(item => item.status === status)
          .map(item => item.visionCriterionId);
        linkedCriteria = {
          status: "recorded",
          assessment: state.assessment,
          counts: {
            links: state.linkCount, distinctCriteria: state.distinctCount,
            confirmed: idsWhere("confirmed"), open: idsWhere("open"),
            retained: idsWhere("retained"), authority: idsWhere("authority"),
            stale: idsWhere("stale"), pending: idsWhere("pending"),
            archived: idsWhere("archived"), revoked: idsWhere("revoked"),
          },
          reassessment: {
            pendingCriterionIds: state.pendingCriterionIds, openCriterionIds: state.openCriterionIds,
            authorityCriterionIds: state.authorityCriterionIds, staleCriterionIds: state.staleCriterionIds,
            archivedCriterionIds: state.archivedCriterionIds, allConcluded: state.allConcluded,
            nextActions: state.nextActions,
          },
          items,
          meaning: "Linked ISA criteria use the same review semantics as vision compare. A local arc verdict is separate from global confirmations; an open conclusion names the missing fact and continuation, not a confirmation.",
        };
      }
    } catch (error) {
      issues.push(issueOf(error));
      linkedCriteria = { status: "error", code: errorCode(error), message: errorMessage(error) };
    }
    let ledgerValue: ReturnType<typeof outcomes.ledger> | undefined;
    try { ledgerValue = outcomes.ledger(arcId); }
    catch { /* capabilityLayers reports the same read failure once */ }
    const layers = capabilityLayers(arcId, issues, ledgerValue);
    return {
      source: sourceInfo(),
      arc: {
        arcId: arc.arcId, idealState: arc.idealState,
        ...(arc.schemaVersion === 4 ? {
          criteria: arc.criteria,
          ...(binding ? {
            vision: { version: binding.version, sha256: binding.sha256, contributions: binding.contributions },
            visionOrigin: binding.origin,
            ...(binding.origin === "continuation" ? {
              visionContinuation: { reason: binding.reason ?? "", source: `.arc-loop/arcs/${arcId}/visionContinuation.json` },
            } : {}),
          } : {}),
        } : {}),
      },
      assessments,
      latestAssessment: assessments.at(-1) ?? null,
      linkedCriteria,
      ordering: ledgerValue ? publicationRows(ledgerValue.loops.flatMap(loop => loop.turns.flatMap(turn =>
        turn.runs.map(run => {
          const key = { arcId, loopId: loop.loopId, turnId: turn.turnId, runId: run.runId };
          return {
            address: run.address,
            assignment: sourcePath(runDir(key), "assignment"),
            observations: "observations" in run && run.observations !== null ? sourcePath(runDir(key), "observations") : null,
          };
        })))) : { status: "unavailable" as const, reason: "Run ledger could not be read." },
      capabilityLayers: layers,
      integrity: { status: issues.length ? "issues" as const : "ok" as const, issues },
      boundaries: [
        "Availability, chosen contract/invocation, observed application, recipient result and transfer are different facts; unknown layers are shown as unknown rather than filled from tool counts or green test totals.",
        "The previous reached/open assessment records remain preserved; the latest assessment does not erase earlier ones.",
        "The projection is read-only: it rewrites no records, invokes no tool or measurement and explains missing or unknown facts instead of turning them into confirmation.",
      ],
    };
  }

  return {
    vision: visionDelta,
    runs(input: { readonly arcs?: string } = {}) {
      const arcs = parseArcSelection(input.arcs);
      return runSample(arcs);
    },
    compare(input: { readonly before: string; readonly after: string }) {
      return compareSamples(input.before, input.after);
    },
    case: arcCase,
  };
}

export type History = ReturnType<typeof createHistory>;
