#!/usr/bin/env python3
"""Read only selected paired tool metadata from a WAL-consolidated snapshot.
Outputs fixed command vocabulary and integer source addresses only; no raw args/results.
Regex candidate discovery isn't a shell interpreter. Shell success doesn't imply every statement ran."""
import sys,sqlite3,json,re,collections
from pathlib import Path
cohorts={44:{21913:'developer',21873:'reviewer'},49:{21921:'developer',21881:'reviewer'},48:{27951:'developer',27937:'reviewer',28302:'executor',28336:'successor',30203:'operator-A',30217:'operator-B',30231:'editor'}}
verbs={'arc':'list show create plan assign check observe verify decide assess ready'.split(),'vision':'show compare review change'.split(),'memory':'list show add archive'.split(),'tools':'list call add enable disable archive'.split(),'history':'runs case vision compare'.split()}
altern='|'.join(f'{g}\\s+(?:{"|".join(xs)})' for g,xs in verbs.items())+'|prepare|--version'
cmdpat=re.compile(r'(?<![\w-])(?:arc-loop(?:\.ts|\.mjs)?|\$\{?ARC(?:_LOOP)?\}?|\$\{?(?:CLI|AL|TOOL)\}?)[\s\'"]+('+altern+r')\b')
mcp=re.compile(r'(?<![\w])((?:arc|vision|memory|tools|history)_(?:list|show|create|plan|assign|check|observe|verify|decide|assess|compare|review|change|add|archive|call|enable|disable|runs|case|vision))\b')
leafs=('semver-change-guide','isa-draft-guide','experience-guide','harness-change-guide','repeated-work-guide','git-release-observation','isa-draft-review','effect-file-diagnostics','outcome-review','harness-repetition-sensor','git-release-claim','comparison-sheet-draft','notice-draft')
def scan(cmd):
 # Skip bodies of literal heredocs and standalone mention commands; do not infer execution from grep, echo or source files.
 active=[]; skipped=[]; pending=None
 for line in cmd.splitlines():
  if pending:
   if line.strip()==pending: pending=None
   else: skipped += [' '.join(x.split()) for x in cmdpat.findall(line)]
   continue
  h=re.search(r"<<-?\s*['\"]?([A-Za-z_][A-Za-z0-9_]*)['\"]?",line)
  if h: pending=h.group(1)
  # first command per shell segment. Plain quoted string in shell is not evidence.
  for seg in re.split(r'\s*(?:&&|\|\||;|\|)\s*',line):
   found=[' '.join(x.split()) for x in cmdpat.findall(seg)]
   if re.match(r'^\s*(?:echo|printf|cat|rg|grep|sed|git|ls|find|head|tail)\b',seg) or re.match(r'^\s*(?://|#|[A-Za-z_][\w]*=)',seg):
    skipped.extend(found);continue
   if found:
    for label in found:
     active.append((label,[leaf for leaf in leafs if leaf in seg] if label in ('tools call','arc check') else []))
 return active,skipped
def wrapper_literal(args):
 if not isinstance(args,dict):return None
 code=args.get('code','')
 if not isinstance(code,str):return None
 candidates=list(re.finditer(r'''tools\.bash\s*\(\s*\{\s*command\s*:\s*(["'`])((?:\\.|(?!\1)[\s\S])*?)\1''',code))
 if len(candidates)!=1:return None
 # interpolation remains unresolved; not a precise shell execution receipt
 return candidates[0][2].replace('\\n','\n').replace('\\t','\t').replace('\\"','"').replace("\\'","'").replace('\\`','`').replace('\\\\','\\')
def obj(x):
 try:return json.loads(x) if isinstance(x,str) else x
 except (ValueError,TypeError):return {}
