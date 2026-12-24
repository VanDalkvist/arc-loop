import { bytes, validate, type Proposal, type ArcCriterion } from "../records/index.ts";
import type { Inquiry } from "../inquiry/index.ts";
import type { createVision } from "../vision/index.ts";

export function nextId(kind: "arc" | "loop" | "turn" | "run" | "decision", last?: string) {
  return kind + "-" + String(Number(last?.slice(-6) ?? 0) + 1).padStart(6, "0");
}

type Contribution = {
  version: string;
  contributions: readonly { arcCriterionId: string; visionCriterionId: string }[];
};
type Prediction = Omit<Proposal, "schemaVersion" | "arcId" | "loopId" | "turnId" | "checks"> & {
  checks: readonly string[];
};

export function createPlanning(inquiry: Inquiry, current: ReturnType<typeof createVision>["show"]) {
  function create(idealState: string, criteria: readonly ArcCriterion[], contribution?: Contribution) {
    const source = contribution && current();
    if (source && source.vision.version !== contribution?.version)
      throw Error("STALE_VISION: read vision show");
    const vision = source && { ...contribution, sha256: source.sha256 };
    const ids = inquiry.arcIds();
    const intent = { idealState, criteria, vision };
    for (const arcId of ids) {
      const existing = inquiry.arc({ arcId });
      if (
        existing.schemaVersion === 4 &&
        bytes(intent) ===
          bytes({ idealState: existing.idealState, criteria: existing.criteria, vision: existing.vision })
      )
        return existing;
    }
    return inquiry.open(nextId("arc", ids.at(-1)), idealState, criteria, vision);
  }

  function plan(arcId: string, question: string, prediction: Prediction) {
    const { loops } = inquiry.ledger({ arcId });
    const matches = loops.filter((l) => l.question === question);
    if (matches.length > 1) throw Error("AMBIGUOUS_QUESTION");
    const loop = matches[0];
    const loopId = loop?.loopId ?? nextId("loop", loops.at(-1)?.loopId);
    const checks = prediction.checks.map((criterion, i) => ({
      criterion,
      id: "check-" + String(i + 1).padStart(4, "0"),
    }));
    const proposal = validate("proposal", {
      ...prediction,
      checks,
      schemaVersion: 2,
      arcId,
      loopId,
      turnId: nextId("turn", loop?.turns.at(-1)?.turnId),
    });
    for (const turn of loop?.turns ?? []) {
      const previous = inquiry.plan({ arcId, loopId, turnId: turn.turnId });
      const { loopSha256, ...prior } = previous;
      if (bytes({ ...proposal, turnId: turn.turnId }) === bytes(prior)) return previous;
    }
    inquiry.checkProposal(proposal);
    if (!loop) inquiry.openLoop({ arcId, loopId }, question);
    return inquiry.propose(proposal).plan;
  }
  return { create, plan };
}
