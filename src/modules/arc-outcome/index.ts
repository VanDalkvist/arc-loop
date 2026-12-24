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
  evidence: readonly ArcEvidence[]; decisionId?: string; ownerDecision?: Extract<ArcAssessment, {ownerDecision: unknown}>["ownerDecision"];
};

type VerifiedEvidence = { readonly reference: ArcEvidence; readonly observation: Observation; readonly state: "VERIFIED" | "HISTORICAL" };
type Receipts = Readonly<Record<string,ReturnType<Inquiry["readReceipt"]>>>;
type Admission = (record: ArcAssessment, criteria: readonly ArcCriterion[], evidence: readonly VerifiedEvidence[], receipts:Receipts) => void;

// A negative control can support acceptance: give it an explicit expectation
// and observe it. Absent, blocked or failed checks alone are not positive support.
const admitNew: Admission = (record, criteria, evidence, receipts) => {
  if (record.verdict !== "reached") return;
  const supported = new Set(evidence.filter(fact => fact.observation.outcome === "PASS")
    .map(fact => fact.reference.criterionId));
  if (criteria.some(c => !supported.has(c.id))) fail("ARC_CRITERIA_NOT_EVIDENCED");
  // The evaluator selects the supporting plans, not a subset of a frozen prediction.
  // Combine explicit citations only for the same plan, subject and revision. Other
  // work (including negative context) has no bearing on this structural check.
  const remaining = new Map<string, Set<string>>();
  for (const {reference,observation} of evidence) {
    if (observation.outcome !== "PASS") continue;
    const {assignment} = receipts[runIdentity(reference)];
    const key = bytes([assignment.planSha256,assignment.target,assignment.revision]);
    const missing = remaining.get(key) ?? new Set(assignment.checks.map(check=>check.id));
    missing.delete(reference.checkId);
    remaining.set(key,missing);
  }
  for (const missing of remaining.values()) {
    if (missing.size) fail("ARC_PLAN_NOT_EVIDENCED: missing positive citations for " + [...missing].join(", "));
  }
};

