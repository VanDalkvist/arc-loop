import { Result as EffectResult } from "effect";
import { fail, refusal } from "../failure/index.ts";
import {
  bytes,
  checkId,
  digest,
  matchesMeasurementSelection,
  validate,
  type Arc,
  type Proposal,
  type ArcKey,
  type LoopKey,
  type TurnKey,
  type RunKey,
  type Observations,
  type Result,
  type Assignment,
  type Instrument,
} from "../records/index.ts";
import { ordered, observeCoverage, assess } from "../run/index.ts";
import type { Store } from "../artifact-store/index.ts";
import type { Vision } from "../vision/index.ts";

const arcPath = (k: ArcKey) => ["arcs", checkId("arc", k.arcId)];
const loopPath = (k: LoopKey) => [
  ...arcPath(k),
  "loops",
  checkId("loop", k.loopId),
];
const turnPath = (k: TurnKey) => [
  ...loopPath(k),
  "turns",
  checkId("turn", k.turnId),
];
export const runPath = (k: RunKey) => [
  ...turnPath(k),
  "runs",
  checkId("run", k.runId),
];
const key = (k: RunKey) => ({
  schemaVersion: 2 as const,
  arcId: k.arcId,
  loopId: k.loopId,
  turnId: k.turnId,
  runId: k.runId,
});
const mismatch = (code: string): never => fail(code);
const requireDistinctCriteria = (items: readonly { readonly id: string }[]) => {
  if (new Set(items.map(item => item.id)).size !== items.length) mismatch("DUPLICATE_ARC_CRITERION");
};
const runFiles = [
  "assignment.json", "dispatch.json", "response.json",
  "observations.json",
  "result.json",
  "decisions",
];

// The caller freezes direction and the question; each turn owns its prediction,
// each distinct run owns an assignment and a return. Nothing here accepts a product.
type ReadVisionVersion = (version: string) => { readonly vision: Vision; readonly sha256: string };
export type MeasurementVerification =
  | { readonly state: "VERIFIED" }
  | { readonly state: "CONTRACT_UNAVAILABLE"; readonly checks: readonly string[] };
