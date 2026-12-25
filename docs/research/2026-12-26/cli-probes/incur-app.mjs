import { Cli, Errors, z } from "incur";

const text = z.string().regex(/\S/);
const arcArg = z.object({ arc: text.describe("Promise to work on, e.g. arc-000001") });
const checkOptions = z.strictObject({
  plan: text.optional().describe("Exact plan address from arc plan."),
  target: text.optional().describe("Project-relative target to measure."),
  sample: text.optional().describe("Distinct named measurement of the same revision."),
  address: text.optional().describe("Saved assignment address to resume."),
  question: text.optional(),
  hypothesis: text.optional(),
});
const receiptSchema = z.object({
  address: text,
  assignment: z.object({ target: text, revision: text, sample: text.optional() }),
  result: z.object({
    status: z.enum(["SATISFIED", "FAILED"]),
    observed: text,
  }),
});

function failure(cause) {
  const message = cause instanceof Error ? cause.message : String(cause);
  const code = cause?.code ?? /^[A-Z_]+(?=:|$)/.exec(message)?.[0] ?? "INVALID_INPUT";
  throw new Errors.IncurError({ code, message, exitCode: 2, retryable: false, cause: cause instanceof Error ? cause : undefined });
}

export function makeApp(argv = [], opts = {}) {
  const calls = { checkEntries: 0, effects: 0, show: 0, owner: 0, tool: 0 };
  const log = (name) => { if (opts.log) opts.log(name); };
  const catalog = opts.catalog ?? ["demo-sensor"];

  function operation(fn) {
    try { return fn(); } catch (cause) { return failure(cause); }
  }

  const card = z.object({
    address: z.string(),
    outcome: z.enum(["PASS", "FAIL", "INCONCLUSIVE"]),
    observed: z.string(),
  });

  function overview(arcId) {
    return { arcId: arcId ?? null, idealState: "A reader can see the result.", position: { verdict: "open", summary: "Not judged yet." } };
  }

  const arc = Cli.create("arc", { description: "Choose a promise, plan a question, measure and judge the outcome." })
    .command("show", {
      description: "Read the promise, questions, predictions, pending deliveries and recorded position.",
      args: arcArg,
      output: z.object({ arcId: z.string().nullable(), idealState: text, position: z.object({ verdict: text, summary: text }) }).meta({ type: "object" }),
      run: ({ args }) => { calls.show++; log("show"); return overview(args.arc); },
    })
    .command("check", {
      description: "Measure one mapped local check on the current file contents, or resume a saved response by address. No hidden repeat after uncertain execution.",
      args: arcArg,
      options: checkOptions,
      output: receiptSchema.meta({ type: "object" }),
      run: (c) => {
        calls.checkEntries++; log("check-entry");
        return operation(() => {
          const { address, target, sample, plan, question, hypothesis } = c.options;
          if (address && (target || sample || question || hypothesis || plan)) throw Error("SELECT_TARGET_OR_ADDRESS");
          if (!address && !target) throw Error("SELECT_TARGET_OR_ADDRESS");
          if (address && !target && !sample && !question && !hypothesis && !plan) {
            const receipt = { address, assignment: { target: "src/bad.ts", revision: "sha256:rev1" }, result: { status: "FAILED", observed: "resumed saved response" } };
            calls.effects++; log("effect");
            return c.ok(receipt, { cta: cta(c.args.arc, receipt.address) });
          }
          const receipt = {
            address: c.args.arc + "/loop-000001/turn-000001/run-000001",
            assignment: { target, revision: "sha256:rev1", ...(sample ? { sample } : {}) },
            result: { status: target.endsWith("bad.ts") ? "FAILED" : "SATISFIED", observed: target.endsWith("bad.ts") ? "wrong value at line 3" : "all values valid" },
          };
          calls.effects++; log("effect");
          return c.ok(receipt, { cta: cta(c.args.arc, receipt.address) });
        });
      },
    });

  function cta(arcId, address) {
    return {
      description: "Inspect the returned evidence; stop, revise, or evaluate only as warranted.",
      commands: [
        { command: "arc show", args: { arc: arcId }, description: "Read this promise, the actual facts and remaining gaps." },
        { command: "arc verify", args: { arc: arcId }, options: { address }, description: "Reread this receipt by exact address without measuring." },
      ],
    };
  }

  const cli = Cli.create("arc-loop", {
    version: "0.35.0",
    description: "See project arcs, their intended outcomes, criteria and recorded position.",
    run: () => overview(),
    format: "json",
    sync: { depth: 0, include: ["skill"] },
    update: false,
    mcp: { tools: { discovery: "direct" } },
  }).command(arc);

  // Owner command is only composed for a one-shot shell, never for discovery/MCP/skills.
  const oneShotShell = !argv.includes("--mcp");
  const valued = new Set(["--format", "--filter-output", "--token-limit", "--token-offset"]);
  const tokens = argv.filter((t, i) => !t.startsWith("-") && !valued.has(argv[i - 1] ?? ""));
  const command = tokens[0] === "arc-loop" ? tokens[1] : tokens[0];
  const skillCommand = command === "skills" || command === "skill";
  const help = argv.includes("--help") || argv.includes("-h");
  const agentDiscovery = argv.includes("--llms") || argv.includes("--llms-full");
  const ownerShell = oneShotShell && !agentDiscovery && !skillCommand && command !== "mcp";
  if (ownerShell) {
    cli.command(
      Cli.create("owner", { description: "Owner-only management." })
        .command("reset", {
          description: "Owner-only reset.",
          mcp: false,
          run: () => { calls.owner++; log("owner"); return { reset: true }; },
        }),
    );
  }

  // Dynamic project tool: one native command per active binding (Arc Loop tools.call pattern).
  const callsGroup = Cli.create("call", { description: "Call an active tool selected for this project." });
  for (const id of catalog) {
    if (opts.disabled?.includes(id)) continue;
    callsGroup.command(id, {
      description: "Project computational sensor: example file clean.\nRole: sensor; execution: computational.",
      options: z.object({ payload: z.fromJSONSchema({ type: "object", properties: { target: { type: "string" } }, required: ["target"], additionalProperties: false }) }),
      run: ({ options }) => { calls.tool++; log("tool:" + id); return { tool: id, input: options.payload }; },
    });
  }
  cli.command(Cli.create("tools", { description: "Tools selected for this project; discover and call active tools." }).command(callsGroup));

  return { cli, calls, overview };
}
