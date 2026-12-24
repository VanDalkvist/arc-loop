import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPlanning } from "./planning.ts";
import { openStore } from "../artifact-store/index.ts";
import { createInquiry } from "../inquiry/index.ts";
import { createVision } from "../vision/index.ts";

test("promise, question and hypothesis have separate identities; retries publish nothing new", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "arc-planning-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const store = openStore(dir);
  const inquiry = createInquiry(
    store,
    () => {
      throw Error("unexpected execution");
    },
    () => {
      throw Error("missing lesson");
    },
  );
  const actions = createPlanning(inquiry, createVision(store).show);
  const criteria = [{ id: "ISC-1", criterion: "Total matches invoice" }];
  const arc = actions.create("Correct invoice", criteria);
  assert.deepEqual(actions.create("Correct invoice", criteria), arc);
  assert.notEqual(actions.create("Deliver invoice", criteria).arcId, arc.arcId);
  const prediction = {
    goal: "Total matches",
    observation: "Missing cents",
    hypothesis: "Rounded items",
    alternative: "Tax",
    intervention: "Sum before rounding",
    falsifier: "Mismatch remains",
    checks: ["Totals match"],
  };
  assert.throws(
    () => actions.plan(arc.arcId, "Why?", { ...prediction, lessonRefs: ["lesson-000001"] }),
    /missing lesson/,
  );
  assert.equal(inquiry.questions(arc).length, 0);
  const first = actions.plan(arc.arcId, "Why?", prediction);
  actions.plan(arc.arcId, "Why?", { ...prediction, hypothesis: "Tax" });
  actions.plan(arc.arcId, "Is currency correct?", prediction);
  assert.deepEqual(actions.plan(arc.arcId, "Why?", prediction), first);
  assert.deepEqual(
    inquiry.ledger(arc).loops.map((l) => l.turns.length),
    [2, 1],
  );
  assert.deepEqual(inquiry.arc(arc), arc);
});
