import { Cli, z } from "incur";
import type { createActions } from "../arc-actions/index.ts";
import type { createPlanning } from "../arc-actions/planning.ts";
import type { createArcOutcomes } from "../arc-outcome/index.ts";
import type { createReviews } from "../review/index.ts";
import type { createMemory } from "../memory/index.ts";
import type { createArcResearch } from "../arc-research/index.ts";
import { parse, recordSchema } from "../records/index.ts";
import { fail, failureCode } from "../failure/index.ts";
import { operation, failure } from "./operation.ts";
import type { ToolBinding } from "../project-tools/index.ts";
import { selectedMeasurement, nextAfterPlan, nextAfterReceipt, momentGuidance, reassessmentText, unresolvedConditions, type SuggestedAction } from "./guidance.ts";
import { MISSING_REASON_PLACEHOLDER, MISSING_VISION_PLACEHOLDER } from "../isa-guidance/index.ts";

const text = z.string().regex(/\S/);
const args = z.object({ arc: text.describe("Promise to work on, e.g. arc-000001") });
const focus = { question: text.optional(), hypothesis: text.optional(), plan: text.optional().describe("Exact plan address from arc plan, e.g. arc-000001/loop-000001/turn-000001.") };
const target = {
  target: text,
  revision: text,
  sample: text
    .optional()
    .describe("Distinct named measurement of the same revision; reuse the name on retry."),
};
const selector = z.strictObject({ ...focus, ...target, address: text, checkId: text }).partial();
const contribution = z.strictObject({
  version: text,
  contributions: z.array(z.strictObject({ arcCriterionId: text, visionCriterionId: text })),
});
const criteria = z.array(z.strictObject({ id: text, criterion: text })).min(1);
const prediction = z.strictObject({
  goal: text,
  observation: text,
  hypothesis: text,
  alternative: text,
  intervention: text,
  falsifier: text,
  checks: z.array(text).min(1).optional().describe("Explicit criterion texts. Omit only when --sensor selects one declared measurement."),
  lessonRefs: z.array(text).min(1).optional(),
});
const manual = z
  .array(
    z.union([
      z.strictObject({
        id: text.optional(),
        outcome: z.enum(["PASS", "FAIL", "INCONCLUSIVE"]),
        observed: text,
        evidence: text,
      }),
      z.strictObject({ id: text.optional(), outcome: z.enum(["NOT_RUN", "BLOCKED"]), reason: text }),
    ]),
  )
  .min(1);
const receiptOutput = z.object({
  assignment: z.fromJSONSchema(recordSchema("assignment")),
  observations: z.fromJSONSchema(recordSchema("observations")),
  result: z.fromJSONSchema(recordSchema("result")),
  state: z.enum(["VERIFIED","HISTORICAL","CONTRACT_UNAVAILABLE"]),
  contractUnavailable: z.array(text).readonly().optional(),
}).meta({type:"object"});
const judgement = z.strictObject({
  summary: text,
  verdict: z.enum(["open", "not_reached", "reached"]),
  evidence: z.array(selector.extend({ criterionId: text })),
  ownerDecision: z.strictObject({ question: text, reason: text }).optional(),
});

function json<T extends z.ZodType>(shape: T) {
  return z.codec(z.union([shape, z.string()]), shape, {
    decode: (value, ctx) => {
      if (typeof value !== "string") return value as z.input<T>;
      try {
        return parse(Buffer.from(value)) as z.input<T>;
      } catch (error) {
        ctx.issues.push({ code: "custom", input: value, message: String(error) });
        return z.NEVER;
      }
    },
    encode: (value) => value,
  });
}
function requiredContribution(action: string) {
  return json(contribution)
    .default({ version: MISSING_VISION_PLACEHOLDER.version, contributions: MISSING_VISION_PLACEHOLDER.contributions.map(item => ({ ...item })) })
    .describe(`Required: ${action} needs the current ISA version from vision show and non-empty explicit contributions [{arcCriterionId, visionCriterionId}] to active ISA criteria. Missing or empty is refused with an explanation and a structured CTA; no ISA is created automatically and an existing ISA is never recreated.`);
}
const requiredReason = z.string().default(MISSING_REASON_PLACEHOLDER)
  .describe("Required: why this already-open arc is continued under the current ISA; recorded in visionContinuation.json. Missing is refused with an explanation and a structured CTA.");
