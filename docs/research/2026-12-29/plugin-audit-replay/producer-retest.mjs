import {readFileSync,writeFileSync,mkdirSync,renameSync,existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {readFrozenSnapshot,mergePagedInputs} from './producer/modules/reader/index.mjs';
import {computeMetrics} from './producer/modules/metrics/index.mjs';
import {encodeAuditAtif} from './producer/modules/contract/encode.mjs';
import {validateAtifAuditDocument,decodeAtifAuditDocument} from './producer/modules/contract/index.mjs';
const source=resolve(process.argv[2]??'frozen.sqlite'), out=resolve(process.argv[3]??'pages');
const scope=JSON.parse(readFileSync(new URL('./scope.json',import.meta.url)));
mkdirSync(out,{recursive:true});
const db=new DatabaseSync(source,{readOnly:true});
const q=db.prepare('SELECT id,record FROM "pi.harness.durable:entries" WHERE conversation_id=? ORDER BY id');
function reference(thread){
  let ids=[],detailsRows=0,detailsItems=0,detailsOk=0,detailsError=0,dual=0,nativeRows=0;
  let calls=new Map(),results=new Map();
  for(const row of q.iterate(thread)){
    ids.push(String(row.id));let r=JSON.parse(row.record),m=r.model?.[0];
    if(r.kind==='pi.assistant')for(const c of m?.content??[])if(c.type==='toolCall')calls.set(c.id,String(row.id));
    if(r.kind==='pi.tool-result'){
      if(m?.toolCallId)results.set(m.toolCallId,String(row.id));
      if(m?.nestedCalls)nativeRows++;
      if(m?.toolName==='codemode'&&Array.isArray(m.details?.calls)){
        detailsRows++;detailsItems+=m.details.calls.length;
        detailsOk+=m.details.calls.filter(c=>c.status==='ok').length;
        detailsError+=m.details.calls.filter(c=>c.status==='error').length;
        if(m.nestedCalls)dual++;
      }
    }
  }
  return {ids,detailsRows,detailsItems,detailsOk,detailsError,dual,nativeRows,calls,results};
}
async function run(row){
  const id=String(row.thread), ref=reference(row.thread), pages=[], pageInfo=[], pageOf=new Map();
  let continuation=null;
  try{
    do{
      const input=await readFrozenSnapshot({snapshotPath:source,allow:{threadIds:[id],roles:{[id]:row.role}},limits:{maxThreads:16,maxEntriesPerThread:500,maxTasksPerThread:512},paging:continuation?{continuation}:{}});
      if(input.status==='unsupported')throw Object.assign(new Error(),{code:'UNSUPPORTED_READER'});
      const facts=computeMetrics(input);
      const encoded=encodeAuditAtif(input,facts);
      const raw=typeof encoded==='string'?encoded:encoded.ndjson;
      const check=validateAtifAuditDocument(raw);
      if(!check.ok)throw Object.assign(new Error(),{code:'ATIF_INVALID'});
      const decoded=decodeAtifAuditDocument(raw);
      const path=join(out,id+'-'+String(pages.length+1).padStart(3,'0')+'.atif.jsonl');
      writeFileSync(path+'.tmp',raw,{mode:0o600});renameSync(path+'.tmp',path);
      for(const entry of input.threads[0].entries)pageOf.set(String(entry.id),pages.length);
      pages.push(input);continuation=input.paging.continuation;
      pageInfo.push({page:pages.length,bytes:Buffer.byteLength(raw),entries:input.threads[0].entries.length,tasks:input.threads[0].tasks.length,ledger:input.threads[0].window.ledger.included,validation:check.ok,issues:facts.issues.map(x=>x.code)});
      if(pages.length>40)throw Object.assign(new Error(),{code:'PAGE_LIMIT'});
    }while(continuation);
    const merged=mergePagedInputs(pages), t=merged.threads[0], facts=computeMetrics(merged), ids=t.entries.map(e=>String(e.id));
    const set=new Set(ids), nested=t.entries.filter(e=>e.nested?.present), projector={
      rows:nested.length,count:nested.reduce((n,e)=>n+(e.nested.count??0),0),ok:nested.reduce((n,e)=>n+(e.nested.okCount??0),0),error:nested.reduce((n,e)=>n+(e.nested.errorCount??0),0),
      unknownCompleteness:nested.filter(e=>e.nested.complete===null).length,ambiguous:nested.filter(e=>e.nested.ambiguous).length};
    const pairs=[...ref.calls].filter(([k])=>ref.results.has(k)), cross=pairs.filter(([k,v])=>pageOf.get(v)!==pageOf.get(ref.results.get(k)));
    const phase=facts.threads[0], metrics=Object.fromEntries(facts.metrics.filter(f=>f.scope.type==='thread').map(f=>[f.metric,{value:f.value,state:f.state}]));
    return {thread:row.thread,role:row.role,pages:pageInfo,entries:ids.length,rawEntries:ref.ids.length,missing:ref.ids.filter(i=>!set.has(i)).length,duplicate:ids.length-set.size,unexpected:ids.filter(i=>!ref.ids.includes(i)).length,tasks:t.tasks.length,windowComplete:merged.paging.complete,entriesWindow:t.window.entries.threadComplete,tasksWindow:t.window.tasks.threadComplete,ledgerPages:pageInfo.filter(p=>p.ledger).length,rawNested:{...Object.fromEntries(Object.entries(ref).filter(([k])=>!['ids','calls','results'].includes(k)))},projectedNested:projector,pairs:pairs.length,crossWindowPairs:cross.length,exampleCrossWindow:cross.length?[Number(cross[0][1]),Number(ref.results.get(cross[0][0]))]:null,phases:phase.phases.map(p=>({id:p.id,start:p.startEntryId,end:p.endEntryId,duration:p.durationMs,status:p.endStatus,method:p.method})),inputPhaseCount:phase.inputPhases?.length,metrics,status:facts.status,issues:facts.issues.map(x=>x.code)};
  }catch(e){return {thread:row.thread,role:row.role,error:e.code??e.name,rawEntries:ref.ids.length,pages:pageInfo}}
}
const results=[];
for(let i=0;i<scope.length;i+=3){
 const batch=await Promise.all(scope.slice(i,i+3).map(run));results.push(...batch);
 writeFileSync(join(out,'../producer-results.json'),JSON.stringify(results,null,2));
 for(const r of batch)console.log(JSON.stringify({thread:r.thread,pages:r.pages.length,entries:r.entries,rawEntries:r.rawEntries,error:r.error,missing:r.missing,pairs:r.pairs,cross:r.crossWindowPairs}));
}
db.close();
