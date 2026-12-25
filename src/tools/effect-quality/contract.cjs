"use strict";

// Owned by the Effect diagnostics provider. Pure recipe: no IO, no process,
// no knowledge of Arc Loop records. The host binds assignment, revision and tool identity.
const scope = "configured-effect-diagnostics-for-one-file";
const object = value => !!value && typeof value === "object" && !Array.isArray(value);
const count = value => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

exports.input = function input({ target }) {
  return { file: target };
};

exports.interpret = function interpret(response, { target, revision }) {
  const report = response;
  if (!object(report) || report.status !== "observed" || report.scope !== scope || report.file !== target)
    return { outcome: "INCONCLUSIVE", observed: "No confirmed observation for the assigned file." };
  const summary = report.summary, diagnostics = report.diagnostics;
  if (!object(summary) || summary.filesChecked !== 1 || summary.totalFiles !== 1 ||
      !count(summary.errors) || !count(summary.warnings) || !count(summary.messages) || !Array.isArray(diagnostics) ||
      !object(report.versions) ||
      !["effect", "typescript", "@effect/language-service"].every(k => typeof report.versions[k] === "string") ||
      diagnostics.some(d => !object(d) || d.file !== target || !["error", "warning", "message"].includes(String(d.severity))) ||
      diagnostics.length !== summary.errors + summary.warnings + summary.messages ||
      diagnostics.filter(d => d.severity === "error").length !== summary.errors ||
      diagnostics.filter(d => d.severity === "warning").length !== summary.warnings ||
      diagnostics.filter(d => d.severity === "message").length !== summary.messages ||
      report.exitCode !== (summary.errors > 0 ? 1 : 0))
    return { outcome: "INCONCLUSIVE", observed: "Coverage, provider versions or diagnostic counts are not confirmed." };
  return {
    outcome: summary.errors === 0 ? "PASS" : "FAIL",
    observed: `Effect checked 1/1 assigned files; ${summary.errors} errors.`,
    coverage: { target, revision },
  };
};
