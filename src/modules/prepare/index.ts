import type { createVision } from "../vision/index.ts";
import type { createMemory } from "../memory/index.ts";
import type {ProjectTools,ToolBinding} from "../project-tools/index.ts";
import {measurementIdentity,measurementAddress} from "../records/index.ts";
import type { Arc, LessonMoment } from "../records/index.ts";
import type { ArcWorkCard } from "../arc-outcome/index.ts";
import { fail, failureCode } from "../failure/index.ts";

type VisionRead = ReturnType<typeof createVision>["show"];
type MemoryRead = ReturnType<typeof createMemory>["index"];
type CatalogRead = ProjectTools["catalog"];
type ArcIndex = () => readonly Arc[];
type Options = { query?: string; isc?: string; limit?: number; offset?: number; toolRole?: ToolBinding["role"]; allTools?: boolean; moment?: LessonMoment };
const defaultLimit = 12;
const maxLimit = 100;
const source = (cli: string, mcp: string, args: Record<string,unknown> = {})=>({cli,mcp:{name:mcp,arguments:args}});
const fullIndex = source("arc-loop prepare", "prepare");
function read<T>(fn:()=>T) {
  try { return {status:"read" as const, value:fn()}; }
  catch(error) { return {status:"error" as const, code:failureCode(error,"READ_FAILED")}; }
}
function page<T>(all:readonly unknown[], selected:readonly T[], limit:number, offset:number, incomplete = false) {
  const items = selected.slice(offset,offset+limit);
  const remaining = selected.length - Math.min(selected.length,offset+items.length);
  const nextOffset = remaining > 0 ? offset+items.length : null;
  const status = incomplete ? "partial" : !all.length ? "empty" : !selected.length ? "no_match" :
    offset > 0 || remaining > 0 ? "truncated" : "ready";
  return { status,total:all.length,matched:selected.length,shown:items.length,offset,remaining,
    nextOffset,items,fullIndex };
}