type VerifyMeasurements = (a: Assignment, o: Observations) => MeasurementVerification;
export function createInquiry(
  store: Store,
  instrument: () => Instrument,
  readLesson: (id: string) => unknown,
  readVisionVersion?: ReadVisionVersion,
  verifyMeasurements?: VerifyMeasurements,
) {
  function verifyVision(a: Arc) {
    if (a.schemaVersion !== 4 || !a.vision) return;
    if (!readVisionVersion) return mismatch("VISION_READ_UNAVAILABLE");
    const pin = a.vision;
    const source = readVisionVersion(pin.version);
    if (source.vision.version !== pin.version || source.sha256 !== pin.sha256) mismatch("VISION_PIN_MISMATCH");
    for (const link of pin.contributions) {
      const criterion = source.vision.criteria.find(c => c.id === link.visionCriterionId);
      if (!criterion) return mismatch("UNKNOWN_VISION_ISC");
      if (criterion.archive) return mismatch("VISION_ISC_ARCHIVED_AT_PIN");
    }
  }
  function verifyLocalIntent(a: Arc) {
    if (a.schemaVersion !== 4) return;
    requireDistinctCriteria(a.criteria);
    const localIds = new Set(a.criteria.map(c => c.id));
    if (a.vision?.contributions.some(link => !localIds.has(link.arcCriterionId)))
      mismatch("UNKNOWN_LOCAL_ISC");
  }
  const sameInstrument = (a: Assignment) =>
    a.instrument !== undefined && bytes(a.instrument) === bytes(instrument());
  const requireInstrument = (a: Assignment) => {
    if (!sameInstrument(a)) mismatch("INSTRUMENT_MISMATCH");
  };
  function arc(k: ArcKey) {
    const path = arcPath(k);
    store.restrict(path, ["arc.json", "loops", "arcCriteria.json", "assessments"]);
    const a = store.read(path, "arc");
    if (a.arcId !== k.arcId) mismatch("ARC_MISMATCH");
    if (a.schemaVersion === 4) {
      if (store.optional(path, "arcCriteria")) mismatch("MIXED_ARC_INTENT");
      verifyLocalIntent(a);
    }
    return a;
  }
  // Public intent reads verify the exact parent once. Local descendant hash
  // checks use arc() directly; they never reinterpret historical evidence.
  function readIntent(k: ArcKey) {
    const a = arc(k);
    verifyVision(a);
    return a;
  }
  function arcIds(): string[] {
    return store.ids(["arcs"], "arc").filter(arcId => {
      const path = arcPath({ arcId });
      if (store.optional(path, "arc")) return true;
      // Directory reservation is not publication. A racing writer may finish
      // between the two reads. Never hide a nonempty directory with missing history.
      try { store.restrict(path, []); }
      catch (error) { if (!store.optional(path, "arc")) throw error; }
      return store.optional(path, "arc");
    });
  }
  function loop(k: LoopKey) {
    const a = arc(k),
      path = loopPath(k);
    store.restrict(path, ["loop.json", "turns"]);
    const l = store.read(path, "loop");
    if (
      l.arcId !== k.arcId ||
      l.loopId !== k.loopId ||
      l.arcSha256 !== digest(a)
    )
      mismatch("LOOP_MISMATCH");
    return l;
  }
  function plan(k: TurnKey) {
    const l = loop(k),
      path = turnPath(k);
    store.restrict(path, ["plan.json", "runs"]);
    const p = store.read(path, "plan");
    if (
      p.arcId !== k.arcId ||
      p.loopId !== k.loopId ||
      p.turnId !== k.turnId ||
      p.loopSha256 !== digest(l) ||
      bytes(p.checks) !== bytes(ordered(p.checks)) ||
      new Set(p.checks.map((c) => c.id)).size !== p.checks.length
    )
      mismatch("PLAN_MISMATCH");
    return p;
  }
  function assignment(k: RunKey, expect?: string) {
    const p = plan(k),
      path = runPath(k);
    store.restrict(path, runFiles);
    const a = store.read(path, "assignment");
    if (
      bytes(key(a)) !== bytes(key(k)) ||
      a.planSha256 !== digest(p) ||
      bytes(a.checks) !== bytes(p.checks)
    )
      mismatch("ASSIGNMENT_MISMATCH");
    if(a.checks.some(c=>c.measurementContract)&&(a.checks.length!==1||a.localCheck!==a.checks[0]!.id))
      mismatch("SELECTED_MEASUREMENT_REQUIRES_LOCAL_CHECK");
    if (expect !== undefined && digest(a) !== expect)
      mismatch("ANCHOR_MISMATCH");
    if (store.optional(path,"dispatch")) {
      if (!a.localCheck || store.read(path,"dispatch").assignmentSha256 !== digest(a)) mismatch("DISPATCH_MISMATCH");
    }
    if (store.optional(path,"response")) {
      const m = store.read(path,"response").measurement;
      const selected=a.checks.find(c=>c.id===m.checkId)?.measurementContract;
      if (!store.optional(path,"dispatch") || m.assignmentSha256 !== digest(a) || m.checkId !== a.localCheck || (selected&&!matchesMeasurementSelection(selected,m))) mismatch("RESPONSE_MISMATCH");
    }
    return a;
  }
  function writableAssignment(k: RunKey, expect: string) {
    const a = assignment(k, expect);
    requireInstrument(a);
    return a;
  }
  function open(arcId: string, idealState: string, criteria: unknown, vision?: unknown) {
    // One writer freezes the local promise and any declared contribution together.
    const candidate = validate("arc", { schemaVersion: 4, arcId, idealState, criteria, ...(vision === undefined ? {} : { vision }) });
    if (candidate.schemaVersion !== 4) return mismatch("INCOMPLETE_ARC_INTENT");
    verifyLocalIntent(candidate);
    verifyVision(candidate);
    const path = arcPath(candidate);
    store.reserve(path, "arc", ["arc.json", "loops", "arcCriteria.json", "assessments"]);
    // Validate any existing envelope before an idempotent retry; put never replaces it.
    if (store.optional(path, "arc")) arc(candidate);
    return store.put(path, "arc", candidate);
  }
  function openLoop(k: LoopKey, question: string) {
    const a = arc(k),
      p = loopPath(k);
    const value = validate("loop", {
      schemaVersion: 2,
      arcId: k.arcId,
      loopId: k.loopId,
      arcSha256: digest(a),
      question,
    });
    store.reserve(p, "loop", ["loop.json", "turns"]);
    return store.put(p, "loop", value);
  }
  function checkProposal(p: Proposal) {
    if (new Set(p.checks.map((c) => c.id)).size !== p.checks.length)
      mismatch("DUPLICATE_CHECK");
    if(p.checks.some(c=>c.measurementContract)&&p.checks.length!==1)
      mismatch("SELECTED_MEASUREMENT_REQUIRES_SINGLE_CHECK");
    for (const id of p.lessonRefs ?? []) readLesson(id);
  }
  function propose(input: unknown) {
    const p = validate("proposal", input),
      l = loop(p);
    checkProposal(p);
    const data = { ...p, checks: ordered(p.checks), loopSha256: digest(l) },
      path = turnPath(p);
    store.reserve(path, "plan", ["plan.json", "runs"]);
    return { plan: store.put(path, "plan", data), planSha256: digest(data) };
  }
  function start(k: RunKey, target: string, revision: string, options: Pick<Assignment,"sample"|"localCheck"> = {}) {
    const p = plan(k),
      path = runPath(k);
    if(p.checks.some(c=>c.measurementContract)&&(p.checks.length!==1||options.localCheck!==p.checks[0]!.id))
      mismatch("SELECTED_MEASUREMENT_REQUIRES_LOCAL_CHECK");
    const a = validate("assignment", {
      ...key(k),
      planSha256: digest(p),
      checks: p.checks,
      target,
      revision,
      instrument: instrument(),
      ...(options.localCheck ? {localCheck:options.localCheck} : {}),
      ...(options.sample ? {sample:options.sample} : {}),
    });
    store.reserve(path, "assignment", runFiles);
    return {
      assignment: store.put(path, "assignment", a),
      observations: { ...key(k), assignmentSha256: digest(a) },
    };
  }
  function settle(a: Assignment, obs: Observations) {
    requireInstrument(a);
    const observation = { ...obs, checks: ordered(obs.checks) };
    if (a.localCheck) {
      const saved = store.read(runPath(a),"response").measurement;
      const fact = observation.checks.find(c=>c.id === a.localCheck);
      if (!fact || !("measurement" in fact) || bytes(fact.measurement)!==bytes(saved)) mismatch("RESPONSE_MISMATCH");
    }
    const assignmentSha256 = digest(a);
    const value = EffectResult.getOrThrowWith(observeCoverage(a, assignmentSha256, observation), failure => refusal(failure.code, failure.message));
    const result = validate("result", {
      ...key(a),
      assignmentSha256,
      observationsSha256: digest(observation),
      status: assess(value),
      ...value,
    });
    return { observation, result };
  }
  function verifyObserved(a: Assignment, observation: Observations): MeasurementVerification {
    if (!observation.checks.some(c => 'measurement' in c && c.measurement !== undefined))
      return { state: "VERIFIED" };
    if (!verifyMeasurements) mismatch('MEASUREMENT_VERIFIER_UNAVAILABLE');
    return verifyMeasurements!(a, observation);
  }
  function evaluate(a: Assignment, obs: Observations) {
    const settled = settle(a, obs);
    const verification = verifyObserved(a, settled.observation);
    if (verification.state !== "VERIFIED") mismatch("MEASUREMENT_CONTRACT_UNAVAILABLE");
    return settled;
  }
  function record(input: unknown) {
    const o = validate("observations", input),
      p = runPath(o);
    const { observation, result } = evaluate(assignment(o), o);
    if (store.optional(p, "result") && !store.optional(p, "observations"))
      mismatch("MISSING_OBSERVATIONS");
    store.put(p, "observations", observation);
    store.put(p, "result", result);
    return result;
  }
  function verifiedReturn(a: Assignment) {
    const p = runPath(a);
    const obs = store.read(p, "observations");
    const { observation, result } = settle(a, obs);
    if (
      bytes(observation) !== bytes(obs) ||
      bytes(store.read(p, "result")) !== bytes(result)
    )
      mismatch("RESULT_MISMATCH");
    const verification = verifyObserved(a, observation);
    return { assignment: a, result, observations: obs, state: verification.state,
      ...(verification.state === "CONTRACT_UNAVAILABLE" ? { contractUnavailable: verification.checks } : {}) };
  }
  function verify(k: RunKey, expect?: string): Result {
    return verifiedReturn(assignment(k, expect)).result;
  }
  // Historical receipts are links to original facts, not a replay under today's policy.
  // Every consumer gets the actual assignment and observations whose identities were verified.
  function receiptFor(a: Assignment) {
    const p = runPath(a);
    if (sameInstrument(a)) return verifiedReturn(a);
    const o = store.read(p, "observations"), r = store.read(p, "result");
    if (bytes(key(o)) !== bytes(key(a)) || bytes(key(r)) !== bytes(key(a)) ||
        o.assignmentSha256 !== digest(a) || r.assignmentSha256 !== digest(a) ||
        r.observationsSha256 !== digest(o))
      mismatch("RESULT_MISMATCH");
    return { assignment: a, result: r, observations: o, state: "HISTORICAL" as const };
  }
  function readReceipt(k: RunKey) {
    return receiptFor(assignment(k));
  }
  function decide(input: unknown) {
    const d = validate("decision", input),
      result = verify(d);
    if (digest(result) !== d.resultSha256) mismatch("DECISION_SOURCE_MISMATCH");
    const path = [
      ...runPath(d),
      "decisions",
      checkId("decision", d.decisionId),
    ];
    store.reserve(path, "decision", ["decision.json"]);
    return store.put(path, "decision", d);
  }
  function runRow(k: RunKey) {
    const p = runPath(k),
      a = assignment(k);
    const row = {
      runId: k.runId,
      source: [".arc-loop", ...p].join("/"),
      address: [a.arcId,a.loopId,a.turnId,a.runId].join("/"),
      ...(a.sample ? {sample:a.sample} : {}),
      ...(a.localCheck ? {localCheck:a.localCheck, delivery:store.optional(p,"result") ? "RECORDED" :
        store.optional(p,"response") ? "RESPONSE_AVAILABLE" : store.optional(p,"dispatch") ? "OUTCOME_UNKNOWN" : "NOT_STARTED"} : {}),
      target: a.target,
      revision: a.revision,
      instrument: a.instrument ?? null,
      assignmentSha256: digest(a),
    };
    const hasObs = store.optional(p, "observations"),
      hasResult = store.optional(p, "result");
    const decisions = store.ids([...p, "decisions"], "decision");
    if (!hasResult && decisions.length) mismatch("MISSING_DECISION_SOURCE");
    if (!hasObs && hasResult) mismatch("MISSING_OBSERVATIONS");
    if (!hasObs) return { ...row, state: "AWAITING_RETURN" as const, observations: null };
    if (!hasResult) {
      const o = store.read(p, "observations");
      if (bytes(key(o)) !== bytes(key(k)) || o.assignmentSha256 !== digest(a))
        mismatch("ASSIGNMENT_MISMATCH");
      if (sameInstrument(a)) {
        const { observation } = settle(a, o);
        if (bytes(observation) !== bytes(o)) mismatch("OBSERVATIONS_MISMATCH");
        verifyObserved(a, o);
      }
      return { ...row, state: "AWAITING_RESULT" as const, observations: o.checks };
    }
    const { result: r, observations, state } = receiptFor(a);
    return {
      ...row,
      state,
      observations: observations.checks,
      status: r.status,
      resultSha256: digest(r),
      failedIds: r.failedIds,
      unresolvedIds: r.unresolvedIds,
      decisions: decisions.map((id) => {
        const dpath = [...p, "decisions", id];
        store.restrict(dpath, ["decision.json"]);
        const d = store.read(dpath, "decision");
        if (
          d.decisionId !== id ||
          bytes(key(d)) !== bytes(key(k)) ||
          d.resultSha256 !== digest(r)
        )
          mismatch("DECISION_SOURCE_MISMATCH");
        return { id: d.decisionId, decision: d.decision, reason: d.reason };
      }),
    };
  }
  function questions(k: ArcKey) {
    return store.publishedIds([...arcPath(k), "loops"], "loop", "loop").map(loopId => {
      const l = loop({ ...k, loopId });
      return { loopId, question: l.question };
    });
  }
  // Root navigation only needs the recorded work structure and pending returns.
  // Never claim that presence of a result file means it is a verified receipt.
  function trace(k: ArcKey) {
    return questions(k).map(q => {
      const {loopId, question} = q, lk = {...k, loopId};
      return {
        loopId, question,
        turns: store.publishedIds([...loopPath(lk), "turns"], "turn", "plan").map(turnId => {
          const tk = { ...lk, turnId };
          plan(tk);
          return {
            turnId,
            runs: store.publishedIds([...turnPath(tk), "runs"], "run", "assignment").map(runId => {
              const rk = { ...tk, runId }, path = runPath(rk);
              const a = assignment(rk);
              const observations = store.optional(path, "observations"), result = store.optional(path, "result");
              if (!observations && result) mismatch("MISSING_OBSERVATIONS");
              return { runId, target: a.target, revision: a.revision,
                assignmentSha256: digest(a),
                state: !observations ? "AWAITING_RETURN" as const : !result ? "AWAITING_RESULT" as const : "RETURN_RECORDED" as const };
            }),
          };
        }),
      };
    });
  }
  function ledger(k: ArcKey) {
    const a = readIntent(k);
    const loops = store.publishedIds([...arcPath(k), "loops"], "loop", "loop").map((loopId) => {
      const lk = { arcId: k.arcId, loopId },
        l = loop(lk);
      return {
        loopId,
        question: l.question,
        turns: store.publishedIds([...loopPath(lk), "turns"], "turn", "plan").map((turnId) => {
          const tk = { ...lk, turnId },
            p = plan(tk);
          return {
            turnId,
            goal: p.goal,
            ...(p.lessonRefs ? { lessonRefs: p.lessonRefs } : {}),
            observation: p.observation,
            hypothesis: p.hypothesis,
            alternative: p.alternative,
            intervention: p.intervention,
            falsifier: p.falsifier,
            checks: p.checks,
            planSha256: digest(p),
            runs: store
              .publishedIds([...turnPath(tk), "runs"], "run", "assignment")
              .map((runId) => runRow({ ...tk, runId })),
          };
        }),
      };
    });
    return {
      arcId: a.arcId, idealState: a.idealState,
      ...(a.schemaVersion === 4 && a.vision ? { criteria: a.criteria, vision: a.vision } : {}),
      loops,
    };
  }
  return {
    open,
    openLoop,
    checkProposal,
    propose,
    start,
    record,
    verify,
    readReceipt,
    plan,
    assignment,
    writableAssignment,
    ledger,
    questions,
    trace,
    decide,
    arc: readIntent,
    arcIds,
  };
}
export type Inquiry = ReturnType<typeof createInquiry>;
