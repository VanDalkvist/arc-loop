import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { openStore } from "../artifact-store/index.ts";
import { createInquiry } from "./index.ts";
import { createVision, type Vision } from "../vision/index.ts";
import { createArcOutcomes } from "../arc-outcome/index.ts";
import { digest } from "../records/index.ts";

const initial: Vision = {
  schemaVersion:1, version:"vision-000001", name:"A small project", phase:"marking",
  idealState:{l3:"A recipient can find the verified report.",l2:"A useful summary.",l1:"An original report and its receipt."},
  jobs:"A recipient needs the original report.", problem:"An unverifiable message.", vision:"A trustworthy readback.",
  outOfScope:"Automated approval.",language:"Receipt names an actual observed return.",principles:"Original facts.",
  constraints:"Do not change a sealed record.",criteria:[
    {id:"ISC-12",criterion:"A recipient can read the original report.",probe:{type:"manual",check:"Open the report",threshold:"Read",tool:"Receipt"}},
    {id:"ISC-14",criterion:"Past records remain available.",probe:{type:"manual",check:"Compare bytes",threshold:"Equal",tool:"Digest"}},
  ], fog:[], milestone:{name:"First",criteria:["ISC-14"],context:"Historical accuracy."},
  testStrategyContext:"Observe a real copy.",decisions:[],verificationContext:"None yet.",references:"Synthetic external project.",
};
const local = [{id:"ISC-1",criterion:"Next editor can open the report."},{id:"ISC-2",criterion:"Previous copy remains readable."}];
const pin = (version: string, sha256: string) => ({version,sha256,contributions:[
  {arcCriterionId:"ISC-1",visionCriterionId:"ISC-12"},{arcCriterionId:"ISC-2",visionCriterionId:"ISC-14"},
]});
const ids = {arcId:"arc-000001",loopId:"loop-000001",turnId:"turn-000001",runId:"run-000001"};
const goal="The next editor can read the original report.";

test("an arc pins exact local-to-VISION contributions, with no global update on a local reached decision", t=>{
  const cwd=mkdtempSync(join(tmpdir(),"arc-vision-link-")); t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const store=openStore(cwd), vision=createVision(store), a=vision.record(initial);
  const inquiry=createInquiry(store,()=>({sourceSha256:"b".repeat(64)}),()=>undefined,version=>vision.show(version));
  const outcomes=createArcOutcomes(store,inquiry);
  const original=pin(a.vision.version,a.sha256);
  const bad: readonly [unknown,RegExp][]=[
    [{...original,version:"vision-000999"},/UNKNOWN_VISION_VERSION/],
    [{...original,sha256:"0".repeat(64)},/VISION_PIN_MISMATCH/],
    [{...original,contributions:[{arcCriterionId:"ISC-999",visionCriterionId:"ISC-12"}]},/UNKNOWN_LOCAL_ISC/],
    [{...original,contributions:[{arcCriterionId:"ISC-1",visionCriterionId:"ISC-999"}]},/UNKNOWN_VISION_ISC/],
    [{...original,contributions:[original.contributions[0],original.contributions[0]]},/INVALID_ARC/],
    [{...original,contributions:[]},/INVALID_ARC/],
    [{...original,verification:"forged"},/INVALID_ARC/],
  ];
  for (const [invalid,error] of bad){
    assert.throws(()=>inquiry.open(ids.arcId,goal,local,invalid),error);
    assert.equal(existsSync(join(cwd,".arc-loop","arcs",ids.arcId)),false);
  }
  const created=inquiry.open(ids.arcId,goal,local,original);
  assert.deepEqual(outcomes.overview(ids.arcId).arcs[0]?.vision,original);
  assert.deepEqual(inquiry.ledger(ids).vision,original);
  const arcFile=join(cwd,".arc-loop","arcs",ids.arcId,"arc.json"), arcBefore=readFileSync(arcFile);
  const loop=inquiry.openLoop(ids,"Can the recipient read it?");
  assert.equal(loop.arcSha256,digest(created));
  const checks=local.map((x,i)=>({id:"check-000"+(i+1),criterion:x.criterion}));
  inquiry.propose({schemaVersion:2,...Object.fromEntries(Object.entries(ids).filter(([k])=>k!=="runId")),
    goal,observation:"One message was sent.",hypothesis:"The report was received.",alternative:"It was only sent.",
    intervention:"Read the receiver's view.",falsifier:"No receipt.",checks});
  const started=inquiry.start(ids,"synthetic project","revision-1");
  const returned=inquiry.record({...started.observations,checks:checks.map(({id})=>({id,outcome:"PASS",observed:"Readback matched.",evidence:"fixture:receipt"}))});
  const resultSha256=digest(returned);
  inquiry.decide({schemaVersion:2,...ids,decisionId:"decision-000001",resultSha256,decision:"Accept local check.",reason:"Local facts only."});
  const localAssessment=outcomes.assess({schemaVersion:3,arcId:ids.arcId,decisionId:"decision-000001",verdict:"reached",
    summary:"Two local conditions observed.",evidence:checks.map(({id:checkId},i)=>({...ids,criterionId:local[i].id,checkId,resultSha256}))});
  assert.equal(localAssessment.verdict,"reached");
  assert.deepEqual(vision.show(),a);
  assert.deepEqual(vision.show().progress,{reached:0,total:2});
  const firstPath=join(cwd,".arc-loop","vision","versions",a.vision.version,"vision.json"), firstBytes=readFileSync(firstPath);
  const second=vision.record({...initial,version:"vision-000002",previous:{version:a.vision.version,sha256:a.sha256},
    criteria:[{...initial.criteria[0],archive:{reason:"Different approach wanted."}},initial.criteria[1],
      {id:"ISC-15",criterion:"A new recipient can find the result.",probe:{type:"manual",check:"Find",threshold:"Found",tool:"Receipt"}}]});
  const secondPath=join(cwd,".arc-loop","vision","versions",second.vision.version,"vision.json"), secondBytes=readFileSync(secondPath);
  assert.deepEqual(vision.show(),second);
  assert.deepEqual(outcomes.overview(ids.arcId).arcs[0]?.vision,original);
  assert.deepEqual(outcomes.overview(ids.arcId).arcs[0]?.position.verdict,"reached");
  assert.deepEqual(inquiry.open(ids.arcId,goal,local,original),created);
  assert.throws(()=>inquiry.open("arc-000002",goal,local,pin(second.vision.version,second.sha256)),/VISION_ISC_ARCHIVED_AT_PIN/);
  const fresh={version:second.vision.version,sha256:second.sha256,contributions:[{arcCriterionId:"ISC-1",visionCriterionId:"ISC-15"}]};
  inquiry.open("arc-000002",goal,local,fresh);
  assert.deepEqual(outcomes.overview("arc-000002").arcs[0]?.vision,fresh);
  assert.deepEqual(inquiry.ledger(ids).vision,original);
  assert.deepEqual(readFileSync(firstPath),firstBytes); assert.deepEqual(readFileSync(secondPath),secondBytes);
  assert.deepEqual(readFileSync(arcFile),arcBefore);
  assert.deepEqual(vision.show(second.vision.version).progress,{reached:0,total:2});
  assert.equal(inquiry.verify(ids).status,"SATISFIED");
});
test("an independent project has no invented parent; a missing port cannot certify a binding",t=>{
 const cwd=mkdtempSync(join(tmpdir(),"arc-vision-local-"));t.after(()=>rmSync(cwd,{recursive:true,force:true}));
 const store=openStore(cwd), inquiry=createInquiry(store,()=>({sourceSha256:"b".repeat(64)}),()=>undefined);
 assert.throws(()=>inquiry.open(ids.arcId,goal,local,pin("vision-000001","a".repeat(64))),/VISION_READ_UNAVAILABLE/);
 assert.equal(existsSync(join(cwd,".arc-loop")),false);
 const a=inquiry.open(ids.arcId,goal,local);
 assert.deepEqual(a,{schemaVersion:4,arcId:ids.arcId,idealState:goal,criteria:local});
 assert.equal("vision" in inquiry.ledger(ids),false);
 assert.equal("vision" in createArcOutcomes(store,inquiry).overview(ids.arcId).arcs[0],false);
});

