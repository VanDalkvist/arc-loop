import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const contract = createRequire(import.meta.url)("./contract.cjs");
const report = (errors = 0) => ({
  status: "observed",
  scope: "configured-effect-diagnostics-for-one-file",
  file: "src/a.ts",
  versions: { effect: "4.2.1", typescript: "5.9.3", "@effect/language-service": "0.87.5" },
  exitCode: errors > 0 ? 1 : 0,
  summary: { filesChecked: 1, totalFiles: 1, errors, warnings: 0, messages: 0 },
  diagnostics: errors > 0
    ? [{ file: "src/a.ts", severity: "error", code: 3, name: "floatingEffect" }]
    : [],
});
const context = { target: "src/a.ts", revision: "a".repeat(64) };

test("Effect contract owns the local input recipe and the narrow response meaning", () => {
  assert.deepEqual(contract.input({ target: "src/a.ts", revision: "x", source: "" }), { file: "src/a.ts" });
  assert.deepEqual(contract.interpret(report(0), context),
    { outcome: "PASS", observed: "Effect checked 1/1 assigned files; 0 errors.", coverage: { target: "src/a.ts", revision: context.revision } });
  assert.deepEqual(contract.interpret(report(1), context),
    { outcome: "FAIL", observed: "Effect checked 1/1 assigned files; 1 errors.", coverage: { target: "src/a.ts", revision: context.revision } });
});

test("Effect contract never turns an unconfirmed report or incomplete coverage into PASS", () => {
  const unconclusive = (response) => assert.equal(contract.interpret(response, context).outcome, "INCONCLUSIVE");
  const base = report(0);
  unconclusive({ ...base, status: "unavailable" });
  unconclusive({ ...base, scope: "other" });
  unconclusive({ ...base, file: "src/b.ts" });
  unconclusive(null);
  unconclusive({ outcome: "PASS", observed: "provider self-assessment only" });
  unconclusive([]);
  unconclusive({ ...base, summary: { ...base.summary, filesChecked: 0 } });
  unconclusive({ ...base, summary: { ...base.summary, totalFiles: 2 } });
  unconclusive({ ...base, summary: { ...base.summary, warnings: 1 } });
  unconclusive({ ...base, exitCode: 1 });
  unconclusive({ ...base, versions: { effect: "4", typescript: "5" } });
  unconclusive({ ...base, versions: { ...base.versions, effect: 4 } });
  unconclusive({ ...base, diagnostics: [{ file: "other.ts", severity: "error" }], summary: { ...base.summary, errors: 1 }, exitCode: 1 });
  unconclusive({ ...base, diagnostics: [{ file: "src/a.ts", severity: "error" }], summary: { ...base.summary, errors: 1, messages: 1 }, exitCode: 1 });
  unconclusive({ ...base, diagnostics: [{ file: "src/a.ts", severity: "info" }], summary: { ...base.summary, messages: 1 } });
});
