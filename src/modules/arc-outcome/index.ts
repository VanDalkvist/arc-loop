import type { Store } from "../artifact-store/index.ts";
import type { Inquiry } from "../inquiry/index.ts";
import {
  checkId, digest, validate,
  type ArcAssessment, type ArcCriteria, type ArcCriterion, type ArcEvidence,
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

// An arc owns its promise and judgement. No run count, latest turn or passage
// of time can supply a missing judgement. Read only the cited facts.
export function createArcOutcomes(
  store: Store,
  inquiry: Pick<Inquiry, "arc" | "plan" | "readReceipt" | "assignment">,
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
  function checkBasis(record: ArcAssessment, criteria: readonly ArcCriterion[]) {
    if (!criteria.length) fail("MISSING_ARC_CRITERIA");
    const declared = new Set(criteria.map(c => c.id)), supported = new Set<string>();
    for (const ref of record.evidence) {
      if (!declared.has(ref.criterionId)) fail("UNKNOWN_ARC_CRITERION");
      const { result } = inquiry.readReceipt(ref);
      if (digest(result) !== ref.resultSha256) fail("ARC_EVIDENCE_RECEIPT_MISMATCH");
      const a = inquiry.assignment(ref);
      if (!a.checks.some(c => c.id === ref.checkId)) fail("UNKNOWN_EVIDENCE_CHECK");
      const observed = store.read([
        ...directory(ref.arcId), "loops", ref.loopId, "turns", ref.turnId, "runs", ref.runId,
      ], "observations").checks.find(c => c.id === ref.checkId);
      if (!observed) fail("MISSING_EVIDENCE_OBSERVATION");
      // A negative control can support acceptance: give it the explicit
      // expectation ("a green run still leaves the arc unknown") and observe it.
      // An absent, blocked or failed check by itself is not positive support.
      if (observed?.outcome === "PASS") supported.add(ref.criterionId);
    }
    if (record.verdict === "reached" && [...declared].some(id => !supported.has(id)))
      fail("ARC_CRITERIA_NOT_EVIDENCED");
  }
  function assess(input: unknown) {
    const record = validate("arcAssessment", input);
    inquiry.arc(record);
    checkBasis(record, criteriaFor(record.arcId));
    const parent = assessments(record.arcId), path = [...parent, record.decisionId];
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
    const path = [...parent, decisionId];
    store.restrict(path, ["arcAssessment.json"]);
    const record = store.read(path, "arcAssessment");
    if (record.arcId !== arcId || record.decisionId !== decisionId) fail("ARC_ASSESSMENT_MISMATCH");
    checkBasis(record, criteria);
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
