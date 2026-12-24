import { Cli, Errors, z } from "incur";
import { Schema } from "effect";
import { ObservationSubmission } from "../records/schema.ts";
import type { createEvidenceDelivery } from "../evidence-delivery/index.ts";
import type { Inquiry } from "../inquiry/index.ts";
import type { createArcOutcomes } from "../arc-outcome/index.ts";
import type { createMemory } from "../memory/index.ts";
import { parse, recordSchema, type Records } from "../records/index.ts";

type CliPorts = {
  inquiry: Inquiry;
  arcOutcomes: ReturnType<typeof createArcOutcomes>;
  memory: ReturnType<typeof createMemory>;
  version: string;
  syncSkills?: boolean;
  evidenceDelivery: ReturnType<typeof createEvidenceDelivery>;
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
const arc = z.string().describe("Arc ID: arc-000001");
const loop = z.string().describe("Loop ID within the arc: loop-000001");
const turn = z.string().describe("Turn ID within the loop: turn-000001");
const run = z.string().describe("Run ID within the turn: run-000001");
const runKey = (a: {
  arc: string;
  loop: string;
  turn: string;
  run: string;
}) => ({ arcId: a.arc, loopId: a.loop, turnId: a.turn, runId: a.run });
export function operation<T>(fn: () => T): T {
  try {
    return fn();
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    const code =
      (cause as NodeJS.ErrnoException)?.code ??
      /^[A-Z_]+(?=:|$)/.exec(message)?.[0] ??
      "INVALID_INPUT";
    throw new Errors.IncurError({
      code,
      message,
      exitCode: 2,
      retryable: false,
      cause: cause instanceof Error ? cause : undefined,
    });
  }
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
  return data.arcs.map(({ arcId, idealState, criteria, criteriaOrigin, vision, position, work, matches }) => [
    arcId,
    `  Идеальный результат: ${idealState}`,
    ...(vision ? [
      `  VISION: ${vision.version} @ ${vision.sha256}`,
      ...vision.contributions.map(({arcCriterionId, visionCriterionId}) => `    Заявленный вклад: ${arcCriterionId} → VISION ${visionCriterionId}`),
    ] : []),
    `  Критерии (${originLabels[criteriaOrigin.kind]}):`,
    ...(criteria.length ? criteria.map(({ id, criterion }) => `    ${id}: ${criterion}`) : ["    Пока не заданы"]),
    `  Сейчас: ${labels[position.verdict]}${position.decisionId ? ` (${position.decisionId})` : ""}`,
    `    ${position.summary}`,
    `  Работу начали: ${work.started ? "да" : "нет"}`,
    ...(work.ownerDecision ? [`  Требуется решение владельца: ${work.ownerDecision.question} (${work.ownerDecision.reason})`] : ["  Необходимость решения владельца не установлена"]),
    ...work.questions.flatMap(q => [`    ${q.loopId}: ${q.question}`, ...q.turns.flatMap(t => t.runs.filter(r => r.state !== "RETURN_RECORDED").map(r => `      ${t.turnId}/${r.runId}: ${r.state}`))]),
    ...(matches ?? []).map(m => `  Совпадение ${m.field}: ${m.text}`),
    `  Подробнее: arc-loop ${work.nextRead}`,
    `  Основания: ${position.evidence.length}`,
    ...position.evidence.map(({ criterionId, arcId, loopId, turnId, runId, checkId }) =>
      `    ${criterionId}: ${arcId}/${loopId}/${turnId}/${runId} • ${checkId}`),
  ].join("\n")).join("\n\n");
}

export function createCli({
  inquiry,
  arcOutcomes,
  memory,
  version,
  syncSkills = true,
  evidenceDelivery,
}: CliPorts) {
  const overview = (arcId?: string, query?:string) => operation(() => arcOutcomes.overview(arcId, query));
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
  const runs = Cli.create("run", {
    description: "Record an execution of one frozen turn.",
  })
    .command("start", {
      description:
        "Executor: freeze checks for one target revision, no measurement yet. Save assignmentSha256; use run capture for a new supported measurement or run observe for existing facts.",
      args: z.object({
        arc,
        loop,
        turn,
        run,
        target: z.string(),
        revision: z.string(),
      }),
      run: ({ args }) =>
        operation(() =>
          inquiry.start(runKey(args), args.target, args.revision),
        ),
    })
    .command("verify", {
      description:
        "Reviewer: read and independently verify an existing run receipt (no new measurement or writes). --expect compares the saved assignment digest; exit 0 for every verified status. Inspect ledger for context.",
      args: z.object({ arc, loop, turn, run }),
      options: z.object({
        expect: z
          .string()
          .regex(/^[0-9a-f]{64}$/)
          .optional(),
      }),
      run: ({ args, options }) =>
        operation(() => inquiry.verify(runKey(args), options.expect)),
    });
  {
    const expected = z.string().regex(/^[0-9a-f]{64}$/);
    const doc = Schema.toJsonSchemaDocument(ObservationSubmission, { onExcessProperty: "error" });
    const input = z.fromJSONSchema({...doc.schema, $defs: doc.definitions});
    const observationPayload = z.codec(z.union([input,z.string()]),input,{
      decode: (v,ctx) => {
        if(typeof v !== "string") return v;
        try { return parse(Buffer.from(v)); }
        catch(error) { ctx.issues.push({code:"custom",input:v,message:String(error)}); return z.NEVER; }
      },
      encode: v=>v,
    });
    runs.command("capture",{
      description:"Executor: perform one new explicitly mapped Effect no-errors measurement for a frozen file SHA-256 assignment. Retain the returned receipt and submit it with run observe; capture does not record observations.",
      args:z.object({arc,loop,turn,run}),
      options:z.object({expect:expected,check:z.string()}),
      run:async ({args,options})=>{
        try { return await evidenceDelivery.capture(runKey(args),options.expect,options.check); }
        catch(cause) { return operation(()=>{throw cause}); }
      }
    }).command("observe",{
      description:"Executor: record existing facts from retained measurements or manual observations against the exact run assignment. No new tool execution or decision. Retry with same input; use run verify to read back the receipt. Valid SATISFIED, FAILED, INCOMPLETE all return success; conflicts and invalid inputs are errors.",
      args:z.object({arc,loop,turn,run}),
      options:z.object({expect:expected,payload:observationPayload}),
      run:({args,options})=>operation(()=>evidenceDelivery.deliver(runKey(args),options.expect,Schema.decodeUnknownSync(ObservationSubmission,{onExcessProperty:"error"})(options.payload))),
    });
  }
  const lessons = Cli.create("memory", {
    description: "Reusable, source-linked project learning across arcs. Listing never starts work.",
  })
    .command("add", {
      description: "Executor with a reusable finding: record one project lesson with scope, reconsideration condition and source. Read memory list to inspect it.",
      options: payloadOptions("lesson"),
      run: ({ options }) => operation(() => memory.add(options.payload)),
    })
    .command("list", {
      description: "Any participant: read active project lessons before work. Use --archived for retired lessons; --query matches literal text. No writes.",
      options: z.object({ archived: z.boolean().optional(), query: z.string().optional() }),
      run: ({ options }) => operation(() => memory.list(options.archived, options.query)),
    })
    .command("archive", {
      description: "Authorized participant: retire a project lesson with a reason. The original and references remain readable with memory list --archived.",
      args: z.object({ lesson: z.string().describe("Stable project lesson ID") }),
      options: z.object({ reason: z.string().regex(/\S/).describe("Why the lesson no longer applies") }),
      run: ({ args, options }) => operation(() => memory.archive(args.lesson, options.reason)),
    });
  return cmd
    .command("overview", {
      description: "Any participant: find work by its recorded promise, criteria or question; optional literal query returns every match with reasons. No writes. Read explicit position and pending work, not an inferred owner task.",
      args: z.object({ arc: arc.optional() }),
      options: z.object({ query: z.string().regex(/\S/).optional().describe("Literal search in promise, criteria and question; not a semantic selector.") }),
      run: ({ args, options }) => overview(args.arc, options.query),
      render: renderOverview,
    })
    .command("assess", {
      description: "Authorized arc evaluator: record an explicit, evidence-linked assessment of the whole arc. Optional read-only continuation suggestions are not execution, a new outcome or authority.",
      options: payloadOptions("arcAssessment"),
      // Both canonical union branches are objects. Native Incur only publishes MCP
      // structuredContent for a root object schema; annotate, do not flatten the union.
      output: z.fromJSONSchema(recordSchema("arcAssessment")).meta({type:"object"}),
      run: c => {
        const record=operation(() => arcOutcomes.assess(c.options.payload));
        // A question reserved for the owner is already explicit in the assessment.
        // Do not suggest starting work to answer it.
        if ("ownerDecision" in record) return c.ok(record);
        const recover={command:"ledger",args:{arc:record.arcId},description:"Read current facts and question in the same promise."};
        const compare={command:"overview",description:"Compare existing promises before choosing any independent next outcome."};
        // These are optional read operations only. The recorded verdict is not a mandate;
        // it may also be a replay of an older decision. The agent makes the semantic choice.
        if (record.verdict==="open") return c.ok(record,{cta:{
          description:"If the same result is unresolved, recover its current question and missing fact; continue only within authority. No separate work is required.",
          commands:[recover]
        }});
        if (record.verdict==="not_reached") return c.ok(record,{cta:{
          description:"Stop with the negative result, or continue the same promise if justified. A separate outcome needs independent value, authority and resources; check existing promises first.",
          commands:[recover,compare]
        }});
        return c.ok(record,{cta:{
          description:"The recorded outcome is reached. Stop if no useful authorized work remains; otherwise compare existing promises before any separate action. A suggestion grants no authority.",
          commands:[compare]
        }});
      },
    })
    .command("open", {
      description: "Executor: freeze a complete arc promise with observable outcome and ordered criteria. Never revises existing promises; read overview, use loop to frame a question.",
      args: z.object({
        arc,
        ideal: z.string().describe("Observable ideal state"),
      }),
      options: z.object({
        criteria: wireInput("arcCriteriaItems", "Ordered, nonempty list of {id, criterion} items. In CLI supply its JSON text.").nonoptional(),
        vision: wireInput("arcVisionBinding", "Optional exact project VISION revision/digest and local-to-parent ISC contributions; no parent assessment. In CLI supply JSON text.").optional(),
      }),
      run: ({ args, options }) => operation(() => inquiry.open(args.arc, args.ideal, options.criteria, options.vision)),
    })
    .command("loop", {
      description:
        "Executor: open a repeatable question within an arc; one loop can contain many turns. Read ledger, use turn to freeze a prediction.",
      args: z.object({ arc, loop, question: z.string() }),
      run: ({ args }) =>
        operation(() =>
          inquiry.openLoop(
            { arcId: args.arc, loopId: args.loop },
            args.question,
          ),
        ),
    })
    .command("turn", {
      description:
        "Executor: freeze a turn proposal. A changed prediction or criterion gets a new turn ID. Read ledger, use run start to freeze target checks.",
      options: payloadOptions("proposal"),
      run: ({ options }) => operation(() => inquiry.propose(options.payload)),
    })
    .command(runs)
    .command("ledger", {
      description:
        "Any participant: read one arc's frozen questions, plans, checks, observations and decisions, plus its current assessment and exact cited primary facts. No writes; missing returns stay visible; another instrument shows HISTORICAL.",
      args: z.object({ arc }),
      run: ({ args }) => operation(() => arcOutcomes.ledger(args.arc)),
    })
    .command("decide", {
      description:
        "Authorized decision maker: record the decision and reason for one verified run. No action is executed and the arc is not assessed. Read ledger to inspect the decision.",
      options: payloadOptions("decision"),
      run: ({ options }) => operation(() => inquiry.decide(options.payload)),
    })
    .command(lessons);
}
