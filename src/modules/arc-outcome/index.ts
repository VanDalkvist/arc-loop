import { Array as Arr, Record as Rec } from "effect";
import { fail } from "../failure/index.ts";
import type { Store } from "../artifact-store/index.ts";
import type { Inquiry } from "../inquiry/index.ts";
import {
  bytes, checkId, digest, validate,
  type Arc, type ArcAssessment, type ArcCriteria, type ArcCriterion, type ArcEvidence, type Observation, type RunKey,
} from "../records/index.ts";

const directory = (arcId: string) => ["arcs", checkId("arc", arcId)];
const runIdentity = (key: RunKey) => [key.arcId, key.loopId, key.turnId, key.runId].join("/");
const assessments = (arcId: string) => [...directory(arcId), "assessments"];
export type ArcOrientationSource = {
  readonly cli: string;
  readonly mcp: { readonly name: string; readonly arguments: Record<string, unknown> };
};
type FactDetail =
  | { readonly outcome: "PASS" | "FAIL" | "INCONCLUSIVE"; readonly observed: string;
      readonly evidence: string; readonly observedTruncated?: true }
  | { readonly outcome: "BLOCKED" | "NOT_RUN"; readonly reason: string; readonly observedTruncated?: true };
type ReceiptState = "VERIFIED" | "HISTORICAL" | "CONTRACT_UNAVAILABLE";
export type ArcBasisFact = FactDetail & {
  readonly criterionId: string;
  readonly loopId: string;
  readonly turnId: string;
  readonly runId: string;
  readonly checkId: string;
  readonly resultSha256: string;
  readonly receipt: ReceiptState;
  readonly source: string;
};
export type ArcUnassessedFact = FactDetail & {
  readonly loopId: string;
  readonly turnId: string;
  readonly runId: string;
  readonly checkId: string;
  readonly criterion: string | null;
  readonly resultSha256: string;
  readonly receipt: ReceiptState;
  readonly address: string;
  readonly source: string;
};
export type ArcPendingReturn = {
  readonly address: string;
  readonly state: "AWAITING_RETURN" | "AWAITING_RESULT";
  readonly kind: "local" | "external";
  readonly target: string;
  readonly revision: string;
  readonly sample?: string;
  readonly localCheck?: string;
  readonly delivery?: string;
  readonly missing: readonly { readonly id: string; readonly criterion: string }[];
  readonly source: string;
  readonly continueWith: ArcOrientationSource;
};
export type ArcOrientation = {
  readonly verdict: "unknown" | "open" | "not_reached" | "reached";
  readonly lastAssessment: null | {
    readonly decisionId: string;
    readonly verdict: "open" | "not_reached" | "reached";
    readonly summary: string;
    readonly basis: readonly ArcBasisFact[];
    readonly source: ArcOrientationSource;
  };
  readonly unassessedFacts: readonly ArcUnassessedFact[];
  readonly pendingReturns: readonly ArcPendingReturn[];
  readonly ownerDecision: { readonly question: string; readonly reason: string } | null;
  readonly nextRead: string;
  readonly source: ArcOrientationSource;
};
export type ArcVisionRecovery = {
  readonly status: "not-recorded" | "legacy-not-recorded";
  readonly reason: string;
  readonly currentIsa: { readonly cli: string; readonly mcp: { readonly name: string; readonly arguments: Record<string, unknown> } };
  readonly continuation?: { readonly cli: string; readonly mcp: { readonly name: string; readonly arguments: Record<string, unknown> } };
  readonly newArc: { readonly cli: string; readonly mcp: { readonly name: string; readonly arguments: Record<string, unknown> } };
};
export type ArcWorkCard = {
  readonly arcId: string;
  readonly idealState: string;
  readonly criteria: readonly ArcCriterion[];
  readonly vision?: { readonly version: string; readonly sha256: string;
    readonly contributions: readonly { readonly arcCriterionId: string; readonly visionCriterionId: string }[] };
  readonly visionOrigin?: "at-open" | "continuation";
  readonly visionContinuation?: { readonly reason: string; readonly source: string };
  readonly visionRecovery?: ArcVisionRecovery;
  readonly questions: readonly { readonly loopId: string; readonly question: string }[];
  readonly orientation: ArcOrientation;
  readonly source: ArcOrientationSource;
};
const arcShowSource = (arcId: string): ArcOrientationSource =>
  ({ cli: "arc-loop arc show " + arcId, mcp: { name: "arc_show", arguments: { arc: arcId } } });
const runSource = (arcId: string, loopId: string, turnId: string, runId: string, file: string) =>
  [".arc-loop", "arcs", arcId, "loops", loopId, "turns", turnId, "runs", runId, file].join("/");
