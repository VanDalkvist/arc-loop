import type {ToolBinding} from "../project-tools/index.ts";
import {measurementIdentity,measurementAddress,type Plan} from "../records/index.ts";
import { fail } from "../failure/index.ts";

export type SuggestedAction = {
  command: string;
  args?: Record<string, unknown>;
  options?: Record<string, unknown>;
  description?: string;
};

// The agent chooses a sensor card. Its existing contract address is passed as
// one supplied argument, rather than asking it to reconstruct the declaration.
export function selectedMeasurement(available: () => readonly ToolBinding[], address: string) {
  for(const binding of available()){
    const selection=measurementIdentity(binding);
    if(selection&&measurementAddress(selection)===address)
      return {selection,criterion:binding.measurement!.criterion};
  }
  fail("MEASUREMENT_TOOL_NOT_AVAILABLE", "MEASUREMENT_TOOL_NOT_AVAILABLE: refresh discovery and select an active measurement card by its offered address");
}

// Experience help appears before the next choice without applying anything:
// the agent opens a heading/condition and decides whether the lesson transfers.
export function momentGuidance(
  moment: "planning" | "tool-choice" | "deviation" | "handover" | "assessment", why: string,
): SuggestedAction {
  return {command:"prepare",options:{moment},
    description:`${why} Read headings and conditions marked "${moment}" plus older lessons without moments, and project tools declared for this moment with their states (including trusted bundled not-connected candidates and their connect action); no lesson or tool is applied, no handler runs and no work starts.`};
}

export function nextAfterPlan(plan:Plan,available:()=>readonly ToolBinding[]):SuggestedAction[] {
  const arc=plan.arcId,address=[arc,plan.loopId,plan.turnId].join("/");
  const ref=plan.checks.length===1?plan.checks[0]!.measurementContract:undefined;
  const discover={command:"prepare",options:{"tool-role":"sensor"},description:"Discover current candidates by purpose if another measurement is needed."};
  // A selected sensor leads to measuring with that tool; an ordinary plan leads
  // to handing the subject to another participant. Name the upcoming choice only.
  const toolChoice=momentGuidance("tool-choice","Before measuring with the selected sensor, read applicable experience.");
  const handover=momentGuidance("handover","Before handing work to another participant, read applicable experience.");
  if(ref){
    try{
      const current=selectedMeasurement(available,measurementAddress(ref));
      if(current.criterion===plan.checks[0]!.criterion)return [{
        command:"arc check",args:{arc},options:{plan:address,target:true},
        description:"Measure the assigned file using the exact contract already selected in this plan. No additional sensor selection is needed.",
      },toolChoice];
    }catch{ /* A historical retry remains readable, even without the old contract. */ }
    return [{command:"arc show",args:{arc},description:"The selected measurement is not currently available; inspect the immutable plan. No measurement is suggested."},discover,toolChoice];
  }
  return [discover,{command:"arc assign",args:{arc},options:{plan:address,target:true,revision:true},
    description:"If the fact requires external work or another method, assign the subject to this exact plan before handing it off."},handover];
}

export function nextAfterReceipt(arc:string,status?:string):SuggestedAction[] {
  const deviation=status==="FAILED"||status==="INCOMPLETE";
  return [{command:"arc show",args:{arc},
    description:"Read this promise, the actual facts and remaining gaps before judging sufficiency."},
    momentGuidance(deviation?"deviation":"assessment",deviation
      ?"Before deciding what to change after this deviation, read applicable experience."
      :"Before deciding whether this result is sufficient, read applicable experience.")];
}

export type ConditionNextAction = {
  visionCriterionId: string;
  status: "open" | "authority" | "pending" | "stale";
  action: "recover-missing-fact" | "owner-decision" | "review" | "assess";
  reviewId?: string;
  missing?: string;
  continuation?: string;
  question?: string;
  reason?: string;
};
export type ConditionReassessment = {
  assessment?: { decisionId: string; verdict: string; summary: string } | null;
  pendingCriterionIds: readonly string[];
  openCriterionIds: readonly string[];
  authorityCriterionIds: readonly string[];
  staleCriterionIds: readonly string[];
  nextActions?: readonly ConditionNextAction[];
};

export function unresolvedConditions(r: ConditionReassessment): boolean {
  return r.pendingCriterionIds.length > 0 || r.staleCriterionIds.length > 0 ||
    r.openCriterionIds.length > 0 || r.authorityCriterionIds.length > 0;
}

