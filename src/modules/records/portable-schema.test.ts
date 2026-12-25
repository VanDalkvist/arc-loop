import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JsonSchema, Schema, SchemaRepresentation } from "effect";
import { recordSchema, validate, parse, bytes } from "./index.ts";
import { portableRecordSchema, recordEnvelope, recordSchemas, type Records } from "./schema.ts";

const strict = { onExcessProperty: "error" } as const;
const read = () => JSON.parse(readFileSync(new URL("./records.schema.json", import.meta.url), "utf8"));
const fixtures = () => {
  const arc = { schemaVersion: 2, arcId: "arc-000001", idealState: "Recipient opens the report." };
  const arcKey = { arcId: arc.arcId }, loopKey = { ...arcKey, loopId: "loop-000001" },
    turnKey = { ...loopKey, turnId: "turn-000001" }, runKey = { ...turnKey, runId: "run-000001" };
  const sha = "a".repeat(64), checks = [{ id: "check-0001", criterion: "See a report." }];
  const proposal = { schemaVersion: 2, ...turnKey, goal: "The report", observation: "Sent", hypothesis: "Available",
    alternative: "Absent", intervention: "Read", falsifier: "Missing", checks, lessonRefs: ["lesson-000003"] };
  const lesson = { schemaVersion: 3, lessonId: "lesson-000003", statement: "Compared with external output.",
    appliesWhen: "Using the same interface.", reconsiderWhen: "The interface changes.", source: { kind: "reference", ref: "fixture:public/1" } };
  const result = { schemaVersion: 2, ...runKey, assignmentSha256: sha, observationsSha256: sha,
    status: "INCOMPLETE", counts: { PASS: 9007199254740992, FAIL: 0, INCONCLUSIVE: 0, BLOCKED: 0, NOT_RUN: 1 },
    failedIds: [], unresolvedIds: ["check-0001"] };
  const criterion = { id: "ISC-1", criterion: "The recipient reads the result." };
  const criteria = { schemaVersion: 3, ...arcKey, criteria: { kind: "declared", items: [criterion] } };
  const link = { criterionId: "ISC-1", ...runKey, checkId: "check-0001", resultSha256: sha };
  return {
    vision: {
      schemaVersion: 1, version: "vision-000001", phase: "marking", name: "Fixture",
      idealState: { l3: "Goal", l2: "Summary", l1: "Detail" }, jobs: "Owner",
      problem: "Problem", vision: "Outcome", outOfScope: "Other", language: "Words",
      principles: "Principle", constraints: "Boundary",
      criteria: [{ ...criterion, probe: {type:"manual",check:"Read",threshold:"Seen",tool:"Receipt"} }],
      fog: [], milestone:{name:"First",criteria:["ISC-1"],context:"One"},
      testStrategyContext:"Context",decisions:[],verificationContext:"None",references:"Source",
    },
    arc, loop: { schemaVersion: 2, ...loopKey, arcSha256: sha, question: "Was the report read?" }, proposal,
    plan: { ...proposal, loopSha256: sha },
    assignment: { schemaVersion: 2, ...runKey, target: "fixture", revision: "x", planSha256: sha, checks },
    dispatch: {schemaVersion:2, assignmentSha256:sha, attempt:'example'},
    response: {schemaVersion:2,measurement:{assignmentSha256:sha,checkId:'check-0001',target:'fixture',revision:sha,
      mapping:'fixture',tool:{id:'probe',package:'pkg',version:'1',revision:sha,role:'sensor',execution:'computational'},before:sha,after:sha,response:null}},
    observations: { schemaVersion: 2, ...runKey, assignmentSha256: sha,
      checks: [{ id: "check-0001", outcome: "NOT_RUN", reason: "Awaiting receipt" }] },
    result, decision: { schemaVersion: 2, ...runKey, decisionId: "decision-000001", resultSha256: sha,
      decision: "Wait", reason: "A check is missing." }, lesson,
    archive: { schemaVersion: 3, lessonId: lesson.lessonId, lessonSha256: sha, reason: "Interface retired." },
    arcCriteria: criteria, arcAssessment: { schemaVersion: 3, ...arcKey, decisionId: "decision-000001",
      verdict: "open", summary: "Only a request was observed.", evidence: [link] },
    criterionReview: { schemaVersion: 1, reviewId: "review-000001", sequence: 1, ...arcKey,
      decisionId: "decision-000001", visionCriterionId: "ISC-1",
      visionBase: { version: "vision-000001", sha256: sha },
      conditionSha256: sha, factsSha256: sha, seenResults: [sha],
      facts: [{ criterionId: "ISC-1", loopId: runKey.loopId, turnId: runKey.turnId, runId: runKey.runId, checkId: "check-0001", resultSha256: sha,
        observation: { id: "check-0001", outcome: "NOT_RUN", reason: "Awaiting receipt" } }],
      outcome: "confirm", verification: "Receipt read", reason: "The cited observation supports it." },
  };
};
const importPortable = (document: JsonSchema.JsonSchema) =>
  Schema.decodeUnknownResult(SchemaRepresentation.fromJsonSchemaDocument(
    JsonSchema.fromSchemaDraft2020_12(document), { patterns: "apply" },
  ) as Schema.Decoder<unknown>, strict);
