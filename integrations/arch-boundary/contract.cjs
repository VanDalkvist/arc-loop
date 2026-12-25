"use strict";

// Owned by the AP-020 boundary sensor. Pure recipe over one assigned local
// file; the host keeps assignment, revision and provider identity checks.
const rule = "https://github.com/ai-meatbags/arch-rules/blob/7071d05cb9c099e42f3923111700401cc0dbfe65/rules/modularity/AP-020.md";
const scope = "One supplied TypeScript module and declared role. Local syntax only; no runtime, cross-file or full AP-020 verdict.";
const object = value => !!value && typeof value === "object" && !Array.isArray(value);

exports.input = function input({ target, source }) {
  return { file: target, source, role: "application" };
};

exports.interpret = function interpret(response, { target, revision }) {
  if (!object(response) || response.file !== target || response.role !== "application" ||
      response.sha256 !== revision || response.scope !== scope || response.rule !== rule)
    return { outcome: "INCONCLUSIVE", observed: "No confirmed AP-020 observation for the assigned file." };
  const findings = response.findings;
  if (response.status === "review" && Array.isArray(findings) && findings.length > 0)
    return {
      outcome: "FAIL",
      observed: `AP-020 boundary sensor reported ${findings.length} finding(s) for the assigned file in role application.`,
      coverage: { target, revision: response.sha256 },
    };
  if (response.status === "pattern-not-found" && Array.isArray(findings) && findings.length === 0)
    return {
      outcome: "PASS",
      observed: "AP-020 boundary sensor checked the assigned file in role application; no matching pattern.",
      coverage: { target, revision: response.sha256 },
    };
  return { outcome: "INCONCLUSIVE", observed: "Coverage of the assigned file in role application is not confirmed." };
};
