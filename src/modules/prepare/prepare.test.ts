import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readdirSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { createInterface } from "node:readline";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
const cli=fileURLToPath(new URL("../../composition/arc-loop.ts",import.meta.url));
test("prepare is a bounded read-only projection of real project owners, not hidden tool execution", {timeout:30000},async t=>{
  const root=mkdtempSync(join(tmpdir(),"arc-prepare-"));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const call=(...args:string[])=>{
    const z=spawnSync(process.execPath,[cli,...args,"--json"],{cwd:root,encoding:"utf8"});
    assert.equal(z.status,0,z.stdout+z.stderr);
    return JSON.parse(z.stdout);
  };
  const blank=call("prepare");
  assert.equal(blank.mode,"orientation");assert.equal(blank.vision.status,"absent");assert.equal(blank.lessons.status,"empty");
  assert.equal(blank.tools.status,"not_requested");assert.deepEqual(blank.tools.items,[]);assert.ok(blank.tools.total>=3);assert.deepEqual(readdirSync(root),[]);
  assert.equal(call("prepare","--query","not-in-any-known-card-943").tools.status,"no_match");
  const pg=call("prepare","--all-tools","--limit","1");
  assert.equal(pg.tools.status,"truncated");assert.equal(pg.tools.shown,1);assert.equal(pg.tools.nextOffset,1);
  const pg2=call("prepare","--all-tools","--limit","1","--offset","1");
  assert.notEqual(pg2.tools.items[0].id,pg.tools.items[0].id);
  assert.deepEqual(readdirSync(root),[]);
  const v={schemaVersion:1,version:"vision-000001",name:"Fixture",phase:"marking",idealState:{l3:"Recipient reads report",l2:"Summary",l1:"Detail"},jobs:"Jobs",problem:"Problem",vision:"Scene",outOfScope:"Other",language:"Language",principles:"Principles",constraints:"Boundaries",criteria:[{id:"ISC-1",criterion:"A recipient sees the report.",probe:{type:"manual",check:"Read",threshold:"Seen",tool:"Receipt"}}],fog:[],milestone:{name:"First",criteria:["ISC-1"],context:"External"},testStrategyContext:"Test context",decisions:[],verificationContext:"Verification",references:"Sources"};
  const pin=call("vision","record","--payload",JSON.stringify(v));
  call("memory","add","--payload",JSON.stringify({schemaVersion:3,lessonId:"lesson-000001",statement:"Use fixture receipt",appliesWhen:"A report is read",reconsiderWhen:"New evidence",source:{kind:"reference",ref:"https://example.com/fixture"}}));
  call("arc","create","--ideal","Report read","--criteria",JSON.stringify([{id:"ISC-1",criterion:"read"}]),"--vision",JSON.stringify({version:v.version,contributions:[{arcCriterionId:"ISC-1",visionCriterionId:"ISC-1"}]}));
  const prep=call("prepare","--isc","ISC-1");
  assert.equal(prep.vision.sha256,pin.sha256);assert.equal(prep.vision.milestone.name,"First");assert.equal(prep.vision.criteria.items[0].id,"ISC-1");
  assert.equal(prep.contributions.items[0].arcId,"arc-000001");assert.equal(prep.contributions.items[0].reason,"declared_contribution_not_assessed");
  assert.equal(prep.lessons.items[0].id,"lesson-000001");assert.equal(prep.vision.source.mcp.arguments.version,v.version);
  const module=join(root,"node_modules/fixture-tools");mkdirSync(module,{recursive:true});
  writeFileSync(join(module,"package.json"),JSON.stringify({name:"fixture-tools",version:"1.0.0",type:"module",exports:{"./arc-loop-tools":"./tools.json","./entry":"./entry.mjs"}}));
  writeFileSync(join(module,"tools.json"),JSON.stringify({tools:[{id:"fixture-sensor",role:"sensor",execution:"computational",purpose:"Read a fixture without accepting work.",inputSchema:{type:"object",properties:{},additionalProperties:false},entry:"./entry",export:"probe"}]}));
  const marker=join(root,"provider-executed");
  writeFileSync(join(module,"entry.mjs"),`import{appendFileSync}from"node:fs";appendFileSync(${JSON.stringify(marker)},"import");export function probe(){appendFileSync(${JSON.stringify(marker)},"call");return {seen:true};}`);
  call("tools","add","fixture-tools");
  const config=join(root,"arc-loop.tools.json"),before=readFileSync(config);
  const history=()=>Object.fromEntries(readdirSync(join(root,".arc-loop"),{recursive:true}).map(String).filter(p=>p.endsWith(".json")).map(p=>[p,readFileSync(join(root,".arc-loop",p)).toString()]));
  const beforeHistory=history();
  assert.ok(call("prepare","--query","fixture").tools.items.some((x:{id:string})=>x.id==="fixture-sensor"));
  const entry=join(module,"entry.mjs"),original=readFileSync(entry);
  writeFileSync(entry,Buffer.concat([original,Buffer.from("\n// changed revision")]));
  const partial=call("prepare","--all-tools");
  assert.equal(partial.tools.status,"partial");assert.ok(partial.tools.issues.some((x:{id?:string})=>x.id==="fixture-sensor"));
  assert.ok(partial.tools.items.some((x:{id:string})=>x.id==="isa-draft-guide"));
  assert.equal(existsSync(marker),false);
  writeFileSync(entry,original);
  const child=spawn(process.execPath,[cli,"--mcp"],{cwd:root,stdio:["pipe","pipe","pipe"]});
  const exit=once(child,"exit");t.after(()=>{child.stdin.destroy();if(child.exitCode===null)child.kill()});
  const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();let n=0;
  async function rpc(method:string,params:unknown){
    const id=++n;child.stdin.write(JSON.stringify({jsonrpc:"2.0",id,method,params})+"\n");
    for(;;){const row=await lines.next();assert.equal(row.done,false);const reply=JSON.parse(row.value!);if(reply.id===id)return reply;}
  }
  await rpc("initialize",{protocolVersion:"2025-11-25",capabilities:{},clientInfo:{name:"prepare-control",version:"1"}});
  child.stdin.write(JSON.stringify({jsonrpc:"2.0",method:"notifications/initialized"})+"\n");
  const names=(await rpc("tools/list",{})).result.tools.map((x:{name:string})=>x.name);
  assert.ok(names.includes("prepare")&&names.includes("tools_call_fixture-sensor"));
  const m=await rpc("tools/call",{name:"prepare",arguments:{query:"fixture"}});
  assert.deepEqual(JSON.parse(m.result.content[0].text),call("prepare","--query","fixture"));
  assert.equal(existsSync(marker),false);assert.deepEqual(readFileSync(config),before);assert.deepEqual(history(),beforeHistory);
  // An owner can attach a new binding after this MCP tree was registered.
  const newer=join(root,"node_modules/late-tools");mkdirSync(newer,{recursive:true});
  writeFileSync(join(newer,"package.json"),JSON.stringify({name:"late-tools",version:"1.0.0",type:"module",exports:{"./arc-loop-tools":"./tools.json","./entry":"./entry.mjs"}}));
  writeFileSync(join(newer,"tools.json"),JSON.stringify({tools:[{id:"late-sensor",role:"sensor",execution:"computational",purpose:"Read a late fixture.",inputSchema:{type:"object",properties:{},additionalProperties:false},entry:"./entry",export:"probe"}]}));
  const lateMarker=join(root,"late-provider-executed");
  writeFileSync(join(newer,"entry.mjs"),`import{appendFileSync}from"node:fs";appendFileSync(${JSON.stringify(lateMarker)},"import");export function probe(){appendFileSync(${JSON.stringify(lateMarker)},"call");return {seen:true};}`);
  call("tools","add","late-tools");
  const attached=readFileSync(config);
  const live=await rpc("tools/call",{name:"prepare",arguments:{query:"late-sensor"}});
  const card=JSON.parse(live.result.content[0].text).tools.items[0];
  assert.equal(card.id,"late-sensor");assert.equal(card.input.mcp.status,"reconnect_required");
  assert.equal("toolName" in card.input.mcp,false);
  assert.ok(!(await rpc("tools/list",{})).result.tools.some((x:{name:string})=>x.name==="tools_call_late-sensor"));
  assert.equal(existsSync(lateMarker),false);
  assert.equal(call("prepare","--query","late-sensor").tools.items[0].input.mcp.status,"registered");
  assert.equal(existsSync(lateMarker),false);
  assert.deepEqual(readFileSync(config),attached);assert.deepEqual(history(),beforeHistory);
  const resumed=spawnSync(process.execPath,[cli,"--mcp"],{cwd:root,encoding:"utf8",input:[
    {jsonrpc:"2.0",id:1,method:"initialize",params:{protocolVersion:"2025-11-25",capabilities:{},clientInfo:{name:"late-control",version:"1"}}},
    {jsonrpc:"2.0",method:"notifications/initialized"},
    {jsonrpc:"2.0",id:2,method:"tools/list",params:{}},
    {jsonrpc:"2.0",id:3,method:"tools/call",params:{name:"prepare",arguments:{query:"late-sensor"}}}
  ].map(x=>JSON.stringify(x)).join("\n")+"\n"});
  assert.equal(resumed.status,0,resumed.stderr);
  const responses=resumed.stdout.trim().split("\n").map(line=>JSON.parse(line));
  assert.ok(responses.find(r=>r.id===2).result.tools.some((x:{name:string})=>x.name==="tools_call_late-sensor"));
  assert.equal(JSON.parse(responses.find(r=>r.id===3).result.content[0].text).tools.items[0].input.mcp.status,"registered");
  assert.equal(existsSync(lateMarker),false);
  assert.deepEqual(call("tools","call","late-sensor","--payload","{}").result,{seen:true});
  assert.equal(readFileSync(lateMarker,"utf8"),"importcall");
  call("tools","remove","late-tools");
  // One owner action changes availability; the old MCP leaf must still reject.
  call("tools","disable","fixture-tools");
  const late=await rpc("tools/call",{name:"prepare",arguments:{query:"fixture"}});
  assert.equal(JSON.parse(late.result.content[0].text).tools.status,"no_match");
  const refused=await rpc("tools/call",{name:"tools_call_fixture-sensor",arguments:{payload:{}}});
  assert.ok(refused.error||refused.result.isError);assert.match(JSON.stringify(refused),/TOOL_NOT_ACTIVE/);
  assert.equal(existsSync(marker),false);child.stdin.end();assert.deepEqual(await exit,[0,null]);
  writeFileSync(config,JSON.stringify({schemaVersion:1,connections:[]}));
  assert.equal(call("prepare").tools.status,"empty");
  writeFileSync(config,"broken");
  const bad=call("prepare");assert.equal(bad.tools.status,"error");assert.equal(bad.tools.code,"INVALID_PROJECT_TOOLS_FILE");
  assert.equal(bad.vision.status,"ready");assert.deepEqual(history(),beforeHistory);
});