type Reassessment = NonNullable<ReturnType<ReturnType<typeof createReviews>["reassessment"]>>;
const reviewSummary = (r: Reassessment) => ({
  assessment: r.assessment, linkCount: r.linkCount, distinctCount: r.distinctCount,
  pendingCriterionIds: r.pendingCriterionIds,
  openCriterionIds: r.openCriterionIds,
  authorityCriterionIds: r.authorityCriterionIds,
  staleCriterionIds: r.staleCriterionIds,
  archivedCriterionIds: r.archivedCriterionIds,
  allConcluded: r.allConcluded,
  nextActions: r.nextActions,
});
export function arcCommands(
  planning: ReturnType<typeof createPlanning>,
  actions: ReturnType<typeof createActions>,
  outcomes: ReturnType<typeof createArcOutcomes>,
  reviews: ReturnType<typeof createReviews>,
  render: (value: unknown) => string,
  available: () => readonly ToolBinding[],
  memory: ReturnType<typeof createMemory>,
  research: ReturnType<typeof createArcResearch>,
) {
  function resolveLesson(id: string) {
    try { return memory.show(id); }
    catch (error) { return { lessonId: id, status: "unavailable" as const, code: failureCode(error, "LESSON_UNAVAILABLE") }; }
  }
  function withAppliedLessons<T extends ReturnType<typeof outcomes.ledger>>(ledger: T) {
    return { ...ledger, loops: ledger.loops.map(loop => ({
      ...loop, turns: loop.turns.map(turn => turn.lessonRefs?.length
        ? { ...turn, appliedLessons: turn.lessonRefs.map(resolveLesson) } : turn),
    })) };
  }
  return Cli.create("arc", {
    description: "Choose a promise, plan a question, measure and judge the outcome.",
  })
    .command("list", {
      description: "Find promises by literal text in outcomes, criteria and questions. No writes.",
      options: z.object({ query: text.optional() }),
      run: ({ options }) => operation(() => {
        const value = outcomes.overview(undefined, options.query);
        return { ...value, arcs: value.arcs.map(arc => {
          const reassessment = reviews.reassessment(arc.arcId);
          return reassessment ? { ...arc, reassessment: reviewSummary(reassessment) } : arc;
        }) };
      }),
      render,
    })
    .command("show", {
      description: "Read the promise, questions, predictions, pending deliveries, the last assessment with its verified basis, facts not cited by it, cited grounds, linked project criteria awaiting a conclusion, reassessment.nextActions and the available next action. Effective ISA binding (including an explicit continuation and its reason/source) and visionRecovery for an unlinked open arc are included.",
      args,
      output: z.looseObject({}).meta({ type: "object" }),
      run: (c) => {
        const value = operation(() => {
          const ledger = { ...withAppliedLessons(outcomes.ledger(c.args.arc)), research: research.forArc(c.args.arc) };
          const reassessment = reviews.reassessment(c.args.arc);
          return reassessment ? { ...ledger, reassessment } : ledger;
        });
        const reached = value.position.verdict === "reached";
        const pending = value.orientation.pendingReturns.map(p => p.kind === "local"
          ? { command: "arc check", args: { arc: c.args.arc }, options: { address: p.address },
              description: `Continue pending local measurement ${p.address}; it resumes the saved assignment and runs nothing until invoked.` }
          : { command: "arc observe", args: { arc: c.args.arc }, options: { address: p.address, facts: true },
              description: `Deliver facts to pending external assignment ${p.address}; this suggestion submits nothing.` });
        // Open arcs can always need another question or replanning, including
        // after earlier turns. Keep pending returns first; never force planning
        // on an ordinary read or on a reached outcome.
        const commands: SuggestedAction[] = [...pending];
        const recovery = "visionRecovery" in value
          ? (value as { visionRecovery?: { reason: string; continuation?: unknown } }).visionRecovery
          : undefined;
        if (recovery) {
          commands.push({ command: "vision show",
            description: "Read the current ISA version, digest and active criteria; do not recreate an existing ISA." });
          commands.push(recovery.continuation
            ? { command: "arc continue", args: { arc: c.args.arc }, options: { vision: true, reason: true },
                description: "Record an explicit append-only continuation under the current ISA with a reason; arc.json stays unchanged." }
            : { command: "arc create", options: { vision: true },
                description: "Open a new arc linked to the current ISA." });
        }
        const review = "reassessment" in value ? value.reassessment : null;
        const projectNote = review && unresolvedConditions(review)
          ? reassessmentText(review) : null;
        if (projectNote && review) {
          const assessed = review.assessment !== null;
          if ((review.pendingCriterionIds.length || review.staleCriterionIds.length) && assessed)
            commands.push({ command: "vision review", args: { arc: c.args.arc }, options: { payload: true },
              description: "Record a reasoned conclusion after checking the cited facts; the payload names the exact base and outcome." });
          if (review.openCriterionIds.length)
            commands.push({ command: "arc list", description: "Compare existing promises before continuing a matching promise or opening one independent outcome." });
          for (const action of review.nextActions ?? []) if (action.status === "authority")
            commands.push({ command: "vision show", options: { isc: action.visionCriterionId },
              description: "Read the linked criterion lineage and the owner question; no separate work is suggested." });
        }
        if (!reached) commands.push(momentGuidance("planning",
          "If you are about to add a new question or replan in this open arc, read applicable experience."));
        const hasEvidence = value.position.verdict !== "unknown" ||
          value.loops.some(loop => loop.turns.some(turn => turn.runs.length > 0));
        if (hasEvidence) commands.push(momentGuidance("assessment",
          "Before accepting or revisiting this promise's evidence, read applicable experience and declared assessment tools."));
        if (!commands.length) return value;
        return c.ok(value, { cta: {
          description: (recovery ? recovery.reason + " " : "") + (reached
            ? "This promise is recorded as reached. Pending returns stay listed here if any remain; no further planning is suggested for the local promise."
            : pending.length
              ? "Continue any pending return at its exact address first. If you are about to ask a new question or replan in this open arc, read applicable planning experience; suggestions are optional and start no work."
              : "If you are about to ask a new question or replan in this open arc, read applicable planning experience; reading the arc does not require it and nothing starts.") + (hasEvidence ? " Before accepting or revisiting evidence, read applicable assessment experience and declared assessment tools." : "") + (projectNote ? " " + projectNote : ""),
          commands,
        } });
      },
    })
    .command("create", {
      description:
        "Freeze a distinct promise and its local criteria. Requires the current ISA version and explicit contributions to its active criteria; missing/stale/archived/unknown binding is refused with a recovery action and no ISA is created automatically.",
      options: z.object({ ideal: text, criteria: json(criteria), vision: requiredContribution("arc create") }),
      output: z.fromJSONSchema(recordSchema("arc")).meta({ type: "object" }),
      run: (c) => {
        const arc = operation(() => planning.create(c.options.ideal, c.options.criteria, c.options.vision));
        return c.ok(arc, { cta: {
          description: "Before fixing a question and prediction for this promise, read applicable lesson headings and conditions for planning. No lesson is applied and no work starts.",
          commands: [momentGuidance("planning", "Before planning a question and prediction, read applicable experience.")],
        } });
      },
    })
    .command("continue", {
      description:
        "Explicitly continue an already-open arc without an ISA binding at open: record an append-only visionContinuation.json with the current ISA version, digest, explicit contributions and a reason. arc.json and earlier records stay unchanged; exact retries return the same record; reached arcs, historical v2 arcs, already-bound arcs and stale/archived/unknown criteria are refused; no ISA is created automatically.",
      args,
      options: z.object({ vision: requiredContribution("arc continue"), reason: requiredReason }),
      output: z.fromJSONSchema(recordSchema("visionContinuation")).meta({ type: "object" }),
      run: (c) => {
        const record = operation(() => planning.continueArc(c.args.arc, c.options.vision, c.options.reason));
        return c.ok(record, { cta: {
          description: "Read the arc to see its effective ISA contribution and unchanged original promise; run a new plan or assignment only if the work is still justified.",
          commands: [{ command: "arc show", args: { arc: c.args.arc },
            description: "Read the original promise, the continuation record source and the linked project criteria." }],
        } });
      },
    })
    .command("plan", {
      description:
        "Freeze a prediction before intervening. Choose explicit checks, or select one advertised computational sensor and omit checks to use its declared measurement. Repeat the exact question for another hypothesis.",
      args,
      options: z.object({ question: text, prediction: json(prediction), sensor: text.optional().describe("Exact measurement selection address offered in the chosen sensor card. Its declared contract and check are incorporated once by the host.") }),
      output: z.fromJSONSchema(recordSchema("plan")).meta({ type: "object" }),
      run: c => {
        const {question, prediction: {checks, ...prediction}, sensor} = c.options;
        const plan = operation(() => {
          if (sensor && checks || !sensor && !checks) fail("CHOOSE_CHECKS_OR_SENSOR", "CHOOSE_CHECKS_OR_SENSOR: specify checks or select a measurement sensor, not both");
          return sensor ? planning.planSelected(c.args.arc,question,prediction,sensor,()=>selectedMeasurement(available,sensor)) :
            planning.plan(c.args.arc,question,{...prediction,checks:checks!});
        });
        return c.ok(plan, {cta:{description:"Choose a useful next action, or stop. No suggestion runs a tool or grants authority.",
          commands:nextAfterPlan(plan,available)}});
      },
    })
    .command("assign", {
      description:
        "Reserve external work and return its stable address. Specify question or hypothesis when several plans match.",
      args,
      options: z.object({ ...target, ...focus }),
      output: z.object({address:text,assignment:z.fromJSONSchema(recordSchema("assignment"))}).meta({type:"object"}),
      run: c => {
        const assigned = operation(() => actions.assign(c.args.arc,c.options));
        return c.ok(assigned,{cta:{description:"When the external fact arrives, deliver it to this address. Waiting or stopping is valid.",
          commands:[{command:"arc observe",args:{arc:c.args.arc},options:{address:assigned.address,facts:true},
            description:"Return observed facts and their sources; no measurement is invoked."}]}});
      },
    })
    .command("observe", {
      description:
        "Deliver external facts and sources without invoking a sensor. Supply the assignment address if ambiguous.",
      args,
      options: z.object({ address: text.optional(), revision: text.optional(), facts: json(manual) }),
      output: receiptOutput,
      run: c => {
        const {facts,...where}=c.options;
        const receipt=operation(()=>actions.observe(c.args.arc,where,facts));
        return c.ok(receipt,{cta:{description:"Inspect the returned evidence; stop, revise, or evaluate only as warranted.",commands:nextAfterReceipt(c.args.arc,receipt.result.status)}});
      },
    })
    .command("check", {
      description:
        "Measure one mapped local check on the current file contents, or resume a saved response by address. No hidden repeat after uncertain execution.",
      args,
      options: z.strictObject({
        target: text.optional(),
        address: text.optional(),
        sample: target.sample,
        ...focus,
      }),
      output: receiptOutput,
      run: async (c) => {
        try {
          const { address, target, sample, question, hypothesis, plan } = c.options;
          if (address && !target && !sample && !question && !hypothesis && !plan) {
            const receipt=await actions.check(c.args.arc,{address});
            return c.ok(receipt,{cta:{description:"Inspect the returned evidence; stop, revise, or evaluate only as warranted.",commands:nextAfterReceipt(c.args.arc,receipt.result.status)}});
          }
          if (!address && target) {
            const receipt=await actions.check(c.args.arc,{target,sample,question,hypothesis,plan});
            return c.ok(receipt,{cta:{description:"Inspect the returned evidence; stop, revise, or evaluate only as warranted.",commands:nextAfterReceipt(c.args.arc,receipt.result.status)}});
          }
          return fail("SELECT_TARGET_OR_ADDRESS");
        } catch (e) {
          return failure(e);
        }
      },
    })
    .command("verify", {
      description:
        "Read an existing receipt only. VERIFIED recomputes; HISTORICAL checks links under a different instrument; CONTRACT_UNAVAILABLE preserves the original fact when the old contract cannot be recomputed. No measurement.",
      args,
      options: selector,
      output: receiptOutput,
      run: c => {
        const receipt=operation(()=>actions.verify(c.args.arc,c.options));
        return c.ok(receipt,{cta:{description:"Inspect the returned evidence; stop, revise, or evaluate only as warranted.",commands:nextAfterReceipt(c.args.arc,receipt.result.status)}});
      },
    })
    .command("decide", {
      description: "Explain a choice on one result. Does not execute it or assess the promise.",
      args,
      options: selector.extend({ decision: text, reason: text }),
      run: ({ args, options: { decision, reason, ...where } }) =>
        operation(() => actions.decide(args.arc, where, decision, reason)),
    })
    .command("assess", {
      description:
        "Authorized arc evaluator: for reached, cite every check of each supporting run as PASS. Never pool partial samples. Before judging, read applicable experience and declared assessment tools (prepare --moment assessment, including outcome-review and not-connected trusted bundled candidates); a tool returns input, not a verdict. Optional read-only continuation suggestions are not execution, a new outcome or authority.",
      args,
      options: z.object({ judgement: json(judgement) }),
      // Both canonical union branches are objects. Native Incur only publishes MCP
      // structuredContent for a root object schema; annotate, do not flatten the union.
      output: z.fromJSONSchema(recordSchema("arcAssessment")).meta({ type: "object" }),
      run: (c) => {
        const record = operation(() => actions.assess(c.args.arc, c.options.judgement));
        const reassessment = operation(() => reviews.reassessment(record.arcId));
        const projectNote = reassessmentText(reassessment);
        type Command = { command: string; args?: Record<string, unknown>; options?: Record<string, unknown>; description?: string };
        const projectRead: Command[] = reassessment ? [{
          command: "vision compare",
          args: { arc: record.arcId },
          description: "Read the linked project criteria, original/current editions, probes, previous confirmations and exact observations or their absence.",
        }] : [];
        const withProject = (cta?: { description: string; commands: Command[] }) => {
          if (!cta) return projectNote && reassessment ? c.ok(record, {
            cta: { description: projectNote, commands: projectRead },
          }) : c.ok(record);
          return c.ok(record, {
            cta: { ...cta, description: (projectNote ? projectNote + " " : "") + cta.description,
              commands: [...projectRead, ...cta.commands] },
          });
        };
        // A question reserved for the owner is already explicit in the assessment.
        // Do not suggest starting work to answer it. Project-criterion review is
        // a factual read, not a suggestion to start separate work.
        if ("ownerDecision" in record)
          return reassessment ? withProject({ description: "The owner decision is still open; no separate work is suggested.", commands: [] }) : c.ok(record);
        const recover = {
          command: "arc show",
          args: { arc: record.arcId },
          description: "Read current facts and question in the same promise.",
        };
        const compare = {
          command: "arc list",
          description: "Compare existing promises before choosing any independent next outcome.",
        };
        const guidance = momentGuidance("assessment",
          "Before deciding whether to continue, stop or change a local protection after this assessment, read applicable experience and declared moment tools.");
        // These are optional read operations only. The recorded verdict is not a mandate;
        // it may also be a replay of an older decision. The agent makes the semantic choice.
        if (record.verdict === "open")
          return withProject({
            description:
              "If the same result is unresolved, recover its current question and missing fact; continue only within authority. No separate work is required.",
            commands: [recover, guidance],
          });
        if (record.verdict === "not_reached")
          return withProject({
            description:
              "Stop with the negative result, or continue the same promise if justified. A separate outcome needs independent value, authority and resources; check existing promises first.",
            commands: [recover, compare, guidance],
          });
        return withProject({
          description:
            "The recorded outcome is reached. Stop if no useful authorized work remains; otherwise compare existing promises before any separate action. A suggestion grants no authority.",
          commands: [compare, guidance],
        });
      },
    });
}
