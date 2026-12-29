import test from "node:test";
import assert from "node:assert/strict";
import { decodeReviewInput } from "./input.ts";

const sha = "4bb5f8281c48529fff3f1473a41e37e1b038a3845d5ebb5a3ab8e4d8d50a5652";
const base = { version: "vision-000037", sha256: sha };
const common = { visionCriterionId: "ISC-53", base, reason: "Grounded reason." };

const cases: readonly { name: string; payload: unknown; expected: string | "accept" }[] = [
  { name: "confirm", payload: { ...common, outcome: "confirm", verification: "Grounded in check." }, expected: "accept" },
  { name: "revoke", payload: { ...common, outcome: "revoke" }, expected: "accept" },
  { name: "retain", payload: { ...common, outcome: "retain" }, expected: "accept" },
  { name: "open", payload: { ...common, outcome: "open", missing: "No check.", continuation: "Run check." }, expected: "accept" },
  { name: "authority", payload: { ...common, outcome: "authority", question: "May we confirm?" }, expected: "accept" },
  { name: "confirm without verification", payload: { ...common, outcome: "confirm" }, expected: "MISSING_REVIEW_VERIFICATION" },
  { name: "revoke with question", payload: { ...common, outcome: "revoke", question: "Extra?" }, expected: "UNEXPECTED_REVIEW_FIELD:question" },
  { name: "open without continuation", payload: { ...common, outcome: "open", missing: "No check." }, expected: "MISSING_REVIEW_GAP" },
  { name: "authority with missing", payload: { ...common, outcome: "authority", question: "May we confirm?", missing: "Extra." }, expected: "UNEXPECTED_REVIEW_FIELD:missing" },
  { name: "extra top-level field", payload: { ...common, outcome: "revoke", extra: true }, expected: "UNKNOWN_REVIEW_FIELD:extra" },
  { name: "extra base field", payload: { ...common, base: { ...base, extra: true }, outcome: "revoke" }, expected: "UNKNOWN_REVIEW_BASE_FIELD:extra" },
  { name: "bad criterion id", payload: { ...common, visionCriterionId: "ISC-0", outcome: "revoke" }, expected: "INVALID_REVIEW_VISION_CRITERION" },
  { name: "blank criterion id", payload: { ...common, visionCriterionId: "  ", outcome: "revoke" }, expected: "INVALID_REVIEW_VISIONCRITERIONID" },
  { name: "bad version", payload: { ...common, base: { ...base, version: "vision-1" }, outcome: "revoke" }, expected: "INVALID_REVIEW_BASE_VERSION" },
  { name: "bad sha", payload: { ...common, base: { ...base, sha256: "A".repeat(64) }, outcome: "revoke" }, expected: "INVALID_REVIEW_BASE_SHA256" },
  { name: "bad outcome", payload: { ...common, outcome: "accept" }, expected: "INVALID_REVIEW_OUTCOME" },
  { name: "bad schema version", payload: { ...common, outcome: "revoke", schemaVersion: 2 }, expected: "INVALID_REVIEW_SCHEMA" },
  { name: "bad decision id", payload: { ...common, outcome: "revoke", decisionId: "decision-1" }, expected: "INVALID_REVIEW_DECISION" },
  { name: "non-object", payload: "text", expected: "INVALID_REVIEW_INPUT" },
  { name: "empty reason", payload: { ...common, reason: "  ", outcome: "revoke" }, expected: "INVALID_REVIEW_REASON" },
];

test("review input schema accepts five outcomes and keeps stable refusal codes", () => {
  for (const item of cases) {
    if (item.expected === "accept") {
      const value = decodeReviewInput(item.payload);
      assert.equal(value.outcome, (item.payload as { outcome: string }).outcome, item.name);
      continue;
    }
    assert.throws(
      () => decodeReviewInput(item.payload),
      (error: any) => {
        const expectedCode = item.expected.includes(":") ? item.expected.split(":")[0] : item.expected;
        return error?.code === expectedCode && error?.message === item.expected;
      },
      item.name,
    );
  }
});
