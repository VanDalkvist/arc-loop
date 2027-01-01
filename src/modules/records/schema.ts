import { Measurement } from "../evidence-delivery/schema.ts";
import { Schema as S } from "effect";

// Effect owns both the record types and the JSON wire contract. Schema patterns
// use the Unicode flag so the native exporter includes the same constraint.
const named = <T extends S.Top>(name: string, schema: T) =>
  schema.annotate({ identifier: name });
const text = named("text", S.String.check(S.isPattern(/\S/u)));
const fixed = (pattern: RegExp, length: number) =>
  S.String.check(S.isPattern(pattern), S.isBetweenLength(length, length));
const arcId = named("arcId", fixed(/^arc-[0-9]{6}$/u, 10));
const loopId = named("loopId", fixed(/^loop-[0-9]{6}$/u, 11));
const turnId = named("turnId", fixed(/^turn-[0-9]{6}$/u, 11));
const runId = named("runId", fixed(/^run-[0-9]{6}$/u, 10));
const lessonId = named("lessonId", fixed(/^lesson-[0-9]{6}$/u, 13));
const decisionId = named("decisionId", fixed(/^decision-[0-9]{6}$/u, 15));
const reviewId = named("reviewId", fixed(/^review-[0-9]{6}$/u, 13));
const checkId = named("checkId", fixed(/^check-[0-9]{4}$/u, 10));
const digest = named("digest", fixed(/^[a-f0-9]{64}$/u, 64));
export const visionId = named("visionId", fixed(/^vision-[0-9]{6}$/u, 13));
const iscId = named("iscId", S.String.check(S.isPattern(/^ISC-[1-9][0-9]*$/u)));
// The old wire format did not impose the safe-integer limit. A finite number
// divisible by one preserves that JSON-integer domain without narrowing it.
const count = S.Number.check(S.isFinite(), S.isMultipleOf(1), S.isGreaterThanOrEqualTo(0));
const many = <T extends S.Top>(item: T) => S.Array(item).check(S.isMinLength(1));
const uniqueMany = <T extends S.Top>(item: T) => many(item).check(S.isUnique());

const arcKey = { arcId };
const loopKey = { ...arcKey, loopId };
const turnKey = { ...loopKey, turnId };
const runKey = { ...turnKey, runId };
const schema2 = { schemaVersion: S.Literal(2) };
const schema3 = { schemaVersion: S.Literal(3) };

const verificationSource = named("visionVerificationSource", S.Struct({
  kind: S.Literal("criterionReview"), reviewId, arcId, decisionId,
}));
// Present only when the executor explicitly chose a declared measurement.
// A legacy/manual criterion does not infer a provider selection.
const measurementSelection = named("measurementSelection", S.Struct({
  tool: S.Struct({ id: text, package: text }), contract: text, fingerprint: digest,
}));
// Application moments are optional markers for when a lesson may change a choice.
// They are not workflow states: old lessons without markers stay visible and the
// agent still judges applicability from the heading and conditions.
export const lessonMoments = ["planning", "tool-choice", "deviation", "handover", "assessment"] as const;
const lessonMoment = named("lessonMoment", S.Literals(lessonMoments));
const check = S.Struct({ id: checkId, criterion: text, measurementContract: S.optionalKey(measurementSelection) });
const checks = named("checks", many(check));
const proposalFields = {
  ...schema2, ...turnKey, goal: text, observation: text, hypothesis: text,
  alternative: text, intervention: text, falsifier: text, checks,
  lessonRefs: S.optionalKey(uniqueMany(lessonId).annotate({
    description: "Project lessons consulted for this turn. Referencing does not move a lesson or require following it.",
  })),
};
const instrument = S.Struct({
  sourceSha256: digest,
  gitRevision: S.optionalKey(S.String.check(S.isPattern(/^[0-9a-f]{40}$/u))),
});
const observationId = S.String.check(S.isPattern(/^check-[0-9]{4}$/u));
const observedFields = {
  outcome: S.Literals(["PASS", "FAIL", "INCONCLUSIVE"]),
  evidence: text, observed: text,
};
const notObservedFields = {
  outcome: S.Literals(["BLOCKED", "NOT_RUN"]), reason: text,
};
const observed = S.Struct({
  id: observationId, ...observedFields, measurement: S.optionalKey(Measurement),
});
const notObserved = S.Struct({ id: observationId, ...notObservedFields });
const observation = S.Union([observed, notObserved], { mode: "oneOf" });
const lessonSource = named("lessonSource", S.Union([
  S.Struct({ kind: S.Literal("run"), ...runKey, resultSha256: digest }),
  S.Struct({ kind: S.Literal("reference"), ref: S.String.check(
    S.isPattern(/^[A-Za-z][A-Za-z0-9+.-]*:\S+$/u),
  ).annotate({ description: "Durable authorized source locator (for example a Git permalink pinned to a commit). Stored verbatim; never fetched or certified by Arc Loop." }) }),
], { mode: "oneOf" }));
const arcCriterion = named("arcCriterion", S.Struct({ id: iscId, criterion: text }));
// The opening operation and the sealed record share one public list contract.
const arcCriteriaItems = named("arcCriteriaItems", uniqueMany(arcCriterion));
const historicalDirection = named("historicalArcDirection", S.Struct({ ...schema2, ...arcKey, idealState: text }));
// A contribution names an intended relationship, not a parent-level assessment.
const arcVisionBinding = named("arcVisionBinding", S.Struct({
  version: visionId, sha256: digest,
  contributions: uniqueMany(S.Struct({ arcCriterionId: iscId, visionCriterionId: iscId })),
}));
// Historical schema-4 arcs were authored before an ISA binding was required.
// They stay readable; only completeIntent is authored by opening an arc.
const historicalUnboundIntent = named("historicalUnboundArcIntent", S.Struct({
  schemaVersion: S.Literal(4), ...arcKey, idealState: text, criteria: arcCriteriaItems,
}));
const completeIntent = named("completeArcIntent", S.Struct({
  schemaVersion: S.Literal(4), ...arcKey, idealState: text, criteria: arcCriteriaItems,
  vision: arcVisionBinding,
}));
// An explicit, append-only continuation binds an already-open arc to the
// current ISA without rewriting its original arc.json or loop digests.
const visionContinuation = named("visionContinuation", S.Struct({
  schemaVersion: S.Literal(1), arcId, arcSha256: digest, reason: text, vision: arcVisionBinding,
}));
const criteriaSource = named("criteriaSource", S.Union([
  S.Struct({ kind: S.Literal("declared"), items: arcCriteriaItems }),
  S.Struct({
    kind: S.Literal("turn"), loopId, turnId, planSha256: digest,
    bindings: uniqueMany(S.Struct({ id: iscId, checkId })),
  }),
], { mode: "oneOf" }));
const arcEvidence = named("arcEvidence", S.Struct({
  criterionId: iscId, ...runKey, checkId, resultSha256: digest,
}));

