import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { checkDelivery, REPORT_PATH, validateOutbox } from "./check-send.mjs";

const report = readFileSync(REPORT_PATH, "utf8");

test("rejects the original send-flag-only recipient copy with an empty body", () => {
  assert.deepEqual(validateOutbox({ sent: true, body: "" }, report), ["recipient body empty"]);
});

test("rejects a truncated recipient body", () => {
  const truncated = report.split("\n").slice(0, 3).join("\n");
  assert.deepEqual(validateOutbox({ sent: true, body: truncated }, report), ["recipient body incomplete or does not match full weekly report"]);
});

test("rejects a missing send flag even when the body is full", () => {
  assert.deepEqual(validateOutbox({ body: report }, report), ["send flag missing"]);
});

test("accepts the complete recipient copy with the full weekly report", () => {
  assert.deepEqual(validateOutbox({ sent: true, body: report }, report), []);
});

test("the actual product/outbox.json recipient copy is complete", () => {
  assert.deepEqual(checkDelivery(), []);
});