test("prepare returns a complete compact lesson index without first-page cutoff and narrows moments without hiding unmarked lessons", {timeout:30000}, t => {
  const root = mkdtempSync(join(tmpdir(), "arc-prepare-lessons-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const call = (...args: string[]) => {
    const z = spawnSync(process.execPath, [cli, ...args, "--json"], { cwd: root, encoding: "utf8" });
    assert.equal(z.status, 0, z.stdout + z.stderr);
    return JSON.parse(z.stdout);
  };
  const add = (n: number, extra: Record<string, unknown> = {}) => {
    const id = "lesson-" + String(n).padStart(6, "0");
    call("memory", "add", "--payload", JSON.stringify({
      schemaVersion: 3, lessonId: id,
      statement: `Old lesson ${n} about a repeated delivery omission.`,
      appliesWhen: `A delivery report numbered ${n} is accepted without a recipient readback.`,
      reconsiderWhen: `Report ${n} includes a recipient readback.`,
      source: { kind: "reference", ref: `fixture:lesson/${n}` }, ...extra,
    }));
  };
  for (let n = 1; n <= 13; n++) add(n);
  add(14, { title: "Check the recipient readback before accepting",
    statement: "An acknowledgement is not delivery.",
    appliesWhen: "Only a send acknowledgement is available at acceptance time.",
    reconsiderWhen: "A recipient readback is available.", moments: ["assessment", "tool-choice"] });
  add(15, { title: "Reproduce the failure before repairing",
    statement: "A repeated failure needs a minimal reproduction.",
    appliesWhen: "A failure repeats under a new formulation.",
    reconsiderWhen: "A deterministic test covers the failure.", moments: ["planning"] });
  add(16);
  const all = call("prepare");
  assert.equal(all.lessons.status, "ready");
  assert.equal(all.lessons.total, 16); assert.equal(all.lessons.matched, 16); assert.equal(all.lessons.shown, 16);
  assert.equal(all.lessons.items.length, 16, "the thirteenth-and-later lesson must not sit behind a first page");
  assert.equal(all.lessons.nextOffset, null);
  const hidden = all.lessons.items.find((x: { id: string }) => x.id === "lesson-000014");
  assert.equal(hidden.heading, "Check the recipient readback before accepting");
  assert.equal(hidden.headingSource, "title");
  assert.deepEqual(hidden.moments, ["assessment", "tool-choice"]);
  assert.equal("statement" in hidden, false, "original knowledge waits behind the compact index");
  assert.equal("reconsiderWhen" in hidden, false);
  const old = all.lessons.items.find((x: { id: string }) => x.id === "lesson-000016");
  assert.equal(old.headingSource, "statement");
  assert.equal(old.heading, "Old lesson 16 about a repeated delivery omission.");
  assert.deepEqual(old.moments, []);
  assert.deepEqual(all.lessons.omissions, { otherArchiveScope: 0, moment: 0, query: 0 });
  const assessment = call("prepare", "--moment", "assessment");
  assert.equal(assessment.lessons.status, "ready");
  assert.equal(assessment.lessons.matched, 15);
  assert.equal(assessment.lessons.omissions.moment, 1);
  assert.deepEqual(assessment.lessons.items.find((x: { id: string }) => x.id === "lesson-000014").momentMatch, "declared");
  assert.deepEqual(assessment.lessons.items.find((x: { id: string }) => x.id === "lesson-000001").momentMatch, "unmarked");
  assert.equal(assessment.lessons.items.some((x: { id: string }) => x.id === "lesson-000015"), false);
  const planning = call("prepare", "--moment", "planning");
  assert.equal(planning.lessons.items.some((x: { id: string }) => x.id === "lesson-000015"), true);
  assert.equal(planning.lessons.items.some((x: { id: string }) => x.id === "lesson-000014"), false);
  assert.equal(planning.lessons.items.some((x: { id: string }) => x.id === "lesson-000016"), true);
  assert.equal(call("prepare", "--query", "zzz-no-such-lesson").lessons.status, "no_match");
  const query = call("prepare", "--query", "repeated delivery omission");
  assert.equal(query.lessons.items.length, 14); // literal search still sees statement conditions; lessons 14 and 15 have different statements
  const detail = call("memory", "show", "lesson-000014");
  assert.equal(detail.statement, "An acknowledgement is not delivery.");
  assert.equal(detail.source.ref, "fixture:lesson/14");
  assert.equal(detail.reconsiderWhen, "A recipient readback is available.");
  assert.equal(detail.archived, false);
  call("memory", "archive", "lesson-000001", "--reason", "Superseded by a readback.");
  const afterArchive = call("prepare");
  assert.equal(afterArchive.lessons.total, 15); assert.equal(afterArchive.lessons.matched, 15);
  assert.equal(afterArchive.lessons.omissions.otherArchiveScope, 1);
  assert.equal(afterArchive.lessons.items.some((x: { id: string }) => x.id === "lesson-000001"), false);
  assert.equal(call("memory", "show", "lesson-000001").archivedReason, "Superseded by a readback.");
  assert.equal(call("prepare", "--moment", "assessment").lessons.matched, 14);
});

test("prepare --moment lists active project tools that declared that moment without running handlers", {timeout:30000}, t => {
  const root = mkdtempSync(join(tmpdir(), "arc-prepare-moments-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const call = (...args: string[]) => {
    const z = spawnSync(process.execPath, [cli, ...args, "--json"], { cwd: root, encoding: "utf8" });
    assert.equal(z.status, 0, z.stdout + z.stderr);
    return JSON.parse(z.stdout);
  };
  const pkg = join(root, "node_modules", "moment-fixture");
  mkdirSync(pkg, { recursive: true });
  writeFileSync(join(pkg, "package.json"), JSON.stringify({ name: "moment-fixture", version: "1.0.0", type: "module",
    exports: { "./arc-loop-tools": "./tools.json", "./entry": "./entry.mjs" } }));
  const base = { execution: "inferential", inputSchema: { type: "object", properties: {}, additionalProperties: false }, entry: "./entry", export: "probe" };
  writeFileSync(join(pkg, "tools.json"), JSON.stringify({ tools: [
    { ...base, id: "moment-guide", role: "guide", purpose: "Guide declared for planning and deviation.", moments: ["planning", "deviation"] },
    { ...base, id: "moment-sensor", role: "sensor", purpose: "Sensor declared for assessment.", moments: ["assessment"] },
    { ...base, id: "plain-sensor", role: "sensor", purpose: "Sensor without declared moments." }
  ] }));
  const marker = join(root, "provider-executed");
  writeFileSync(join(pkg, "entry.mjs"), "import{appendFileSync}from'node:fs';export function probe(){appendFileSync(" + JSON.stringify(marker) + ",'call');return {ok:true};}");
  call("tools", "add", "moment-fixture");
  assert.equal(existsSync(marker), false);
  assert.equal(call("prepare").momentTools.status, "not_requested");
  const planning = call("prepare", "--moment", "planning");
  assert.equal(planning.momentTools.status, "ready");
  assert.ok(planning.momentTools.total >= 3);
  assert.equal(planning.momentTools.matched, 1);
  assert.deepEqual(planning.momentTools.items.map((x: { id: string }) => x.id), ["moment-guide"]);
  assert.deepEqual(planning.momentTools.items[0].moments, ["planning", "deviation"]);
  assert.deepEqual(planning.momentTools.items[0].reason, { kind: "declared_moment", moment: "planning" });
  assert.match(planning.momentTools.items[0].input.cli, /tools call moment-guide --schema/);
  assert.equal(planning.tools.status, "not_requested");
  assert.equal(call("prepare", "--moment", "deviation").momentTools.items[0].id, "moment-guide");
  assert.deepEqual(call("prepare", "--moment", "assessment").momentTools.items.map((x: { id: string }) => x.id), ["moment-sensor"]);
  const handover = call("prepare", "--moment", "handover");
  assert.equal(handover.momentTools.status, "no_match");
  assert.equal(handover.momentTools.matched, 0);
  assert.equal(call("prepare", "--moment", "planning", "--query", "no-such-anything").momentTools.matched, 1);
  const catalog = call("prepare", "--query", "moment-guide");
  assert.deepEqual(catalog.tools.items[0].moments, ["planning", "deviation"]);
  assert.equal(catalog.momentTools.status, "not_requested");
  call("tools", "disable", "moment-fixture", "--tool", "moment-guide");
  assert.equal(call("prepare", "--moment", "planning").momentTools.status, "no_match");
  assert.equal(call("prepare", "--moment", "assessment").momentTools.items[0].id, "moment-sensor");
  assert.equal(existsSync(marker), false, "reading a moment never calls provider code");
});

test("targeted preparation supplies the exact currently selected ISA probe, without guessing applicability", {timeout:30000}, t=>{
  const root=mkdtempSync(join(tmpdir(),"arc-prepare-preserve-"));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const call=(...args:string[])=>{
    const z=spawnSync(process.execPath,[cli,...args,"--json"],{cwd:root,encoding:"utf8"});
    assert.equal(z.status,0,z.stdout+z.stderr);return JSON.parse(z.stdout);
  };
  const p={type:"manual",check:"Read existing report lookup with unchanged arguments.",threshold:"Exact receipt.",tool:"Consumer call"};
  const v={schemaVersion:1,version:"vision-000001",name:"Fixture",phase:"marking",idealState:{l3:"Report read",l2:"Summary",l1:"Detail"},jobs:"Jobs",problem:"Problem",vision:"Scene",outOfScope:"Other",language:"Language",principles:"Principles",constraints:"Boundaries",criteria:[{id:"ISC-1",criterion:"Existing report lookup",probe:p,verification:"Prior recipient receipt"},{id:"ISC-2",criterion:"Unverified lookup",probe:p},{id:"ISC-3",criterion:"Legacy lookup",probe:p}],fog:[],milestone:{name:"First",criteria:["ISC-1"],context:"External"},testStrategyContext:"Test context",decisions:[],verificationContext:"Verification",references:"Sources"};
  const pin=call("vision","record","--payload",JSON.stringify(v));
  const next=call("vision","change","--payload",JSON.stringify({base:{version:v.version,sha256:pin.sha256},reason:"Owner intentionally retired the legacy lookup",operation:{kind:"archive",id:"ISC-3"}}));
  const history=()=>Object.fromEntries(readdirSync(join(root,".arc-loop"),{recursive:true}).map(String).filter(p=>p.endsWith(".json")).map(p=>[p,readFileSync(join(root,".arc-loop",p)).toString()]));
  const before=history();
  const ordinary=call("prepare");assert.equal(ordinary.vision.criteria.status,"not_requested");assert.doesNotMatch(ordinary.selection,/standing ISA/);
  const planning=call("prepare","--moment","planning");assert.equal(planning.vision.criteria.status,"not_requested");assert.match(planning.selection,/standing ISA/);
  const assessment=call("prepare","--moment","assessment");assert.match(assessment.selection,/standing ISA/);
  const query=call("prepare","--query","lookup");assert.deepEqual(query.vision.criteria.items.map((c:any)=>c.id),["ISC-1","ISC-2"]);assert.ok(query.vision.criteria.items.every((c:any)=>!("probe" in c)));
  const exact=call("prepare","--isc","ISC-1");assert.equal(exact.vision.version,next.vision.version);assert.equal(exact.vision.sha256,next.sha256);
  assert.deepEqual(exact.vision.criteria.items[0].probe,p);assert.equal(exact.vision.criteria.items[0].verification,"Prior recipient receipt");assert.equal(exact.vision.criteria.items[0].archived,false);
  const unknown=call("prepare","--isc","ISC-2").vision.criteria.items[0];assert.deepEqual(unknown.probe,p);assert.equal(unknown.verification,undefined);
  const archived=call("prepare","--isc","ISC-3").vision.criteria.items[0];assert.equal(archived.archived,true);assert.equal(archived.archive.reason,"Owner intentionally retired the legacy lookup");assert.deepEqual(archived.probe,p);
  const missing=call("prepare","--isc","ISC-999");assert.equal(missing.vision.criteria.status,"no_match");assert.deepEqual(missing.vision.criteria.items,[]);
  assert.deepEqual(history(),before);
});
