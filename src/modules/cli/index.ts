import {operation} from "./operation.ts";
import { Cli, z } from "incur";
import {arcCommands} from './arc.ts';
import type {createActions} from '../arc-actions/index.ts';
import type {createPlanning} from '../arc-actions/planning.ts';
import type { createArcOutcomes } from "../arc-outcome/index.ts";
import type { createReviews } from "../review/index.ts";
import type { createMemory } from "../memory/index.ts";
import { lessonMoments, parse, recordSchema, type Records } from "../records/index.ts";
import type { ToolBinding } from "../project-tools/index.ts";
import type { createArcResearch } from "../arc-research/index.ts";

type CliPorts = {
  planning:ReturnType<typeof createPlanning>;
  arcOutcomes: ReturnType<typeof createArcOutcomes>;
  memory: ReturnType<typeof createMemory>;
  version: string;
  syncSkills?: boolean;
  actions:ReturnType<typeof createActions>;
  reviews:ReturnType<typeof createReviews>;
  availableTools:()=>readonly ToolBinding[];
  research: ReturnType<typeof createArcResearch>;
};
// Incur transports argv as strings and MCP tool parameters as objects.
// Both enter the same codec, derived from the canonical wire schema.
function wireInput(kind: Parameters<typeof recordSchema>[0], description: string) {
  const shape = z.fromJSONSchema(recordSchema(kind));
  return z.codec(z.union([shape, z.string()]), shape, {
    decode: (value, ctx) => {
      if (typeof value !== "string") return value;
      try {
        return parse(Buffer.from(value));
      } catch (error) {
        ctx.issues.push({ code: "custom", input: value, message: error instanceof Error ? error.message : String(error) });
        return z.NEVER;
      }
    },
    encode: (value) => value,
  }).describe(description);
}
export function payloadOptions(kind: keyof Records) {
  return z.object({ payload: wireInput(kind, "Structured record object; in CLI supply its JSON text.") });
}
type ArcOverview = ReturnType<ReturnType<typeof createArcOutcomes>["overview"]>;

function renderOverview(value: unknown): string {
  // Incur erases the handler result in its render hook; both registrations call overview().
  const data = value as ArcOverview;
  const labels = {
    unknown: "пока неизвестно",
    open: "открыта",
    not_reached: "не достигнут",
    reached: "достигнут",
  } as const;
  if (!data.arcs.length) return data.selection?.kind === "no-match" ? "Arc Loop — запросу не соответствует ни одна арка" : "Arc Loop — пока нет арок проекта";
  const originLabels = {
    "at-open": "зафиксированы при открытии", "separately-declared": "объявлены отдельно",
    "separately-bound-to-turn": "связаны с прежним витком", "not-recorded": "не зафиксированы",
  } as const;
  return data.arcs.map(arc => {
    const { arcId, idealState, criteria, criteriaOrigin, vision, visionOrigin, visionContinuation, visionRecovery,
      position, work, matches, orientation } = arc;
    const reassessment = (arc as typeof arc & { reassessment?: {
      pendingCriterionIds: string[]; openCriterionIds: string[]; authorityCriterionIds: string[];
      nextActions?: readonly { visionCriterionId: string; status: string; missing?: string; continuation?: string; question?: string }[];
    } }).reassessment;
    return [
    arcId,
    `  Идеальный результат: ${idealState}`,
    ...(vision ? [
      `  VISION: ${vision.version} @ ${vision.sha256}${visionOrigin === "continuation" ? " (связь зафиксирована продолжением; arc.json не изменён)" : ""}`,
      ...(visionOrigin === "continuation" && visionContinuation ? [
        `    Причина продолжения: ${visionContinuation.reason}`,
        `    Запись продолжения: ${visionContinuation.source}`,
      ] : []),
      ...vision.contributions.map(({arcCriterionId, visionCriterionId}) => `    Заявленный вклад: ${arcCriterionId} → VISION ${visionCriterionId}`),
    ] : []),
    ...(visionRecovery ? [
      `  Связь с ISA не зафиксирована: ${visionRecovery.reason}`,
      `    Восстановление: ${visionRecovery.continuation?.cli ?? visionRecovery.newArc.cli}`,
    ] : []),
    `  Критерии (${originLabels[criteriaOrigin.kind]}):`,
    ...(criteria.length ? criteria.map(({ id, criterion }) => `    ${id}: ${criterion}`) : ["    Пока не заданы"]),
    `  Сейчас: ${labels[position.verdict]}${position.decisionId ? ` (${position.decisionId})` : ""}`,
    `    ${position.summary}`,
    `  Последняя оценка: ${orientation.lastAssessment ? `${orientation.lastAssessment.decisionId} (${orientation.lastAssessment.verdict})` : "ещё не записана"}`,
    `    Подтверждённое основание оценки: ${orientation.lastAssessment?.basis.length ?? 0}`,
    `  Факты вне последней оценки: ${orientation.unassessedFacts.length}`,
    ...orientation.unassessedFacts.map(f => `    ${f.loopId}/${f.turnId}/${f.runId} • ${f.checkId}: ${f.outcome}${"observed" in f ? ` — ${f.observed}${f.observedTruncated ? "…" : ""}` : ` — ${f.reason}${f.observedTruncated ? "…" : ""}`}`),
    `  Ожидаемый возврат: ${orientation.pendingReturns.length}`,
    ...orientation.pendingReturns.flatMap(p => [
      `    ${p.address} • ${p.state}${p.delivery ? ` • ${p.delivery}` : ""}`,
      `      Не хватает: ${p.missing.length ? p.missing.map(m => `${m.id}: ${m.criterion}`).join("; ") : "результата"}`,
      `      Продолжить: ${p.continueWith.cli}`,
    ]),
    `  Работу начали: ${work.started ? "да" : "нет"}`,
    ...(work.ownerDecision ? [`  Требуется решение владельца: ${work.ownerDecision.question} (${work.ownerDecision.reason})`] : ["  Необходимость решения владельца не установлена"]),
    ...(reassessment ? [
      `  Проектные условия без вывода: ${reassessment.pendingCriterionIds.join(", ") || "нет"}`,
      ...(reassessment.openCriterionIds.length ? [`  Проектные условия с открытым пробелом: ${reassessment.openCriterionIds.join(", ")}`] : []),
      ...(reassessment.nextActions ?? []).filter(a => a.status === "open").map(a =>
        `    ${a.visionCriterionId}: missing — ${a.missing ?? "?"}; continuation — ${a.continuation ?? "?"}`),
      ...(reassessment.authorityCriterionIds.length ? [`  Проектные условия с вопросом владельцу: ${reassessment.authorityCriterionIds.join(", ")}`] : []),
      ...(reassessment.nextActions ?? []).filter(a => a.status === "authority").map(a =>
        `    ${a.visionCriterionId}: вопрос владельцу — ${a.question ?? "?"}`),
    ] : []),
    ...work.questions.flatMap(q => [`    ${q.loopId}: ${q.question}`, ...q.turns.flatMap(t => t.runs.filter(r => r.state !== "RETURN_RECORDED").map(r => `      ${t.turnId}/${r.runId}: ${r.state}`))]),
    ...(matches ?? []).map(m => `  Совпадение ${m.field}: ${m.text}`),
    `  Подробнее: arc-loop ${work.nextRead}`,
    `  Основания: ${position.evidence.length}`,
    ...position.evidence.map(({ criterionId, arcId, loopId, turnId, runId, checkId }) =>
      `    ${criterionId}: ${arcId}/${loopId}/${turnId}/${runId} • ${checkId}`),
  ].join("\n");
  }).join("\n\n");
}