const native = Schema.decodeUnknownResult(recordEnvelope, strict);

test("the distributed Draft document is derived from the canonical Effect schema, including an exact root union", () => {
  const generated = portableRecordSchema(), committed = read();
  assert.deepEqual(committed, generated, "regenerate records.schema.json from the Effect schema");
  assert.ok(Array.isArray(committed.oneOf));
  assert.deepEqual(committed.oneOf.map((x: { $ref: string }) => x.$ref),
    Object.keys(recordSchemas).map(kind => "#/$defs/" + kind));
  // A separate portable consumer imports the distributed document, not the in-memory author. Both
  // whole-envelope and independently selected record definitions must agree with the author.
  const portable = importPortable(committed);
  const input = fixtures();
  for (const kind of Object.keys(input) as (keyof Records)[]) {
    const record = input[kind];
    const parsed = validate(kind, record);
    assert.equal(bytes(parsed), bytes(record), kind);
    assert.equal(native(record)._tag, "Success", kind);
    assert.equal(portable(record)._tag, "Success", kind);
    assert.equal(importPortable(recordSchema(kind))(record)._tag, "Success", kind);
    const extra = { ...record, unexpected: true };
    assert.throws(() => validate(kind, extra), /INVALID_/);
    assert.equal(native(extra)._tag, "Failure", kind);
    assert.equal(portable(extra)._tag, "Failure", kind);
    assert.equal(importPortable(recordSchema(kind))(extra)._tag, "Failure", kind);
  }
  // Alternate legal branches: an actual observation, a run lesson, and turn-bound criteria.
  const { verification: _confirmVerification, ...reviewBase } = input.criterionReview;
  const alternatives = [
    { ...input.arcAssessment, evidence: [], ownerDecision: {question:"May we proceed?",reason:"Authority required"} },
    { ...input.arcAssessment, ownerDecision: {question:"May we proceed?",reason:"Authority required"} },
    { ...input.arc, schemaVersion: 4, criteria: input.arcCriteria.criteria.items },
    { ...input.arc, schemaVersion: 4, criteria: input.arcCriteria.criteria.items, vision: {
      version: "vision-000001", sha256: "a".repeat(64), contributions: [{ arcCriterionId: "ISC-1", visionCriterionId: "ISC-12" }],
    } },
    { ...input.observations, checks: [{ id: "check-0001", outcome: "PASS", observed: "Seen", evidence: "fixture:receipt" }] },
    { ...input.lesson, source: { kind: "run", arcId: input.arc.arcId, loopId: input.loop.loopId,
      turnId: input.plan.turnId, runId: input.result.runId, resultSha256: "a".repeat(64) } },
    { ...input.arcCriteria, criteria: { kind: "turn", loopId: input.loop.loopId,
      turnId: input.plan.turnId, planSha256: "a".repeat(64), bindings: [{ id: "ISC-1", checkId: "check-0001" }] } },
    { ...reviewBase, outcome: "revoke" },
    { ...reviewBase, outcome: "retain", previousVerification: "Earlier receipt" },
    { ...reviewBase, outcome: "open", missing: "No recipient view.", continuation: "Open the report as recipient." },
    { ...reviewBase, outcome: "authority", question: "Who may admit this evidence?" },
  ];
  for (const record of alternatives) {
    assert.equal(native(record)._tag, "Success");
    assert.equal(portable(record)._tag, "Success");
  }
  const { oneOf: _removed, ...broken } = committed;
  assert.equal(importPortable(broken)({})._tag, "Success",
    "the separate consumer would accept an unrecognized envelope without the public union");
});