// An arc owns its promise and judgement. No run count, latest turn or passage
// of time can supply a missing judgement. Read only the cited facts.
export function createArcOutcomes(
  store: Store,
  inquiry: Pick<Inquiry, "arc" | "arcIds" | "plan" | "readReceipt" | "questions" | "trace" | "ledger">,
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
  function verifyBasis(record: ArcAssessment, criteria: readonly ArcCriterion[]) {
    if (!criteria.length) fail("MISSING_ARC_CRITERIA");
    const declared = new Set(criteria.map(c => c.id));
    if (record.evidence.some(ref => !declared.has(ref.criterionId))) fail("UNKNOWN_ARC_CRITERION");
    // Read each distinct receipt exactly once for this decision (never cache across calls).
    const receipts = Rec.map(Arr.groupBy(record.evidence, runIdentity), refs => inquiry.readReceipt(refs[0]));
    const facts = record.evidence.map(ref => {
      const { result, assignment, observations, state } = receipts[runIdentity(ref)] ?? fail("MISSING_EVIDENCE_RECEIPT");
      if (digest(result) !== ref.resultSha256) fail("ARC_EVIDENCE_RECEIPT_MISMATCH");
      if (!assignment.checks.some(c => c.id === ref.checkId)) fail("UNKNOWN_EVIDENCE_CHECK");
      const observed = observations.checks.find(c => c.id === ref.checkId);
      return { reference: ref, observation: observed ?? fail("MISSING_EVIDENCE_OBSERVATION"), state };
    });
    return {facts,receipts};
  }
  function readAssessment(arcId: string, decisionId: string, criteria: readonly ArcCriterion[]) {
    const path = [...assessments(arcId), decisionId];
    store.restrict(path, ["arcAssessment.json"]);
    const record = store.read(path, "arcAssessment");
    if (record.arcId !== arcId || record.decisionId !== decisionId) fail("ARC_ASSESSMENT_MISMATCH");
    const {facts} = verifyBasis(record, criteria);
    return { record, facts };
  }
  function assess(input: unknown) {
    const record = validate("arcAssessment", input);
    const { criteria } = criteriaFor(inquiry.arc(record));
    const parent = assessments(record.arcId), path = [...parent, record.decisionId];
    // Historical reads and exact retries verify the sealed record and its cited facts;
    // today's acceptance policy governs new decisions only.
    if (store.optional(path, "arcAssessment")) {
      const { record: existing } = readAssessment(record.arcId, record.decisionId, criteria);
      if (bytes(existing) !== bytes(record)) fail("CONFLICT:arcAssessment");
      return existing;
    }
    const {facts,receipts} = verifyBasis(record, criteria);
    admit(record, criteria, facts, receipts);
    // Order belongs only to judgements of this arc. Retries cannot rewrite history.
    const previous = store.publishedIds(parent, "decision", "arcAssessment");
    const next = "decision-" + String(Number(previous.at(-1)?.slice(9) ?? 0) + 1).padStart(6, "0");
    if (!previous.includes(record.decisionId) && record.decisionId !== next) fail("ARC_DECISION_OUT_OF_ORDER");
    store.reserve(path, "arcAssessment", ["arcAssessment.json"]);
    return store.put(path, "arcAssessment", record);
  }
  function positionFor(arcId: string, criteria: readonly ArcCriterion[]): { position: Position; facts: readonly VerifiedEvidence[] } {
    const parent = assessments(arcId), decisionId = store.publishedIds(parent, "decision", "arcAssessment").at(-1);
    if (!decisionId) return { position: {
      verdict: "unknown", summary: "Фактический результат арки пока не установлен.", evidence: [],
    }, facts: [] };
    const { record, facts } = readAssessment(arcId, decisionId, criteria);
    return { position: { decisionId, verdict: record.verdict, summary: record.summary,
      evidence: record.evidence, ...("ownerDecision" in record ? { ownerDecision: record.ownerDecision } : {}) }, facts };
  }
  function overview(arcId?: string, query?: string) {
    if (arcId !== undefined && query !== undefined) fail("AMBIGUOUS_WORK_SELECTOR");
    if (query !== undefined && !query.trim()) fail("EMPTY_WORK_QUERY");
    const needle = query?.trim().toLowerCase();
    const ids = arcId === undefined ? inquiry.arcIds() : [arcId];
    const arcs = ids.flatMap(id => {
      const arc = inquiry.arc({ arcId: id }), basis = criteriaFor(arc);
      const questions = inquiry.questions({ arcId: id });
      // Literal search reports the actual field and text; no latest-ID ranking
      // or semantic inference of which promise the owner intended.
      const fields = [
        { field: "idealState", text: arc.idealState },
        ...basis.criteria.map(c => ({ field: c.id, text: c.criterion })),
        ...questions.map(q => ({ field: q.loopId, text: q.question })),
      ];
      const matches = needle === undefined ? undefined : fields.filter(f => f.text.toLowerCase().includes(needle));
      if (matches && !matches.length) return [];
      const { position } = positionFor(id, basis.criteria);
      return [{
        arcId: id, idealState: arc.idealState, ...basis,
        ...(arc.schemaVersion === 4 && arc.vision ? { vision: arc.vision } : {}),
        position,
        work: {
          started: questions.length > 0,
          questions: inquiry.trace({ arcId: id }),
          ownerDecision: position.ownerDecision ?? null,
          nextRead: "arc show " + id,
        },
        ...(matches ? { matches } : {}),
      }];
    });
    const selection = query === undefined ? {} : { selection: { query,
      kind: ids.length === 0 ? "empty-project" as const : arcs.length === 0 ? "no-match" as const :
        arcs.length === 1 ? "one-match" as const : "multiple-matches" as const } };
    return { arcs, ...selection };
  }
  function ledger(arcId: string) {
    const arc = inquiry.arc({ arcId }), basis = criteriaFor(arc);
    const { position, facts } = positionFor(arcId, basis.criteria);
    const history = inquiry.ledger({ arcId });
    return { ...history, ...basis, position, assessmentBasis: facts };
  }
  return { assess, overview, ledger };
}