// Reads the recorded condition state without starting work or changing the ISA.
// The open conclusion carries the exact missing fact and continuation condition.
export function reassessmentText(r: ConditionReassessment | null): string | null {
  if (!r) return null;
  const assessed = r.assessment !== undefined && r.assessment !== null;
  const actions = r.nextActions ?? [];
  const open = actions.filter(a => a.status === "open" && a.missing !== undefined && a.continuation !== undefined);
  const authority = actions.filter(a => a.status === "authority" && a.question !== undefined);
  const parts = [
    ...(r.pendingCriterionIds.length ? [`Нет вывода по проектным условиям: ${r.pendingCriterionIds.join(", ")}.`] : []),
    ...(r.staleCriterionIds.length ? [`Требует пересмотра после смены ISA: ${r.staleCriterionIds.join(", ")}.`] : []),
    ...(r.openCriterionIds.length ? [`Зафиксирован конкретный пробел: ${r.openCriterionIds.join(", ")}.`] : []),
    ...open.map(a => `${a.visionCriterionId}${a.reviewId ? ` (${a.reviewId})` : ""}: missing — ${a.missing}; continuation — ${a.continuation}`),
    ...(r.authorityCriterionIds.length ? [`Нужно решение владельца: ${r.authorityCriterionIds.join(", ")}.`] : []),
    ...authority.map(a => `${a.visionCriterionId}${a.reviewId ? ` (${a.reviewId})` : ""}: вопрос владельцу — ${a.question}`),
  ];
  if (!parts.length) return "Все затронутые проектные условия имеют сохранённый вывод; это не даёт новых полномочий.";
  return parts.join(" ") + " Перед передачей сверяйте каждый затронутый ISC по vision compare: текущая проба, порог, прежнее основание и факты. Запись вывода через vision review не требует мандата менять ISA: retain при сохранении основания, open с недостающим фактом и условием продолжения, authority с вопросом владельцу. В обычном разрешённом владельцем поручении после reached достаточный факт по актуальному связанному ISC подтверждается через confirm без отдельного согласования; сама локальная оценка ничего не зачитывает. Явное ограничение проекта или поручения сохраняется, в read-only ничего не записывается; revoke и изменение цели требуют отдельных полномочий. Не оставляйте pending только из-за запрета изменения ISA, если запись вывода разрешена; не повторяйте уже обоснованный вывод без нового факта. Локальная оценка и подсказка не меняют ISA и не дают полномочий."
    + (r.openCriterionIds.length ? " Для open доберите доступный недостающий факт в том же разрешённом поручении (новое наблюдение — новый Run, изменённое предсказание — новый Turn), сверьте существующие обещания через arc list и продолжите подходящую арку либо зафиксируйте явную границу с условием возврата; подсказка не запускает работу и не меняет ISA." : "")
    + (r.authorityCriterionIds.length ? " Для authority вопрос адресован владельцу; отдельная работа не предлагается." : "")
    + (!assessed && (r.pendingCriterionIds.length > 0 || r.staleCriterionIds.length > 0)
      ? " Локальная оценка арки ещё не записана: vision review пока недоступен; сначала прочитайте arc show (pending returns и наблюдения), доберите доступные факты и запишите локальную оценку через arc assess."
      : "");
}

export function nextAfterConditions(
  arc: string,
  r: ConditionReassessment,
): { description: string; commands: SuggestedAction[] } {
  const unresolved = unresolvedConditions(r);
  const assessed = r.assessment !== undefined && r.assessment !== null;
  const pendingOrStale = r.pendingCriterionIds.length > 0 || r.staleCriterionIds.length > 0;
  const open = r.openCriterionIds.length > 0 || (r.nextActions ?? []).some(a => a.status === "open");
  const authority = (r.nextActions ?? []).filter(a => a.status === "authority");
  const commands: SuggestedAction[] = [];
  if (!unresolved) {
    commands.push({ command: "arc list", description: "Compare existing promises; stop if no independent authorized outcome remains." });
  } else {
    if (pendingOrStale) {
      if (assessed) commands.push({ command: "vision review", args: { arc }, options: { payload: true },
        description: "Record a reasoned conclusion after checking the cited facts; the payload names the exact base and outcome." });
      else {
        commands.push({ command: "arc show", args: { arc },
          description: "Read the promise, pending returns and available observations first." });
        commands.push({ command: "arc assess", args: { arc }, options: { judgement: true },
          description: "After the available observations, record the local assessment; vision review is available only after it." });
      }
    }
    if (open) commands.push({ command: "arc list",
      description: "Compare existing promises before continuing a matching promise or opening one independent outcome." });
    for (const a of authority) commands.push({ command: "vision show", options: { isc: a.visionCriterionId },
      description: "Read the linked criterion lineage and the owner question; no separate work is suggested." });
    if (!commands.length) commands.push({ command: "arc show", args: { arc },
      description: "Read the promise, current facts and remaining gaps." });
  }
  const note = reassessmentText(r) ?? "Все затронутые проектные условия имеют сохранённый вывод; это не даёт новых полномочий.";
  return {
    description: unresolved ? note : note + " Остановитесь, если не осталось самостоятельного разрешённого результата; перед независимым продолжением сверьте существующие обещания.",
    commands,
  };
}
