import test from "node:test";
import assert from "node:assert/strict";
import {spawn,spawnSync} from "node:child_process";
import {once} from "node:events";
import {cpSync,mkdtempSync,rmSync,readdirSync,statSync,readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {fileURLToPath} from "node:url";
import {createInterface} from "node:readline";
const entry=fileURLToPath(new URL("../../composition/arc-loop.ts",import.meta.url));
test("ordinary assessments expose optional native read-only CTA without execution or second closure", {timeout:60000},async t=>{
  const cwd=mkdtempSync(join(tmpdir(),"arc-continuation-"));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const cli=(...args:string[])=>{
    const p=spawnSync(process.execPath,[entry,...args,"--json"],{cwd,encoding:"utf8"});
    assert.equal(p.status,0,p.stdout+p.stderr);return JSON.parse(p.stdout);
  };
  const input=(r:any)=>({arc:r.arcId,judgement:{verdict:r.verdict,summary:r.summary,...(r.ownerDecision?{ownerDecision:r.ownerDecision}:{}),
    evidence:r.evidence.map((ref:any)=>({criterionId:ref.criterionId,revision:"revision-"+Number(ref.runId.slice(-6))}))}});
  const submit=(r:any,...args:string[])=>cli("arc","assess",r.arcId,"--judgement",JSON.stringify(input(r).judgement),...args);
  const a="arc-000001",l="loop-000001",turn="turn-000001";
  cli("arc","create","--ideal","Reader sees report", "--criteria",JSON.stringify([{id:"ISC-1",criterion:"Recipient sees requested text"}]));
  cli("arc","plan",a,"--question","Did the recipient see it?","--prediction",JSON.stringify({goal:"Recipient sees requested text",observation:"Initial",hypothesis:"Visible",alternative:"Not visible",intervention:"Read recipient response",falsifier:"Missing",checks:["Recipient sees requested text"]}));
  const refs: Array<{criterionId:string;arcId:string;loopId:string;turnId:string;runId:string;checkId:string;resultSha256:string}>=[];
  for(const [i,outcome] of ["NOT_RUN","FAIL","PASS"].entries()){
    const runId="run-"+String(i+1).padStart(6,"0");
    const start=cli("arc","assign",a,"--target","report","--revision","revision-"+(i+1));
    const obs=outcome==="NOT_RUN"?{outcome,reason:"Recipient absent"}:{outcome,observed:outcome==="PASS"?"Recipient saw report":"Recipient report empty",evidence:"fixture:report/"+i};
    cli("arc","observe",a,"--address",start.address,"--facts",JSON.stringify([obs]));
    const bytes=readFileSync(join(cwd,".arc-loop","arcs",a,"loops",l,"turns",turn,"runs",runId,"result.json"));
    refs.push({criterionId:"ISC-1",arcId:a,loopId:l,turnId:turn,runId,checkId:"check-0001",resultSha256:createHash("sha256").update(bytes).digest("hex")});
  }
  cli("arc","create","--ideal","Reader exports report","--criteria",JSON.stringify([{id:"ISC-1",criterion:"Export exists"}]));
  const other=mkdtempSync(join(tmpdir(),"arc-cta-mcp-"));
  t.after(()=>rmSync(other,{recursive:true,force:true}));
  cpSync(join(cwd,".arc-loop"),join(other,".arc-loop"),{recursive:true});
  const snapshot=()=>Object.fromEntries(readdirSync(join(cwd,".arc-loop"),{recursive:true}).map(String).sort().flatMap(name=>{const f=join(cwd,".arc-loop",name);return statSync(f).isFile()?[[name,readFileSync(f).toString("base64")]]:[]}));
  const records=["open","not_reached","reached"].map((verdict,i)=>({schemaVersion:3,arcId:a,decisionId:"decision-"+String(i+1).padStart(6,"0"),verdict,summary:"Ordinary "+verdict,evidence:[refs[i]]}));
  const moment="arc-loop prepare --moment assessment";
  const expected=[["arc-loop arc show "+a,moment],["arc-loop arc show "+a,"arc-loop arc list",moment],["arc-loop arc list",moment]];
  const saved=[];
  for(const [i,r] of records.entries()){
    const before=snapshot(), response=submit(r,"--full-output");
    assert.deepEqual(response.data,r);
    assert.deepEqual(response.meta.cta.commands.map((x:{command:string})=>x.command),expected[i]);
    assert.match(response.meta.cta.description,/same|stop/i);
    const after=snapshot();
    assert.equal(Object.keys(after).length,Object.keys(before).length+1);
    for(const [name,value] of Object.entries(before))assert.equal(after[name],value,name);
    const raw=submit(r);assert.deepEqual(raw.cta,response.meta.cta);
    assert.deepEqual(snapshot(),after);
    assert.equal(cli("arc","show",a).position.verdict,r.verdict);
    assert.deepEqual(snapshot(),after);
    saved.push(response.meta.cta);
  }
  const owner={...records[0],decisionId:"decision-000004",summary:"Owner decides",ownerDecision:{question:"Allow sharing report?",reason:"Changes audience"}};
  const held=submit(owner,"--full-output");
  assert.deepEqual(held.data,owner);assert.equal(held.meta.cta,undefined);
  const preRunOwner={schemaVersion:3,arcId:"arc-000002",decisionId:"decision-000001",verdict:"open",summary:"Choose export audience before implementation",ownerDecision:{question:"Who may read exported report?",reason:"Scope changes access"},evidence:[]};
  const heldBeforeRun=submit(preRunOwner,"--full-output");
  assert.deepEqual(heldBeforeRun.data,preRunOwner);assert.equal(heldBeforeRun.meta.cta,undefined);
  const before=snapshot();
  const child=spawn(process.execPath,[entry,"--mcp"],{cwd:other,stdio:["pipe","pipe","pipe"]});
  const done=once(child,"exit"), lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();
  t.after(()=>{child.stdin.destroy();if(child.exitCode===null)child.kill()});
  let id=0;
  async function rpc(method:string,params:unknown){child.stdin.write(JSON.stringify({jsonrpc:"2.0",id:++id,method,params})+"\n");for(;;){const l=await lines.next();assert.equal(l.done,false);const r=JSON.parse(l.value!);if(r.id===id)return r;}}
  await rpc("initialize",{protocolVersion:"2025-11-25",capabilities:{},clientInfo:{name:"continuation-control",version:"1"}});
  child.stdin.write(JSON.stringify({jsonrpc:"2.0",method:"notifications/initialized"})+"\n");
  for(const [i,r] of records.entries()){
    const m=await rpc("tools/call",{name:"arc_assess",arguments:input(r)});
    assert.equal(m.result.isError??false,false,JSON.stringify(m));
    assert.deepEqual(m.result.structuredContent,r);
    assert.deepEqual(m.result._meta.cta,saved[i]);
  }
  const m=await rpc("tools/call",{name:"arc_assess",arguments:input(owner)});
  assert.equal(m.result.isError??false,false,JSON.stringify(m));
  assert.deepEqual(m.result.structuredContent,owner);assert.equal(m.result._meta?.cta,undefined);
  const pre=await rpc("tools/call",{name:"arc_assess",arguments:input(preRunOwner)});
  assert.equal(pre.result.isError??false,false,JSON.stringify(pre));
  assert.deepEqual(pre.result.structuredContent,preRunOwner);assert.equal(pre.result._meta?.cta,undefined);
  assert.deepEqual(snapshot(),before);
  assert.equal(cli("arc","list").arcs.length,2);
  assert.equal(cli("arc","show",a).position.decisionId,owner.decisionId);
  assert.deepEqual(snapshot(),before);
  child.stdin.end();assert.deepEqual(await done,[0,null]);
});
