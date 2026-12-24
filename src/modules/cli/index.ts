import { Cli, Errors, z } from "incur";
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
  evidenceDelivery?: ReturnType<typeof createEvidenceDelivery>;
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
  if (!data.arcs.length) return "Arc Loop — пока нет арок проекта";
  const originLabels = {
    "at-open": "зафиксированы при открытии", "separately-declared": "объявлены отдельно",
    "separately-bound-to-turn": "связаны с прежним витком", "not-recorded": "не зафиксированы",
  } as const;
  return data.arcs.map(({ arcId, idealState, criteria, criteriaOrigin, vision, position }) => [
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
  const overview = (arcId?: string) => operation(() => arcOutcomes.overview(arcId));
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
        "Freeze checks for a target revision; save the returned assignmentSha256 separately.",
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
    .command("record", {
      description:
        "Record observations; run IDs come from the frozen assignment header. Successful recording returns status SATISFIED, FAILED or INCOMPLETE (exit 0); invalid or conflicting submissions are errors.",
      options: payloadOptions("observations"),
      run: ({ options }) =>
        operation(() => inquiry.record(options.payload)),
    })
    .command("verify", {
      description:
        "Replay persisted evidence with the original instrument; --expect compares the independent assignment digest. Verified receipts return exit 0 for every status; an unverifiable receipt is an error.",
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
  if (evidenceDelivery) {
    const expected = z.string().regex(/^[0-9a-f]{64}$/);
    const input = z.object({ measurements: z.array(z.unknown()), manual: z.array(z.unknown()) });
    const deliveryPayload = z.codec(z.union([input,z.string()]),input,{
      decode: (v,ctx) => {
        if(typeof v !== "string") return v;
        try { return input.parse(parse(Buffer.from(v))); }
        catch(error) { ctx.issues.push({code:"custom",input:v,message:String(error)}); return z.NEVER; }
      },
      encode: v=>v,
    });
    runs.command("capture",{
      description:"Perform one explicitly mapped Effect no-errors measurement for a frozen file SHA-256 assignment. Retain the returned receipt before delivery. This is a new external measurement, not a retry operation.",
      args:z.object({arc,loop,turn,run}),
      options:z.object({expect:expected,check:z.string()}),
      run:async ({args,options})=>{
        try { return await evidenceDelivery.capture(runKey(args),options.expect,options.check); }
        catch(cause) { return operation(()=>{throw cause}); }
      }
    }).command("deliver",{
      description:"Record retained measurement receipts or agent-authored manual observations against an exact assignment. Does not execute a tool; repeat the same delivery, not capture.",
      args:z.object({arc,loop,turn,run}),
      options:z.object({expect:expected,payload:deliveryPayload}),
      run:({args,options})=>operation(()=>evidenceDelivery.deliver(runKey(args),options.expect,options.payload)),
    });
  }
  const lessons = Cli.create("memory", {
    description: "Reusable, source-linked project learning across arcs. Listing never starts work.",
  })
    .command("add", {
      description: "Record one project lesson with its scope, reconsideration condition and source.",
      options: payloadOptions("lesson"),
      run: ({ options }) => operation(() => memory.add(options.payload)),
    })
    .command("list", {
      description: "List active project lessons. Use --archived for retired lessons; --query matches literal text.",
      options: z.object({ archived: z.boolean().optional(), query: z.string().optional() }),
      run: ({ options }) => operation(() => memory.list(options.archived, options.query)),
    })
    .command("archive", {
      description: "Retire a project lesson with a reason; the original and references remain readable.",
      args: z.object({ lesson: z.string().describe("Stable project lesson ID") }),
      options: z.object({ reason: z.string().regex(/\S/).describe("Why the lesson no longer applies") }),
      run: ({ args, options }) => operation(() => memory.archive(args.lesson, options.reason)),
    });
  return cmd
    .command("overview", {
      description: "Read arc outcomes, criteria, and explicit assessment or unknown. Without an ID, read every project arc.",
      args: z.object({ arc: arc.optional() }),
      run: ({ args }) => overview(args.arc),
      render: renderOverview,
    })
    .command("assess", {
      description: "Record an explicit, evidence-linked assessment of the whole arc. Does not execute work or infer success from runs.",
      options: payloadOptions("arcAssessment"),
      run: ({ options }) => operation(() => arcOutcomes.assess(options.payload)),
    })
    .command("open", {
      description: "Freeze one complete arc promise: an observable outcome and its ordered criteria. This operation never revises an existing promise.",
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
        "Open a repeatable question within an arc. One loop can contain many turns.",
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
        "Freeze a turn proposal. A changed prediction or criterion gets a new turn ID.",
      options: payloadOptions("proposal"),
      run: ({ options }) => operation(() => inquiry.propose(options.payload)),
    })
    .command(runs)
    .command("ledger", {
      description:
        "Read one arc's frozen questions, plans, checks, observations and decisions. Missing returns stay visible; another instrument shows HISTORICAL.",
      args: z.object({ arc }),
      run: ({ args }) => operation(() => inquiry.ledger({ arcId: args.arc })),
    })
    .command("decide", {
      description:
        "Record an authorized decision and its reason; link to a verified run. No action is executed.",
      options: payloadOptions("decision"),
      run: ({ options }) => operation(() => inquiry.decide(options.payload)),
    })
    .command(lessons);
}
