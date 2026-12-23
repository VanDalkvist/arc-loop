import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, existsSync, statSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createInquiry } from "../inquiry/index.ts";
import { openStore } from "../artifact-store/index.ts";
import { createMemory, readProjectLesson } from "./index.ts";
import { bytes, validate } from "../records/index.ts";

test("project learning spans arcs, survives archival, and does not attest opaque sources", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "arc-memory-")); t.after(() => rmSync(dir, {recursive:true, force:true}));
  const store = openStore(dir), memory = createMemory(store, () => assert.fail("a reference cannot run or fetch anything"));
  assert.deepEqual(memory.list(), { entries: [] });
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