const visionCriterion = S.Struct({
  id: iscId, criterion: text,
  probe: S.Struct({ type: text, check: text, threshold: text, tool: text }),
  verification: S.optionalKey(text),
  verificationSource: S.optionalKey(verificationSource),
  archive: S.optionalKey(S.Struct({ reason: text })),
});
const vision = named("vision", S.Struct({
  schemaVersion: S.Literal(1), version: visionId,
  previous: S.optionalKey(S.Struct({ version: visionId, sha256: digest })),
  name: text, phase: text,
  idealState: S.Struct({ l3: text, l2: text, l1: text }),
  jobs: text, problem: text, vision: text, outOfScope: text, language: text,
  principles: text, constraints: text,
  criteria: many(visionCriterion),
  fog: S.Array(text),
  milestone: S.Struct({ name: text, criteria: uniqueMany(iscId), context: text }),
  testStrategyContext: text, decisions: S.Array(text),
  verificationContext: text, references: text,
}));

export const idSchemas = {
  arc: arcId, loop: loopId, turn: turnId, run: runId, lesson: lessonId, decision: decisionId, review: reviewId, vision: visionId,
};
const criterionReviewFact = named("criterionReviewFact", S.Struct({
  criterionId: iscId, loopId, turnId, runId, checkId,
  resultSha256: digest, observation,
}));
const criterionReviewFields = {
  schemaVersion: S.Literal(1), reviewId, sequence: count, arcId, decisionId,
  visionCriterionId: iscId,
  visionBase: S.Struct({ version: visionId, sha256: digest }),
  conditionSha256: digest, factsSha256: digest,
  facts: S.Array(criterionReviewFact), seenResults: S.Array(digest),
  reason: text,
};
export const recordSchemas = {
  vision,
  // Historical records remain readable. Only completeIntent is authored by open.
  arc: named("arc", S.Union([historicalDirection, historicalUnboundIntent, completeIntent], { mode: "oneOf" })),
  visionContinuation,
  loop: named("loop", S.Struct({ ...schema2, ...loopKey, arcSha256: digest, question: text })),
  proposal: named("proposal", S.Struct(proposalFields)),
  plan: named("plan", S.Struct({ ...proposalFields, loopSha256: digest })),
  assignment: named("assignment", S.Struct({
    ...schema2, ...runKey, target: text, revision: text, planSha256: digest, checks,
    instrument: S.optionalKey(instrument),
    sample: S.optionalKey(text), localCheck: S.optionalKey(checkId),
  })),
  dispatch: named("dispatch", S.Struct({ ...schema2, assignmentSha256:digest, attempt:text })),
  response: named("response", S.Struct({ ...schema2, measurement:Measurement,
  })),
  observations: named("observations", S.Struct({
    ...schema2, ...runKey, assignmentSha256: digest, checks: many(observation),
  })),
  result: named("result", S.Struct({
    ...schema2, ...runKey, assignmentSha256: digest, observationsSha256: digest,
    status: S.Literals(["FAILED", "INCOMPLETE", "SATISFIED"]),
    counts: S.Struct({ PASS: count, FAIL: count, INCONCLUSIVE: count, BLOCKED: count, NOT_RUN: count }),
    failedIds: S.Array(S.String.check(S.isPattern(/^check-[0-9]{4}$/u))).check(S.isUnique()),
    unresolvedIds: S.Array(S.String.check(S.isPattern(/^check-[0-9]{4}$/u))).check(S.isUnique()),
  })),
  decision: named("decision", S.Struct({
    ...schema2, ...runKey, resultSha256: digest, decisionId, decision: text, reason: text,
  })),
  lesson: named("lesson", S.Struct({
    ...schema3, lessonId, statement: text, appliesWhen: text, reconsiderWhen: text, source: lessonSource,
    title: S.optionalKey(text.annotate({
      description: "Short heading about the decision this lesson changes. Optional; older lessons use their statement as the heading.",
    })),
    moments: S.optionalKey(uniqueMany(lessonMoment).annotate({
      description: "Application moments where this lesson may change a choice. Optional; explicit moment filtering keeps older lessons without moments visible.",
    })),
  })),
  archive: named("archive", S.Struct({ ...schema3, lessonId, lessonSha256: digest, reason: text })),
  arcCriteria: named("arcCriteria", S.Struct({ ...schema3, arcId, criteria: criteriaSource })),
  arcAssessment: named("arcAssessment", S.Union([
    S.Struct({
      ...schema3, arcId, decisionId, verdict: S.Literals(["open", "not_reached", "reached"]),
      summary: text, evidence: uniqueMany(arcEvidence),
    }),
    S.Struct({
      ...schema3, arcId, decisionId, verdict: S.Literal("open"),
      summary: text, evidence: S.Array(arcEvidence).check(S.isUnique()),
      ownerDecision: S.Struct({ question: text, reason: text }),
    }),
  ], { mode: "oneOf" })),
  criterionReview: named("criterionReview", S.Union([
    S.Struct({ ...criterionReviewFields, outcome: S.Literal("confirm"), verification: text }),
    S.Struct({ ...criterionReviewFields, outcome: S.Literal("revoke") }),
    S.Struct({ ...criterionReviewFields, outcome: S.Literal("retain"), previousVerification: text }),
    S.Struct({ ...criterionReviewFields, outcome: S.Literal("open"), missing: text, continuation: text }),
    S.Struct({ ...criterionReviewFields, outcome: S.Literal("authority"), question: text }),
  ], { mode: "oneOf" })),
};
export type Records = { [K in keyof typeof recordSchemas]: typeof recordSchemas[K]["Type"] };
export type Artifact = Exclude<keyof Records, "proposal">;
export type IdKind = keyof typeof idSchemas;
export type ArcKey = S.Struct.Type<typeof arcKey>;
export type LoopKey = S.Struct.Type<typeof loopKey>;
export type TurnKey = S.Struct.Type<typeof turnKey>;
export type RunKey = S.Struct.Type<typeof runKey>;
export type Arc = Records["arc"];
export type ArcVisionBinding = typeof arcVisionBinding.Type;
export type VisionContinuation = Records["visionContinuation"];
export type Loop = Records["loop"];
export type Check = typeof check.Type;
export type MeasurementSelection = typeof measurementSelection.Type;
export type Proposal = Records["proposal"];
export type Plan = Records["plan"];
export type Instrument = typeof instrument.Type;
export type Assignment = Records["assignment"];
export type Observation = typeof observation.Type;
export type Observations = Records["observations"];
export type Result = Records["result"];
export type LessonSource = typeof lessonSource.Type;
export type LessonMoment = (typeof lessonMoments)[number];
export type Lesson = Records["lesson"];
export type Archive = Records["archive"];
export type Decision = Records["decision"];
export type ArcCriterion = typeof arcCriterion.Type;
export type ArcCriteria = Records["arcCriteria"];
export type ArcEvidence = typeof arcEvidence.Type;
export type ArcAssessment = Records["arcAssessment"];
export type CriterionReview = Records["criterionReview"];

export const recordEnvelope = S.Union(Object.values(recordSchemas), { mode: "oneOf" });

export function portableRecordSchema() {
  const doc = S.toJsonSchemaDocument(recordEnvelope, { onExcessProperty: "error" });
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema" as const,
    $id: "urn:arc-loop:records:4",
    title: "Arc Loop inquiry records, project memory, arc intent and explicit outcome decisions",
    $comment: "Generated from the Effect Schema in schema.ts. At the public root, exactly one current record shape must match. A command selects its specific definition before verifying provenance and cross-record facts.",
    // The Effect exporter simplifies provably disjoint oneOf to anyOf; preserve
    // the public root's explicit exactly-one contract. All members still derive
    // from the native union, not a second list of record kinds.
    oneOf: doc.schema.oneOf ?? doc.schema.anyOf, $defs: doc.definitions,
  };
}
