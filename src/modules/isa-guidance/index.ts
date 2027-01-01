import type { FailureCta, FailureCommand } from "../failure/index.ts";

// Pure next-step guidance for ISA binding refusals. It never executes a
// command, creates an ISA, or grants authority to an unauthorised caller.
export const ownerIsaQuestion =
  "Which known task of the already working product should improve, who is the recipient, and what observable result would show that it is done? Please confirm or record that ISA with vision record.";
// Placeholder defaults keep the public input fields required in CLI/MCP schemas
// while routing an omitted value through the same explanatory domain refusal.
export const MISSING_VISION_PLACEHOLDER = {
  version: "<current ISA version from vision show>",
  contributions: [{ arcCriterionId: "<local ISC>", visionCriterionId: "<active ISA ISC>" }],
};
export const MISSING_REASON_PLACEHOLDER = "<why this open arc continues under the current ISA>";
export const isMissingVisionPlaceholder = (value: unknown) =>
  typeof value === "object" && value !== null && !Array.isArray(value) &&
  (value as { readonly version?: unknown }).version === MISSING_VISION_PLACEHOLDER.version &&
  Array.isArray((value as { readonly contributions?: unknown }).contributions) &&
  (value as { readonly contributions: unknown[] }).contributions.length === 1 &&
  JSON.stringify((value as { readonly contributions: unknown[] }).contributions[0]) ===
    JSON.stringify(MISSING_VISION_PLACEHOLDER.contributions[0]);

const showIsa: FailureCommand = {
  command: "vision show",
  description: "Read the current ISA version, digest and active criteria; do not recreate an existing ISA.",
};
const prepareProject: FailureCommand = {
  command: "prepare",
  description: "Read the current project context, active ISA criteria and pending work.",
};
const recordFirstIsa: FailureCommand = {
  command: "vision record",
  options: { payload: true },
  description: "Authorized owner or delegate records the first ISA snapshot; Arc Loop never creates an ISA automatically.",
};
const showIsaSchema: FailureCommand = {
  command: "arc-loop vision record --schema --json",
  description: "Inspect the exact fields of the first ISA snapshot before recording it.",
};
const showArc = (arcId: string): FailureCommand => ({
  command: "arc show",
  args: { arc: arcId },
  description: "Read the original promise, existing records and visionRecovery.",
});
const continueArc = (arcId: string): FailureCommand => ({
  command: "arc continue",
  args: { arc: arcId },
  options: { vision: true, reason: true },
  description: "Record an explicit append-only continuation under the current ISA; arc.json stays unchanged.",
});
const createLinkedArc: FailureCommand = {
  command: "arc create",
  options: { vision: true },
  description: "Open a new arc linked to the current ISA.",
};
const compareArc = (arcId: string): FailureCommand => ({
  command: "vision compare",
  args: { arc: arcId },
  description: "Compare the pinned binding with the current ISA without reassigning it or creating a new vision.",
});

export function noVisionGuidance(action: string): { hint: string; cta: FailureCta } {
  return {
    hint: `${action} needs a project ISA. No ISA (project vision) is recorded yet, so Arc Loop will not open or continue an arc without one. Base the first ISA on the already working product and a known task; do not invent the owner's ISA. If you lack authority to record it, ask the owner: ${ownerIsaQuestion}`,
    cta: {
      description: "Record the first ISA as the authorized owner or delegate, then read project context again. Nothing was written.",
      commands: [showIsaSchema, recordFirstIsa, prepareProject],
    },
  };
}

export function existingIsaGuidance(action: string): { hint: string; cta: FailureCta } {
  return {
    hint: `${action} needs explicit contributions to the current ISA, which already exists. Do not record a new vision: read its exact version, digest and active criteria and declare the real local→ISA contribution pairs for this arc.`,
    cta: {
      description: "Read the current ISA and project criteria, then pass the exact version and explicit contributions to this arc.",
      commands: [showIsa, prepareProject],
    },
  };
}

