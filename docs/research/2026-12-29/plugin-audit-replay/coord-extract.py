"""Read-only scoped audit of task metadata and paired executable surfaces. No source text emitted."""
import collections as C, datetime, json, pathlib, re, sqlite3, sys
DB=sys.argv[1]
OUT=pathlib.Path(sys.argv[2])
THREADS=(1,9290,10342,16617,16829,19419,20232,21079)
TABLE='"pi.harness.durable:entries"'
D=sqlite3.connect(pathlib.Path(DB).resolve().as_uri()+'?mode=ro&immutable=1',uri=True)
# Restricted tool names only; aggregate all other tool names.
SAFE=set('bash codemode read write edit pi__subagents__tools__spawn pi__subagents__tools__send pi__subagents__tools__list pi__subagents__tools__answer pi__subagents__tools__make pi__subagents__tools__config pi__subagents__tools__update'.split())
def safe(s): return s if s in SAFE else 'other'
def time(m):
 t=m.get('timestamp')
 return datetime.datetime.fromtimestamp(t/1000,datetime.timezone.utc).isoformat() if isinstance(t,(int,float)) else None
def bucket(i):
 if i<21904:return 'historical_before_44_49'
 if i<27930:return '44_49_parallel'
 if i<31406:return '48'
 if i<37376:return 'comparative_audit_design'
 if i<44325:return 'arc_loop_audit_first'
 if i<45935:return 'producer_separation'
 if i<54114:return 'atif_and_review'
 return 'final_release_integration'
# Lexical scanner of known CLI command expressions. This is a candidate inventory; shell
# child execution not inferred, e.g. heredoc or source generation and quoted examples.
COMMAND=re.compile(r'(?<![\w-])(?:arc-loop(?:\.mjs|\.ts)?|bin/arc-loop\.mjs)\s+(?:(arc|vision|memory|tools|history)\s+([a-z-]+)|(?:prepare|check|ready)(?=\s|$))')
def candidates(a):
 if not isinstance(a,dict):return []
 s=a.get('command') or a.get('cmd') or a.get('code') or ''
 if not isinstance(s,str):return []
 labels=[]
 for m in COMMAND.finditer(s):
  lab=(m.group(1)+' '+m.group(2)) if m.group(1) else m.group(0).split()[-1]
  if lab in ('arc create','arc plan','arc assign','arc observe','arc assess','arc show','arc list','vision show','vision compare','vision review','vision change','memory list','memory show','tools list','tools call','tools attach','tools detach','tools archive','history case','history compare','history runs','prepare','check','ready'):labels.append(lab)
 return labels
