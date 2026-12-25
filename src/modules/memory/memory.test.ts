import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, existsSync, statSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createInquiry } from "../inquiry/index.ts";
import { openStore } from "../artifact-store/index.ts";
import { createMemory, readProjectLesson } from "./index.ts";
import type { LessonMoment } from "../records/index.ts";
import { bytes, validate } from "../records/index.ts";

test("project learning spans arcs, survives archival, and does not attest opaque sources", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "arc-memory-")); t.after(() => rmSync(dir, {recursive:true, force:true}));
  const store = openStore(dir), memory = createMemory(store, () => assert.fail("a reference cannot run or fetch anything"));
  assert.deepEqual(memory.list(), { entries: [], total: 0, matched: 0, scope: { archived: false, query: null, moment: null }, omissions: { otherArchiveScope: 0, moment: 0, query: 0 } });
  assert.equal(existsSync(join(dir, ".arc-loop")), false);
  const lesson = {
    schemaVersion: 3, lessonId: "lesson-000005", statement: "Delivery needs a recipient readback.",
    appliesWhen: "Only an acknowledgement is available.", reconsiderWhen: "The receipt includes recipient evidence.",
    source: { kind: "reference", ref: "case:internal/42" },
  };
  for (const bad of [{...lesson, appliesWhen: " "}, {...lesson, source: {kind:"reference",ref:" "}},
    {...lesson, source:{kind:"reference",ref:"case:42", resultSha256:"0".repeat(64)}},
    {...lesson, source:undefined}, {...lesson, working:true}, {...lesson, arcId:"arc-000001"}])
    assert.throws(() => memory.add(bad), /INVALID_LESSON/);
  assert.equal(existsSync(join(dir, ".arc-loop")), false);
  assert.throws(() => memory.archive("lesson-000099", "unseen"), /ENOENT/);
  assert.deepEqual(memory.add(lesson), lesson);
  const file=join(dir, ".arc-loop","memory",lesson.lessonId,"lesson.json"), initial=statSync(file).ino;
  assert.deepEqual(memory.add(lesson), lesson);
  assert.throws(() => memory.add({...lesson, statement:"rewritten"}), /CONFLICT/);
  assert.deepEqual(memory.list(false, "ACKNOWLEDGEMENT").entries, [lesson]);
  assert.deepEqual(memory.list(false, "elsewhere").entries, []);
  assert.throws(() => memory.archive(lesson.lessonId, " "), /INVALID_ARCHIVE/);
  const archived = memory.archive(lesson.lessonId, "This surface retired.");
  assert.deepEqual(memory.archive(lesson.lessonId, "This surface retired."), archived);
  assert.throws(() => memory.archive(lesson.lessonId, "edited archive"), /CONFLICT/);
  assert.deepEqual(memory.list().entries, []);
  assert.deepEqual(memory.list(true, "surface").entries, [{...lesson, archivedReason:"This surface retired."}]);
  assert.deepEqual(readProjectLesson(store, lesson.lessonId), lesson);
  assert.equal(readFileSync(file, "utf8"), bytes(lesson)); assert.equal(statSync(file).ino, initial);
  assert.equal(existsSync(join(dir,".arc-loop","arcs")), false);
  assert.throws(() => validate("lesson", {...lesson, schemaVersion:2}), /INVALID_LESSON/);
});

