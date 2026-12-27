import test from "node:test";
import assert from "node:assert/strict";
import { operation, failure } from "./operation.ts";
import { refusal } from "../failure/index.ts";

test("CLI failure keeps the domain code and native cause independent of message wording", () => {
  const native = new TypeError("provider native detail");
  const wrapped = refusal("Human wording A", { code: "PROVIDER_FAILED", cause: native });
  assert.throws(() => failure(wrapped), (error: unknown) => {
    const receipt = error as { code?: string; message?: string; cause?: unknown; exitCode?: number };
    assert.equal(receipt.code, "PROVIDER_FAILED");
    assert.match(receipt.message ?? "", /Human wording A/);
    assert.equal(receipt.cause, wrapped);
    assert.equal((receipt.cause as Error).cause, native);
    assert.equal(receipt.exitCode, 2);
    return true;
  });
  const rewritten = refusal("Human wording B", { code: "PROVIDER_FAILED", cause: native });
  assert.throws(() => operation(() => { throw rewritten; }), (error: unknown) => {
    assert.equal((error as { code?: string }).code, "PROVIDER_FAILED");
    return true;
  });
  assert.throws(() => failure(Object.assign(new Error("missing"), { code: "ENOENT" })), (error: unknown) => {
    assert.equal((error as { code?: string }).code, "ENOENT");
    return true;
  });
});
