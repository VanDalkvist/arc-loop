import test from "node:test";
import assert from "node:assert/strict";
import { refusal, fail, failureCode, DomainFailure } from "./index.ts";

test("Effect TaggedError carries an explicitly supplied code and original cause regardless of message wording", () => {
  const native = new Error("native provider detail");
  const first = refusal("PROVIDER_REFUSED", "Provider refused the request", { cause: native });
  const rewritten = refusal("PROVIDER_REFUSED", "Completely different human wording", { cause: native });
  assert.ok(first instanceof DomainFailure);
  assert.ok(first instanceof Error);
  assert.equal(first._tag, "DomainFailure");
  assert.equal(first.code, "PROVIDER_REFUSED");
  assert.equal(rewritten.code, first.code);
  assert.equal(first.cause, native);
  assert.equal(failureCode(first, "FALLBACK"), "PROVIDER_REFUSED");
  assert.equal(failureCode(rewritten, "FALLBACK"), "PROVIDER_REFUSED");
  // An untyped external error is not reclassified from its message wording.
  assert.equal(failureCode(new Error("OUTCOME_UNKNOWN: old wording"), "FALLBACK"), "FALLBACK");
  assert.equal(failureCode(Object.assign(new Error("x"), { code: "ENOENT" }), "FALLBACK"), "ENOENT");
  assert.throws(() => fail("NO_MATCHING_PLAN", "NO_MATCHING_PLAN: details"), (error: unknown) =>
    error instanceof DomainFailure && error.code === "NO_MATCHING_PLAN" && error.message === "NO_MATCHING_PLAN: details");
  // A message string cannot supply a code: the API requires an explicit stable code.
  assert.throws(() => refusal("OUTCOME_UNKNOWN: lost"), /explicit stable code/);
  assert.throws(() => fail("Wording changes only: loses prefix"), /explicit stable code/);
});
