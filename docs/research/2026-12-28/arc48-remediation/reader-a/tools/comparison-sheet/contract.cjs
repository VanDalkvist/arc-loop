"use strict";

function input(context) {
  return { target: context.target };
}

function interpret(response, context) {
  if (!response || typeof response !== "object" || Array.isArray(response)) {
    return { outcome: "INCONCLUSIVE", observed: "The comparison-sheet check returned no structured result." };
  }
  const outcome = response.outcome === "PASS" || response.outcome === "FAIL" ? response.outcome : "INCONCLUSIVE";
  const observed = typeof response.observed === "string" && response.observed.trim()
    ? response.observed
    : "The comparison-sheet check returned no observation.";
  if (outcome === "INCONCLUSIVE" || response.target !== context.target) {
    return { outcome: "INCONCLUSIVE", observed: "The comparison-sheet check did not confirm coverage of the assigned target." };
  }
  return { outcome, observed, coverage: { target: context.target, revision: context.revision } };
}

module.exports = { input, interpret };