test("public CLI and native MCP share the same optional typed VISION binding", {timeout:30000}, async t=>{
  const cwd=mkdtempSync(join(tmpdir(),"arc-vision-surface-")); t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const entry=fileURLToPath(new URL("../../composition/arc-loop.ts",import.meta.url));
  const cli=(argv:string[],code=0)=>{
    const p=spawnSync(process.execPath,[entry,...argv,"--json"],{cwd,encoding:"utf8"});
    assert.equal(p.status,code,p.stdout+p.stderr);
    return JSON.parse(p.stdout);
  };
  const v=cli(["vision","record","--payload",JSON.stringify(initial)]);
  const binding=pin(v.vision.version,v.sha256);
  const schema=cli(["arc","create","--schema"]);
  assert.ok(schema.options.properties.vision);
  cli(["arc","create","--ideal",goal,"--criteria",JSON.stringify(local),"--vision",JSON.stringify({...binding,sha256:"0".repeat(64)})],2);
  assert.equal(existsSync(join(cwd,".arc-loop","arcs",ids.arcId)),false);
  const child=spawn(process.execPath,[entry,"--mcp"],{cwd,stdio:["pipe","pipe","pipe"]});
  const exited=once(child,"exit"), lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();
  t.after(()=>{child.stdin.destroy(); if(child.exitCode===null) child.kill();});
  let id=0;
  async function rpc(method:string,params:unknown){
    const requestId=++id;
    child.stdin.write(JSON.stringify({jsonrpc:"2.0",id:requestId,method,params})+"\n");
    for(;;){
      const line=await lines.next(); assert.equal(line.done,false);
      const reply=JSON.parse(line.value!);
      if(reply.id===requestId) return reply;
    }
  }
  await rpc("initialize",{protocolVersion:"2025-11-25",capabilities:{},clientInfo:{name:"vision-binding",version:"1"}});
  child.stdin.write(JSON.stringify({jsonrpc:"2.0",method:"notifications/initialized"})+"\n");
  const tools=await rpc("tools/list",{});
  const openSchema=tools.result.tools.find((x:{name:string})=>x.name==="arc_create").inputSchema;
  assert.ok(JSON.stringify(openSchema.properties.vision).includes("contributions"));
  assert.ok(!openSchema.required?.includes("vision"));
  const opened=await rpc("tools/call",{name:"arc_create",arguments:{ideal:goal,criteria:local,vision:{version:binding.version,contributions:binding.contributions}}});
  assert.equal(opened.result.isError??false,false);
  assert.deepEqual((opened.result.structuredContent ?? JSON.parse(opened.result.content[0].text)).vision,binding);
  assert.deepEqual(cli(["arc","list"]).arcs[0].vision,binding);
  assert.deepEqual(cli(["arc","show",ids.arcId]).vision,binding);
  assert.deepEqual(cli(["vision","show",v.vision.version]),v);
  child.stdin.end(); await exited; assert.equal(child.exitCode,0);
});
