#!/usr/bin/env python3
"""Read only five authorized threads from a WAL-consolidated offline copy.
Never output text/arguments/answers/reasoning. Command labels are fixed vocabulary
and are candidate expressions, not process counts or proof by themselves."""
import sqlite3,json,re,collections,sys
DB=sys.argv[1]
IDS=[37647,37416,37770,37778,37402]
# Temporal cross-role buckets; operational transitions, not evidence that every
# invocation in a bucket belongs to that arc. Include abandoned draft explicitly.
def stage(id):
    return 'arc1' if id<=43521 else 'arc2' if id<45159 else 'arc3' if id<=54072 else 'arc4' if id<55148 else 'draft5' if id<55212 else 'arc6'
P=r'\b(?:arc\s+(?:create|plan|assign|observe|assess|show|list|check|ready)|vision\s+(?:show|compare|review|change)|tools\s+(?:add|call|list|disable|enable|show)|prepare\b|memory\s+(?:list|show))'
c=sqlite3.connect('file:'+DB+'?mode=ro&immutable=1',uri=True)
c.execute('pragma temp_store=MEMORY')
def counters(): return {"entries":0,"kind":collections.Counter(),"outerCalls":0,"matched":0,"outerErrors":0,"nested":0,"nestedNames":collections.Counter(),"nestedStatus":collections.Counter(),"bashArgsTruncated":0,"bashArgsComplete":0,"candidateExpressions":collections.Counter(),"outerNames":collections.Counter(),"detailsPresent":0,"directBashExpressions":collections.Counter(),"usage":collections.Counter(),"inputKinds":collections.Counter()}
by=collections.defaultdict(counters); timeline=collections.defaultdict(counters); calls={}; joined=[]; unmatched=[]
for t,id,rs in c.execute('SELECT conversation_id,id,record FROM "pi.harness.durable:entries" WHERE conversation_id in (?,?,?,?,?) ORDER BY conversation_id,commit_seq,id', IDS):
 r=json.loads(rs); k=r.get('kind'); b=by[str(t)]; s=timeline[stage(id)]
 for z in (b,s):z['entries']+=1;z['kind'][k]+=1
 if k=='pi.harness.input':
  a=(r.get('data') or {}).get('author') or {}
  key=str(a.get('kind','unknown'))+(':main' if a.get('main') is True else '')
  for z in (b,s):z['inputKinds'][key]+=1
 if k=='pi.assistant':
  for m in r.get('model',[]):
   u=m.get('usage') or {}
   if not u:continue
   for z in (b,s):
    z['usage']['records']+=1
    for field in ('input','output','cacheRead','cacheWrite','reasoning','totalTokens'):
     value=u.get(field)
     if isinstance(value,(int,float)):z['usage'][field]+=value;z['usage'][field+'Known']+=1
    cost=u.get('cost') or {}
    if isinstance(cost.get('total'),(float,int)):
     src='provider' if cost.get('totalFromProvider') is True else 'catalog' if cost.get('totalFromProvider') is False else 'unknown'
     z['usage'][src+'USD']+=cost['total'];z['usage'][src+'CostRecords']+=1
  for m in r.get('model',[]):
   for p in m.get('content',[]):
    if p.get('type')=='toolCall':
     for z in (b,s):z['outerCalls']+=1
     # inspect only toolCall arguments, never content or reasoning
     calls[(t,p['id'])]=(id,p.get('name'),p.get('arguments',{}))
 if k!='pi.tool-result':continue
 for m in r.get('model',[]):
  key=(t,m.get('toolCallId')); call=calls.pop(key,None)
  if not call:unmatched.append({'thread':t,'result':id});continue
  start,name,args=call
  nested=(m.get('details') or {}).get('calls',[]) if name=='codemode' else []
  if not isinstance(nested,list):nested=[]
  for z in (b,s):
   z['matched']+=1;z['outerErrors']+=int(m.get('isError') is True);z['outerNames'][name]+=1;z['detailsPresent']+=int(name=='codemode' and isinstance((m.get('details') or {}).get('calls'),list))
  items=[]
  for n in nested:
   if not isinstance(n,dict):continue
   nm=n.get('name','unknown'); status=n.get('status','unknown')
   # actual names from metadata; whitelist known observed names, other => generic.
   if not re.fullmatch(r'(?:bash|edit|write|read|pi__[a-z_]+__+[a-z_]+(?:__+[a-z_]+)*|mcp__gbrain__(?:recall|query))',nm):nm='other'
   if status not in ('ok','error','unknown','incomplete'):status='other'
   for z in (b,s):z['nested']+=1;z['nestedNames'][nm]+=1;z['nestedStatus'][status]+=1
   item={'name':nm,'status':status}
   if nm=='bash':
    a=n.get('args'); parsed=None
    try:parsed=json.loads(a)
    except (ValueError,TypeError):pass
    if isinstance(parsed,dict):
     item['args']='complete'; cmd=parsed.get('command','')
     for z in (b,s):z['bashArgsComplete']+=1
    else:
     item['args']='truncated_or_invalid';cmd=a if isinstance(a,str) else ''
     for z in (b,s):z['bashArgsTruncated']+=1
    hits=[x.group() for x in re.finditer(P,cmd)]
    if hits:item['candidateLabels']=hits
   items.append(item)
  code=args.get('code','') if name=='codemode' and isinstance(args,dict) else args.get('command','') if name=='bash' and isinstance(args,dict) else ''
  hits=[x.group() for x in re.finditer(P,code)]
  # outer expressions retained as candidate inventory with observed nested results
  # no claim they all ran; examples may occur inside heredocs or source writes.
  for z in (b,s):
   z['candidateExpressions'].update(hits)
   if name=='bash':z['directBashExpressions'].update(hits)
  joined.append({'thread':t,'call':start,'result':id,'stage':stage(start),'outer':name if name in ('codemode','read','write','edit','bash') else 'other','error':m.get('isError') is True,'nested':items,**({'candidateLabels':hits} if hits else {})})
print(json.dumps({'threads':by,'temporalBuckets':timeline,'pairs':joined,'unmatchedResults':unmatched,'unmatchedCalls':[{'thread':t,'call':v[0]} for (t,_),v in calls.items()]},ensure_ascii=False,indent=2))
