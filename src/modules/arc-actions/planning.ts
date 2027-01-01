import { bytes, validate, measurementAddress, type MeasurementSelection, type Proposal, type ArcCriterion } from "../records/index.ts";
import { fail } from "../failure/index.ts";
import type { Inquiry } from "../inquiry/index.ts";
import type { createVision } from "../vision/index.ts";
import { existingIsaGuidance, isMissingVisionPlaceholder, missingContributionGuidance } from "../isa-guidance/index.ts";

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
  function binding(contribution: Contribution | undefined, action: string) {
    const source = current();
    if (contribution === undefined || contribution === null || isMissingVisionPlaceholder(contribution))
      fail("MISSING_VISION_BINDING",
        `MISSING_VISION_BINDING: ${action} requires explicit contributions to the current ISA ${source.vision.version}. Read "arc-loop vision show" for its active criteria, then pass --vision with {"version":"${source.vision.version}","contributions":[{"arcCriterionId":"<local ISC>","visionCriterionId":"<active ISA ISC>"}]} (MCP uses the vision object). Do not recreate the existing ISA.`,
        existingIsaGuidance(action));
    if (!Array.isArray(contribution.contributions) || contribution.contributions.length === 0)
      fail("MISSING_VISION_CONTRIBUTION",
        `MISSING_VISION_CONTRIBUTION: ${action} requires at least one explicit {arcCriterionId, visionCriterionId} contribution mapping a local criterion to an active criterion of the current ISA ${source.vision.version}. Read "arc-loop vision show" and declare the real contribution; an empty list is not accepted and the existing ISA is not recreated.`,
        missingContributionGuidance(action));
    if (source.vision.version !== contribution.version)
      fail("STALE_VISION",
        `STALE_VISION: requested ISA ${contribution.version} is not the current ISA ${source.vision.version}. Read "arc-loop vision show" and pass its exact version and contributions to active criteria; do not recreate the ISA.`,
        existingIsaGuidance(action));
    return { version: contribution.version, sha256: source.sha256, contributions: contribution.contributions };
  }

  function create(idealState: string, criteria: readonly ArcCriterion[], contribution?: Contribution) {
    const vision = binding(contribution, "arc create");
    const ids = inquiry.arcIds();
    const intent = { idealState, criteria, vision };
    for (const arcId of ids) {
      const existing = inquiry.arc({ arcId });
      if (
        existing.schemaVersion === 4 &&
        "vision" in existing &&
        bytes(intent) ===
          bytes({ idealState: existing.idealState, criteria: existing.criteria, vision: existing.vision })
      )
        return existing;
    }
    return inquiry.open(nextId("arc", ids.at(-1)), idealState, criteria, vision);
  }

  function continueArc(arcId: string, contribution: Contribution | undefined, reason: unknown) {
    const vision = binding(contribution, "arc continue");
    return inquiry.continueArc({ arcId }, vision, reason);
  }

  function plan(arcId: string, question: string, prediction: Prediction, selection?: MeasurementSelection) {
    const { loops } = inquiry.ledger({ arcId });
    const matches = loops.filter((l) => l.question === question);
    if (matches.length > 1) fail("AMBIGUOUS_QUESTION");
    const loop = matches[0];
    const loopId = loop?.loopId ?? nextId("loop", loops.at(-1)?.loopId);
    const checks = prediction.checks.map((criterion, i) => ({
      criterion,
      id: "check-" + String(i + 1).padStart(4, "0"),
      ...(selection?{measurementContract:selection}:{}),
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
  function planSelected(arcId: string, question: string, draft: Omit<Prediction,"checks">, address: string,
    resolve: () => {criterion:string;selection:MeasurementSelection}) {
    // Retry an already frozen choice before consulting the mutable catalog.
    // A changed binding deliberately selected from a fresh card has a new address.
    const {loops}=inquiry.ledger({arcId});
    const matches=loops.filter(l=>l.question===question);
    if(matches.length>1)fail("AMBIGUOUS_QUESTION");
    for(const turn of matches[0]?.turns??[]) {
      const p=inquiry.plan({arcId,loopId:matches[0]!.loopId,turnId:turn.turnId});
      const ref=p.checks.length===1?p.checks[0]!.measurementContract:undefined;
      if(!ref||measurementAddress(ref)!==address)continue;
      const {schemaVersion,arcId:_arc,loopId,turnId,loopSha256,checks,...prior}=p;
      if(bytes(draft)===bytes(prior))return p;
    }
    const chosen=resolve();
    if(measurementAddress(chosen.selection)!==address)fail("MEASUREMENT_SELECTION_MISMATCH");
    return plan(arcId,question,{...draft,checks:[chosen.criterion]},chosen.selection);
  }
  return { create, continueArc, plan, planSelected };
}