export function createCli({
  planning,
  arcOutcomes,
  memory,
  version,
  syncSkills = true,
  actions,
  reviews,
  availableTools,
  research,
}: CliPorts) {
  const overview = (arcId?: string, query?: string) => operation(() => {
    const value = arcOutcomes.overview(arcId, query);
    return { ...value, arcs: value.arcs.map(arc => {
      const reassessment = reviews.reassessment(arc.arcId);
      return reassessment ? { ...arc, reassessment: {
        assessment: reassessment.assessment, linkCount: reassessment.linkCount,
        distinctCount: reassessment.distinctCount, pendingCriterionIds: reassessment.pendingCriterionIds,
        openCriterionIds: reassessment.openCriterionIds, authorityCriterionIds: reassessment.authorityCriterionIds,
        staleCriterionIds: reassessment.staleCriterionIds, archivedCriterionIds: reassessment.archivedCriterionIds,
        allConcluded: reassessment.allConcluded, nextActions: reassessment.nextActions,
      } } : arc;
    }) };
  });
  const cmd = Cli.create("arc-loop", {
    version,
    description: "See project arcs, their intended outcomes, criteria and recorded position.",
    run: () => overview(),
    render: renderOverview,
    format: "json",
    sync: syncSkills ? { depth: 0, include: ["src/skills/arc-loop"] } : false,
    update: false,
    mcp: { tools: { discovery: "direct" } },
  });
  const lessons = Cli.create("memory", {
    description: "Reusable, source-linked project learning across arcs. Listing never starts work.",
  })
    .command("add", {
      description: "Executor with a reusable finding: record one project lesson with optional title and application moments, scope, reconsideration condition and source. Read memory list to inspect it.",
      options: payloadOptions("lesson"),
      run: ({ options }) => operation(() => memory.add(options.payload)),
    })
    .command("list", {
      description: "Any participant: read the complete compact index of active project lesson headings and conditions before work; no page cutoff. --moment narrows to lessons marked for that moment plus older unmarked lessons; --query matches literal text; --full returns full records; --archived reads retired lessons. No writes.",
      options: z.object({
        archived: z.boolean().optional(),
        query: z.string().optional(),
        moment: z.enum(lessonMoments).optional(),
        full: z.boolean().optional(),
      }),
      run: ({ options }) => operation(() => options.full
        ? memory.list(options.archived, options.query, options.moment)
        : memory.index({ archived: options.archived, query: options.query, moment: options.moment })),
    })
    .command("show", {
      description: "Any participant: read one project lesson's original statement, source and reconsideration condition, including a retired lesson. Stable historical reading; does not apply or change it.",
      args: z.object({ lesson: z.string().describe("Stable project lesson ID, e.g. lesson-000003") }),
      run: ({ args }) => operation(() => memory.show(args.lesson)),
    })
    .command("archive", {
      description: "Authorized participant: retire a project lesson with a reason. The original and references remain readable with memory list --archived.",
      args: z.object({ lesson: z.string().describe("Stable project lesson ID") }),
      options: z.object({ reason: z.string().regex(/\S/).describe("Why the lesson no longer applies") }),
      run: ({ args, options }) => operation(() => memory.archive(args.lesson, options.reason)),
    });
  return cmd.command(arcCommands(planning,actions,arcOutcomes,reviews,renderOverview,availableTools,memory,research)).command(lessons);
}
