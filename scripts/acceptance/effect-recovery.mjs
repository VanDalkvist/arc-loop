// node scripts/acceptance/effect-recovery.mjs /absolute/path/to/arc-loop.tgz ; Node 26, npm 12, POSIX.
// This file doubles as a --import probe in each CLI child. No provider, result or CLI files are patched.
import fs from 'node:fs';
import { resolve, join, relative, dirname, basename } from 'node:path';
import { createHash } from 'node:crypto';
import { syncBuiltinESMExports } from 'node:module';
import { tracingChannel } from 'node:diagnostics_channel';
import { Session } from 'node:inspector';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
const json = JSON.stringify, read = p => fs.readFileSync(p,'utf8'), parse = p=>JSON.parse(read(p));
const sha = p=>createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const save = (p,v)=>fs.writeFileSync(p,json(v,null,2)+'\n');
const all = p=>fs.existsSync(p)?fs.readdirSync(p,{recursive:true}).filter(x=>x.endsWith('.json')).sort():[];
function probe() {
  const log = event=>fs.appendFileSync(process.env.ARC37_EVENTS,json(event)+'\n');
  // Observe actual entry, before the first statement, via an in-process debugger breakpoint.
  const unit='node_modules/arc-loop/node_modules/@arc-loop/effect-quality/entry.mjs';
  const lineNumber=read(unit).split('\n').findIndex(line=>line.includes('const file = input?.file'));
  if(lineNumber<0) throw Error('Effect handler entry changed; inspect installed provider');
  const session=new Session(); session.connect(); session.post('Debugger.enable');
  session.on('Debugger.paused',({params})=>{
    const frame=params.callFrames[0];
    const rows=all('.arc-loop/arcs').filter(x=>x.endsWith('/assignment.json')).map(x=>{
      const p=join('.arc-loop/arcs',x), a=parse(p), dir=dirname(p);
      return {id:a.runId,target:a.target,revision:a.revision,assignmentSha:sha(p),
        dispatched:fs.existsSync(join(dir,'dispatch.json')),responded:fs.existsSync(join(dir,'response.json'))};
    });
    log({event:'entry',fn:frame.functionName,line:frame.location.lineNumber+1,rows});
    session.post('Debugger.resume');
  });
  session.post('Debugger.setBreakpointByUrl',{urlRegex:'/effect-quality/entry\\.mjs(\\?.*)?$',lineNumber});
  let diagnosticsExited=false;
  tracingChannel('child_process.spawn').start.subscribe(({process:child,options})=>{
    if(!options.args.includes('diagnostics'))return;
    log({event:'diagnostics',args:options.args});
    child.once('exit',(code,signal)=>{diagnosticsExited=true;log({event:'diagnostics-exit',code,signal})});
  });
  // Cut 18 before the first post-diagnostic temp file is even created, so no reply survives in a stray inode.
  const open=fs.openSync;
  fs.openSync=function(path,flags,...rest){
    if(process.env.ARC37_STOP==='before-response' && diagnosticsExited && flags==='wx' && String(path).endsWith('.tmp') && String(path).includes('/.arc-loop/')){
      log({event:'stop',point:'before-response'});process.kill(process.pid,'SIGKILL');
    }
    return open(path,flags,...rest);
  };
  const link=fs.linkSync;
  fs.linkSync=function(from,to){
    if(!String(to).includes('/.arc-loop/')) return link(from,to);
    const file=basename(to);
    const publish=()=>log({event:'published',file,path:relative(process.cwd(),to),sha:sha(to)});
    const stop=point=>{ if(point===process.env.ARC37_STOP){log({event:'stop',point});process.kill(process.pid,'SIGKILL')} };
    const out=link(from,to); publish();
    if(file==='response.json')stop('after-response');
    if(file==='result.json')stop('after-result');
    return out;
  };
  syncBuiltinESMExports();
}
if(!import.meta.main && process.env.ARC37_EVENTS) probe();
if(import.meta.main){
  if(!process.argv[2])throw Error('node scripts/acceptance/effect-recovery.mjs /path/to/arc-loop.tgz');
  const tgz=resolve(process.argv[2]);
  const out=fs.realpathSync(fs.mkdtempSync(join(tmpdir(),'arc37-effect-'))), cwd=join(out,'consumer');
  fs.mkdirSync(cwd); process.chdir(cwd);
  console.log('evidence',out);
  const report={tgz,sha256:sha(tgz),runner:sha(import.meta.filename),node:process.version,npm:spawnSync('npm',['-v'],{encoding:'utf8'}).stdout.trim(),cases:{}};
  const flush=()=>save(join(out,'report.json'),report);flush();
  save('package.json',{name:'effect-pilot',private:true,type:'module'});
  const installed=spawnSync('npm',['install','--ignore-scripts','--no-fund','--no-audit',tgz,'effect@4.2.1','typescript@5.9.3','@effect/language-service@0.87.5'],{encoding:'utf8',timeout:120_000});
  fs.writeFileSync(join(out,'install.log'),installed.stdout+installed.stderr);
  assert.equal(installed.status,0,installed.stderr);
  const cli=fs.realpathSync('node_modules/.bin/arc-loop');
  report.host=parse('node_modules/arc-loop/package.json').version;
  const counters={handlers:0,diagnostics:0}; let step=0;
  function invoke(label,args,stop=''){
    const prefix=join(out,`${String(++step).padStart(2,'0')}-${label}`), events=prefix+'.events';
    const cmd=[...args,'--json'];
    const res=spawnSync(process.execPath,['--import',import.meta.url,cli,...cmd],{env:{...process.env,ARC37_EVENTS:events,ARC37_STOP:stop},encoding:'utf8',timeout:90000,maxBuffer:8*1024*1024});
    const log=fs.existsSync(events)?read(events).trim().split('\n').map(s=>JSON.parse(s)):[];
    const hits=log.filter(e=>e.event==='entry'), diagnostics=log.filter(e=>e.event==='diagnostics');
    counters.handlers+=hits.length;counters.diagnostics+=diagnostics.length;
    let body;try{body=JSON.parse(res.stdout)}catch{}
    const receipt={cmd,exit:res.status,signal:res.signal,stderr:res.stderr,stdout:res.stdout,log,spawnError:res.error?.message};save(prefix+'.json',receipt);
    const brief={cmd,exit:res.status,signal:res.signal,hits:hits.length,diagnostics:diagnostics.length,status:body?.result?.status, state:body?.state};
    if(res.status)brief.error=(res.stdout+res.stderr).trim();
    console.log(label,json(brief));report.commands??=[];report.commands.push(brief);flush();
    return {body,log,...brief};
  }
  function ok(label,args,n=0){const r=invoke(label,args);assert.equal(r.exit,0,r.error);assert.ok(r.body,'Expected JSON');assert.equal(r.hits,n);assert.equal(r.diagnostics,n);return r;}
  const arc=(label,args,n=0)=>ok(label,['arc',...args],n);
  const runs=id=>arc('show-'+id,['show',id]).body.loops[0].turns[0].runs;
  const snap=(base='.arc-loop/arcs')=>Object.fromEntries(all(base).map(p=>{const f=join(base,p),s=fs.statSync(f);return [p,[sha(f),s.ino,s.mtimeMs]]}));
  const criterion='Effect diagnostics report no errors for the assigned file.';
  const good=`import { Effect } from "effect";\n\nexport const program = Effect.gen(function* () {\n  const n = yield* Effect.succeed(1);\n  yield* Effect.log("counted");\n  return n;\n});\n`;
  const bad=good.replace('yield* Effect.log','Effect.log');
  const config=plugin=>save('tsconfig.json',{compilerOptions:{strict:true,noEmit:true,skipLibCheck:true,target:'ES2022',module:'NodeNext',moduleResolution:'NodeNext',...(plugin?{plugins:[{name:'@effect/language-service'}]}:{})},include:['*.ts']});
  function plan(file){
    const {arcId}=arc('create',['create','--ideal',`Check configured diagnostics for ${file}`,'--criteria',json([{id:'ISC-1',criterion}])]).body;
    assert.ok(arcId);
    arc('plan',['plan',arcId,'--question',`Does ${file} pass local diagnostics?`,'--prediction',json({goal:criterion,observation:'Effect.gen contains a log.',hypothesis:'All effects are yielded.',alternative:'A log is discarded.',intervention:'Inspect the file with the configured language service.',falsifier:'A floatingEffect error.',checks:[criterion]})]);
    return arcId;
  }
  const check=(id,file)=>['check',id,'--target',file];
  function counted(r,file,runId){
    assert.equal(r.hits,1);assert.equal(r.diagnostics,1);
    const hit=r.log.find(e=>e.event==='entry');assert.equal(hit.fn,'observe');
    const a=hit.rows.find(row=>row.id===runId&&row.target===file);
    assert.equal(a.revision,sha(file));assert.equal(a.dispatched,true);assert.equal(a.responded,false);
    const order=r.log.map(e=>e.file??e.event);
    assert.ok(order.indexOf('assignment.json')>=0&&order.indexOf('assignment.json')<order.indexOf('entry')&&order.indexOf('entry')<order.indexOf('diagnostics'));
    const childExit=r.log.find(e=>e.event==='diagnostics-exit');assert.equal(childExit.signal,null);
    a.diagnosticExit=childExit.code;
    return a;
  }
  function measured(r,file,status,checked,errors,exitCode){
    const body=r.body, observation=body.observations.checks[0], reply=observation.measurement.response;
    const a=counted(r,file,body.assignment.runId);
    assert.equal(a.diagnosticExit,exitCode);assert.equal(body.result.assignmentSha256,a.assignmentSha);assert.equal(body.assignment.revision,sha(file));
    assert.deepEqual([body.state,body.result.status,reply.summary.filesChecked,reply.summary.totalFiles,reply.summary.errors,reply.exitCode],['VERIFIED',status,checked,1,errors,exitCode]);
    if(errors)assert.ok(reply.diagnostics.some(d=>d.name==='floatingEffect'&&d.code===3));
    if(!checked)assert.equal(reply.reason,'file-not-checked');
    return {cliExit:r.exit,status,outcome:observation.outcome,reply,assignmentAtEntry:a};
  }
  const deny=(label,args,pattern)=>{const prior=snap(),r=invoke(label,['arc',...args]);assert.ok(r.exit>0);assert.match(r.error,pattern);assert.deepEqual(snap(),prior);assert.equal(r.hits+r.diagnostics,0);return {exit:r.exit,error:r.error}};
  function experiment(key,fn){try{report.cases[key]={pass:true,...fn()}}catch(e){report.cases[key]={pass:false,error:e.stack};console.error(key,e.message);process.exitCode=1}flush();}
  ok('attach',['tools','add','@arc-loop/effect-quality']);
  config(true);
  experiment('11-12-13-19',()=>{
    const file='sample.ts',id=plan(file);fs.writeFileSync(file,good);
    const clean=measured(arc('clean',check(id,file),1),file,'SATISFIED',1,0,0);
    const prev=snap();const verified=arc('verify',['verify',id]);assert.equal(verified.body.state,'VERIFIED');assert.deepEqual(snap(),prev);
    const judge=arc('assess',['assess',id,'--judgement',json({summary:'One file checked with zero errors.',verdict:'reached',evidence:[{criterionId:'ISC-1'}]})]);
    assert.equal(judge.body.verdict,'reached');
    const denied=deny('bad-selector',['check',id],/SELECT_TARGET_OR_ADDRESS/);
    fs.writeFileSync(file,bad);
    const broken=measured(arc('changed',check(id,file),1),file,'FAILED',1,1,1);
    const rows=runs(id);assert.equal(rows.length,2);assert.notEqual(rows[0].revision,rows[1].revision);assert.notEqual(rows[0].runId,rows[1].runId);
    return {clean,broken,verdict:judge.body.verdict,denied};
  });
  experiment('13-zero',()=>{
    const file='unchecked.ts',id=plan(file);fs.writeFileSync(file,bad);config(false);
    try{return measured(arc('zero',check(id,file),1),file,'INCOMPLETE',0,0,0)}finally{config(true)}
  });
  for(const [key,stop,delivery] of [['16','after-response','RESPONSE_AVAILABLE'],['17','after-result','RECORDED'],['18','before-response','OUTCOME_UNKNOWN']])experiment(key,()=>{
    const file='cut'+key+'.ts',id=plan(file);fs.writeFileSync(file,good);
    const tmp=()=>fs.readdirSync('.arc-loop').filter(p=>p.endsWith('.tmp')).sort();const oldTemps=tmp();
    const r=invoke('cut-'+key,['arc',...check(id,file)],stop);assert.equal(r.signal,'SIGKILL');
    const [row]=runs(id);assert.equal(row.delivery,delivery);const a=counted(r,file,row.runId);
    const dir=row.source,saved=join(dir,'response.json');
    const facts={assignmentAtEntry:a,delivery,address:row.address,files:fs.readdirSync(dir).sort()};
    assert.equal(a.diagnosticExit,0);
    if(key==='18'){
      assert.deepEqual(tmp(),oldTemps);facts.noNewTemp=true;
      assert.equal(row.observations,null);assert.equal(fs.existsSync(saved),false);
      facts.targetRetry=deny('retry-unknown',check(id,file),/OUTCOME_UNKNOWN/);
      facts.addressRetry=deny('resume-unknown',['check',id,'--address',row.address],/OUTCOME_UNKNOWN/);
      assert.equal(runs(id)[0].delivery,'OUTCOME_UNKNOWN');return facts;
    }
    const savedReply=parse(saved).measurement;const hash=sha(saved);
    if(key==='16')assert.equal(fs.existsSync(join(dir,'observations.json')),false);
    const before=snap();
    const resumed=arc('resume-'+key,['check',id,'--address',row.address]);
    assert.deepEqual(resumed.body.observations.checks[0].measurement,savedReply);assert.equal(sha(saved),hash);
    assert.equal(resumed.body.result.status,'SATISFIED');
    if(key==='17')assert.deepEqual(snap(),before);
    const stored=snap();
    arc('same-target-'+key,check(id,file));arc('verify-'+key,['verify',id]);assert.deepEqual(snap(),stored);
    facts.responseSha=hash;facts.result=resumed.body.result.status;
    if(key==='17')facts.conflict=deny('different-answer',['observe',id,'--address',row.address,'--facts',json([{outcome:'FAIL',observed:'Conflicting answer',evidence:'counterexample'}])],/NO_MATCHING_ASSIGNMENT|CONFLICT|LOCAL/);
    return facts;
  });
  // A real external assignment allows a second, conflicting delivery to reach the no-replace boundary.
  experiment('17-external',()=>{
    const id=plan('external.ts');const {address}=arc('external',['assign',id,'--target','external.ts','--revision','external-v1']).body;
    const args=outcome=>['observe',id,'--address',address,'--facts',json([{outcome,observed:outcome,evidence:'external test fixture'}])];
    arc('first-external',args('PASS'));const before=snap();arc('retry-external',args('PASS'));assert.deepEqual(snap(),before);
    return {address,conflict:deny('conflict-external',args('FAIL'),/CONFLICT/)};
  });
  report.counters=counters;flush();console.log(json(report.cases,null,2),json(counters));
}