totals=[]; data={}; correction={}; checksum_sets={}
for thread in THREADS:
 kinds=C.Counter(); calls={}; results={}; nested=C.Counter(); wrappers=C.Counter(); stagecounts=C.defaultdict(C.Counter); stagecalls=[]; labels=C.Counter(); authorKinds=C.Counter(); dispatches=[]; nested_candidates=[]; nested_bad=0; input_sources=[]; usage_stages=C.defaultdict(C.Counter)
 for i,seq,raw in D.execute('select id,commit_seq,record from '+TABLE+' where conversation_id=? order by commit_seq,id',(thread,)):
  x=json.loads(raw); kind=x['kind']; kinds[kind]+=1
  if kind=='pi.harness.input':
   ak=(x.get('data') or {}).get('author',{}).get('kind')
   authorKinds[ak if ak in ('person','agent','conversation','plugin','subagent','system') else 'unknown']+=1
   stagecounts[bucket(i)]['input:'+str(ak if ak in ('person','agent','conversation','plugin','subagent','system') else 'unknown')]+=1
   input_sources.append({'entry':i,'kind':ak if ak in ('person','agent','conversation','plugin','subagent','system') else 'unknown','stage':bucket(i)})
  for m in x.get('model',[]):
   if m.get('role')=='assistant':
    u=m.get('usage'); st=usage_stages[bucket(i)]; st['assistantMessages']+=1
    if isinstance(u,dict):
     st['usageObserved']+=1
     for f in ('input','output','cacheRead','cacheWrite','reasoning','totalTokens'):
      if isinstance(u.get(f),(int,float)) and not isinstance(u.get(f),bool):
       st[f+'Sum']+=u[f];st[f+'Observed']+=1
     cost=u.get('cost')
     if isinstance(cost,dict) and isinstance(cost.get('total'),(int,float)):
      kind='provider' if cost.get('totalFromProvider') is True else ('catalog' if cost.get('totalFromProvider') is False else 'unknownBasis')
      st[kind+'CostObserved']+=1;st[kind+'CostSum']+=cost['total']
     else:st['costUnknown']+=1
    else:st['usageUnknown']+=1;st['costUnknown']+=1
    for b in m.get('content',[]):
     if b.get('type')=='toolCall':
      calls[b['id']]=(i,b.get('name'),b.get('arguments'),time(m))
   if m.get('role')=='toolResult':
    results[m.get('toolCallId')]=(i,m.get('toolName'),m.get('isError'),time(m))
    if m.get('toolName')=='codemode':
     det=m.get('details') or {}; ns=det.get('calls')
     if isinstance(ns,list):
      for z in ns:
       if not isinstance(z,dict): continue
       name=safe(z.get('name')); st=z.get('status') if z.get('status') in ('ok','error') else 'unknown'
       nested[(name,st)]+=1; stagecounts[bucket(i)]['nested:'+name+':'+st]+=1
       if name=='bash':
        a=z.get('args')
        if isinstance(a,str):
         try: a=json.loads(a)
         except ValueError: nested_bad+=1; a=None
        ls=candidates(a)
        if ls: nested_candidates.append({'resultEntry':i,'status':st,'candidateCommands':ls})
       if name in ('pi__subagents__tools__spawn','pi__subagents__tools__send'):
        dispatches.append({'resultEntry':i,'time':time(m),'tool':name,'status':st,'stage':bucket(i)})
   if thread==1 and i in (54796,54798,55346,55349,55359,55361):
    v=' '.join(str(b.get('arguments','')) if b.get('type')=='toolCall' else b.get('text','') for b in m.get('content',[]) if b.get('type') in ('toolCall','text') and (m.get('role')=='toolResult' or b.get('type')=='toolCall'))
    checksum_sets[i]=set(re.findall(r'\b[a-f0-9]{64}\b',v))
    correction[i]={'time':time(m),'error':m.get('isError'),'intermediate_cbb6924':'cbb6924' in v,'producer_0_2_3':'0.2.3' in v,'consumer_0_3_2':'0.3.2' in v,'pair_606022_264164':all(w in v for w in ('606022','264164')),'pair_85_46':all(re.search(r'\b'+w+r'\b',v) for w in ('85','46')),'shasum_command':'shasum' in v,'checksum_token_count':len(re.findall(r'\b[a-f0-9]{64}\b',v))}
 for key,(i,name,args,ts) in calls.items():
  if key not in results:continue
  j,rname,isError,rt=results[key]; wrappers[(safe(name),'error' if isError else 'ok')]+=1
  stagecounts[bucket(i)]['paired:'+safe(name)]+=1
  if name in ('bash','codemode'):
   ls=candidates(args)
   if ls:
    labels.update(ls);stagecalls.append({'call':i,'result':j,'time':ts,'surface':name,'wrapperError':isError,'candidateCommands':ls})
  # For exact correction prove wrapper pairing, not mere adjacent entries.
  if thread==1 and i in correction:correction[i]['pairedResult']=j
 row={'thread':thread,'entries':sum(kinds.values()),'entryKinds':dict(kinds),'paired':len(calls.keys()&results.keys()),'unmatchedCalls':len(calls.keys()-results.keys()),'unmatchedResults':len(results.keys()-calls.keys()),'wrapperErrors':sum(v for (n,s),v in wrappers.items() if s=='error'),'wrapperCounts':{n+':'+s:v for (n,s),v in wrappers.items()},'nestedDetailsCalls':sum(nested.values()),'nestedCounts':{n+':'+s:v for (n,s),v in nested.items()},'authorKinds':dict(authorKinds),'lexicalCommandCounts':dict(labels),'nestedArgsUnparseable':nested_bad}
 totals.append(row);data[str(thread)]={'metadata':row,'stageCounts':{k:dict(v) for k,v in stagecounts.items()},'dispatchMetadata':dispatches,'commandCandidates':stagecalls,'nestedCommandCandidates':nested_candidates,'inputSources':input_sources,'usageByStage':{k:dict(v) for k,v in usage_stages.items()}}
correction['first_archive_hash_comparison']={'shared':len(checksum_sets.get(55346,set())&checksum_sets.get(55349,set())),'symmetricDifference':len(checksum_sets.get(55346,set())^checksum_sets.get(55349,set()))}
historicalSegments=[]
for t,lo,hi,label in [(9290,0,18220,'41 development'),(9290,18220,999999,'43 review'),(16617,18801,999999,'43 consumer trial'),(16829,0,19145,'43 original delivery'),(19419,0,22423,'47 original delivery')]:
 records=[json.loads(r[0]) for r in D.execute('select record from '+TABLE+' where conversation_id=? and id>=? and id<?',(t,lo,hi))]
 result=[m for r in records for m in r.get('model',[]) if m.get('role')=='toolResult']
 historicalSegments.append({'thread':t,'fromInclusive':lo,'toExclusive':hi,'label':label,'entryCount':len(records),'results':len(result),'wrapperErrors':sum(bool(m.get('isError')) for m in result)})
OUT.write_text(json.dumps({'scope':THREADS,'totals':totals,'releaseCorrection':correction,'historicalSegments':historicalSegments,'threads':data},ensure_ascii=False,indent=2)+'\n')
