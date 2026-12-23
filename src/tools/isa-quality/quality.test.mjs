import test from "node:test";
import assert from "node:assert/strict";
import { guide, review } from "./entry.mjs";
const compound={idealState:"The user can read a report and can reopen it later",criteria:[{id:"ISC-1",criterion:"The recipient reads the result and reopens it tomorrow"}],fog:[{id:"F-1",question:"How long must access remain valid?"}]};
test("guide prepares independent falsifiers and keeps unknowns separate",()=>{
 const g=guide(); assert.equal(g.example.criteria.length,2);
 assert.equal(g.example.criteria.every(c=>c.probe.threshold),true);
 assert.equal(g.example.fog.length,1); assert.ok(g.steps.some(s=>s.includes("A может пройти")));
 assert.equal("verdict" in g,false);
});
test("review anchors a user's semantic split test to an exact criterion and exposes concrete draft gaps",()=>{
 const original=JSON.stringify(compound);const r=review(compound);
 assert.equal(r.criterionQuestions[0].criterion,compound.criteria[0].criterion);
 assert.equal(r.criterionQuestions[0].criterionId,"ISC-1");
 assert.ok(r.criterionQuestions[0].questions[0].includes("разные результаты"));
 assert.deepEqual(r.observedStructure.missingProbeFields,[{criterionId:"ISC-1",fields:["type","check","threshold","tool"]}]);
 assert.equal(r.observedStructure.unresolvedFog[0].id,"F-1");
 assert.equal("verdict" in r,false);assert.equal(JSON.stringify(compound),original);
 const refined={idealState:compound.idealState,criteria:[{id:"ISC-1",criterion:"Recipient reads output",probe:{type:"manual",check:"Open report",threshold:"readable",tool:"browser"}},{id:"ISC-2",criterion:"Recipient reopens output tomorrow",probe:{type:"manual",check:"Open report the next day",threshold:"readable",tool:"browser"}}]};
 const newer=review(refined);assert.equal(newer.criterionQuestions.length,2);
 assert.deepEqual(newer.observedStructure.missingProbeFields,[]);assert.deepEqual(newer.observedStructure.unresolvedFog,[]);
 assert.equal("verdict" in newer,false);
 assert.deepEqual(review({...refined,criteria:[refined.criteria[0],refined.criteria[0]]}).observedStructure.duplicateCriteriaIds,["ISC-1"]);
});
