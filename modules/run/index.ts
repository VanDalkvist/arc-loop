import { Effect } from "effect";

export type Check = { id: string; criterion: string };
export type Observation = { id: string } & (
  | {
      outcome: "PASS" | "FAIL" | "INCONCLUSIVE";
      observed: string;
      evidence: string;
    }
  | { outcome: "BLOCKED" | "NOT_RUN"; reason: string }
);
export type Plan = { schemaVersion: 1; loopId: string; checks: Check[] };
export type Assignment = Plan & {
  runId: string;
  target: string;
  revision: string;
  planSha256: string;
};
export type Observations = Pick<
  Assignment,
  "schemaVersion" | "loopId" | "runId"
> & {
  assignmentSha256: string;
  checks: Observation[];
};

export function ordered<T extends { id: string }>(items: T[]) {
  return [...items].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export const reconcile = (
  assignment: Assignment,
  digest: string,
  observations: Observations,
) =>
  Effect.gen(function* () {
    if (
      observations.loopId !== assignment.loopId ||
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
    const status = failedIds.length
      ? "FAILED"
      : unresolvedIds.length
        ? "INCOMPLETE"
        : "SATISFIED";
    return { status, counts, failedIds, unresolvedIds };
  });
