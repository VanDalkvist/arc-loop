import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {join,resolve} from 'node:path';
const base=resolve(process.argv[2]??'.'),db=new DatabaseSync(join(base,'frozen.sqlite'),{readOnly:true}),a=JSON.parse(fs.readFileSync(join(base,'producer-results.json'))),q=db.prepare('select id from "pi.harness.durable:tasks" where conversation_id=?');
let total=0,bad=[],completion={},legacyAB=[];
function phaseReceipt(t, p){
 const lo=Number(p.startEntryId),hi=Number(p.endEntryId),calls=new Set(),results=new Set();
 const raw=db.prepare('select id,record from "pi.harness.durable:entries" where conversation_id=? and id between ? and ? order by id');
 for(const row of raw.iterate(t,lo,hi)){
  let r=JSON.parse(row.record),m=r.model?.[0];
  if(r.kind==='pi.assistant')for(const c of m?.content??[])if(c.type==='toolCall')calls.add(c.id);
  if(r.kind==='pi.tool-result'&&m?.toolCallId)results.add(m.toolCallId);
 }
 return {start:p.startEntryId,end:p.endEntryId,duration:p.durationMs,rawMatched:[...calls].filter(id=>results.has(id)).length,rawCallCount:calls.size,rawResultCount:results.size};
}
for(let r of a){let raw=q.all(r.thread).map(x=>String(x.id)), projected=[];
 for(let p of r.pages){
  let rows=fs.readFileSync(join(base,'pages',r.thread+'-'+String(p.page).padStart(3,'0')+'.atif.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
  const e=Object.values(rows[1].trajectory.extensions)[0];projected.push(...e.tasks.map(t=>String(t.id)));
  for(const x of e.entries.filter(e=>e.nested?.present))completion[String(x.nested.complete)]=(completion[String(x.nested.complete)]??0)+1;
  if([30203,30217].includes(r.thread))legacyAB.push({thread:r.thread,primary:e.phases.map(p=>({start:p.startEntryId,end:p.endEntryId,duration:p.durationMs})),legacy:e.inputPhases.map(p=>phaseReceipt(r.thread,p)),inputAuthors:e.entries.filter(x=>x.kind==='pi.harness.input').map(x=>({id:x.id,kind:x.authorKind,main:x.authorMain,conversation:x.authorConversationId}))});
 }
 total+=raw.length;let s=new Set(projected),rawSet=new Set(raw);if(s.size!==projected.length||raw.some(x=>!s.has(x))||projected.some(x=>!rawSet.has(x)))bad.push(r.thread)
}
console.log(JSON.stringify({rawTasks:total,taskIdMismatchThreads:bad,metricsPairs:a.reduce((n,r)=>n+(r.metrics['toolPairs.matched']?.value??0),0),pairMismatches:a.filter(r=>r.metrics['toolPairs.matched']?.value!==r.pairs).map(r=>r.thread),validPages:a.flatMap(r=>r.pages).filter(p=>p.validation).length,nestedMismatch:a.filter(r=>r.rawNested.detailsItems!==r.projectedNested.count).map(r=>r.thread),rawOkMismatch:a.filter(r=>r.rawNested.detailsOk!==r.projectedNested.ok).map(r=>r.thread),rawErrorMismatch:a.filter(r=>r.rawNested.detailsError!==r.projectedNested.error).map(r=>r.thread),statusCounts:a.reduce((o,r)=>(o[r.status]=(o[r.status]??0)+1,o),{}),nestedCompleteness:completion,legacyAB},null,2));
db.close();
