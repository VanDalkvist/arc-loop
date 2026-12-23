import type { Store } from "../artifact-store/index.ts";
import type { Inquiry } from "../inquiry/index.ts";
import {
  bytes, checkId, digest, validate,
  type ArcAssessment, type ArcCriteria, type ArcCriterion, type ArcEvidence, type Observation,
} from "../records/index.ts";

const directory = (arcId: string) => ["arcs", checkId("arc", arcId)];
const assessments = (arcId: string) => [...directory(arcId), "assessments"];
const fail = (reason: string): never => { throw Error(reason); };
const unique = (ids: readonly string[], code: string) => {
  if (new Set(ids).size !== ids.length) fail(code);
};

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
  inquiry: Pick<Inquiry, "arc" | "plan" | "readReceipt" | "assignment">,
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
  function setCriteria(input: unknown) {
    const record = validate("arcCriteria", input);
    inquiry.arc(record);
    resolve(record);
    return store.put(directory(record.arcId), "arcCriteria", record);
  }
  function criteriaFor(arcId: string): readonly ArcCriterion[] {
    const path = directory(arcId);
    if (!store.optional(path, "arcCriteria")) return [];
    const record = store.read(path, "arcCriteria");
    if (record.arcId !== arcId) fail("ARC_CRITERIA_MISMATCH");
    return resolve(record);
  }
  function verifyBasis(record: ArcAssessment, criteria: readonly ArcCriterion[]): readonly VerifiedEvidence[] {
    if (!criteria.length) fail("MISSING_ARC_CRITERIA");
    const declared = new Set(criteria.map(c => c.id));
    return record.evidence.map(ref => {
      if (!declared.has(ref.criterionId)) fail("UNKNOWN_ARC_CRITERION");
      const { result } = inquiry.readReceipt(ref);
      if (digest(result) !== ref.resultSha256) fail("ARC_EVIDENCE_RECEIPT_MISMATCH");
      const a = inquiry.assignment(ref);
      if (!a.checks.some(c => c.id === ref.checkId)) fail("UNKNOWN_EVIDENCE_CHECK");
      const observed = store.read([
        ...directory(ref.arcId), "loops", ref.loopId, "turns", ref.turnId, "runs", ref.runId,
      ], "observations").checks.find(c => c.id === ref.checkId);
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
    inquiry.arc(record);
    const criteria = criteriaFor(record.arcId);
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
    return { arcs: (arcId === undefined ? store.ids(["arcs"], "arc") : [arcId]).map(id => {
      const arc = inquiry.arc({ arcId: id }), criteria = criteriaFor(id);
      return { arcId: id, idealState: arc.idealState, criteria, position: positionFor(id, criteria) };
    }) };
  }
  return { setCriteria, assess, overview };
}
