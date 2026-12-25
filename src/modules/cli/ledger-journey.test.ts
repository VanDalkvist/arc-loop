import test from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { openStore } from "../artifact-store/index.ts";
import { createInquiry } from "../inquiry/index.ts";

const entry = fileURLToPath(new URL("../../composition/arc-loop.ts", import.meta.url));

test("an owner and a doer read the same frozen inquiry and exact historical facts, without rewriting history", { timeout: 30000 }, async t => {
  const cwd = mkdtempSync(join(tmpdir(), "arc-ledger-journey-"));
  t.after(() => rmSync(cwd, {force:true, recursive:true}));
  // An intentional different instrument represents a historical receipt.
  const store = openStore(cwd), inquiry = createInquiry(store, () => ({sourceSha256:"b".repeat(64)}), () => assert.fail("no lessons"));
  const ids = {arcId:"arc-000001",loopId:"loop-000001",turnId:"turn-000001"};
  const goal = "A subscriber reads the report.";
  const question = "Was the report actually read?";
  const plan = {
    schemaVersion:2, ...ids, goal,
    observation:"The request was accepted.", hypothesis:"Output was delivered.",
    alternative:"The request was merely queued.", intervention:"Inspect the recipient view.",
    falsifier:"The report cannot be read.",
    checks:[{id:"check-0001",criterion:"Request acknowledged."},{id:"check-0002",criterion:"Recipient reads output."}],
  };
  inquiry.open(ids.arcId, goal, [{id:"ISC-1",criterion:goal}]);
  inquiry.open("arc-000002", "A different goal.", [{id:"ISC-1",criterion:"A separate reader receives the requested document."}]);
  inquiry.openLoop(ids, question);
  inquiry.propose(plan);
  const a = inquiry.start({...ids,runId:"run-000001"},"report","rev1");
  const checks = [
    {id:"check-0001",outcome:"PASS",observed:"HTTP 202",evidence:"fixture:response/202"},
    {id:"check-0002",outcome:"NOT_RUN",reason:"The recipient was unavailable."},
  ];
  inquiry.record({...a.observations,checks});
  inquiry.start({...ids,runId:"run-000002"},"report","rev2");
  function snapshot() {
    return Object.fromEntries(readdirSync(join(cwd,".arc-loop"),{recursive:true}).map(String).sort().flatMap(name => {
      const file = join(cwd,".arc-loop",name);
      return statSync(file).isFile() ? [[name,readFileSync(file).toString("base64")]] : [];
    }));
  }
  const before = snapshot();
  const cli = (args:string[], code=0) => {
    const proc=spawnSync(process.execPath,[entry,...args,"--json"],{cwd,encoding:"utf8"});
    assert.equal(proc.status,code,proc.stdout+proc.stderr);
    return JSON.parse(proc.stdout);
  };
  const overview=cli(["arc","list"]);
  assert.deepEqual(overview.arcs.map((a: any)=>a.arcId),[ids.arcId,"arc-000002"]);
  assert.equal(overview.arcs[0].position.verdict,"unknown");
  const ledger=cli(["arc","show",ids.arcId]), loop=ledger.loops[0], turn=loop.turns[0];
  assert.equal(loop.question,question);
  for (const k of ["goal","observation","hypothesis","alternative","intervention","falsifier","checks"] as const) {
    assert.deepEqual(turn[k],plan[k]);
  }
  assert.equal(turn.runs[0].state,"HISTORICAL");
  assert.equal(turn.runs[0].status,"INCOMPLETE");
  assert.deepEqual(turn.runs[0].observations,checks);
  assert.equal(turn.runs[1].state,"AWAITING_RETURN");
  assert.equal(turn.runs[1].observations,null);
  assert.deepEqual(cli(["arc","show","arc-000002"]).loops,[]);
  cli(["arc","show","arc-999999"],2);
  assert.deepEqual(snapshot(),before);

  const child=spawn(process.execPath,[entry,"--mcp"],{cwd,stdio:["pipe","pipe","pipe"]});
  const exited=once(child,"exit"), lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();
  t.after(()=>{child.stdin.destroy(); if(child.exitCode===null) child.kill();});
  let id=0, stderr="";
  child.stderr.setEncoding("utf8"); child.stderr.on("data",v=>{stderr+=v;});
  async function rpc(method:string,params:unknown) {
    const requestId=++id;
    child.stdin.write(JSON.stringify({jsonrpc:"2.0",id:requestId,method,params})+"\n");
    for(;;) {
      const line=await lines.next();
      assert.equal(line.done,false,stderr);
      const reply=JSON.parse(line.value!);
      if(reply.id===requestId) return reply;
    }
  }
  assert.ok((await rpc("initialize",{protocolVersion:"2025-11-25",capabilities:{},clientInfo:{name:"ledger-journey",version:"1"}})).result);
  child.stdin.write(JSON.stringify({jsonrpc:"2.0",method:"notifications/initialized"})+"\n");
  const tools=await rpc("tools/list",{});
  assert.ok(tools.result.tools.some((x:{name:string})=>x.name==="arc_show"));
  const response=await rpc("tools/call",{name:"arc_show",arguments:{arc:ids.arcId}});
  assert.equal(response.result.isError??false,false,JSON.stringify(response));
  const shown=response.result.structuredContent??JSON.parse(response.result.content[0].text);
  assert.deepEqual(response.result._meta?.cta?{...shown,cta:response.result._meta.cta}:shown,ledger);
  child.stdin.end();
  assert.deepEqual(await exited,[0,null],stderr);
  assert.deepEqual(snapshot(),before);
});