test("compact lesson index shows headings and conditions first, keeps old lessons, and narrows moments without hiding unmarked records", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "arc-lesson-index-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const store = openStore(dir), memory = createMemory(store, () => assert.fail("not a run-backed lesson"));
  const old = {
    schemaVersion: 3, lessonId: "lesson-000001", statement: "Check the installed entry before publishing.",
    appliesWhen: "A package is about to be published.", reconsiderWhen: "The entry is checked by CI.",
    source: { kind: "reference", ref: "fixture:old" },
  };
  const titled = {
    ...old, lessonId: "lesson-000002", title: "Read delivery before accepting",
    statement: "An acknowledgement is not a delivery.", appliesWhen: "Only a send acknowledgement is available.",
    reconsiderWhen: "A recipient readback is available.", moments: ["tool-choice", "assessment"],
  };
  const other = {
    ...old, lessonId: "lesson-000003", title: "Reproduce the failure first", statement: "A repeat needs a minimal reproduction.",
    appliesWhen: "A failure is repeated.", reconsiderWhen: "The failure is covered by a deterministic test.", moments: ["planning"],
  };
  memory.add(old); memory.add(titled); memory.add(other);
  const all = memory.index();
  assert.equal(all.total, 3); assert.equal(all.matched, 3);
  assert.deepEqual(all.entries.map(e => e.id), ["lesson-000001", "lesson-000002", "lesson-000003"]);
  assert.equal(all.entries[0].heading, old.statement); assert.equal(all.entries[0].headingSource, "statement");
  assert.equal(all.entries[1].heading, titled.title); assert.equal(all.entries[1].headingSource, "title");
  assert.equal("statement" in all.entries[1], false, "heading and conditions come before the original knowledge");
  assert.equal("source" in all.entries[1], false); assert.equal("reconsiderWhen" in all.entries[1], false);
  assert.deepEqual(all.entries[1].moments, ["tool-choice", "assessment"]);
  assert.deepEqual(all.omissions, { otherArchiveScope: 0, moment: 0, query: 0 });
  const assessment = memory.index({ moment: "assessment" });
  assert.deepEqual(assessment.entries.map(e => [e.id, e.momentMatch]), [["lesson-000001", "unmarked"], ["lesson-000002", "declared"]]);
  assert.equal(assessment.omissions.moment, 1);
  assert.deepEqual(assessment.scope, { archived: false, query: null, moment: "assessment" });
  const full = memory.list(false, "", "assessment");
  assert.equal(full.total, 3); assert.equal(full.matched, 2);
  assert.deepEqual(full.scope, assessment.scope); assert.deepEqual(full.omissions, assessment.omissions);
  assert.deepEqual(full.entries.map(e => e.lessonId), ["lesson-000001", "lesson-000002"]);
  assert.equal(full.entries[1].statement, titled.statement); assert.equal(full.entries[1].reconsiderWhen, titled.reconsiderWhen);
  assert.deepEqual(memory.index({ moment: "handover" }).entries.map(e => e.id), ["lesson-000001"]);
  const query = memory.index({ query: "ACKNOWLEDGEMENT" });
  assert.deepEqual(query.entries.map(e => e.id), ["lesson-000002"]); assert.equal(query.omissions.query, 2);
  assert.throws(() => memory.index({ moment: "not-a-moment" as LessonMoment }), /INVALID_LESSON_MOMENT/);
  assert.throws(() => memory.list(false, "", "not-a-moment" as LessonMoment), /INVALID_LESSON_MOMENT/);
  assert.throws(() => memory.add({ ...old, lessonId: "lesson-000004", moments: [] }), /INVALID_LESSON/);
  assert.throws(() => memory.add({ ...old, lessonId: "lesson-000004", moments: ["planning", "planning"] }), /INVALID_LESSON/);
  assert.throws(() => memory.add({ ...old, lessonId: "lesson-000004", moments: ["unknown"] }), /INVALID_LESSON/);
  assert.deepEqual(memory.show("lesson-000001"), { ...old, archived: false });
  memory.archive("lesson-000002", "The interface changed.");
  assert.deepEqual(memory.index().entries.map(e => e.id), ["lesson-000001", "lesson-000003"]);
  assert.equal(memory.index().omissions.otherArchiveScope, 1);
  assert.equal(memory.index({ archived: true }).entries[0].archivedReason, "The interface changed.");
  const archived = memory.show("lesson-000002");
  assert.equal(archived.archived, true); assert.equal(archived.archivedReason, "The interface changed.");
  assert.equal(archived.statement, titled.statement); assert.deepEqual(archived.source, titled.source);
  assert.equal(memory.show("lesson-000001").statement, old.statement);
  assert.throws(() => memory.show("lesson-000099"), /ENOENT/);
});

test("two independent arcs can cite one project lesson; archiving never invalidates old turns", (t) => {
  const dir=mkdtempSync(join(tmpdir(),"arc-two-owners-")); t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const store=openStore(dir), memory=createMemory(store, () => assert.fail("not a run-backed lesson"));
  const inquiry=createInquiry(store,()=>assert.fail("no evaluations in this case"),id=>readProjectLesson(store,id));
  const id="lesson-000003";
  memory.add({schemaVersion:3,lessonId:id,statement:"A stated effect needs an observation at the recipient.",
    appliesWhen:"A receipt is being used as a proxy.",reconsiderWhen:"The receipt measures the recipient's action.",
    source:{kind:"reference",ref:"fixture:report/123"}});
  for (const arcId of ["arc-000007","arc-000023"]) {
    inquiry.open(arcId,"A person can open their report.", [{ id: "ISC-1", criterion: "The intended reader can open the report." }]);
    const k={arcId,loopId:"loop-000001",turnId:"turn-000001"};
    inquiry.openLoop(k,"Can a recipient open the output?");
    const p={schemaVersion:2,...k,goal:"Recipient reads output.",observation:"A receipt exists.",
      hypothesis:"A receipt is sufficient.",alternative:"It only confirms submission.",intervention:"Read the output.",
      falsifier:"The report cannot be opened.",checks:[{id:"check-0001",criterion:"Recipient opens output."}]};
    assert.throws(()=>inquiry.propose({...p,lessonRefs:["lesson-999999"]}),/ENOENT/);
    const plan=inquiry.propose({...p,lessonRefs:[id]});
    assert.deepEqual(plan.plan.lessonRefs,[id]);
  }
  memory.archive(id,"The interface changed.");
  for(const arcId of ["arc-000007","arc-000023"])
    assert.deepEqual(inquiry.ledger({arcId}).loops[0].turns[0].lessonRefs,[id]);
  assert.deepEqual(memory.list().entries,[]);
  assert.equal(memory.list(true).entries.length,1);
});