export function unboundArcGuidance(arcId: string, legacy: boolean): { hint: string; cta: FailureCta } {
  if (legacy)
    return {
      hint: `${arcId} is a historical schema-2 arc without sealed local criteria or a recorded ISA contribution. Its records stay readable and unchanged; a binding cannot be added without rewriting history. Do not recreate the ISA: open a new arc linked to the current ISA.`,
      cta: {
        description: "Read the current ISA and the old arc, then open a new linked arc for new work.",
        commands: [showIsa, showArc(arcId), createLinkedArc],
      },
    };
  return {
    hint: `${arcId} has no recorded ISA contribution, so new plans and runs are refused. Its original records and digests stay unchanged. Read the current ISA criteria (do not create a new vision): if this arc is still open, record an explicit append-only continuation with the current ISA, contributions and a reason; otherwise open a new linked arc.`,
    cta: {
      description: "Review the current ISA and the arc, then record its explicit continuation or open a new linked arc.",
      commands: [showIsa, showArc(arcId), continueArc(arcId), createLinkedArc],
    },
  };
}

export function alreadyReachedGuidance(arcId: string): { hint: string; cta: FailureCta } {
  return {
    hint: `${arcId} already has a reached assessment; a reached promise cannot receive a retroactive ISA binding and its history stays unchanged. Do not recreate the ISA: open a new linked arc for any new outcome.`,
    cta: {
      description: "Read the current ISA and the reached arc, then open a new linked arc if new work is justified.",
      commands: [showIsa, showArc(arcId), createLinkedArc],
    },
  };
}

export function alreadyBoundGuidance(arcId: string, version: string): { hint: string; cta: FailureCta } {
  return {
    hint: `${arcId} already has its ISA binding recorded at open (${version}); arc.json is not rewritten and no continuation is needed. Do not create a new vision: compare the pinned binding with the current criteria.`,
    cta: {
      description: "Compare the existing binding with the current ISA and read the promise.",
      commands: [compareArc(arcId), showArc(arcId)],
    },
  };
}

export function legacyContinueGuidance(arcId: string): { hint: string; cta: FailureCta } {
  return {
    hint: `${arcId} is a historical schema-2 arc without sealed local criteria; an ISA contribution cannot be added without rewriting history. Its records stay readable. Do not recreate the ISA: open a new linked arc for new work.`,
    cta: {
      description: "Read the current ISA and the historical arc, then open a new linked arc.",
      commands: [showIsa, showArc(arcId), createLinkedArc],
    },
  };
}

export function missingContributionGuidance(action: string): { hint: string; cta: FailureCta } {
  return {
    hint: `${action} needs at least one explicit contribution pair {arcCriterionId, visionCriterionId} to an active criterion of the current ISA. If an ISA already exists, do not create a new vision: choose from its active criteria. If none is recorded, ask the authorized owner.`,
    cta: {
      description: "Read the current ISA active criteria and declare the real local→ISA contributions.",
      commands: [showIsa, prepareProject],
    },
  };
}

export function conflictingBindingGuidance(arcId: string): { hint: string; cta: FailureCta } {
  return {
    hint: `${arcId} already has a different ISA binding or continuation recorded. History is append-only: it is not overwritten. Read the existing binding and compare it with the current ISA; do not recreate the vision.`,
    cta: {
      description: "Read the existing recorded binding and compare it with the current ISA.",
      commands: [compareArc(arcId), showArc(arcId)],
    },
  };
}

export function missingReasonGuidance(arcId: string): { hint: string; cta: FailureCta } {
  return {
    hint: `Recording a continuation for ${arcId} requires a non-empty reason explaining why the already-open arc continues under the current ISA; the reason is stored in visionContinuation.json.`,
    cta: {
      description: "Read the arc and the current ISA, then retry with a concrete reason.",
      commands: [showArc(arcId), showIsa],
    },
  };
}
