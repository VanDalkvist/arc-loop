import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createVision, type Vision } from "./index.ts";
import { openStore } from "../artifact-store/index.ts";

const initial: Vision = {
  schemaVersion: 1, version: "vision-000001", name: "Project", phase: "marking",
  idealState:{l3:"Goal", l2:"Summary", l1:"Detail"}, jobs:"Jobs", problem:"Problem",
  vision:"Scene", outOfScope:"Other", language:"Language", principles:"Principles", constraints:"Boundaries",
  criteria:[{id:"ISC-1",criterion:"A recipient sees the report.",probe:{type:"manual",check:"Read",threshold:"Seen",tool:"Receipt"},verification:"Pinned observation"},{id:"ISC-2",criterion:"A user returns.",probe:{type:"manual",check:"Return",threshold:"Seen",tool:"Receipt"}}],
  fog:["Unknown"],milestone:{name:"First",criteria:["ISC-1"],context:"External"},
  testStrategyContext:"Test context",decisions:[],verificationContext:"Verification",references:"Sources",
};
test("versioned ISA retains the original byte-for-byte, rejects reword/delete/reuse, and supports archive/add",()=>{
  const base=mkdtempSync(join(tmpdir(),"vision-"));
  try {
    const v=createVision(openStore(base));
    assert.throws(()=>v.show(),/NO_VISION/);
    const first=v.record(initial);
    const file=join(base,".arc-loop/vision/versions/vision-000001/vision.json");
    const original=readFileSync(file);
    const second: Vision={...initial,version:"vision-000002",previous:{version:initial.version,sha256:first.sha256},criteria:[initial.criteria[0],{...initial.criteria[1],archive:{reason:"Different outcome"}},{id:"ISC-3",criterion:"A user saves time.",probe:{type:"manual",check:"Compare",threshold:"Lower",tool:"timing"}}]};
    assert.throws(()=>v.record({...second,criteria:[{...initial.criteria[0],criterion:"Different"}]}),/IMMUTABLE/);
    assert.throws(()=>v.record({...second,criteria:[initial.criteria[0]]}),/IMMUTABLE/);
    assert.throws(()=>v.record({...second,criteria:[{...initial.criteria[0],probe:{...initial.criteria[0].probe,threshold:"New"}},initial.criteria[1]]}),/IMMUTABLE/);
    assert.throws(()=>v.record({...second,previous:{version:initial.version,sha256:"a".repeat(64)}}),/INVALID_VISION_PARENT/);
    const stored=v.record(second);
    assert.deepEqual(stored.progress,{reached:1,total:2});
    assert.deepEqual(stored.milestoneProgress,{reached:1,total:1});
    assert.deepEqual(v.record(second),stored);
    assert.throws(()=>v.record({...second,name:"different"}),/CONFLICT/);
    assert.throws(()=>v.record({...second,version:"vision-000003",previous:{version:second.version,sha256:stored.sha256},criteria:[initial.criteria[0],initial.criteria[1],second.criteria[2]]}),/ARCHIVED/);
    const another=createVision(openStore(base));
    assert.deepEqual(another.show(initial.version),first);
    assert.deepEqual(another.show(),stored);
    assert.deepEqual(readFileSync(file),original);
  } finally {rmSync(base,{recursive:true,force:true});}
});
