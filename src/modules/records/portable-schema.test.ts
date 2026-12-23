import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Ajv2020 } from "ajv/dist/2020.js";

test("portable root schema rejects an unrecognized record even when operation validators are unchanged", () => {
  const read = (file: string) => JSON.parse(readFileSync(new URL(file, import.meta.url), "utf8"));
  const validate = new Ajv2020({ strict: true }).compile(read("./records.schema.json"));
  const arc = { schemaVersion: 2, arcId: "arc-000001", idealState: "Recipient opens the report." };
  assert.equal(validate(arc), true);
  const lesson = { schemaVersion: 3, lessonId: "lesson-000003", statement: "Compared with external output.",
    appliesWhen: "Using the same interface.", reconsiderWhen: "The interface changes.", source: { kind: "reference", ref: "fixture:public/1" } };
  const archive = { schemaVersion: 3, lessonId: lesson.lessonId, lessonSha256: "a".repeat(64), reason: "Interface retired." };
  assert.equal(validate(lesson), true);
  assert.equal(validate(archive), true);
  assert.equal(validate({ ...lesson, source: { kind: "reference", ref: "not a locator" } }), false);
  assert.equal(validate({ ...archive, reason: " " }), false);
  assert.equal(validate({ ...lesson, arcId: "arc-000001", kind: "LESSON" }), false);
  for (const other of [{ ...arc, schemaVersion: 1 }, {}, "text"]) {
    assert.equal(validate(other), false, "external consumers must validate the whole envelope");
  }
});