const short = (text: string, limit = 200) => text.length <= limit ? { text } : { text: text.slice(0, limit - 1) + "…", truncated: true as const };
const factDetail = (observation: Observation): FactDetail => {
  if ("observed" in observation) {
    const observed = short(observation.observed);
    return { outcome: observation.outcome, observed: observed.text, evidence: observation.evidence,
      ...("truncated" in observed ? { observedTruncated: true as const } : {}) };
  }
  const reason = short(observation.reason);
  return { outcome: observation.outcome, reason: reason.text,
    ...("truncated" in reason ? { observedTruncated: true as const } : {}) };
};
const citationKey = (f: { loopId: string; turnId: string; runId: string; checkId: string; resultSha256: string }) =>
  [f.loopId, f.turnId, f.runId, f.checkId, f.resultSha256].join("/");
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

type VerifiedEvidence = { readonly reference: ArcEvidence; readonly observation: Observation; readonly state: ReceiptState };
type Receipts = Readonly<Record<string,ReturnType<Inquiry["readReceipt"]>>>;
type Admission = (record: ArcAssessment, criteria: readonly ArcCriterion[], evidence: readonly VerifiedEvidence[], receipts:Receipts) => void;

// A negative control can support acceptance: give it an explicit expectation
// and observe it. Absent, blocked or failed checks alone are not positive support.
const admitNew: Admission = (record, criteria, evidence, receipts) => {
  if (record.verdict !== "reached") return;
  const supported = new Set(evidence.filter(fact => fact.observation.outcome === "PASS")
    .map(fact => fact.reference.criterionId));
  if (criteria.some(c => !supported.has(c.id))) fail("ARC_CRITERIA_NOT_EVIDENCED");
  // One prediction is tested as a whole in one attempt. A sample is not a
  // continuation of another sample. Independent predictions remain independent.
  const positive = Arr.filter(evidence, fact => fact.observation.outcome === "PASS");
  const byRun = Arr.groupBy(positive, fact => runIdentity(fact.reference));
  for (const [address, facts] of Rec.toEntries(byRun)) {
    const {assignment} = receipts[address];
    const missing = Arr.difference(assignment.checks.map(c => c.id), facts.map(f => f.reference.checkId));
    if (missing.length) fail("ARC_PLAN_NOT_EVIDENCED", `ARC_PLAN_NOT_EVIDENCED: ${address} needs PASS citations in this run for ${missing.join(", ")}; do not combine partial samples. Plan independent questions separately.`);
  }
};

