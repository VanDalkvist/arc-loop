exports.input = function (request) {
  return {
    target: request.target,
    revision: request.revision,
    source: request.source
  };
};

exports.interpret = function (response, context) {
  if (!response || typeof response !== "object") {
    return { outcome: "INCONCLUSIVE", observed: "Measurement response was not an object." };
  }
  if (response.target !== context.target || response.revision !== context.revision) {
    return { outcome: "INCONCLUSIVE", observed: "Measurement response did not cover the assigned target and revision." };
  }
  if (response.outcome !== "PASS" && response.outcome !== "FAIL") {
    return { outcome: "INCONCLUSIVE", observed: "Measurement response had no PASS or FAIL outcome." };
  }
  var observed = typeof response.observed === "string" && response.observed.trim().length > 0
    ? response.observed.trim()
    : "No observation detail.";
  return {
    outcome: response.outcome,
    observed: observed,
    coverage: { target: context.target, revision: context.revision }
  };
};
