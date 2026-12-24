import { Array as Arr, Record as Rec } from "effect";
import type { Store } from "../artifact-store/index.ts";
import type { Inquiry } from "../inquiry/index.ts";
import {
  bytes, checkId, digest, validate,
  type ArcAssessment, type ArcCriteria, type ArcCriterion, type ArcEvidence, type Observation, type RunKey,
} from "../records/index.ts";

const directory = (arcId: string) => ["arcs", checkId("arc", arcId)];
const runIdentity = (key: RunKey) => [key.arcId, key.loopId, key.turnId, key.runId].join("/");
const assessments = (arcId: string) => [...directory(arcId), "assessments"];
const fail = (reason: string): never => { throw Error(reason); };
const unique = (ids: readonly string[], code: string) => {
  if (new Set(ids).size !== ids.length) fail(code);
};

type CriteriaOrigin =
  | { kind: "at-open" }
  | { kind: "separately-declared" }
  | { kind: "separately-bound-to-turn"; loopId: string; turnId: string; planSha256: string }
  | { kind: "not-recorded" };
type CriteriaBasis = { criteria: readonly ArcCriterion[]; criteriaOrigin: CriteriaOrigin };

type Position = {
  verdict: "unknown" | ArcAssessment["verdict"]; summary: string;
  evidence: readonly ArcEvidence[]; decisionId?: string;
};

type VerifiedEvidence = { readonly reference: ArcEvidence; readonly observation: Observation };
type Admission = (record: ArcAssessment, criteria: readonly ArcCriterion[], evidence: readonly VerifiedEvidence[]) => void;

// A negative control can support acceptance: give it an explicit expectation
// and observe it. Absent, blocked or failed checks alone are not positive support.
const admitNew: Admission = (record, criteria, evidence) => {
  const supported = new Set(evidence.filter(fact => fact.observation.outcome === "PASS")
    .map(fact => fact.reference.criterionId));
  if (record.verdict === "reached" && criteria.some(c => !supported.has(c.id)))
    fail("ARC_CRITERIA_NOT_EVIDENCED");
};

