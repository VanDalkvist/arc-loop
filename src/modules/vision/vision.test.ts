import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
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

test("explicit intentions preserve untouched criteria, old verification and exact parent under competing edits",()=>{
  const base=mkdtempSync(join(tmpdir(),"vision-change-"));
  try{
    const v=createVision(openStore(base));
    const first=v.record(initial);
    const pin={version:first.vision.version,sha256:first.sha256};
    const request={base:pin,reason:"Environment changed",operation:{kind:"revoke",id:"ISC-1"}};
    const second=v.change(request);
    assert.deepEqual(second.progress,{reached:0,total:2});
    assert.equal(second.vision.criteria[0].archive,undefined);
    assert.equal(v.show(pin.version).vision.criteria[0].verification,"Pinned observation");
    assert.deepEqual(v.change(request),second);
    assert.throws(()=>v.change({...request,reason:"Other editor"}),/CONFLICT/);
    const b={version:second.vision.version,sha256:second.sha256};
    assert.throws(()=>v.change({base:b,reason:"not sold",operation:{kind:"archive",id:"ISC-1"}}),/INVALID_MILESTONE_CRITERION/);
    const third=v.change({base:b,reason:"New requirement",operation:{kind:"replace",id:"ISC-1",criterion:{id:"ISC-3",criterion:"User can edit",probe:initial.criteria[0].probe},milestone:{...initial.milestone,criteria:["ISC-3"]}}});
    assert.equal(third.vision.criteria[0].archive?.reason,"New requirement; replacement: ISC-3");
    assert.equal(third.vision.criteria[2].verification,undefined);
    assert.deepEqual(third.vision.criteria[1],initial.criteria[1]);
    const b3={version:third.vision.version,sha256:third.sha256};
    const fourth=v.change({base:b3,reason:"Better wording",operation:{kind:"revise",idealState:{...initial.idealState,l3:"New overall direction"}}});
    assert.deepEqual(fourth.vision.criteria,third.vision.criteria);
    const b4={version:fourth.vision.version,sha256:fourth.sha256};
    const fifth=v.change({base:b4,reason:"Measured",operation:{kind:"confirm",id:"ISC-3",verification:"Receipt B"}});
    assert.deepEqual(fifth.progress,{reached:1,total:2});
    assert.throws(()=>v.record(JSON.parse(JSON.stringify({...fifth.vision,version:"vision-000006",previous:{version:fifth.vision.version,sha256:fifth.sha256},criteria:fifth.vision.criteria.map(c=>c.id==="ISC-3"?{...c,verification:undefined}:c)}))),/MISSING_REVOCATION_REASON/);
  }finally{rmSync(base,{recursive:true,force:true})}
});

test("new IDs cannot arrive verified through full snapshot; bootstrap and historical read retain claims",()=>{
  const base=mkdtempSync(join(tmpdir(),"vision-admission-"));
  try{
    const v=createVision(openStore(base)), first=v.record(initial);
    const newCriterion={...initial.criteria[0],id:"ISC-3",criterion:"Different outcome"};
    const proposed={...initial,version:"vision-000002",previous:{version:first.vision.version,sha256:first.sha256},
      criteria:[{...initial.criteria[0],archive:{reason:"Replacement"}},initial.criteria[1],newCriterion],
      milestone:{...initial.milestone,criteria:["ISC-3"]}};
    assert.throws(()=>v.record(proposed),/NEW_VISION_CRITERION_VERIFIED:ISC-3/);
    assert.deepEqual(v.show(),first);
    const {verification,...unconfirmed}=newCriterion;
    const second=v.record({...proposed,criteria:[...proposed.criteria.slice(0,2),unconfirmed]});
    assert.equal(second.progress.reached,0);
    const confirmed=v.change({base:{version:second.vision.version,sha256:second.sha256},reason:"Separate observation",operation:{kind:"confirm",id:"ISC-3",verification:"Fresh receipt"}});
    assert.equal(confirmed.progress.reached,1);
    assert.deepEqual(v.show(first.vision.version),first);
  }finally{rmSync(base,{recursive:true,force:true})}
});

test("only empty expected trailing reservation is recoverable; gaps and unexpected contents fail",()=>{
  const base=mkdtempSync(join(tmpdir(),"vision-reservation-"));
  try {
    const v=createVision(openStore(base)),first=v.record(initial);
    const versions=join(base,".arc-loop/vision/versions");
    const slot=join(versions,"vision-000002");
    mkdirSync(slot);
    assert.deepEqual(v.show(),first);
    assert.deepEqual(v.show(first.vision.version),first);
    assert.throws(()=>v.show("vision-000002"),/UNKNOWN_VISION_VERSION/);
    const request={base:{version:first.vision.version,sha256:first.sha256},reason:"Resume",operation:{kind:"add",criterion:{id:"ISC-3",criterion:"A separate promise",probe:initial.criteria[0].probe}}};
    const second=v.change(request);
    assert.deepEqual(v.change(request),second);
    mkdirSync(join(versions,"vision-000004"));
    assert.throws(()=>v.show(),/MISSING_VISION_REVISION/);
    rmSync(join(versions,"vision-000004"),{recursive:true});
    const third=join(versions,"vision-000003"); mkdirSync(third);writeFileSync(join(third,"unexpected.txt"),"unpublished or corrupt");
    assert.throws(()=>v.show());
    rmSync(third,{recursive:true});
    mkdirSync(third);mkdirSync(join(versions,"vision-000004"));
    assert.throws(()=>v.show(),/MISSING_VISION_REVISION/);
  }finally{rmSync(base,{recursive:true,force:true})}
});
