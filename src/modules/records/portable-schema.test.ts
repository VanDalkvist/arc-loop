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
  const criteria = {schemaVersion:3, arcId:arc.arcId, criteria:{kind:"declared", items:[{id:"ISC-1",criterion:"The recipient reads the result."}]}};
  const link = {criterionId:"ISC-1",arcId:arc.arcId,loopId:"loop-000001",turnId:"turn-000001",runId:"run-000001",checkId:"check-0001",resultSha256:"b".repeat(64)};
  const assessment = {schemaVersion:3,arcId:arc.arcId,decisionId:"decision-000001",verdict:"open",summary:"Only a request was observed.",evidence:[link]};
  assert.equal(validate(criteria),true); assert.equal(validate(assessment),true);
  assert.equal(validate({...assessment,verdict:"SATISFIED"}),false);
  assert.equal(validate({...assessment,evidence:[]}),false);
  assert.equal(validate({...criteria,criteria:{kind:"latest-turn"}}),false);
  for (const other of [{ ...arc, schemaVersion: 1 }, {}, "text"]) {
    assert.equal(validate(other), false, "external consumers must validate the whole envelope");
  }
});
