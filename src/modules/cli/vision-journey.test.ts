import test from "node:test";
import assert from "node:assert/strict";
import {spawn,spawnSync} from "node:child_process";
import {mkdtempSync,rmSync,readFileSync,mkdirSync,existsSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {createInterface} from "node:readline";
import {once} from "node:events";
const entry=fileURLToPath(new URL("../../composition/arc-loop.ts",import.meta.url));
test("owner evolves one ISA via CLI and MCP without changing earlier arc promises", {timeout:60000},async t=>{
  const project=mkdtempSync(join(tmpdir(),"vision-journey-"));
  t.after(()=>rmSync(project,{recursive:true,force:true}));
  const shell=(args:string[],code=0)=>{
    const p=spawnSync(process.execPath,[entry,...args,"--json"],{cwd:project,encoding:"utf8"});
    assert.equal(p.status,code,p.stdout+p.stderr);return JSON.parse(p.stdout);
  };
  const ctx="fixture", probe={type:"manual",check:"See",threshold:"Seen",tool:"Receipt"};
  const first=shell(["vision","record","--payload",JSON.stringify({
    schemaVersion:1,version:"vision-000001",name:ctx,phase:ctx,idealState:{l1:ctx,l2:ctx,l3:ctx},
    jobs:ctx,problem:ctx,vision:ctx,outOfScope:ctx,language:ctx,principles:ctx,constraints:ctx,
    criteria:[{id:"ISC-1",criterion:"Recipient sees report",probe,verification:"Receipt A"},{id:"ISC-2",criterion:"Recipient returns",probe}],
    fog:[],milestone:{name:ctx,criteria:["ISC-1"],context:ctx},testStrategyContext:ctx,decisions:[],verificationContext:ctx,references:ctx
  })]);
  const basis=(r:any)=>({version:r.vision.version,sha256:r.sha256});
  const pin=basis(first);
  const local=[{id:"ISC-1",criterion:"A report is visible"}];
  shell(["arc","create","--ideal","Report visible","--criteria",JSON.stringify(local),"--vision",JSON.stringify({version:pin.version,contributions:[{arcCriterionId:"ISC-1",visionCriterionId:"ISC-1"}]})]);
  const arcFile=join(project,".arc-loop/arcs/arc-000001/arc.json");
  const old=readFileSync(arcFile);
  const child=spawn(process.execPath,[entry,"--mcp"],{cwd:project,stdio:["pipe","pipe","pipe"]});
  const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();
  t.after(()=>{child.stdin.destroy();child.kill()});
  let id=0;
  async function rpc(method:string,params:unknown){
    child.stdin.write(JSON.stringify({jsonrpc:"2.0",id:++id,method,params})+"\n");
    for(;;){const line=await lines.next();assert.equal(line.done,false);const row=JSON.parse(line.value!);if(row.id===id)return row}
  }
  assert.ok((await rpc("initialize",{protocolVersion:"2025-11-25",capabilities:{},clientInfo:{name:"vision-fixture",version:"1"}})).result);
  child.stdin.write(JSON.stringify({jsonrpc:"2.0",method:"notifications/initialized"})+"\n");
  const callMcp=async(name:string,args:unknown)=>{
    const r=await rpc("tools/call",{name,arguments:args});assert.equal(r.result?.isError??false,false,JSON.stringify(r));assert.ok(r.result);const data=JSON.parse(r.result.content[0].text.split("\n\n")[0]);return r.result._meta?.cta?{...data,cta:r.result._meta.cta}:data;
  };
  const candidate={...first.vision,version:"vision-000002",previous:pin,
    criteria:[{...first.vision.criteria[0],archive:{reason:"Replacement"}},first.vision.criteria[1],
      {...first.vision.criteria[0],id:"ISC-3",criterion:"A different promise"}],
    milestone:{...first.vision.milestone,criteria:["ISC-3"]}};
  const reservation=join(project,".arc-loop/vision/versions/vision-000002");
  assert.equal(shell(["vision","record","--payload",JSON.stringify(candidate)],2).code,"NEW_VISION_CRITERION_VERIFIED");
  const invalid=await rpc("tools/call",{name:"vision_record",arguments:{payload:candidate}});
  assert.ok(invalid.error||invalid.result?.isError,JSON.stringify(invalid));
  assert.equal(existsSync(reservation),false);
  assert.deepEqual(shell(["vision","show"]),first);
  mkdirSync(reservation);
  assert.deepEqual(shell(["vision","show"]),first);
  assert.deepEqual(await callMcp("vision_show",{}),first);
  const execute=(payload:unknown,code=0)=>shell(["vision","change","--payload",JSON.stringify(payload)],code);
  const revise={base:pin,reason:"Clarify overall goal",operation:{kind:"revise",idealState:{l1:ctx,l2:ctx,l3:"New overall direction"}}};
  const second=execute(revise);
  assert.deepEqual(await callMcp("vision_change",{payload:revise}),second);
  assert.equal(shell(["vision","compare","arc-000001"]).contributions[0].change,"unchanged");
  const revoke={base:basis(second),reason:"Receipt no longer applies",operation:{kind:"revoke",id:"ISC-1"}};
  const third=await callMcp("vision_change",{payload:revoke});
  assert.equal(third.progress.reached,0);
  assert.deepEqual(execute(revoke),third);
  const cmp=await callMcp("vision_compare",{arc:"arc-000001"});
  assert.deepEqual(cmp,shell(["vision","compare","arc-000001"]));
  assert.equal(cmp.contributions[0].original.verification,"Receipt A");
  assert.equal(cmp.contributions[0].change,"verification-changed");
  assert.equal(cmp.contributions[0].current.archive,undefined);
  execute({base:basis(third),reason:"No longer useful",operation:{kind:"archive",id:"ISC-1"}},2);
  const replace={base:basis(third),reason:"Edit rather than view",operation:{kind:"replace",id:"ISC-1",criterion:{id:"ISC-3",criterion:"Recipient edits report",probe},milestone:{name:ctx,criteria:["ISC-3"],context:ctx}}};
  const fourth=execute(replace);
  assert.equal(fourth.vision.criteria[0].archive.reason,"Edit rather than view; replacement: ISC-3");
  assert.equal(fourth.vision.criteria[2].verification,undefined);
  const base=basis(fourth);
  const contenders=["Editor A","Editor B"].map((reason,i)=>({base,reason,operation:{kind:"add",criterion:{id:"ISC-"+(4+i),criterion:reason,probe}}}));
  const codes=await Promise.all(contenders.map(payload=>new Promise<number|null>((resolve,reject)=>{
    const p=spawn(process.execPath,[entry,"vision","change","--payload",JSON.stringify(payload),"--json"],{cwd:project,stdio:"ignore"});
    p.on("exit",resolve);p.on("error",reject);
  })));
  assert.deepEqual(codes.slice().sort(),[0,2]);
  const current=shell(["vision","show"]);assert.equal(current.vision.version,"vision-000005");
  assert.deepEqual(execute(contenders[codes.indexOf(0)]),current);
  assert.deepEqual(shell(["vision","show","vision-000001"]),first);
  shell(["arc","create","--ideal","Other report","--criteria",JSON.stringify(local),"--vision",JSON.stringify({version:pin.version,contributions:[{arcCriterionId:"ISC-1",visionCriterionId:"ISC-1"}]})],2);
  assert.deepEqual(readFileSync(arcFile),old);
  const exit=once(child,"exit");child.stdin.end();assert.deepEqual(await exit,[0,null]);
});
