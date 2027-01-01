import type { createVision } from "../vision/index.ts";
import type { createMemory } from "../memory/index.ts";
import type {ProjectTools,ToolBinding,CatalogEntry} from "../project-tools/index.ts";
import {measurementIdentity,measurementAddress} from "../records/index.ts";
import type { Arc, LessonMoment } from "../records/index.ts";
import type { EffectiveVisionBinding } from "../inquiry/index.ts";
import { ownerIsaQuestion } from "../isa-guidance/index.ts";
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

export function createPrepare(projectDir: string, vision: VisionRead, memory: MemoryRead, catalog: CatalogRead, arcs: ArcIndex,
  bindingOf: (arcId: string) => EffectiveVisionBinding | null,
  workCard: (arcId: string) => ArcWorkCard, registered: ReadonlyMap<string, ToolBinding>) {
  function inputAddress(t: ToolBinding) {
    const r=registered.get(t.id);
    const same=r?.package===t.package && r.version===t.version && r.revision===t.revision;
    return {cli:"arc-loop tools call "+t.id+" --schema",mcp:same
      ? {status:"registered" as const,method:"tools/list",toolName:"tools_call_"+t.id}
      : {status:"reconnect_required" as const,reason:"Current project tool is active but this command tree has no matching registered binding. Reconnect MCP, then discover via tools/list."}};
  }
  function toolCard(entry:CatalogEntry, reason:Record<string,unknown>) {
    const t=entry.binding;
    const base = {
      id:t.id,package:t.package,version:t.version,revision:t.revision,role:t.role,execution:t.execution,purpose:t.purpose,
      ...(t.moments ? {moments:t.moments} : {}),
      state:entry.state,
      callable:entry.state==="active",
      trustedBundled:entry.trustedBundled,
      reason,
    };
    const connect = entry.connectable ? {
      cli:`arc-loop tools connect ${t.package} --tool ${t.id}`,
      mcp:{name:"tools_connect",arguments:{package:t.package,tool:t.id}},
      description:entry.state==="unavailable"
        ? "Refresh this trusted bundled connection to the installed Arc Loop distribution revision. Writes arc-loop.tools.json only, preserves settings, imports/calls no provider code and makes no external request."
        : "Connect this trusted bundled tool for the project. Writes arc-loop.tools.json only; imports/calls no provider code, makes no external request and grants no authority. A live MCP session must reconnect before calling it.",
    } : undefined;
    const afterConnect = {
      cli:`arc-loop tools call ${t.id} --schema --json`,
      mcp:{name:`tools_call_${t.id}`,note:"Reconnect a live MCP session after connecting; a fresh CLI process sees it immediately."},
      description:"After connecting, inspect the input and call the tool explicitly; connection is availability, not application, result or transfer.",
    };
    if (entry.state === "active") return {
      ...base,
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
    if (entry.state === "not_connected") return {
      ...base,
      ...(t.measurement ? { measurement: t.measurement } : {}),
      judgement:"Trusted bundled tool available in this Arc Loop distribution but not connected in this project. Decide from its purpose whether it can change the current decision; connecting changes availability only and does not call or apply it.",
      ...(connect ? { connect, afterConnect } : { ownerRequired:"This package is not part of the delegated trusted defaults; the project owner attaches it with tools add." }),
    };
    if (entry.state === "unavailable") return {
      ...base,
      ...(t.measurement ? { measurement: t.measurement } : {}),
      judgement:"A connection exists for this tool, but it is not available in this environment or revision. Do not present it as callable or as a result.",
      issue:entry.issue,
      ...(connect ? { connect, afterConnect } : { ownerRequired:"This connection needs the project owner's attention; the executing agent cannot replace a local or third-party provider." }),
    };
    if (entry.state === "disabled_by_owner") return {
      ...base,
      judgement:"Disabled by the project owner. Do not enable, connect or bypass it; ask the owner only if this tool is genuinely needed.",
      ownerDecision:{decision:"disabled",note:"Owner-controlled disable. This is different from a missing connection and must not be bypassed."},
    };
    return {
      ...base,
      judgement:"Archived by the project owner. Do not re-add, connect or bypass it; earlier decisions remain readable.",
      ownerDecision:{decision:"archived",...(entry.reason?{reason:entry.reason}:{}),
        note:"Owner-controlled archive with reason. This is different from a missing connection and must not be bypassed."},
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
      ...(v.code==="NO_VISION" ? {
        message:"No project ISA (vision) is recorded yet. An arc is part of one ISA vision: creating or continuing an arc requires a current ISA and explicit contributions to its active criteria.",
        why:"The ISA records the product direction, observable criteria and probes; without it an arc has no project outcome to belong to or contribute to.",
        basisAdvice:"Base the first ISA on the already working product and a known task: who is the recipient, what should they be able to do, and what observable result shows it is done. Do not invent the owner's ISA.",
        ownerQuestion: ownerIsaQuestion,
        ifNoAuthority:"Ask the owner this question and do not record an ISA on the owner's behalf.",
        arcCreation:"Refused until a current ISA exists; Arc Loop does not create an ISA automatically. Nothing was written.",
        recovery:{
          inspect:{cli:"arc-loop vision record --schema --json",description:"Inspect the exact fields of the first ISA snapshot."},
          record:{cli:"arc-loop vision record --payload '<vision JSON>'",mcp:{name:"vision_record",arguments:{payload:"<vision JSON>"}},description:"The authorized owner or delegate records the first ISA snapshot."},
          after:{cli:"arc-loop prepare",mcp:{name:"prepare",arguments:{}},description:"Reread project context, active criteria and binding examples after the ISA exists."},
          note:"Only the authorized owner or delegate records the first ISA. No arc is created without a current ISA and explicit contributions to its active criteria.",
        },
        cta:{
          description:"No ISA is recorded yet. Base the first ISA on the already working product and a known task (do not invent the owner's ISA); an authorized owner or delegate records it, then reread project context. Nothing was written.",
          commands:[
            {command:"arc-loop vision record --schema --json",description:"Inspect the exact fields of the first ISA snapshot."},
            {command:"vision record",options:{payload:true},description:"Authorized owner or delegate records the first ISA snapshot; Arc Loop never creates it automatically."},
            {command:"prepare",description:"Reread project context and active criteria after the ISA exists."},
          ],
        },
      } : {}),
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
        arcBinding:{
          requiredForNewArc:true, currentVersion:current.version, currentSha256:v.value.sha256,
          create:{cli:`arc-loop arc create --vision '{"version":"${current.version}","contributions":[{"arcCriterionId":"<local ISC>","visionCriterionId":"<active ISA ISC>"}]}'`,
            mcp:{name:"arc_create",arguments:{vision:{version:current.version,contributions:[{arcCriterionId:"<local ISC>",visionCriterionId:"<active ISA ISC>"}]}}}},
          continueExistingOpenArc:{cli:`arc-loop arc continue <arc> --vision '{"version":"${current.version}","contributions":[{"arcCriterionId":"<local ISC>","visionCriterionId":"<active ISA ISC>"}]}' --reason <text>`,
            mcp:{name:"arc_continue",arguments:{arc:"<arc>",vision:{version:current.version,contributions:[{arcCriterionId:"<local ISC>",visionCriterionId:"<active ISA ISC>"}]},reason:"<why>"}}},
          note:"Contributions must map local criteria to active (non-archived) ISA criteria. The current ISA already exists: do not record a new vision; read active criteria and declare explicit contributions. Already-open arcs without a recorded binding keep their history and need an explicit append-only continuation before new work; no ISA is created automatically.",
        },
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
      const all=c.value.entries;
      const selected=toolRequested?all.filter(entry=>(!toolRole||entry.binding.role===toolRole) &&
        (allTools||literal(entry.binding.id,entry.binding.package,entry.binding.purpose,entry.binding.role,entry.binding.execution,entry.state))):[];
      const projected=page(all,selected.map(entry=>toolCard(entry,
        {kind:needle&&!allTools?"literal":toolRole?"role":"explicit_catalog",...(needle&&!allTools?{query:query!.trim()}:{}),...(toolRole?{role:toolRole}:{})})
      ),limit,offset,c.value.issues.length>0);
      return {...projected,...(!toolRequested && projected.status==="no_match"?{status:"not_requested",matched:null}:{}),
        fullIndex:toolIndex,
        roles:Object.fromEntries(["guide","sensor","gate"].map(role=>[role,all.filter(entry=>entry.binding.role===role).length])),
        states:{active:c.value.active,not_connected:c.value.notConnected,unavailable:c.value.unavailable,
          disabled_by_owner:c.value.disabled,archived_by_owner:c.value.archived},
        issues:c.value.issues,disabled:c.value.disabled,
        reading:"Catalog of active and bundled candidate tools with explicit state: active (callable), not_connected (trusted bundled, connect CTA), unavailable (issue/revision), disabled_by_owner or archived_by_owner (owner decision, never bypassed). Local/third-party packages are not auto-discovered. Discovery reads metadata only and runs no provider handler.",
        source:{cli:"arc-loop --llms",mcp:{method:"tools/list"}},
        discover:[
          {description:"Before an action, find guidance by purpose.",...source("arc-loop prepare --tool-role guide --query <keyword>","prepare",{toolRole:"guide"})},
          {description:"After an action, find observations by purpose.",...source("arc-loop prepare --tool-role sensor --query <keyword>","prepare",{toolRole:"sensor"})},
          {description:"For a decision, find applicable gates.",...source("arc-loop prepare --tool-role gate --query <keyword>","prepare",{toolRole:"gate"})},
          {description:"Reveal the complete catalog if the scope is uncertain.",...toolIndex},
        ]};
    })();
    const momentTools=!moment?{status:"not_requested" as const}:c.status==="error"?{status:"error" as const,code:c.code,source:source("arc-loop prepare --moment "+moment,"prepare",{moment})}:(()=>{
      const all=c.value.entries;
      const selected=all.filter(entry=>entry.binding.moments?.includes(moment));
      const projected=page(all,selected.map(entry=>toolCard(entry,{kind:"declared_moment",moment})),limit,offset,c.value.issues.length>0);
      return {...projected,source:source("arc-loop prepare --moment "+moment,"prepare",{moment}),
        reading:"Tools that declared this decision moment, including trusted bundled tools not connected yet: active cards are callable (tools call <id> --payload <JSON>, MCP tools_call_<id>); not_connected and trusted unavailable cards carry a tools connect CTA (metadata only; reconnect MCP before calling); disabled_by_owner/archived_by_owner are explicit owner decisions and must not be bypassed; third-party/local packages are never auto-discovered. Declaring a moment runs nothing and grants no authority; a card or connection is not application or a result."};
    })();
    const openUnlinkedArcs=!isc && v.status==="read" ? (() => {
      const sourceArcs=a.status==="read"?a.value:[];
      const unlinked=sourceArcs.filter(arc=>arc.schemaVersion===4&&!bindingOf(arc.arcId));
      if(!unlinked.length)return [];
      const built=read(()=>unlinked.map(arc=>({arcId:arc.arcId,verdict:workCard(arc.arcId).orientation.verdict})));
      return built.status==="error"?[]:built.value.filter(x=>x.verdict!=="reached").map(x=>x.arcId);
    })() : [];
    const contributions=isc ? (() => {
      const a=read(()=>arcs());
      if(a.status==="error")return a;
      const built=read(()=>a.value.flatMap(arc=>{
        const bound=bindingOf(arc.arcId);
        if(!bound)return [];
        return bound.contributions.map(link=>({
          arcId:arc.arcId,visionVersion:bound.version,visionSha256:bound.sha256,localCriterionId:link.arcCriterionId,
          visionCriterionId:link.visionCriterionId,bindingOrigin:bound.origin,
          ...(bound.origin==="continuation"?{continuationReason:bound.reason ?? ""}:{}),
          reason:"declared_contribution_not_assessed",
          source:source("arc-loop arc show "+arc.arcId,"arc_show",{arc:arc.arcId})
        }));
      }));
      if(built.status==="error")return built;
      const unlinked=read(()=>a.value.filter(arc=>!bindingOf(arc.arcId)).length);
      if(unlinked.status==="error")return unlinked;
      const all=built.value;
      return {...page(all,all.filter(x=>x.visionCriterionId===isc),limit,offset),unlinkedArcs:unlinked.value};
    })():{status:"not_requested"};
    return {project:projectDir,mode:needle||isc?"explicit_filter":"orientation",query:query?.trim()||null,isc:isc||null,
      scope:"Read-only index. Arcs list the promise, last assessment with verified basis, facts not cited by it, pending returns and explicit owner question; momentTools and the tools catalog include declared tools with state (active, not_connected, unavailable, disabled_by_owner, archived_by_owner), not just active ones; no inferred task, semantic ranking, handler execution, acceptance or authorization.",
      selection:"Agent chooses or rejects a candidate by its purpose and current work. A trusted bundled tool that is only not_connected may be connected by the executing agent with tools connect when its purpose can change the current decision; disabled/archived owner decisions and local/third-party packages must not be bypassed or auto-loaded. Request the kind of help or purpose terms only when needed; the full catalog is separate. Refresh discovery before explicit invocation. MCP registration is the current command tree snapshot; reconnect for a changed binding."+
        (v.status==="read"&&(moment==="planning"||moment==="assessment"||moment==="deviation")
          ?" Consider which standing ISA conditions the intended change could disturb, including conditions not linked to this arc. Use targeted `prepare --query` candidates and `prepare --isc <id>` for the current probe and recorded verification when needed; literal matches do not establish applicability. Keep relevant preservation evidence in the ordinary plan and judgement. No complete ISA rerun, additional mandatory operation or automatic verification change.":"")+
        " New arcs require the current ISA version and explicit contributions to its active criteria; an already-open arc without a recorded binding keeps its records and needs an explicit append-only `arc continue` before new work. No ISA is created automatically.",
      page:{limit,offset,continuation:"Repeat prepare with same filters, limit and the section nextOffset; all sections use this offset."},
      vision:v.status==="read"?{...visionSection,openUnlinkedArcs,...(openUnlinkedArcs.length?{cta:{
        description:"A current ISA exists. Do not record a new vision: review its active criteria and explicitly bind an already-open unlinked arc with an append-only continuation (arc.json stays unchanged), or open a new linked arc. Nothing is written by this suggestion.",
        commands:[
          {command:"vision show",description:"Read the current ISA version, digest and active criteria."},
          {command:"arc show",args:{arc:openUnlinkedArcs[0]},description:"Read the open unlinked arc and its visionRecovery."},
          {command:"arc continue",args:{arc:openUnlinkedArcs[0]},options:{vision:true,reason:true},description:"Record an explicit continuation under the current ISA with a reason."},
        ],
      }}:{} )}:visionSection,arcs:arcsSection,lessons,tools,momentTools,contributions,actions:[fullIndex,source("arc-loop arc list --json","arc_list"),source("arc-loop memory list","memory_list"),{cli:"arc-loop memory show <lesson-id>",mcp:{name:"memory_show",arguments:{lesson:"<lesson-id>"}}}]};
  };
}