// An arc owns its promise and judgement. No run count, latest turn or passage
// of time can supply a missing judgement. Read only the cited facts.
export function createArcOutcomes(
  store: Store,
  inquiry: Pick<Inquiry, "arc" | "arcIds" | "plan" | "readReceipt" | "questions" | "trace" | "ledger" | "visionBinding">,
  admit: Admission = admitNew,
) {
  function visionFields(arcId: string, arc: Arc, verdict?: string): {
    readonly vision?: { readonly version: string; readonly sha256: string;
      readonly contributions: readonly { readonly arcCriterionId: string; readonly visionCriterionId: string }[] };
    readonly visionOrigin?: "at-open" | "continuation";
    readonly visionContinuation?: { readonly reason: string; readonly source: string };
    readonly visionRecovery?: ArcVisionRecovery;
  } {
    const bound = inquiry.visionBinding({ arcId });
    if (bound) {
      const vision = { version: bound.version, sha256: bound.sha256, contributions: bound.contributions };
      return bound.origin === "continuation" ? {
        vision, visionOrigin: "continuation",
        visionContinuation: { reason: bound.reason ?? "", source: `.arc-loop/arcs/${arcId}/visionContinuation.json` },
      } : { vision, visionOrigin: "at-open" };
    }
    if (verdict === "reached") return {};
    const currentIsa = { cli: "arc-loop vision show", mcp: { name: "vision_show", arguments: {} } };
    const newArc = { cli: "arc-loop arc create --vision <JSON>", mcp: { name: "arc_create", arguments: {
      vision: { version: "<current>", contributions: [{ arcCriterionId: "<local ISC>", visionCriterionId: "<active ISA ISC>" }] } } } };
    if (arc.schemaVersion === 4) return { visionRecovery: {
      status: "not-recorded",
      reason: "This arc was opened without a recorded ISA contribution. Its original records stay unchanged, but new plans and runs are refused because an arc must be part of one ISA vision. Read the current ISA criteria (do not create a new vision), then record an explicit append-only continuation for this still-open arc or open a new linked arc.",
      currentIsa,
      continuation: { cli: `arc-loop arc continue ${arcId} --vision <JSON> --reason <text>`,
        mcp: { name: "arc_continue", arguments: { arc: arcId } } },
      newArc,
    } };
    return { visionRecovery: {
      status: "legacy-not-recorded",
      reason: "This historical arc schema has no sealed local criteria or recorded ISA contribution; new work is refused and its records stay readable. Do not recreate the ISA: read the current one and open a new linked arc.",
      currentIsa, newArc,
    } };
  }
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
      if (bytes(existing) !== bytes(record)) fail("CONFLICT", "CONFLICT:arcAssessment");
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
  function orientationFor(
    arcId: string,
    position: Position,
    basisFacts: readonly VerifiedEvidence[],
    history: ReturnType<Inquiry["ledger"]>,
  ): ArcOrientation {
    const basis: ArcBasisFact[] = basisFacts.map(({ reference, observation, state }) => ({
      ...factDetail(observation),
      criterionId: reference.criterionId,
      loopId: reference.loopId,
      turnId: reference.turnId,
      runId: reference.runId,
      checkId: reference.checkId,
      resultSha256: reference.resultSha256,
      receipt: state,
      source: runSource(arcId, reference.loopId, reference.turnId, reference.runId, "observations.json"),
    }));
    const cited = new Set(position.evidence.map(citationKey));
    const unassessedFacts: ArcUnassessedFact[] = [];
    const pendingReturns: ArcPendingReturn[] = [];
    for (const loop of history.loops) {
      for (const turn of loop.turns) {
        const criteria = new Map(turn.checks.map(c => [c.id, c.criterion]));
        for (const run of turn.runs) {
          if (!("status" in run)) {
            const observed = new Set(Array.isArray(run.observations)
              ? run.observations.map(o => o.id) : []);
            const local = "localCheck" in run && run.localCheck !== undefined;
            pendingReturns.push({
              address: run.address,
              state: run.state,
              kind: local ? "local" : "external",
              target: run.target,
              revision: run.revision,
              ...("sample" in run && run.sample ? { sample: run.sample } : {}),
              ...("localCheck" in run && run.localCheck ? { localCheck: run.localCheck } : {}),
              ...("delivery" in run && run.delivery ? { delivery: run.delivery } : {}),
              missing: turn.checks.filter(c => !observed.has(c.id))
                .map(c => ({ id: c.id, criterion: c.criterion })),
              source: runSource(arcId, loop.loopId, turn.turnId, run.runId, "assignment.json"),
              continueWith: local
                ? { cli: `arc-loop arc check ${arcId} --address ${run.address}`,
                    mcp: { name: "arc_check", arguments: { arc: arcId, address: run.address } } }
                : { cli: `arc-loop arc observe ${arcId} --address ${run.address} --facts <JSON>`,
                    mcp: { name: "arc_observe", arguments: { arc: arcId, address: run.address } } },
            });
            continue;
          }
          for (const observation of run.observations) {
            const key = citationKey({ loopId: loop.loopId, turnId: turn.turnId, runId: run.runId,
              checkId: observation.id, resultSha256: run.resultSha256 });
            if (cited.has(key)) continue;
            unassessedFacts.push({
              ...factDetail(observation),
              loopId: loop.loopId,
              turnId: turn.turnId,
              runId: run.runId,
              checkId: observation.id,
              criterion: criteria.get(observation.id) ?? null,
              resultSha256: run.resultSha256,
              receipt: run.state,
              address: run.address,
              source: runSource(arcId, loop.loopId, turn.turnId, run.runId, "observations.json"),
            });
          }
        }
      }
    }
    const verdict = position.verdict;
    return {
      verdict,
      lastAssessment: decisionIdFor(position, verdict) ? {
        decisionId: position.decisionId!,
        verdict: verdict as "open" | "not_reached" | "reached",
        summary: position.summary,
        basis,
        source: arcShowSource(arcId),
      } : null,
      unassessedFacts,
      pendingReturns,
      ownerDecision: position.ownerDecision ?? null,
      nextRead: "arc show " + arcId,
      source: arcShowSource(arcId),
    };
  }
  function decisionIdFor(position: Position, verdict: Position["verdict"]) {
    return position.decisionId !== undefined && verdict !== "unknown";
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
      const { position, facts } = positionFor(id, basis.criteria);
      const orientation = orientationFor(id, position, facts, inquiry.ledger({ arcId: id }));
      return [{
        arcId: id, idealState: arc.idealState, ...basis,
        ...visionFields(id, arc, position.verdict),
        position,
        orientation,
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
    return { ...history, ...basis, ...visionFields(arcId, arc, position.verdict), position, assessmentBasis: facts,
      orientation: orientationFor(arcId, position, facts, history) };
  }
  function card(arcId: string): ArcWorkCard {
    const arc = inquiry.arc({ arcId }), basis = criteriaFor(arc);
    const { position, facts } = positionFor(arcId, basis.criteria);
    const history = inquiry.ledger({ arcId });
    return {
      arcId,
      idealState: arc.idealState,
      criteria: basis.criteria,
      ...visionFields(arcId, arc, position.verdict),
      questions: history.loops.map(l => ({ loopId: l.loopId, question: l.question })),
      orientation: orientationFor(arcId, position, facts, history),
      source: arcShowSource(arcId),
    };
  }
  return { assess, overview, ledger, card };
}
