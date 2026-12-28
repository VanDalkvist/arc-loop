import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {decodeAtifAuditDocument, validateAtifAuditDocument} from './producer/modules/contract/index.mjs';
import {auditAtif} from './consumer/modules/project-tool/index.mjs';
import {buildComparisonMap, renderMarkdown, renderDetailsMarkdown, defaultFrozenInput} from './consumer/modules/report/index.mjs';
import {buildSemanticFacts, validateSemanticFacts} from './consumer/modules/semantics/index.mjs';
import {positiveAtifNdjsonWithNullReasoning} from './consumer/modules/report/fixtures/atif.mjs';
const dir=process.argv[2]??'pages';
const files=fs.readdirSync(dir).filter(x=>/^\d+-\d+\.atif\.jsonl$/.test(x)).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}));
const safeErr=e=>e.code??e.name;
const input=sessions=>({schema:"arc-loop-audit.report-input",schemaVersion:2,sessions,frozen:defaultFrozenInput()});
const analyzeReport=(sessions,view)=>{try {const m=buildComparisonMap(input(sessions),{view}); return {ok:true, columns:m.columns.length, rows:m.rows.length,cells:m.cells.length,detailFacts:m.details.facts.length,mdBytes:Buffer.byteLength(renderMarkdown(m)),detailMdBytes:Buffer.byteLength(renderDetailsMarkdown(m)), entries:m.sessions?.reduce((s,t)=>s+t.entryCount,0)??null}} catch(e){ return {ok:false,code:safeErr(e)}}};
const results=[], sessions=[];
for(const file of files) {
 const atif=fs.readFileSync(dir+'/'+file,'utf8'), label=file.split('.')[0];
 const r={page:label,bytes:Buffer.byteLength(atif)};
 const session={rowId:label,label,atif};
 try{
  const vd=validateAtifAuditDocument(atif); r.validator=vd.ok??vd.valid??null;
  const {audit}=decodeAtifAuditDocument(atif).document;
  r.entries=audit.threads.reduce((s,t)=>s+t.entries.length,0);
  r.usageNull=audit.threads.reduce((s,t)=>s+t.entries.filter(e=>e.usage?.reasoning===null).length,0);
  r.complete=audit.paging?.complete??null;
  r.status=audit.status;
  try {const x=auditAtif({atif}); r.sensor={ok:true,status:x.status}}catch(e){r.sensor={ok:false,code:safeErr(e)}}
  const compact=analyzeReport([session],'compact'); r.map=compact;
  if(compact.ok) sessions.push(session);
  try{
   const source={datasetId:'frozen-pi-audit',sha256:audit.source.inputSha256??createHash('sha256').update(atif).digest('hex'),sourceKind:'pi-roam-worker-snapshot',scope:{threads:audit.threads.map(t=>({id:t.id,role:t.role}))}};
   const sem=buildSemanticFacts({schema:'arc-loop-audit.semantic-input',schemaVersion:1,source,audit});
   const counts={};for(const f of sem.facts){const k=f.kind+':'+f.state;counts[k]=(counts[k]??0)+1;}
   r.semantic={ok:validateSemanticFacts(sem).ok,facts:sem.facts.length,issues:sem.issues.length,counts,issuesByCode:Object.fromEntries([...new Set(sem.issues.map(i=>i.code))].map(c=>[c,sem.issues.filter(i=>i.code===c).length]))};
  }catch(e){r.semantic={ok:false,code:safeErr(e)}}
 }catch(e){r.error=safeErr(e)}
 results.push(r);
}
const first=sessions.filter(s=>s.rowId.endsWith('-001'));
const parent=sessions.filter(s=>/^1-/.test(s.rowId));
const oldPrivacy=analyzeReport([{rowId:'null-reasoning',label:'null-reasoning',atif:positiveAtifNdjsonWithNullReasoning()}],'compact');
const summary={pages:results,compactFirstPages:analyzeReport(first,'compact'),fullFirstPages:analyzeReport(first,'full'),allPages:analyzeReport(sessions,'compact'),parentWindowMap:analyzeReport(parent,'compact'),nullControl:oldPrivacy};
console.log(JSON.stringify(summary,null,2));
