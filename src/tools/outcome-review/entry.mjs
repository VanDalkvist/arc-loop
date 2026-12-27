// A second reader should see the assignment and all returns before the author's verdict.
export function review({ arc }, { readArc, settings }) {
  if (!readArc) { const error = new Error("REVIEW_REQUIRES_ARC_READER"); error.code = "REVIEW_REQUIRES_ARC_READER"; throw error; }
  const { idealState, criteria, loops } = readArc(arc);
  const attempts = loops.flatMap(({question, turns}) => turns.flatMap(({checks, falsifier, runs}) =>
    runs.map(({address, source, target, revision, sample, status, state, observations, resultSha256}) => {
      const rows = checks.map(({id, criterion}) => ({
        id, criterion, fact: observations?.find(o => o.id === id) ?? null,
      }));
      return {address, source, question, falsifier, target, revision, sample, status, state, resultSha256,
        coverage: {assigned: rows.length, reported: rows.filter(r => r.fact).length,
          passed: rows.filter(r => r.fact?.outcome === "PASS").length}, rows};
    })));
  return {
    scope: "review-input-only", arc, idealState, criteria, attempts,
    reviewerPolicy: settings.reviewerPolicy ?? null,
    rubric: [
      "Apply the project policy. State who actually checked and whether this is self-review. Never infer independence from a tool or reviewer label.",
      "For each criterion inspect the primary source within authority. What must be true together for this recipient? Which attempt shows it? Review adverse and pending rows, not just cited PASS. Historical is not current. A missing result cannot support acceptance.",
      "Could the facts hold while the intended outcome fails? Give the strongest counterexample. Distinguish SUPPORTED, CONTRADICTED and INSUFFICIENT per criterion, citing the source, scope and missing observation. If permitted obtain that observation, otherwise leave the gap visible.",
      "No access is not a failure of the product. This input is not a completed review or permission to share, execute or change a decision."
    ]
  };
}