c=sqlite3.connect(Path(sys.argv[1]).resolve().as_uri()+'?mode=ro&immutable=1',uri=True)
out=[]
for arc,threads in cohorts.items():
 for thread,role in threads.items():
  starts={};ends={}; dup=0;kinds=collections.Counter(); nested=collections.Counter(); names=collections.Counter(); events=[];excluded=[];unknown=[];leaf_mentions=[]; calls_without_response=[]
  rows=c.execute('SELECT id,record FROM "pi.harness.durable:entries" WHERE conversation_id=? ORDER BY commit_seq,id',(thread,))
  for eid,record in rows:
   d=json.loads(record);kind=d.get('kind');kinds[kind]+=1
   if kind=='pi.assistant':
    for mm in d.get('model',[]):
     for b in mm.get('content',[]):
      if isinstance(b,dict) and b.get('type')=='toolCall':
       k=b.get('id');dup+=int(k in starts);starts[k]=(eid,b.get('name'),b.get('arguments',{}))
   elif kind=='pi.tool-result':
    for m in d.get('model',[]): 
     if m.get('role')=='toolResult':
      k=m.get('toolCallId');dup+=int(k in ends);ends[k]=(eid,m)
  for k,(aid,name,args) in starts.items():
   if k not in ends: calls_without_response.append(aid);continue
   bid,m=ends[k];names[name]+=1
   surface=[]
   details=m.get('details',{}) if isinstance(m.get('details'),dict) else {}
   cs=details.get('calls') if name=='codemode' else None
   if isinstance(cs,list):
    nested['results_with_details']+=1
    for j,item in enumerate(cs):
     if not isinstance(item,dict):nested['malformed']+=1;continue
     nested['items']+=1; nested[item.get('status') if item.get('status') in ('ok','error') else 'other_status']+=1
     a=obj(item.get('args'));n=item.get('name')
     if n in ('bash','terminal','exec','exec_command'):
      raw=a.get('command',a.get('cmd')) if isinstance(a,dict) else None
      if isinstance(raw,str):surface.append((j,raw,item.get('status'),'nested-shell'))
      else:
       nested['shellArgsUnavailable']+=1
       candidate=wrapper_literal(args) if sum(isinstance(q,dict) and q.get('name')=='bash' for q in cs)==1 else None
       if candidate is not None:
        surface.append((j,candidate,item.get('status'),'wrapper-literal-correlated'))
       else:unknown.append([aid,bid,j,'unresolved-shell-arguments'])
     elif n=='codemode': unknown.append([aid,bid,j,'nested-codemode'])
     # Other nested calls do not establish native CLI execution.
   elif name=='codemode':
    nested['results_without_details']+=1
    # candidate only, wrapper JS code cannot prove subprocess execution
    if isinstance(args,dict) and cmdpat.search(str(args.get('code',''))):
     unknown.append([aid,bid,None,'wrapper-code-candidate'])
   elif name in ('bash','terminal','exec','exec_command') and isinstance(args,dict):
    surface.append((None,args.get('command',args.get('cmd','')),'error' if m.get('isError') else 'ok','direct-shell'))
   for j,command,status,mode in surface:
    if not isinstance(command,str):continue
    ev,sk=scan(command)
    for label,known in ev:events.append({'call':aid,'result':bid,'nestedIndex':j,'command':label,'mentionedLeaves':known,'shellStatus':status if status in ('ok','error') else 'unknown','surface':mode})
    for label in sk:excluded.append({'call':aid,'result':bid,'nestedIndex':j,'command':label})
    # Explicit test/mcp tokens as candidates; not proof of dispatch.
    for label in sorted(set(mcp.findall(command))):unknown.append([aid,bid,j,'mcp-token:'+label])
    argv_tokens=re.findall(r"""["'](arc|vision|memory|tools|history)["']\s*,\s*["']([a-z]+)["']""",command)
    for g,v in sorted(set(argv_tokens)):
     if v in verbs[g]:unknown.append([aid,bid,j,'argv-token:'+g+' '+v])

  out.append({'arc':arc,'thread':thread,'role':role,'entryKinds':kinds,'paired':sum(k in ends for k in starts),'unmatchedCalls':calls_without_response,'unmatchedResults':[v[0] for k,v in ends.items() if k not in starts],'duplicates':dup,'outer':names,'nested':nested,'events':events,'excluded':excluded,'uncertain':unknown})
json.dump({'schema':'bounded-shell-candidate-inventory-v1','threads':out},sys.stdout,ensure_ascii=False,indent=2)