// An arc owns its promise and judgement. No run count, latest turn or passage
// of time can supply a missing judgement. Read only the cited facts.
export function createArcOutcomes(
  store: Store,
  inquiry: Pick<Inquiry, "arc" | "arcIds" | "plan" | "readReceipt">,
  admit: Admission = admitNew,
) {
  function resolve(record: ArcCriteria): readonly ArcCriterion[] {
    const source = record.criteria;
    if (source.kind === "declared") {
      unique(source.items.map(x => x.id), "DUPLICATE_ARC_CRITERION");
      return source.items;
    }
    const plan = inquiry.plan({ arcId: record.arcId, loopId: source.loopId, turnId: source.turnId });
    if (digest(plan) !== source.planSha256) fail("ARC_CRITERIA_PLAN_MISMATCH");
    unique(source.bindings.map(x => x.id), "DUPLICATE_ARC_CRITERION");
    unique(source.bindings.map(x => x.checkId), "DUPLICATE_CHECK_BINDING");
    return source.bindings.map(({ id, checkId }) => ({
      id, criterion: plan.checks.find(c => c.id === checkId)?.criterion ?? fail("UNKNOWN_CRITERION_CHECK"),
    }));
  }
  // New arcs seal their promise and criteria together. Separate historical criteria are
  // read only for v2 arcs; a missing record is a missing fact, never a derived criterion.
  // inquiry.arc is the authority on the integrity of the new sealed intent.
  function criteriaFor(arc: ReturnType<Inquiry["arc"]>): CriteriaBasis {
    if (arc.schemaVersion === 4) {
      return { criteria: arc.criteria, criteriaOrigin: { kind: "at-open" } };
    }
    const path = directory(arc.arcId);
    if (!store.optional(path, "arcCriteria")) {
      return { criteria: [], criteriaOrigin: { kind: "not-recorded" } };
    }
    const record = store.read(path, "arcCriteria");
    if (record.arcId !== arc.arcId) fail("ARC_CRITERIA_MISMATCH");
    const criteria = resolve(record);
    const source = record.criteria;
    const criteriaOrigin: CriteriaOrigin = source.kind === "declared"
      ? { kind: "separately-declared" }
      : { kind: "separately-bound-to-turn", loopId: source.loopId, turnId: source.turnId, planSha256: source.planSha256 };
    return { criteria, criteriaOrigin };
  }
  function verifyBasis(record: ArcAssessment, criteria: readonly ArcCriterion[]): readonly VerifiedEvidence[] {
    if (!criteria.length) fail("MISSING_ARC_CRITERIA");
    const declared = new Set(criteria.map(c => c.id));
    if (record.evidence.some(ref => !declared.has(ref.criterionId))) fail("UNKNOWN_ARC_CRITERION");
    // Read each distinct receipt exactly once for this decision (never cache across calls).
    const receipts = Rec.map(Arr.groupBy(record.evidence, runIdentity), refs => inquiry.readReceipt(refs[0]));
    return record.evidence.map(ref => {
      const { result, assignment, observations } = receipts[runIdentity(ref)] ?? fail("MISSING_EVIDENCE_RECEIPT");
      if (digest(result) !== ref.resultSha256) fail("ARC_EVIDENCE_RECEIPT_MISMATCH");
      if (!assignment.checks.some(c => c.id === ref.checkId)) fail("UNKNOWN_EVIDENCE_CHECK");
      const observed = observations.checks.find(c => c.id === ref.checkId);
      return { reference: ref, observation: observed ?? fail("MISSING_EVIDENCE_OBSERVATION") };
    });
  }
  function readAssessment(arcId: string, decisionId: string, criteria: readonly ArcCriterion[]) {
    const path = [...assessments(arcId), decisionId];
    store.restrict(path, ["arcAssessment.json"]);
    const record = store.read(path, "arcAssessment");
    if (record.arcId !== arcId || record.decisionId !== decisionId) fail("ARC_ASSESSMENT_MISMATCH");
    verifyBasis(record, criteria);
    return record;
  }
  function assess(input: unknown) {
    const record = validate("arcAssessment", input);
    const { criteria } = criteriaFor(inquiry.arc(record));
    const parent = assessments(record.arcId), path = [...parent, record.decisionId];
    // Historical reads and exact retries verify the sealed record and its cited facts;
    // today's acceptance policy governs new decisions only.
    if (store.optional(path, "arcAssessment")) {
      const existing = readAssessment(record.arcId, record.decisionId, criteria);
      if (bytes(existing) !== bytes(record)) fail("CONFLICT:arcAssessment");
      return existing;
    }
    const evidence = verifyBasis(record, criteria);
    admit(record, criteria, evidence);
    // Order belongs only to judgements of this arc. Retries cannot rewrite history.
    const previous = store.ids(parent, "decision");
    const next = "decision-" + String(Number(previous.at(-1)?.slice(9) ?? 0) + 1).padStart(6, "0");
    if (!previous.includes(record.decisionId) && record.decisionId !== next) fail("ARC_DECISION_OUT_OF_ORDER");
    store.reserve(path, "arcAssessment", ["arcAssessment.json"]);
    return store.put(path, "arcAssessment", record);
  }
  function positionFor(arcId: string, criteria: readonly ArcCriterion[]): Position {
    const parent = assessments(arcId), decisionId = store.ids(parent, "decision").at(-1);
    if (!decisionId) return {
      verdict: "unknown", summary: "Фактический результат арки пока не установлен.", evidence: [],
    };
    const record = readAssessment(arcId, decisionId, criteria);
    return { decisionId, verdict: record.verdict, summary: record.summary, evidence: record.evidence };
  }
  function overview(arcId?: string) {
    return { arcs: (arcId === undefined ? inquiry.arcIds() : [arcId]).map(id => {
      const arc = inquiry.arc({ arcId: id }), basis = criteriaFor(arc);
      return {
        arcId: id, idealState: arc.idealState, ...basis,
        ...(arc.schemaVersion === 4 && arc.vision ? { vision: arc.vision } : {}),
        position: positionFor(id, basis.criteria),
      };
    }) };
  }
  return { assess, overview };
}
