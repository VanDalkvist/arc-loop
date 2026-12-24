import { Cli, z } from "incur";
import type { createActions } from "../arc-actions/index.ts";
import type { createPlanning } from "../arc-actions/planning.ts";
import type { createArcOutcomes } from "../arc-outcome/index.ts";
import { parse, recordSchema } from "../records/index.ts";
import { operation, failure } from "./operation.ts";

const text = z.string().regex(/\S/);
const args = z.object({ arc: text.describe("Promise to work on, e.g. arc-000001") });
const focus = { question: text.optional(), hypothesis: text.optional() };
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
  contributions: z.array(z.strictObject({ arcCriterionId: text, visionCriterionId: text })).min(1),
});
const criteria = z.array(z.strictObject({ id: text, criterion: text })).min(1);
const prediction = z.strictObject({
  goal: text,
  observation: text,
  hypothesis: text,
  alternative: text,
  intervention: text,
  falsifier: text,
  checks: z.array(text).min(1),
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
export function arcCommands(
  planning: ReturnType<typeof createPlanning>,
  actions: ReturnType<typeof createActions>,
  outcomes: ReturnType<typeof createArcOutcomes>,
  render: (value: unknown) => string,
) {
  return Cli.create("arc", {
    description: "Choose a promise, plan a question, measure and judge the outcome.",
  })
    .command("list", {
      description: "Find promises by literal text in outcomes, criteria and questions. No writes.",
      options: z.object({ query: text.optional() }),
      run: ({ options }) => operation(() => outcomes.overview(undefined, options.query)),
      render,
    })
    .command("show", {
      description: "Read the promise, questions, predictions, pending deliveries, facts and cited grounds.",
      args,
      run: ({ args }) => operation(() => outcomes.ledger(args.arc)),
    })
    .command("create", {
      description:
        "Freeze a distinct promise and its local criteria. Optional vision selects the current version and explicit contributions.",
      options: z.object({ ideal: text, criteria: json(criteria), vision: json(contribution).optional() }),
      run: ({ options }) => operation(() => planning.create(options.ideal, options.criteria, options.vision)),
    })
    .command("plan", {
      description:
        "Freeze a prediction before intervening. Repeat the exact question for another hypothesis. Checks are ordered criterion texts.",
      args,
      options: z.object({ question: text, prediction: json(prediction) }),
      run: ({ args, options }) =>
        operation(() => planning.plan(args.arc, options.question, options.prediction)),
    })
    .command("assign", {
      description:
        "Reserve external work and return its stable address. Specify question or hypothesis when several plans match.",
      args,
      options: z.object({ ...target, ...focus }),
      run: ({ args, options }) => operation(() => actions.assign(args.arc, options)),
    })
    .command("observe", {
      description:
        "Deliver external facts and sources without invoking a sensor. Supply the assignment address if ambiguous.",
      args,
      options: z.object({ address: text.optional(), revision: text.optional(), facts: json(manual) }),
      run: ({ args, options: { facts, ...where } }) =>
        operation(() => actions.observe(args.arc, where, facts)),
    })
    .command("check", {
      description:
        "Measure one mapped local check on the current file contents, or resume a saved response by address. No hidden repeat after uncertain execution.",
      args,
      options: z.object({
        target: text.optional(),
        address: text.optional(),
        sample: target.sample,
        ...focus,
      }),
      run: async ({ args, options }) => {
        try {
          const { address, target, sample, question, hypothesis } = options;
          if (address && !target && !sample && !question && !hypothesis)
            return await actions.check(args.arc, { address });
          if (!address && target)
            return await actions.check(args.arc, { target, sample, question, hypothesis });
          throw Error("SELECT_TARGET_OR_ADDRESS");
        } catch (e) {
          return failure(e);
        }
      },
    })
    .command("verify", {
      description:
        "Read an existing receipt only. VERIFIED recomputes; HISTORICAL checks links under a different instrument. No measurement.",
      args,
      options: selector,
      run: ({ args, options }) => operation(() => actions.verify(args.arc, options)),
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
        "Authorized arc evaluator: record an explicit, evidence-linked assessment of the whole arc. Optional read-only continuation suggestions are not execution, a new outcome or authority.",
      args,
      options: z.object({ judgement: json(judgement) }),
      // Both canonical union branches are objects. Native Incur only publishes MCP
      // structuredContent for a root object schema; annotate, do not flatten the union.
      output: z.fromJSONSchema(recordSchema("arcAssessment")).meta({ type: "object" }),
      run: (c) => {
        const record = operation(() => actions.assess(c.args.arc, c.options.judgement));
        // A question reserved for the owner is already explicit in the assessment.
        // Do not suggest starting work to answer it.
        if ("ownerDecision" in record) return c.ok(record);
        const recover = {
          command: "arc show",
          args: { arc: record.arcId },
          description: "Read current facts and question in the same promise.",
        };
        const compare = {
          command: "arc list",
          description: "Compare existing promises before choosing any independent next outcome.",
        };
        // These are optional read operations only. The recorded verdict is not a mandate;
        // it may also be a replay of an older decision. The agent makes the semantic choice.
        if (record.verdict === "open")
          return c.ok(record, {
            cta: {
              description:
                "If the same result is unresolved, recover its current question and missing fact; continue only within authority. No separate work is required.",
              commands: [recover],
            },
          });
        if (record.verdict === "not_reached")
          return c.ok(record, {
            cta: {
              description:
                "Stop with the negative result, or continue the same promise if justified. A separate outcome needs independent value, authority and resources; check existing promises first.",
              commands: [recover, compare],
            },
          });
        return c.ok(record, {
          cta: {
            description:
              "The recorded outcome is reached. Stop if no useful authorized work remains; otherwise compare existing promises before any separate action. A suggestion grants no authority.",
            commands: [compare],
          },
        });
      },
    });
}
