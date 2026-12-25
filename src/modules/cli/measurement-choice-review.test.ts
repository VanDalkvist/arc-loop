import test from "node:test";
import assert from "node:assert/strict";
import {spawn,spawnSync} from "node:child_process";
import {existsSync,mkdtempSync,mkdirSync,readFileSync,readdirSync,rmSync,statSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createInterface} from "node:readline";
import {once} from "node:events";
import {fileURLToPath} from "node:url";

const entry=fileURLToPath(new URL("../../composition/arc-loop.ts",import.meta.url));
test("a chosen contract and exact plan survive retries without substituting a provider", {timeout:120000},async t=>{
  const cwd=mkdtempSync(join(tmpdir(),"arc-choice-review-"));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const call=(args:string[],status=0)=>{
    const p=spawnSync(process.execPath,[entry,...args,"--json"],{cwd,encoding:"utf8"});
    assert.equal(p.status,status,p.stdout+p.stderr);return JSON.parse(p.stdout);
  };
  const full=(args:string[])=>call([...args,"--full-output"]);
  const json=(p:string,v:unknown)=>writeFileSync(p,JSON.stringify(v));
  const history=()=>Object.fromEntries(readdirSync(join(cwd,".arc-loop"),{recursive:true}).map(String).sort().filter(p=>statSync(join(cwd,".arc-loop",p)).isFile()).map(p=>[p,readFileSync(join(cwd,".arc-loop",p),"utf8")]));
  const marker=(name:string)=>join(cwd,name+".calls");
  const count=(name:string)=>existsSync(marker(name))?readFileSync(marker(name),"utf8").length:0;
  const criterion="The changed target has the expected state.";
  const provider=(name:string,contract:string,condition:string,ok:boolean)=>{
    const p=join(cwd,"node_modules",name);mkdirSync(p,{recursive:true});
    json(join(p,"package.json"),{name,version:"1.0.0",type:"module",exports:{"./arc-loop-tools":"./tools.json","./handler":"./handler.mjs","./contract":"./contract.cjs"}});
    json(join(p,"tools.json"),{tools:[{id:"state-signal",role:"sensor",execution:"computational",purpose:"Read the state of a changed target.",entry:"./handler",export:"read",inputSchema:{type:"object",properties:{file:{type:"string"}},required:["file"],additionalProperties:false},measurement:{contract,criterion:condition,entry:"./contract",input:"input",interpret:"interpret"}}]});
    writeFileSync(join(p,"handler.mjs"),"import{appendFileSync}from'node:fs';export function read({file}){appendFileSync("+JSON.stringify(marker(name))+",'1');return {file,ok:"+String(ok)+"};}");
    writeFileSync(join(p,"contract.cjs"),"exports.input=({target})=>({file:target});exports.interpret=(r,{target,revision})=>r.file===target?{outcome:r.ok?'PASS':'FAIL',observed:'measured '+r.ok,coverage:{target,revision}}:{outcome:'INCONCLUSIVE',observed:'unchecked'};");
    return p;
  };
  provider("provider-a","provider-a-signal",criterion,false);
  const pkgB=provider("provider-b","provider-b-signal",criterion,true);
  provider("provider-c","provider-c-signal","A different declared condition",true);
  provider("provider-d","provider-a-signal",criterion,true); // identical semantic fingerprint, different owner
  writeFileSync(join(cwd,"target.ts"),"const state = 0;");
  const owner=(op:string,name:string)=>call(["tools",op,name]);
  owner("add","provider-a");
  const card=()=>call(["prepare","--tool-role","sensor","--query","changed target"]).tools.items[0];
  const aCard=card(),aChoice=aCard.ifSelected.mcp.arguments.sensor;
  const create=(ideal:string)=>call(["arc","create","--ideal",ideal,"--criteria",JSON.stringify([{id:"ISC-1",criterion:"A relevant state is established."}])]).arcId;
  const arc=create("Verify a target with its explicitly chosen measurement.");
  const question="Did the selected source really observe the target?";
  const draft={goal:"Know whether the operation happened",observation:"Target exists",hypothesis:"Operation recorded",alternative:"Operation missing",intervention:"Read the selected signal",falsifier:"Negative or unobserved signal"};
  const request=(arc:string,sensor:string,draftOverride=draft,q=question)=>["arc","plan",arc,"--question",q,"--sensor",sensor,"--prediction",JSON.stringify(draftOverride)];
  const address=(p:any)=>[p.arcId,p.loopId,p.turnId].join("/");
  const planA=full(request(arc,aChoice)),aPlan=address(planA.data);
  const planA2=full(request(arc,aChoice,{...draft,falsifier:"An explicitly changed falsifier"})),aPlan2=address(planA2.data);
  assert.notEqual(aPlan,aPlan2);
  assert.match(planA.meta.cta.commands[0].command,new RegExp("--plan "+aPlan));
  assert.match(planA2.meta.cta.commands[0].command,new RegExp("--plan "+aPlan2));
  assert.equal(planA.data.checks[0].measurementContract.tool.package,"provider-a");
  const check=(arc:string,plan:string,sample?:string)=>["arc","check",arc,"--plan",plan,"--target","target.ts",...(sample?["--sample",sample]:[])];
  const old=full(check(arc,aPlan));
  assert.equal(old.data.result.status,"FAILED");assert.equal(count("provider-a"),1);
  assert.deepEqual(old.data.assignment.checks,planA.data.checks);
  assert.equal(call(check(arc,aPlan2)).result.status,"FAILED");assert.equal(count("provider-a"),2);
  assert.equal(call(["arc","check",arc,"--target","target.ts"],2).code,"AMBIGUOUS_PLAN");

  // A genuinely separate external plan can also be chosen with its address,
  // even when Q/H are the same and only the falsifier differs.
  const manualArc=create("Observe external return");
  const manual=(falsifier:string)=>full(["arc","plan",manualArc,"--question",question,"--prediction",JSON.stringify({...draft,falsifier,checks:["Read the receipt."]})]);
  const m1=manual("No receipt"),m2=manual("Wrong recipient");
  const assigned=(plan:string)=>call(["arc","assign",manualArc,"--plan",plan,"--target","report","--revision","one"]);
  const ext1=assigned(address(m1.data)),ext2=assigned(address(m2.data));
  assert.match(m1.meta.cta.commands[1].command,new RegExp("--plan "+address(m1.data)));
  assert.match(m2.meta.cta.commands[1].command,new RegExp("--plan "+address(m2.data)));
  assert.notEqual(ext1.address,ext2.address);
  assert.equal(call(["arc","observe",manualArc,"--address",ext2.address,"--facts",JSON.stringify([{outcome:"PASS",observed:"Receipt observed",evidence:"fixture:receipt"}])]).result.status,"SATISFIED");

  const mcpArc=create("First measurement after an owner change");
  const child=spawn(process.execPath,[entry,"--mcp"],{cwd,stdio:["pipe","pipe","pipe"]});
  const exited=once(child,"exit"),lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();let seq=0;
  t.after(()=>{child.stdin.destroy();if(child.exitCode===null)child.kill()});
  async function rpc(method:string,params:unknown){const id=++seq;child.stdin.write(JSON.stringify({jsonrpc:"2.0",id,method,params})+"\n");for(;;){const l=await lines.next();assert.equal(l.done,false);const r=JSON.parse(l.value!);if(r.id===id)return r;}}
  await rpc("initialize",{protocolVersion:"2025-11-25",capabilities:{},clientInfo:{name:"binding-review",version:"1"}});
  child.stdin.write(JSON.stringify({jsonrpc:"2.0",method:"notifications/initialized"})+"\n");
  const mcp=async(name:string,args:unknown)=>rpc("tools/call",{name,arguments:args});
  const mcpPlanRequest={arc:mcpArc,question,prediction:draft,sensor:aChoice};
  const mOld=(await mcp("arc_plan",mcpPlanRequest)).result.structuredContent;
  assert.equal(mOld.checks[0].measurementContract.tool.package,"provider-a");
  owner("remove","provider-a");owner("add","provider-b");
  const before=history();
  assert.equal(call(check(arc,aPlan,"new-sample"),2).code,"MEASUREMENT_TOOL_NOT_AVAILABLE");
  assert.equal(call(request(arc,aChoice,draft,"A stale card cannot open a new question"),2).code,"MEASUREMENT_TOOL_NOT_AVAILABLE");
  const retry=full(request(arc,aChoice));
  assert.deepEqual(retry.data,planA.data);
  assert.ok(retry.meta.cta.commands.every((x:any)=>!x.command.includes("arc check")));
  const live=await mcp("prepare",{toolRole:"sensor",query:"changed target"});
  const liveCard=JSON.parse(live.result.content[0].text).tools.items[0];
  assert.equal(liveCard.package,"provider-b");assert.equal(liveCard.input.mcp.status,"reconnect_required");
  const oldLeaf=await mcp("tools_call_state-signal",{payload:{file:"target.ts"}});
  assert.ok(oldLeaf.error||oldLeaf.result.isError);
  const oldWipInvocation=await mcp("arc_check",{arc:mcpArc,sensor:"state-signal",plan:address(mOld),target:"target.ts"});
  assert.ok(oldWipInvocation.error||oldWipInvocation.result.isError);
  const oldMcpCheck=await mcp("arc_check",{arc:mcpArc,plan:address(mOld),target:"target.ts"});
  assert.ok(oldMcpCheck.error||oldMcpCheck.result.isError);
  assert.match(JSON.stringify(oldMcpCheck),/MEASUREMENT_TOOL_NOT_AVAILABLE/);
  const mRetry=(await mcp("arc_plan",mcpPlanRequest)).result;
  assert.deepEqual(mRetry.structuredContent,mOld);
  assert.ok(mRetry._meta.cta.commands.every((x:any)=>!x.command.includes("arc check")));
  assert.deepEqual(history(),before);assert.equal(count("provider-b"),0);
  assert.equal(call(["arc","verify",arc,"--address",old.data.assignment.arcId+"/"+old.data.assignment.loopId+"/"+old.data.assignment.turnId+"/"+old.data.assignment.runId]).state,"CONTRACT_UNAVAILABLE");
  assert.equal(count("provider-a"),2);

  // The new explicit selection is different even though its declared condition
  // is identical. Exact retry is not silently rebound.
  const bChoice=card().ifSelected.mcp.arguments.sensor;
  assert.notEqual(bChoice,aChoice);
  const pB=full(request(arc,bChoice)),bPlan=address(pB.data);
  assert.notEqual(bPlan,aPlan);assert.equal(pB.data.checks[0].criterion,planA.data.checks[0].criterion);
  assert.equal(pB.data.checks[0].measurementContract.tool.package,"provider-b");
  assert.equal(call(check(arc,bPlan)).result.status,"SATISFIED");assert.equal(count("provider-b"),1);
  owner("remove","provider-b");owner("add","provider-c");
  const beforeC=history();
  assert.deepEqual(full(request(arc,aChoice)).data,planA.data);
  assert.deepEqual(full(request(arc,bChoice)).data,pB.data);
  assert.deepEqual(history(),beforeC);
  owner("remove","provider-c");owner("add","provider-d");
  assert.equal(card().measurement.fingerprint,aCard.measurement.fingerprint);
  assert.notEqual(card().ifSelected.mcp.arguments.sensor,aChoice);
  assert.equal(call(check(arc,aPlan,"same-digest-different-owner"),2).code,"MEASUREMENT_TOOL_NOT_AVAILABLE");
  assert.equal(count("provider-d"),0);
  owner("remove","provider-d");
  const manifest=JSON.parse(readFileSync(join(pkgB,"package.json"),"utf8"));
  json(join(pkgB,"package.json"),{...manifest,version:"1.0.1",description:"compatible packaging"});
  owner("add","provider-b");
  assert.equal(card().ifSelected.mcp.arguments.sensor,bChoice);
  const repacked=full(check(arc,bPlan,"compatible-repack"));
  assert.equal(repacked.data.result.status,"SATISFIED");
  assert.equal(repacked.data.observations.checks[0].measurement.tool.version,"1.0.1");
  assert.equal(count("provider-b"),2);
  assert.deepEqual(full(request(arc,bChoice)).data,pB.data);
  child.stdin.end();assert.deepEqual(await exited,[0,null]);
});
