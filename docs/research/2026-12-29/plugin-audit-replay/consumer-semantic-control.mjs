import fs from 'node:fs';
import {decodeAtifAuditDocument as decode} from './producer/modules/contract/index.mjs';
import {buildSemanticFacts, validateSemanticFacts} from './consumer/modules/semantics/index.mjs';
const selected=[['27937','reviewer',[['30023','30025','tools','field-notes-editorial','contract-unavailable','unavailable'],['30031','30033','other','field-notes-editorial','verified','not-verified']]],['28302','worker',[['28607','28609','tools','repeated-work-guide','ok','unknown']]],['30203','worker',[['30737','30739','tools','harness-change-guide','ok','unknown']]]];
let results=[];
for(let [threadId,role,rows] of selected){
 const {audit}=decode(fs.readFileSync('pages/'+threadId+'-001.atif.jsonl','utf8')).document;
 const t=audit.threads[0];
 const items=rows.map(([callEntryId,resultEntryId,commandClass,capabilityClass,signalCode,resultClass])=>{let call=t.entries.find(e=>e.id===callEntryId),res=t.entries.find(e=>e.id===resultEntryId); if(!call.toolCalls.some(c=>c.id===res.toolCallId))throw Error('mismatch');return {threadId,role,callEntryId,resultEntryId,toolName:'bash',transport:'CLI',scope:'ordinary',isError:res.isError,commandClass,capabilityClass,signalCode,resultClass}});
 const base={schema:'arc-loop-audit.semantic-input',schemaVersion:1,source:{datasetId:'frozen-pi-audit',sha256:audit.source.inputSha256,sourceKind:'pi-roam-worker-snapshot',scope:{threads:[{id:threadId,role}]}},audit};
 const pairs={schema:'arc-loop-audit.semantic-pairs',schemaVersion:1,recognizerVersion:'source-spotcheck-20261229',items};
 try{ const a=buildSemanticFacts(base);const b=buildSemanticFacts({...base,pairs}); const pick=doc=>doc.facts.filter(f=>items.some(i=>f.address?.callEntryId===i.callEntryId)).map(f=>({kind:f.kind,state:f.state,value:f.value,subject:f.subject,causality:f.causality}));results.push({threadId,items:items.map(i=>({callEntryId:i.callEntryId,resultEntryId:i.resultEntryId})),valid:validateSemanticFacts(b).ok,withoutNormalized:pick(a),withNormalized:pick(b)}) }catch(e){results.push({threadId,error:e.code??e.name})}
}
console.log(JSON.stringify(results,null,2))
