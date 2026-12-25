import { test } from "node:test";
import assert from "node:assert/strict";
import { guide } from "./entry.mjs";

const entries = [
  { id: "lesson-000001", heading: "Check the installed entry before publishing", headingSource: "title",
    appliesWhen: "A package is about to be published.", moments: ["tool-choice"] },
  { id: "lesson-000002", heading: "Read delivery before accepting", headingSource: "title",
    appliesWhen: "Only a send acknowledgement is available.", moments: ["tool-choice", "assessment"], momentMatch: "declared" },
  { id: "lesson-000003", heading: "Assignment and delivery are separate operations", headingSource: "statement",
    appliesWhen: "Delivery confirmation is lost.", moments: [], momentMatch: "unmarked" },
];

test("candidate selection is explicit, complete, read-only and leaves the transfer judgement to the agent", () => {
  const calls = [];
  const index = { entries, total: 4, matched: entries.length,
    omissions: { otherArchiveScope: 1, moment: 1, query: 0 },
    detail: "memory show <lesson-id> reveals the original statement, source and reconsideration condition." };
  const readLessons = options => { calls.push(options); return index; };
  const result = guide({ moment: "assessment", situation: "read delivery acknowledgement" }, { readLessons });
  assert.deepEqual(calls, [{ moment: "assessment" }]);
  assert.equal(result.scope, "candidate-lessons-not-transfer-decision");
  assert.equal(result.total, 4); assert.equal(result.matched, 3);
  assert.deepEqual(result.candidates.map(x => x.id), entries.map(x => x.id));
  assert.deepEqual(result.candidates[1].matchedTerms.sort(), ["acknowledgement", "delivery", "read"].sort());
  assert.deepEqual(result.matchedByLiteralTerms, ["lesson-000002", "lesson-000003"]);
  assert.deepEqual(result.omissions, index.omissions);
  assert.match(result.questions[0], /forbids transfer/);
  assert.match(result.boundary, /not a semantic verdict/);
  assert.match(result.boundary, /does not apply or edit lessons/);
  assert.deepEqual(entries[0], { id: "lesson-000001", heading: "Check the installed entry before publishing",
    headingSource: "title", appliesWhen: "A package is about to be published.", moments: ["tool-choice"] });
  const noMoment = [];
  const empty = guide({}, { readLessons: options => { noMoment.push(options); return { entries: [], total: 0, matched: 0, omissions: { otherArchiveScope: 0, moment: 0, query: 0 } }; } });
  assert.deepEqual(empty.candidates, []);
  assert.deepEqual(noMoment, [{}]);
  assert.throws(() => guide({ moment: "publish" }, { readLessons }), /INVALID_LESSON_MOMENT/);
  assert.throws(() => guide({}, {}), /LESSONS_PORT_UNAVAILABLE/);
  assert.throws(() => guide({}), /LESSONS_PORT_UNAVAILABLE/);
});
