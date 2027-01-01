import { fail } from "../failure/index.ts";
import type { ArcCriterion, ArcVisionBinding } from "../records/index.ts";
import type { createVision } from "../vision/index.ts";

export type ArcPosition = {
  readonly verdict: string;
  readonly decisionId?: string;
  readonly summary: string;
};
export type ProvenanceArc = {
  readonly arcId: string;
  readonly idealState: string;
  readonly criteria: readonly ArcCriterion[];
  readonly vision: ArcVisionBinding;
  readonly origin: "at-open" | "continuation";
  readonly reason?: string;
};

// Vision owns the immutable ISA snapshots; arcs own their declared
// contributions. Provenance composes both without rewriting either history.
export function createProvenance(
  vision: ReturnType<typeof createVision>,
  arcs: () => readonly ProvenanceArc[],
  position?: (arcId: string) => ArcPosition | null,
) {
  function isc(id: string) {
    if (!/^ISC-[1-9][0-9]*$/u.test(id)) fail("INVALID_VISION_ISC");
    const lineage = vision.lineage(id);
    const contributions = arcs().flatMap(arc =>
      arc.vision.contributions
        .filter(link => link.visionCriterionId === id)
        .map(link => {
          const local = arc.criteria.find(c => c.id === link.arcCriterionId);
          return {
            arcId: arc.arcId,
            arcSource: `.arc-loop/arcs/${arc.arcId}/arc.json`,
            visionBindingSource: arc.origin === "continuation"
              ? `.arc-loop/arcs/${arc.arcId}/visionContinuation.json`
              : `.arc-loop/arcs/${arc.arcId}/arc.json`,
            bindingOrigin: arc.origin,
            ...(arc.origin === "continuation" ? { continuationReason: arc.reason ?? "" } : {}),
            arcIdealState: arc.idealState,
            localCriterionId: link.arcCriterionId,
            localCriterion: local?.criterion ?? null,
            visionCriterionId: link.visionCriterionId,
            originalVision: { version: arc.vision.version, sha256: arc.vision.sha256 },
            position: position?.(arc.arcId) ?? null,
            reversePath: {
              cli: "arc-loop arc show " + arc.arcId,
              mcp: { name: "arc_show", arguments: { arc: arc.arcId } },
            },
          };
        }),
    ).sort((a, b) => a.arcId.localeCompare(b.arcId) ||
      a.localCriterionId.localeCompare(b.localCriterionId));
    return { ...lineage, contributions };
  }
  return { isc };
}