export function createPrepare(projectDir: string, vision: VisionRead, memory: MemoryRead, catalog: CatalogRead, arcs: ArcIndex, workCard: (arcId: string) => ArcWorkCard, registered: ReadonlyMap<string, ToolBinding>) {
  function inputAddress(t: ToolBinding) {
    const r=registered.get(t.id);
    const same=r?.package===t.package && r.version===t.version && r.revision===t.revision;
    return {cli:"arc-loop tools call "+t.id+" --schema",mcp:same
      ? {status:"registered" as const,method:"tools/list",toolName:"tools_call_"+t.id}
      : {status:"reconnect_required" as const,reason:"Current project tool is active but this command tree has no matching registered binding. Reconnect MCP, then discover via tools/list."}};
  }
  function toolCard(t:ToolBinding, reason:Record<string,unknown>) {
    return {
      id:t.id,package:t.package,version:t.version,revision:t.revision,role:t.role,execution:t.execution,purpose:t.purpose,
      ...(t.moments ? {moments:t.moments} : {}),
      reason,
      ...(t.measurement ? { measurement: t.measurement,
        ifSelected:{cli:"arc-loop arc plan <arc> --sensor "+measurementAddress(measurementIdentity(t)!)+" --question <question> --prediction <prediction-without-checks>",
          mcp:{name:"arc_plan",arguments:{sensor:measurementAddress(measurementIdentity(t)!)}},
          description:"If this measurement answers your question, select the sensor and provide your own prediction without checks. The host supplies its declared condition and freezes the exact selected contract."} } : {}),
      judgement:t.execution==="inferential" ? "Agent interprets the returned help; not acceptance or authorization." :
        t.role==="gate" ? "Only the provider's declared claim is checked; never authorizes other work." :
          "Interpret the measured fact and its coverage; not acceptance or authorization.",
      input:inputAddress(t),
      availableOnlyAtRead:true
    };
  }
  return ({query,isc,limit=defaultLimit,offset=0,toolRole,allTools,moment}:Options={})=>{
    if(!Number.isSafeInteger(limit)||limit<1||limit>maxLimit||!Number.isSafeInteger(offset)||offset<0)
      fail("INVALID_PREPARE_PAGE");
    if(isc!==undefined&&!/^ISC-[1-9][0-9]*$/.test(isc))fail("INVALID_VISION_ISC");
    const needle=query?.trim().toLowerCase() || "";
    const literal=(...values:string[])=>!needle || values.some(v=>v.toLowerCase().includes(needle));
    const reason=needle ? {kind:"literal" as const,query:query!.trim()} : {kind:"available_index" as const};
    const v=read(()=>vision());
    const visionSection=v.status==="error" ? {
      status:v.code==="NO_VISION" ? "absent" : "error",code:v.code,source:source("arc-loop vision show","vision_show"),
    } : (() => {
      const current=v.value.vision;
      const all=current.criteria.filter(c=>!c.archive);
      const selected=isc ? current.criteria.filter(c=>c.id===isc) : needle ? all.filter(c=>literal(c.id,c.criterion,c.probe.check,c.probe.threshold)) : [];
      const criteria=selected.map(c=>({id:c.id,criterion:c.criterion,archived:!!c.archive,
        ...(c.archive?{archive:c.archive}:{}),
        ...(isc?{probe:c.probe,...(c.verification===undefined?{}:{verification:c.verification}),
          ...(c.verificationSource===undefined?{}:{verificationSource:c.verificationSource})}:{}),
        reason:isc?{kind:"exact_isc",id:isc}:reason}));
      return { status:"ready",version:current.version,sha256:v.value.sha256,name:current.name,
        ...(isc ? { lineage: source("arc-loop vision show --isc " + isc, "vision_show", {isc}) } : {}),
        direction:current.idealState.l3, constraints:current.constraints,
        milestone:{...current.milestone,progress:v.value.milestoneProgress},progress:v.value.progress,
        source:source("arc-loop vision show "+current.version,"vision_show",{version:current.version}),
        criteria:isc||needle?page(isc?current.criteria:all,criteria,limit,offset):{status:"not_requested",total:all.length},
        fullSections:["idealState","jobs","problem","vision","outOfScope","language","principles","constraints","criteria","fog","milestone","testStrategyContext","decisions","verificationContext","references"] };
    })();
    const m=read(()=>memory({query,moment}));
    const lessonReason={...(needle?{kind:"literal" as const,query:query!.trim()}:{kind:"available_index" as const}),...(moment?{moment}:{})};
    const lessons=m.status==="error"?m:(()=>{
      const {entries,total,matched,scope,omissions}=m.value;
      return {
        status: entries.length?"ready":total?"no_match":"empty",
        total,matched,shown:entries.length,offset:0,remaining:0,nextOffset:null,
        items:entries.map(entry=>({...entry,reason:lessonReason})),
        scope,omissions,
        reading:"Complete compact index: heading and conditions for every matched lesson, with no page cutoff. Open one with memory show for its original statement, source and reconsideration condition.",
        detail:{cli:"arc-loop memory show <lesson-id>",mcp:{name:"memory_show",arguments:{lesson:"<lesson-id>"}}},
        fullList:source("arc-loop memory list --full","memory_list",{full:true}),
        source:source("arc-loop memory list","memory_list")
      };
    })();
    const a=read(()=>arcs());
    const arcsSection=a.status==="error"?{status:"error" as const,code:a.code,source:source("arc-loop arc list","arc_list")}:(()=>{
      const all=a.value;
      const matchedArcs=needle?all.filter(arc=>literal(arc.arcId,arc.idealState,
        ...(arc.schemaVersion===4?arc.criteria.flatMap(c=>[c.id,c.criterion]):[]))):all;
      const from=offset, to=Math.min(matchedArcs.length,offset+limit);
      const built=from<to?read(()=>matchedArcs.slice(from,to).map(arc=>({...workCard(arc.arcId),reason}))):{status:"read" as const,value:[] as (ReturnType<typeof workCard>&{reason:typeof reason})[]};
      if(built.status==="error")return {status:"error" as const,code:built.code,source:source("arc-loop arc list","arc_list")};
      const items=built.value;
      const remaining=matchedArcs.length-Math.min(matchedArcs.length,from+items.length);
      const nextOffset=remaining>0?from+items.length:null;
      const status=!all.length?"empty":!matchedArcs.length?"no_match":offset>0||remaining>0?"truncated":"ready";
      return {status,total:all.length,matched:matchedArcs.length,shown:items.length,offset,remaining,nextOffset,items,
        fullIndex:source("arc-loop arc list","arc_list")};
    })();
    const c=read(()=>catalog());
    const toolIndex=source("arc-loop prepare --all-tools","prepare",{allTools:true});
    const toolRequested=!!(needle||toolRole||allTools);
    const tools=c.status==="error"?c:(()=>{
      const selected=toolRequested?c.value.tools.filter(t=>(!toolRole||t.role===toolRole) && (allTools||literal(t.id,t.package,t.purpose,t.role,t.execution))):[];
      const projected=page(c.value.tools,selected.map(t=>toolCard(t,
        {kind:needle&&!allTools?"literal":toolRole?"role":"explicit_catalog",...(needle&&!allTools?{query:query!.trim()}:{}),...(toolRole?{role:toolRole}:{})})
      ),limit,offset,c.value.issues.length>0);
      return {...projected,...(!toolRequested && projected.status==="no_match"?{status:"not_requested",matched:null}:{}),
        fullIndex:toolIndex,roles:Object.fromEntries(["guide","sensor","gate"].map(role=>[role,c.value.tools.filter(t=>t.role===role).length])),
        issues:c.value.issues,disabled:c.value.disabled,
        source:{cli:"arc-loop --llms",mcp:{method:"tools/list"}},
        discover:[
          {description:"Before an action, find guidance by purpose.",...source("arc-loop prepare --tool-role guide --query <keyword>","prepare",{toolRole:"guide"})},
          {description:"After an action, find observations by purpose.",...source("arc-loop prepare --tool-role sensor --query <keyword>","prepare",{toolRole:"sensor"})},
          {description:"For a decision, find applicable gates.",...source("arc-loop prepare --tool-role gate --query <keyword>","prepare",{toolRole:"gate"})},
          {description:"Reveal the complete catalog if the scope is uncertain.",...toolIndex},
        ]};
    })();
    const momentTools=!moment?{status:"not_requested" as const}:c.status==="error"?{status:"error" as const,code:c.code,source:source("arc-loop prepare --moment "+moment,"prepare",{moment})}:(()=>{
      const selected=c.value.tools.filter(t=>t.moments?.includes(moment));
      const projected=page(c.value.tools,selected.map(t=>toolCard(t,{kind:"declared_moment",moment})),limit,offset,c.value.issues.length>0);
      return {...projected,source:source("arc-loop prepare --moment "+moment,"prepare",{moment}),
        reading:"Active project tools that declared this decision moment. Call one with tools call <id> --payload <JSON> (MCP tools_call_<id>); inspect its input with the listed schema command. Declaring a moment runs nothing and grants no authority."};
    })();
    const contributions=isc ? (() => {
      const a=read(()=>arcs());
      if(a.status==="error")return a;
      const all=a.value.flatMap(arc=>arc.schemaVersion===4&&arc.vision?
        arc.vision.contributions.map(link=>({
          arcId:arc.arcId,visionVersion:arc.vision!.version,visionSha256:arc.vision!.sha256,localCriterionId:link.arcCriterionId,
          visionCriterionId:link.visionCriterionId,reason:"declared_contribution_not_assessed",
          source:source("arc-loop arc show "+arc.arcId,"arc_show",{arc:arc.arcId})
        })):[]);
      return {...page(all,all.filter(x=>x.visionCriterionId===isc),limit,offset),unlinkedArcs:a.value.filter(arc=>arc.schemaVersion!==4||!arc.vision).length};
    })():{status:"not_requested"};
    return {project:projectDir,mode:needle||isc?"explicit_filter":"orientation",query:query?.trim()||null,isc:isc||null,
      scope:"Read-only index. Arcs list the promise, last assessment with verified basis, facts not cited by it, pending returns and explicit owner question; momentTools lists active project tools that declared the requested moment; no inferred task, semantic ranking, handler execution, acceptance or authorization.",
      selection:"Agent chooses or rejects a candidate by its purpose and current work. Request the kind of help or purpose terms only when needed; the full catalog is separate. Refresh discovery before explicit invocation. MCP registration is the current command tree snapshot; reconnect for a changed binding."+
        (v.status==="read"&&(moment==="planning"||moment==="assessment"||moment==="deviation")
          ?" Consider which standing ISA conditions the intended change could disturb, including conditions not linked to this arc. Use targeted `prepare --query` candidates and `prepare --isc <id>` for the current probe and recorded verification when needed; literal matches do not establish applicability. Keep relevant preservation evidence in the ordinary plan and judgement. No complete ISA rerun, additional mandatory operation or automatic verification change.":""),
      page:{limit,offset,continuation:"Repeat prepare with same filters, limit and the section nextOffset; all sections use this offset."},
      vision:visionSection,arcs:arcsSection,lessons,tools,momentTools,contributions,actions:[fullIndex,source("arc-loop arc list --json","arc_list"),source("arc-loop memory list","memory_list"),{cli:"arc-loop memory show <lesson-id>",mcp:{name:"memory_show",arguments:{lesson:"<lesson-id>"}}}]};
  };
}
