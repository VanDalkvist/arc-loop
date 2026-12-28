#!/usr/bin/env python3
"""Read only five authorized agent threads; output safe enumerations and entry IDs, never command payloads.
Command matches are static callsites in paired shell calls, not independently instrumented subprocesses.
"""
import sqlite3,json,re,collections,sys
from pathlib import Path
src=Path(sys.argv[1]).resolve()
db=sqlite3.connect(src.as_uri()+'?mode=ro&immutable=1',uri=True)
db.execute('pragma temp_store=memory')
threads={44497:"lead",44525:"review",46203:"reader",46211:"metrics",44511:"reuse"}
names={'bash','codemode','read','write','edit','pi__subagents__tools__send','pi__subagents__tools__list','pi__context__tools__search','mcp__exa__web_fetch_exa','pi__things__workspace__workspaces'}
def safe_name(n):return n if n in names else 'other'
cmd_re=re.compile(r'(?<![\w-])(?:arc-loop(?:\.js|\.ts)?|\$AL|\$ARC_LOOP)["\']?\s+((?:arc|vision|tools|memory|history)\s+[a-z-]+|prepare|help|--version)')
# Strict public command verbs; identify lexical candidates only.
verbs={'arc create','arc plan','arc assign','arc observe','arc assess','arc show','arc list','arc check','vision show','vision compare','vision review','vision change','tools list','tools call','memory list','memory show','memory add','prepare','help','--version'}
starts=[('orientation/baseline',0),('reader-metrics-reuse',45471),('ATIF-v2 plan',46772),('0.2.0 review',49579),('0.2.1 review',51487),('0.2.2 review',52263),('first reached/post-release live check',52451),('0.2.3 corrective turn',54573),('final assess',54737)]
def stage(i):return next(n for n,v in reversed(starts) if i>=v)
def obj(a):
 if isinstance(a,str):
  try:return json.loads(a)
  except:return {}
 return a if isinstance(a,dict) else {}
def argument_state(a):
 if isinstance(a,str):
  try: json.loads(a); return 'json_complete'
  except: return 'nonparseable_or_truncated'
 return 'object' if isinstance(a,dict) else 'unknown'
def shell_info(a): 
 c=obj(a).get('command','')
 if not isinstance(c,str):return []
 # Ignore heredoc body, source write payload; allow literal command on line after delimiter closes
 found=[]; delim=None
 for line in c.splitlines():
  if delim:
   if line.strip()==delim:delim=None
   continue
  hit=re.search(r"<<-?\s*['\"]?([A-Za-z_][A-Za-z_0-9]*)",line)
  if hit:delim=hit.group(1)
  for m in cmd_re.finditer(line):
   v=m.group(1)
   if v not in verbs:continue
   prefix=line[:m.start()]
   cls='execution_candidate'
   if re.search(r'\b(?:echo|printf|grep|rg)\s|^\s*#|\b(?:command|text|code)\s*:',prefix):cls='text_or_search'
   found.append({'verb':v,'classification':cls})
 return found
allrows=[]; summ=[]
for t,role in threads.items():
 pending={};calls=[];kinds=collections.Counter(); result_count=0; nested=collections.Counter(); input_authors=collections.Counter(); usage_numeric=collections.Counter()
 for i,seq,s in db.execute('select id,commit_seq,record from "pi.harness.durable:entries" where conversation_id=? order by commit_seq,id',(t,)):
  k=json.loads(s).get('kind'); kinds[k]+=1
  if k not in ('pi.assistant','pi.tool-result','pi.harness.input'):continue
  d=json.loads(s)
  if k=='pi.harness.input':
   auth=d.get('data',{}).get('author',{}).get('kind','unknown')
   input_authors[auth if auth in ('person','agent','conversation','plugin','subagent','system') else 'unknown']+=1
  for m in d.get('model',[]):
   if k=='pi.assistant':
    if m.get('role')!='assistant':continue
    for u,v in (m.get('usage') or {}).items():
     if u in ('input','output','cacheRead','cacheWrite','totalTokens') and isinstance(v,(int,float)):usage_numeric[u]+=v
    for x in m.get('content',[]):
     if x.get('type')=='toolCall':
      pending[x['id']]=(i,safe_name(x.get('name')),shell_info(x.get('arguments')) if x.get('name')=='bash' else [])
   if k=='pi.tool-result':
    if m.get('role')!='toolResult':continue
    result_count+=1
    match=pending.pop(m['toolCallId'],None)
    r={'thread':t,'role':role,'call':match[0] if match else None,'result':i,'tool':safe_name(m.get('toolName')),'error':bool(m.get('isError')),'phase_window':stage(i),'command_candidates':match[2] if match else [],'nested':[]}
    for x in (m.get('details') or {}).get('calls',[]):
     if m.get('toolName')!='codemode':continue
     n=safe_name(x.get('name')); st=x.get('status') if x.get('status') in ('ok','error','incomplete') else 'unknown'
     nested[n,st]+=1
     r['nested'].append({'tool':n,'status':st,'argumentState':argument_state(x.get('args')),'command_candidates':shell_info(x.get('args')) if n=='bash' else []})
    calls.append(r)
 allrows+=calls
 summ.append({'thread':t,'role':role,'entries':sum(kinds.values()),'entryKinds':kinds,'paired':sum(x['call']!=None for x in calls),'unmatchedResults':sum(x['call']==None for x in calls),'unmatchedCalls':[(i,n) for i,n,_ in pending.values()],'wrapperErrors':sum(x['error'] for x in calls),'wrapperNames':collections.Counter(x['tool'] for x in calls),'nested':{f'{n}:{s}':c for (n,s),c in nested.items()},'inputAuthors':input_authors,'usageSums':usage_numeric})
json.dump({'threads':summ,'pairedInventory':allrows,'phaseWindows':starts},sys.stdout,ensure_ascii=False,indent=2)