test("strict records reject malformed branches, bad patterns, duplicate array items and invalid numbers", () => {
  const x = fixtures(), portable = importPortable(read());
  const invalid = [
    { ...x.arc, idealState: " " }, { ...x.arc, arcId: "arc-00001" }, { ...x.arc, schemaVersion: 1 }, {}, "text",
    { ...x.arc, schemaVersion: 4 }, { ...x.arc, schemaVersion: 4, criteria: [] },
    { ...x.arc, schemaVersion: 4, criteria: [{ id: "ISC-0", criterion: "Invalid id" }] },
    { ...x.arc, criteria: x.arcCriteria.criteria.items },
    { ...x.arc, schemaVersion: 4, criteria: x.arcCriteria.criteria.items, vision: {
      version: "vision-1", sha256: "a".repeat(64), contributions: [{ arcCriterionId: "ISC-1", visionCriterionId: "ISC-12" }],
    } },
    { ...x.arc, schemaVersion: 4, criteria: x.arcCriteria.criteria.items, vision: {
      version: "vision-000001", sha256: "a".repeat(64), contributions: [],
    } },
    { ...x.arc, schemaVersion: 4, criteria: x.arcCriteria.criteria.items, vision: {
      version: "vision-000001", sha256: "a".repeat(64), contributions: [
        { arcCriterionId: "ISC-1", visionCriterionId: "ISC-12" },
        { visionCriterionId: "ISC-12", arcCriterionId: "ISC-1" },
      ],
    } },
    { ...x.arc, schemaVersion: 4, criteria: x.arcCriteria.criteria.items, vision: {
      version: "vision-000001", sha256: "a".repeat(64), contributions: [{ arcCriterionId: "ISC-1", visionCriterionId: "ISC-12" }], verdict:"reached",
    } },
    { ...x.lesson, source: { kind: "reference", ref: "not a locator" } },
    { ...x.lesson, source: { kind: "reference", ref: "git:source", runId: "run-000001" } },
    { ...x.archive, reason: " " }, { ...x.lesson, arcId: x.arc.arcId, kind: "LESSON" },
    { ...x.proposal, lessonRefs: [] }, { ...x.proposal, lessonRefs: ["lesson-000003", "lesson-000003"] },
    { ...x.assignment, instrument: { sourceSha256: "0".repeat(63), gitRevision: "x" } },
    { ...x.observations, checks: [{ id: "check-0001", outcome: "PASS", reason: "wrong branch" }] },
    { ...x.observations, checks: [{ id: "check-0001", outcome: "NOT_RUN", reason: " ", observed: "seen" }] },
    { ...x.result, counts: { ...x.result.counts, PASS: 0.5 } },
    { ...x.result, counts: { ...x.result.counts, PASS: -1 } },
    { ...x.result, counts: { ...x.result.counts, PASS: Infinity } },
    { ...x.result, counts: { ...x.result.counts, PASS: "1" } },
    { ...x.result, unresolvedIds: ["check-0001", "check-0001"] },
    { ...x.arcAssessment, verdict: "SATISFIED" }, { ...x.arcAssessment, evidence: [] },
    { ...x.arcAssessment, verdict: "reached", ownerDecision: {question:"May we proceed?",reason:"Authority required"} },
    { ...x.arcAssessment, verdict: "not_reached", ownerDecision: {question:"May we proceed?",reason:"Authority required"} },
    { ...x.arcAssessment, evidence: [], ownerDecision: {question:" ",reason:"Authority required"} },
    { ...x.arcAssessment, evidence: [x.arcAssessment.evidence[0], { ...x.arcAssessment.evidence[0] }] },
    { ...x.arcCriteria, criteria: { kind: "latest-turn" } },
    { ...x.arcCriteria, criteria: { kind: "declared", items: [
      x.arcCriteria.criteria.items[0], { criterion: "The recipient reads the result.", id: "ISC-1" },
    ] } },
    { ...x.criterionReview, reviewId: "review-1" },
    { ...x.criterionReview, outcome: "retain", verification: "Conflicting branch" },
    { ...x.criterionReview, outcome: "open", missing: "Gap only" },
    { ...x.criterionReview, sequence: 0.5 },
    { ...x.criterionReview, factsSha256: "not a digest" },
  ];
  for (const record of invalid) {
    assert.equal(native(record)._tag, "Failure", JSON.stringify(record));
    assert.equal(portable(record)._tag, "Failure", JSON.stringify(record));
  }
  assert.throws(() => parse(Buffer.from('{"n":1,"n":2}')), /DUPLICATE_KEY/);
});
