import { Effect } from "effect";
import type { Assignment, Observations } from "../records/index.ts";

export function ordered<T extends { id: string }>(items: readonly T[]) {
  return [...items].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export const observeCoverage = (
  assignment: Assignment,
  digest: string,
  observations: Observations,
) =>
  Effect.gen(function* () {
    if (
      observations.arcId !== assignment.arcId ||
      observations.loopId !== assignment.loopId ||
      observations.turnId !== assignment.turnId ||
      observations.runId !== assignment.runId ||
      observations.assignmentSha256 !== digest
    )
      return yield* Effect.fail("ASSIGNMENT_MISMATCH");
    const expected = new Set(assignment.checks.map((x) => x.id));
    const seen = new Set<string>();
    const counts = {
      PASS: 0,
      FAIL: 0,
      INCONCLUSIVE: 0,
      BLOCKED: 0,
      NOT_RUN: 0,
    };
    const failedIds: string[] = [],
      unresolvedIds: string[] = [];
    for (const { id, outcome } of ordered(observations.checks)) {
      if (!expected.has(id)) return yield* Effect.fail(`UNEXPECTED:${id}`);
      if (seen.has(id)) return yield* Effect.fail(`DUPLICATE:${id}`);
      seen.add(id);
      counts[outcome]++;
      if (outcome === "FAIL") failedIds.push(id);
      else if (outcome !== "PASS") unresolvedIds.push(id);
    }
    const missing = [...expected].filter((id) => !seen.has(id));
    if (missing.length)
      return yield* Effect.fail(`MISSING:${missing.join(",")}`);
    return { counts, failedIds, unresolvedIds };
  });

// This policy classifies assigned checks, never authorizes a repair, deployment, or acceptance.
export function assess(c: {
  readonly failedIds: readonly string[];
  readonly unresolvedIds: readonly string[];
}) {
  return c.failedIds.length
    ? ("FAILED" as const)
    : c.unresolvedIds.length
      ? ("INCOMPLETE" as const)
      : ("SATISFIED" as const);
}
