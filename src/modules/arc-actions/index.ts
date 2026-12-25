import { randomUUID } from "node:crypto";
import type { Store } from "../artifact-store/index.ts";
import { runPath, type Inquiry } from "../inquiry/index.ts";
import { bytes, digest, type ArcAssessment } from "../records/index.ts";
import type { createEvidenceDelivery, MeasurementExpectation } from "../evidence-delivery/index.ts";
import type { createArcOutcomes } from "../arc-outcome/index.ts";
import { nextId } from "./planning.ts";

type Subject = { target: string; revision: string; sample?: string };
type Focus = { question?: string; hypothesis?: string };
type Selector = Partial<Subject> & Focus & { address?: string; checkId?: string };
type Judgement = {
  summary: string;
  verdict: ArcAssessment["verdict"];
  evidence: readonly (Selector & { criterionId: string })[];
  ownerDecision?: { question: string; reason: string };
};
function one<T>(items: T[], noun: string): T {
  if (items.length !== 1)
    throw Error(
      (items.length ? "AMBIGUOUS_" : "NO_MATCHING_") + noun + ": inspect arc show and narrow the selection",
    );
  return items[0];
}

export function createActions(
  store: Store,
  inquiry: Inquiry,
  outcomes: ReturnType<typeof createArcOutcomes>,
  delivery: ReturnType<typeof createEvidenceDelivery>,
) {
  function plans(arcId: string, focus: Focus, history = inquiry.ledger({ arcId })) {
    return history.loops
      .filter((l) => !focus.question || l.question === focus.question)
      .flatMap((l) =>
        l.turns
          .filter((t) => !focus.hypothesis || t.hypothesis === focus.hypothesis)
          .map((turn) => ({ key: { arcId, loopId: l.loopId, turnId: turn.turnId }, turn })),
      );
  }
  function select(
    arcId: string,
    s: Selector,
    mode: "external" | "local" | "fact",
    history?: ReturnType<Inquiry["ledger"]>,
  ) {
    const candidates = plans(arcId, s, history).flatMap(({ key, turn }) =>
      turn.runs
        .filter(
          (r) =>
            (!s.address || r.address === s.address) &&
            (!s.target || r.target === s.target) &&
            (!s.revision || r.revision === s.revision) &&
            (!s.sample || r.sample === s.sample) &&
            (!s.checkId || turn.checks.some((c) => c.id === s.checkId)) &&
            (mode === "fact" ? "status" in r : mode === "local" ? !!r.localCheck : !r.localCheck),
        )
        .map((row) => ({ key: { ...key, runId: row.runId }, row, turn })),
    );
    // Never redirect a retry of an already delivered observation to another open assignment.
    return one(candidates, "ASSIGNMENT");
  }
  function assign(arcId: string, subject: Subject & Focus, local = false) {
    const { key, turn } = one(plans(arcId, subject), "PLAN");
    const localCheck = local ? one([...turn.checks], "LOCAL_CHECK").id : undefined;
    const { target, revision, sample } = subject;
    const matches = turn.runs.filter(
      (r) =>
        r.target === target && r.revision === revision && r.sample === sample && r.localCheck === localCheck,
    );
    const runId = matches.length ? one(matches, "ASSIGNMENT").runId : nextId("run", turn.runs.at(-1)?.runId);
    const run = { ...key, runId };
    const assignment = matches.length
      ? inquiry.assignment(run)
      : inquiry.start(run, target, revision, { localCheck, sample }).assignment;
    return { address: [arcId, key.loopId, key.turnId, runId].join("/"), assignment };
  }
  function observe(arcId: string, selector: Selector, manual: readonly unknown[]) {
    const { key, row } = select(arcId, selector, "external");
    delivery.deliver(key, row.assignmentSha256, { measurements: [], manual });
    return inquiry.readReceipt(key);
  }
  async function check(
    arcId: string,
    request: ({ target: string; sample?: string; expected?: MeasurementExpectation } & Focus) | { address: string },
  ) {
    const expected = "expected" in request ? request.expected : undefined;
    if (expected && "target" in request) {
      const {turn} = one(plans(arcId,request),"PLAN");
      if(one([...turn.checks],"LOCAL_CHECK").criterion !== expected.criterion)
        throw Error("MEASUREMENT_TOOL_MISMATCH: selected sensor does not measure the frozen check");
    }
    const assignment =
      "address" in request
        ? inquiry.assignment(select(arcId, request, "local").key)
        : assign(arcId, { ...request, revision: delivery.revision(request.target) }, true).assignment;
    const path = runPath(assignment),
      assignmentSha256 = digest(assignment);
    if(expected && store.optional(path,"response")) {
      const {tool}=store.read(path,"response").measurement;
      if(tool.id!==expected.id||tool.package!==expected.package||tool.revision!==expected.revision||tool.version!==expected.version)
        throw Error("MEASUREMENT_TOOL_MISMATCH: an existing response belongs to a different measurement; inspect its address or choose a new sample");
    }
    if (store.optional(path, "result")) return inquiry.readReceipt(assignment);
    if (!store.optional(path, "response")) {
      if (store.optional(path, "dispatch"))
        throw Error("OUTCOME_UNKNOWN: no durable response; do not retry the effect");
      // A unique attempt makes even simultaneous writers contend on the no-replace link.
      const measurement = await delivery.capture(assignment, assignmentSha256, assignment.localCheck!, () => {
        store.put(path, "dispatch", { schemaVersion: 2, assignmentSha256, attempt: randomUUID() });
      }, expected);
      store.put(path, "response", { schemaVersion: 2, measurement });
    }
    const { measurement } = store.read(path, "response");
    delivery.deliver(assignment, assignmentSha256, { measurements: [measurement], manual: [] });
    return inquiry.readReceipt(assignment);
  }
  function verify(arcId: string, selector: Selector) {
    return inquiry.readReceipt(select(arcId, selector, "fact").key);
  }
  function decide(arcId: string, selector: Selector, decision: string, reason: string) {
    const { key, row } = select(arcId, selector, "fact");
    if (!("decisions" in row)) throw Error("MISSING_RESULT");
    const prior = row.decisions.find((d) => d.decision === decision && d.reason === reason);
    return inquiry.decide({
      schemaVersion: 2,
      ...key,
      decision,
      reason,
      resultSha256: row.resultSha256,
      decisionId: prior?.id ?? nextId("decision", row.decisions.at(-1)?.id),
    });
  }
  function assess(arcId: string, input: Judgement) {
    const history = outcomes.ledger(arcId);
    const { position } = history;
    const evidence = input.evidence.map((s) => {
      const { key, row, turn } = select(arcId, s, "fact", history);
      if (!("resultSha256" in row)) throw Error("MISSING_RESULT");
      const checkId = s.checkId ?? one([...turn.checks], "CHECK").id;
      return { ...key, criterionId: s.criterionId, checkId, resultSha256: row.resultSha256 };
    });
    const judgement = { ...input, evidence };
    const { decisionId, ...current } = position;
    return outcomes.assess({
      ...judgement,
      schemaVersion: 3,
      arcId,
      decisionId:
        decisionId && bytes(current) === bytes(judgement) ? decisionId : nextId("decision", decisionId),
    });
  }
  return {
    assign: (arcId: string, subject: Subject & Focus) => assign(arcId, subject),
    observe,
    check,
    verify,
    decide,
    assess,
  };
}
